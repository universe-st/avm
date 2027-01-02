import ts from 'typescript';

/**
 * features 目录「不得按地图 id / sceneKey 分支」的 TypeScript AST 护栏。
 *
 * 旧护栏在 `test/explore-architecture.test.ts` 里逐行跑正则，以下写法都能绕过：
 * - 跨行比较：`if (ctx.mapId\n  === 'x')`
 * - 别名：`const id = ctx.mapId; if (id === 'x')`
 * - 解构别名：`const { mapId: id } = ctx; switch (id) { ... }`
 * - 字符串方法：`/x/.test(ctx.mapId)`、`['x'].includes(ctx.mapId)`
 *
 * 这里用流不敏感（flow-insensitive）的简易污点分析：`mapId` / `sceneKey` 属性读取
 * 及其别名（经变量、赋值、解构、模板字符串、字符串变换方法传播）视为「被污染」，
 * 再检查这些值是否进入比较、switch、真值条件、字符串/集合查询、索引分派等分支位置。
 *
 * 允许：
 * - 纯传递：`return ctx.mapId`、`{ mapId: ctx.mapId }`、把别名原样返回；
 * - 诊断调用：`console.warn('...', ctx.mapId)`（只把值当参数传给普通函数不算分支）。
 *
 * 不修改任何业务状态，可在纯 Node 夹具上运行。
 */

export type MapBranchKind =
  | 'mapId/sceneKey 相等比较'
  | 'mapId/sceneKey 大小比较'
  | 'mapId/sceneKey 真值分支'
  | 'mapId/sceneKey 字符串方法分支'
  | 'mapId/sceneKey 字符串/集合方法分支'
  | 'switch(mapId/sceneKey)'
  | 'mapId/sceneKey 索引分派';

export interface MapBranchViolation {
  /** 1-based 行号。 */
  readonly line: number;
  /** 1-based 列号。 */
  readonly column: number;
  readonly kind: MapBranchKind;
  readonly detail: string;
}

const MAP_KEYS = new Set(['mapId', 'sceneKey']);

/** 在 mapId/sceneKey 上调用即构成分支的字符串方法。 */
const STRING_BRANCH_METHODS = new Set([
  'includes',
  'startsWith',
  'endsWith',
  'indexOf',
  'lastIndexOf',
  'match',
  'matchAll',
  'search',
  'localeCompare',
]);

/** 接收 mapId/sceneKey 作为查询参数即构成分支的字符串/集合/正则方法。 */
const CONTAINER_BRANCH_METHODS = new Set([
  'includes',
  'startsWith',
  'endsWith',
  'indexOf',
  'lastIndexOf',
  'has',
  'test',
  'match',
  'search',
]);

/** `String(x)` 这类纯转换：结果仍视为被污染，供后续分支检查。 */
const COERCION_CALLS = new Set(['String', 'Number', 'Boolean']);

const EQUALITY_OPERATORS = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken,
]);

const ORDERING_OPERATORS = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.LessThanToken,
  ts.SyntaxKind.LessThanEqualsToken,
  ts.SyntaxKind.GreaterThanToken,
  ts.SyntaxKind.GreaterThanEqualsToken,
  ts.SyntaxKind.InKeyword,
  ts.SyntaxKind.InstanceOfKeyword,
]);

const PROPAGATING_BINARY_OPERATORS = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.PlusToken,
  ts.SyntaxKind.AmpersandToken,
  ts.SyntaxKind.BarBarToken,
  ts.SyntaxKind.QuestionQuestionToken,
  ts.SyntaxKind.AmpersandAmpersandToken,
]);

function unwrap(node: ts.Expression): ts.Expression {
  let current = node;
  for (;;) {
    if (
      ts.isParenthesizedExpression(current) ||
      ts.isAsExpression(current) ||
      ts.isSatisfiesExpression(current) ||
      ts.isNonNullExpression(current) ||
      ts.isTypeAssertionExpression(current)
    ) {
      current = current.expression;
      continue;
    }
    if (ts.isAwaitExpression(current)) {
      current = current.expression;
      continue;
    }
    return current;
  }
}

/** 表达式是否读取了 mapId/sceneKey（含别名传播、字符串变换、拼接、模板）。 */
function containsTaint(expr: ts.Expression, tainted: ReadonlySet<string>): boolean {
  const node = unwrap(expr);
  if (ts.isIdentifier(node)) return tainted.has(node.text);
  if (ts.isPropertyAccessExpression(node)) {
    if (MAP_KEYS.has(node.name.text)) return true;
    return containsTaint(node.expression, tainted);
  }
  if (ts.isElementAccessExpression(node)) {
    const arg = unwrap(node.argumentExpression);
    if (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg)) {
      if (MAP_KEYS.has(arg.text)) return true;
    }
    if (containsTaint(node.argumentExpression, tainted)) return true;
    return containsTaint(node.expression, tainted);
  }
  if (ts.isCallExpression(node)) {
    const callee = node.expression;
    if (ts.isPropertyAccessExpression(callee) && containsTaint(callee.expression, tainted)) {
      // ctx.mapId.trim() / split() / toLowerCase()：变换后的结果仍带污点。
      return true;
    }
    if (ts.isIdentifier(callee) && COERCION_CALLS.has(callee.text)) {
      return node.arguments.some((arg) => ts.isExpression(arg) && containsTaint(arg, tainted));
    }
    return false;
  }
  if (ts.isTemplateExpression(node)) {
    return node.templateSpans.some((span) => containsTaint(span.expression, tainted));
  }
  if (ts.isBinaryExpression(node)) {
    if (!PROPAGATING_BINARY_OPERATORS.has(node.operatorToken.kind)) return false;
    return containsTaint(node.left, tainted) || containsTaint(node.right, tainted);
  }
  if (ts.isConditionalExpression(node)) {
    return (
      containsTaint(node.condition, tainted) ||
      containsTaint(node.whenTrue, tainted) ||
      containsTaint(node.whenFalse, tainted)
    );
  }
  if (ts.isPrefixUnaryExpression(node)) {
    return node.operator === ts.SyntaxKind.ExclamationToken && containsTaint(node.operand, tainted);
  }
  if (ts.isArrayLiteralExpression(node)) {
    return node.elements.some((element) => ts.isExpression(element) && containsTaint(element, tainted));
  }
  return false;
}

function collectBoundNames(name: ts.BindingName, out: Set<string>): void {
  if (ts.isIdentifier(name)) {
    out.add(name.text);
    return;
  }
  for (const element of name.elements) {
    if (ts.isOmittedExpression(element)) continue;
    collectBoundNames(element.name, out);
  }
}

function bindingPropertyName(element: ts.BindingElement): string | null {
  if (element.propertyName) {
    if (ts.isIdentifier(element.propertyName) || ts.isStringLiteral(element.propertyName)) {
      return element.propertyName.text;
    }
    return null;
  }
  return ts.isIdentifier(element.name) ? element.name.text : null;
}

/** 解构模式里把 `mapId`/`sceneKey` 属性重命名（或嵌套解构）绑出来的局部名。 */
function collectMapBoundNames(pattern: ts.BindingName, out: Set<string>): void {
  if (ts.isIdentifier(pattern)) return;
  if (ts.isObjectBindingPattern(pattern)) {
    for (const element of pattern.elements) {
      const property = bindingPropertyName(element);
      if (property !== null && MAP_KEYS.has(property)) {
        collectBoundNames(element.name, out);
        continue;
      }
      if (ts.isObjectBindingPattern(element.name) || ts.isArrayBindingPattern(element.name)) {
        collectMapBoundNames(element.name, out);
      }
    }
    return;
  }
  for (const element of pattern.elements) {
    if (ts.isOmittedExpression(element)) continue;
    if (ts.isObjectBindingPattern(element.name) || ts.isArrayBindingPattern(element.name)) {
      collectMapBoundNames(element.name, out);
    }
  }
}

function collectIdentifiersFromExpression(expr: ts.Expression, out: Set<string>): void {
  const node = unwrap(expr);
  if (ts.isIdentifier(node)) {
    out.add(node.text);
    return;
  }
  if (ts.isArrayLiteralExpression(node)) {
    for (const element of node.elements) {
      if (ts.isExpression(element)) collectIdentifiersFromExpression(element, out);
    }
    return;
  }
  if (ts.isObjectLiteralExpression(node)) {
    for (const property of node.properties) {
      if (ts.isPropertyAssignment(property)) collectIdentifiersFromExpression(property.initializer, out);
      else if (ts.isShorthandPropertyAssignment(property)) out.add(property.name.text);
    }
  }
}

function addNames(names: Iterable<string>, tainted: Set<string>): boolean {
  let changed = false;
  for (const name of names) {
    if (!tainted.has(name)) {
      tainted.add(name);
      changed = true;
    }
  }
  return changed;
}

function addDeclarationTaint(
  name: ts.BindingName,
  initializer: ts.Expression | undefined,
  tainted: Set<string>,
): boolean {
  const names = new Set<string>();
  collectMapBoundNames(name, names);
  if (initializer && containsTaint(initializer, tainted)) collectBoundNames(name, names);
  return addNames(names, tainted);
}

function addAssignmentTaint(
  left: ts.Expression,
  right: ts.Expression,
  tainted: Set<string>,
): boolean {
  const names = new Set<string>();
  const leftNode = unwrap(left);
  if (ts.isIdentifier(leftNode)) {
    if (containsTaint(right, tainted)) names.add(leftNode.text);
  } else if (ts.isObjectLiteralExpression(leftNode)) {
    const rightTainted = containsTaint(right, tainted);
    for (const property of leftNode.properties) {
      if (ts.isPropertyAssignment(property)) {
        const propName =
          ts.isIdentifier(property.name) || ts.isStringLiteral(property.name)
            ? property.name.text
            : null;
        if (rightTainted || (propName !== null && MAP_KEYS.has(propName))) {
          collectIdentifiersFromExpression(property.initializer, names);
        }
      } else if (ts.isShorthandPropertyAssignment(property) && rightTainted) {
        names.add(property.name.text);
      }
    }
  }
  return addNames(names, tainted);
}

function collectTaintOnce(sourceFile: ts.SourceFile, tainted: Set<string>): boolean {
  let changed = false;
  const visit = (node: ts.Node): void => {
    if (
      ts.isTypeNode(node) ||
      ts.isInterfaceDeclaration(node) ||
      ts.isTypeAliasDeclaration(node) ||
      ts.isImportDeclaration(node) ||
      ts.isImportEqualsDeclaration(node) ||
      ts.isExportDeclaration(node)
    ) {
      return;
    }
    if (ts.isVariableDeclaration(node)) {
      if (addDeclarationTaint(node.name, node.initializer, tainted)) changed = true;
    } else if (ts.isParameter(node)) {
      const names = new Set<string>();
      collectMapBoundNames(node.name, names);
      if (node.initializer && containsTaint(node.initializer, tainted)) {
        collectBoundNames(node.name, names);
      }
      if (addNames(names, tainted)) changed = true;
    } else if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken
    ) {
      if (addAssignmentTaint(node.left, node.right, tainted)) changed = true;
    } else if (ts.isForOfStatement(node) || ts.isForInStatement(node)) {
      const initializer = node.initializer;
      if (ts.isVariableDeclarationList(initializer)) {
        for (const declaration of initializer.declarations) {
          if (addDeclarationTaint(declaration.name, node.expression, tainted)) changed = true;
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return changed;
}

/**
 * 扫描一段 TypeScript 源码，返回其中按 mapId/sceneKey 分支的位置。
 * 空数组 = 未发现违规。
 */
export function findMapBranchViolations(
  source: string,
  fileName = 'fixture.ts',
): MapBranchViolation[] {
  const sourceFile = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );

  // mapId / sceneKey 本身视为污点源；别名经多轮（最多 16 轮）传播到不动点。
  const tainted = new Set<string>(MAP_KEYS);
  for (let round = 0; round < 16; round += 1) {
    if (!collectTaintOnce(sourceFile, tainted)) break;
  }

  const violations: MapBranchViolation[] = [];
  const report = (node: ts.Node, kind: MapBranchKind): void => {
    const start = node.getStart(sourceFile);
    const position = sourceFile.getLineAndCharacterOfPosition(start);
    const detail = node.getText(sourceFile).replace(/\s+/g, ' ').trim().slice(0, 140);
    violations.push({
      line: position.line + 1,
      column: position.character + 1,
      kind,
      detail,
    });
  };

  const isTainted = (expr: ts.Expression): boolean => containsTaint(expr, tainted);

  const visit = (node: ts.Node): void => {
    if (
      ts.isTypeNode(node) ||
      ts.isInterfaceDeclaration(node) ||
      ts.isTypeAliasDeclaration(node) ||
      ts.isImportDeclaration(node) ||
      ts.isImportEqualsDeclaration(node) ||
      ts.isExportDeclaration(node)
    ) {
      return;
    }

    if (ts.isBinaryExpression(node)) {
      const operator = node.operatorToken.kind;
      if (EQUALITY_OPERATORS.has(operator)) {
        if (isTainted(node.left) || isTainted(node.right)) {
          report(node, 'mapId/sceneKey 相等比较');
        }
      } else if (ORDERING_OPERATORS.has(operator)) {
        if (isTainted(node.left) || isTainted(node.right)) {
          report(node, 'mapId/sceneKey 大小比较');
        }
      }
    }

    if (ts.isSwitchStatement(node) && isTainted(node.expression)) {
      report(node, 'switch(mapId/sceneKey)');
    }

    if (ts.isIfStatement(node) || ts.isWhileStatement(node) || ts.isDoStatement(node)) {
      if (isTainted(node.expression)) report(node.expression, 'mapId/sceneKey 真值分支');
    }
    if (ts.isConditionalExpression(node) && isTainted(node.condition)) {
      report(node.condition, 'mapId/sceneKey 真值分支');
    }
    if (ts.isForStatement(node) && node.condition && isTainted(node.condition)) {
      report(node.condition, 'mapId/sceneKey 真值分支');
    }

    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const taintedArg = node.arguments.some(
        (argument) => ts.isExpression(argument) && isTainted(argument),
      );
      if (ts.isPropertyAccessExpression(callee)) {
        const method = callee.name.text;
        const receiver = callee.expression;
        const receiverTainted = isTainted(receiver);
        if (receiverTainted && STRING_BRANCH_METHODS.has(method)) {
          report(node, 'mapId/sceneKey 字符串方法分支');
        } else if (taintedArg && CONTAINER_BRANCH_METHODS.has(method)) {
          report(node, 'mapId/sceneKey 字符串/集合方法分支');
        } else if (
          ts.isIdentifier(receiver) &&
          receiver.text === 'Object' &&
          method === 'is' &&
          taintedArg
        ) {
          report(node, 'mapId/sceneKey 相等比较');
        } else if (
          ts.isIdentifier(receiver) &&
          receiver.text === 'Boolean' &&
          taintedArg
        ) {
          report(node, 'mapId/sceneKey 真值分支');
        }
      } else if (ts.isIdentifier(callee) && callee.text === 'Boolean' && taintedArg) {
        report(node, 'mapId/sceneKey 真值分支');
      }
    }

    if (ts.isElementAccessExpression(node) && isTainted(node.argumentExpression)) {
      report(node, 'mapId/sceneKey 索引分派');
    }

    ts.forEachChild(node, visit);
  };
  visit(sourceFile);

  return violations;
}
