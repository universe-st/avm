/**
 * 地图数据包校验（Phase 0）。
 *
 * `validateExploreMapDef(def)` 返回结构化结果，**永不抛异常**：
 * - 必需字段（id/sceneKey/title/checkpoint/saveModule/assets/bgm/tags/room/garden/enemies/features/story/guide）；
 * - id / sceneKey / checkpoint / saveModule / bgm 的合法性；
 * - features 必须已注册（FEATURE_CATALOG）且配置必须通过 feature.parseConfig；
 * - guide.stages 的 questId 不重复、条件表达式语法合法；
 * - trigger 引用的 script 存在、动作合法；
 * - garden / enemies / state schema / ui 的基本形状。
 *
 * 纯逻辑，Node 单测可直接调用，不依赖 Phaser。
 */

import { BGM_TRACKS } from '../audio/bgm-tracks';
import { CHECKPOINTS } from '../app/progress';
import { SAVE_MODULES } from '../app/save/schema';
import { SCENE_KEYS } from '../app/scene-keys';
import { validateRoom } from '../map/core/room';
import type { RoomDef } from '../map/types';
import { dataMapScriptExecutionIssue } from './data-map-model';
import { getFeature } from './registry';
import type { ExploreMapDef } from './types';

export interface MapValidationResult {
  readonly ok: boolean;
  readonly errors: string[];
}

export interface ValidateExploreMapOptions {
  /**
   * 按 DataMapScene 的实际执行能力严格校验 story 与宝箱绑定：
   * - 剧本拍只允许 cue* → line*，禁止 waitMs；
   * - 同一触发器至多一个 play-script；
   * - chests feature 若声明 chestIds，必须同时提供一一对应的 chests 实体定义。
   *
   * 缺省：数据驱动模板地图（sceneKey = exploreTemplate）自动开启；其余地图保持 schema 级校验
   * （三张正式地图当前由专用场景运行，story 表尚未迁到 DataMapScene）。
   */
  readonly dataMapRuntime?: boolean;
}

const ID_PATTERN = /^[a-z][a-z0-9-]*$/;
const FIELD_PATH_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)*$/;
const SCENE_KEY_SET = new Set<string>(Object.values(SCENE_KEYS));
const CHECKPOINT_SET = new Set<string>(CHECKPOINTS);
const SAVE_MODULE_SET = new Set<string>(SAVE_MODULES);
const BGM_SET = new Set<string>(Object.keys(BGM_TRACKS));
const CONDITION_COMPARE_KEYS = new Set(['eq', 'ne', 'in', 'truthy']);
const STATE_FIELD_TYPES = new Set([
  'boolean',
  'number',
  'string',
  'string[]',
  'number[]',
  'point',
  'record',
  'flags',
]);
const UI_SLOT_KINDS = new Set(['button', 'panel', 'modal', 'hud', 'overlay']);
const UI_MODAL_KINDS = new Set(['confirm', 'card', 'image', 'notice']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isScalar(value: unknown): boolean {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    isFiniteNumber(value)
  );
}

function isTilePair(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    isFiniteNumber(value[0]) &&
    isFiniteNumber(value[1])
  );
}

function isTileRect(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.length === 4 &&
    value.every((n) => isFiniteNumber(n)) &&
    (value[0] as number) <= (value[2] as number) &&
    (value[1] as number) <= (value[3] as number)
  );
}

// ---------------------------------------------------------------------------
// 条件表达式
// ---------------------------------------------------------------------------

/** 校验声明式条件表达式；错误带路径前缀追加进 errors。 */
export function validateConditionExpr(raw: unknown, path: string, errors: string[]): void {
  if (!isRecord(raw)) {
    errors.push(`${path}: 条件表达式必须是对象`);
    return;
  }
  const keys = Object.keys(raw);
  const hasAll = 'all' in raw;
  const hasAny = 'any' in raw;
  const hasNot = 'not' in raw;
  const hasField = 'field' in raw;
  const hasComputed = 'computed' in raw;
  const shapes = [hasAll, hasAny, hasNot, hasField, hasComputed].filter(Boolean).length;
  if (shapes !== 1) {
    errors.push(`${path}: 条件必须且只能包含 all/any/not/field/computed 之一`);
    return;
  }

  if (hasAll || hasAny) {
    const key = hasAll ? 'all' : 'any';
    const value = raw[key];
    const extras = keys.filter((k) => k !== key);
    if (extras.length > 0) errors.push(`${path}: ${key} 条件不允许附加字段 ${extras.join(',')}`);
    if (!Array.isArray(value) || value.length === 0) {
      errors.push(`${path}.${key}: 必须是非空条件数组`);
      return;
    }
    value.forEach((item, index) => validateConditionExpr(item, `${path}.${key}[${index}]`, errors));
    return;
  }

  if (hasNot) {
    const extras = keys.filter((k) => k !== 'not');
    if (extras.length > 0) errors.push(`${path}: not 条件不允许附加字段 ${extras.join(',')}`);
    validateConditionExpr(raw.not, `${path}.not`, errors);
    return;
  }

  const subjectKey = hasField ? 'field' : 'computed';
  const subject = raw[subjectKey];
  if (!isNonEmptyString(subject)) {
    errors.push(`${path}.${subjectKey}: 必须是非空字符串`);
    return;
  }
  if (!FIELD_PATH_PATTERN.test(subject)) {
    errors.push(`${path}.${subjectKey}: 非法字段路径 "${subject}"`);
  }

  const operatorKeys = keys.filter((k) => k !== subjectKey);
  if (operatorKeys.length === 0) {
    errors.push(`${path}: ${subjectKey} "${subject}" 缺少比较运算符（eq/ne/in/truthy）`);
    return;
  }
  for (const key of operatorKeys) {
    if (!CONDITION_COMPARE_KEYS.has(key)) {
      errors.push(`${path}: 不支持的比较运算符 "${key}"（仅支持 eq/ne/in/truthy）`);
      continue;
    }
    const value = raw[key];
    if (key === 'in') {
      if (!Array.isArray(value) || value.length === 0) {
        errors.push(`${path}.in: 必须是非空数组`);
      } else {
        value.forEach((item, index) => {
          if (!isScalar(item)) {
            errors.push(`${path}.in[${index}]: 必须是标量（string/number/boolean/null）`);
          }
        });
      }
    } else if (key === 'truthy') {
      if (typeof value !== 'boolean') errors.push(`${path}.truthy: 必须是布尔值`);
    } else if (!isScalar(value)) {
      errors.push(`${path}.${key}: 必须是标量（string/number/boolean/null）`);
    }
  }
}

// ---------------------------------------------------------------------------
// 阶段表
// ---------------------------------------------------------------------------

function validateStageTask(raw: unknown, path: string, errors: string[]): void {
  if (!isRecord(raw)) {
    errors.push(`${path}: 任务条目必须是对象`);
    return;
  }
  if (!isNonEmptyString(raw.label)) errors.push(`${path}.label: 必须是非空字符串`);
  if (raw.id !== undefined && !isNonEmptyString(raw.id)) {
    errors.push(`${path}.id: 必须是非空字符串`);
  }
  if (raw.when !== undefined) validateConditionExpr(raw.when, `${path}.when`, errors);
}

function validateStage(
  raw: unknown,
  path: string,
  errors: string[],
  questIds: Map<string, string>,
  stageIds: Set<string>,
  points: Record<string, unknown> | undefined,
): void {
  if (!isRecord(raw)) {
    errors.push(`${path}: 阶段必须是对象`);
    return;
  }
  const id = raw.id;
  if (!isNonEmptyString(id)) {
    errors.push(`${path}.id: 必须是非空字符串`);
  } else {
    if (!ID_PATTERN.test(id)) {
      errors.push(`${path}.id: 非法 id "${id}"（小写字母开头，仅小写字母/数字/-）`);
    }
    if (stageIds.has(id)) errors.push(`${path}.id: 阶段 id 重复 "${id}"`);
    stageIds.add(id);
  }

  if (!('when' in raw)) errors.push(`${path}.when: 缺少条件表达式`);
  else validateConditionExpr(raw.when, `${path}.when`, errors);

  for (const key of ['objective', 'questId', 'questTitle', 'targetLabel'] as const) {
    if (!isNonEmptyString(raw[key])) errors.push(`${path}.${key}: 必须是非空字符串`);
  }
  if (raw.title !== undefined && !isNonEmptyString(raw.title)) {
    errors.push(`${path}.title: 必须是非空字符串`);
  }

  if (isNonEmptyString(raw.questId)) {
    const questId = raw.questId;
    const first = questIds.get(questId);
    if (first !== undefined) {
      errors.push(`${path}.questId: questId 重复 "${questId}"（首次出现在 ${first}）`);
    } else {
      questIds.set(questId, path);
    }
  }

  const target = raw.target;
  if (!isRecord(target)) {
    errors.push(`${path}.target: 必须是 { point } 或 { actor }`);
  } else {
    const hasPoint = isNonEmptyString(target.point);
    const hasActor = isNonEmptyString(target.actor);
    if (hasPoint === hasActor) {
      errors.push(`${path}.target: 必须且只能包含 point 或 actor 之一`);
    } else if (hasPoint) {
      const point = target.point as string;
      if (points !== undefined && !(point in points)) {
        errors.push(`${path}.target.point: 引用的命名点位 "${point}" 未在 points 中声明`);
      }
    }
  }

  if (raw.tasks !== undefined) {
    if (!Array.isArray(raw.tasks)) {
      errors.push(`${path}.tasks: 必须是数组`);
    } else {
      raw.tasks.forEach((task, index) => validateStageTask(task, `${path}.tasks[${index}]`, errors));
    }
  }
}

// ---------------------------------------------------------------------------
// 剧本 / 拍 / 触发器
// ---------------------------------------------------------------------------

function validateBeat(raw: unknown, path: string, errors: string[], beatIds: Set<string>): void {
  if (!isRecord(raw)) {
    errors.push(`${path}: beat 必须是对象`);
    return;
  }
  if (!isNonEmptyString(raw.id)) {
    errors.push(`${path}.id: 必须是非空字符串`);
  } else {
    if (beatIds.has(raw.id)) errors.push(`${path}.id: beat id 重复 "${raw.id}"`);
    beatIds.add(raw.id);
  }
  const hasLine = 'line' in raw;
  const hasCue = 'cue' in raw;
  const hasWait = 'waitMs' in raw;
  const kinds = [hasLine, hasCue, hasWait].filter(Boolean).length;
  if (kinds !== 1) {
    errors.push(`${path}: beat 必须且只能包含 line / cue / waitMs 之一`);
    return;
  }
  if (hasLine) {
    const line = raw.line;
    if (!isRecord(line)) {
      errors.push(`${path}.line: 必须是 DialogueLine 对象`);
    } else if (typeof line.text !== 'string') {
      errors.push(`${path}.line.text: 必须是字符串`);
    }
  } else if (hasCue) {
    if (!isNonEmptyString(raw.cue)) errors.push(`${path}.cue: 必须是非空字符串`);
    if (raw.params !== undefined && !isRecord(raw.params)) {
      errors.push(`${path}.params: 必须是对象`);
    }
  } else {
    const waitMs = raw.waitMs;
    if (!isFiniteNumber(waitMs) || waitMs < 0) {
      errors.push(`${path}.waitMs: 必须是非负有限数字`);
    }
  }
}

function validateScripts(
  raw: unknown,
  path: string,
  errors: string[],
  strictDataMap: boolean,
): Set<string> {
  const scriptIds = new Set<string>();
  if (!isRecord(raw)) {
    errors.push(`${path}: 必须是 script id → ScriptDef 的对象`);
    return scriptIds;
  }
  for (const [key, value] of Object.entries(raw)) {
    const scriptPath = `${path}.${key}`;
    if (!ID_PATTERN.test(key)) errors.push(`${scriptPath}: 非法剧本 id "${key}"`);
    scriptIds.add(key);
    if (!isRecord(value)) {
      errors.push(`${scriptPath}: 剧本必须是对象`);
      continue;
    }
    if (value.id !== key) {
      errors.push(`${scriptPath}.id: 必须与 scripts 的 key "${key}" 一致`);
    }
    if (!Array.isArray(value.beats)) {
      errors.push(`${scriptPath}.beats: 必须是数组`);
    } else if (value.beats.length === 0) {
      errors.push(`${scriptPath}.beats: 至少需要一拍`);
    } else {
      const beatIds = new Set<string>();
      value.beats.forEach((beat, index) =>
        validateBeat(beat, `${scriptPath}.beats[${index}]`, errors, beatIds),
      );
      if (strictDataMap) {
        const issue = dataMapScriptExecutionIssue(value.beats);
        if (issue) {
          errors.push(`${scriptPath}.beats[${issue.index}]: ${issue.message}`);
        }
      }
    }
    if (value.once !== undefined && typeof value.once !== 'boolean') {
      errors.push(`${scriptPath}.once: 必须是布尔值`);
    }
    if (value.skippable !== undefined && typeof value.skippable !== 'boolean') {
      errors.push(`${scriptPath}.skippable: 必须是布尔值`);
    }
  }
  return scriptIds;
}

function validateTriggerAction(
  raw: unknown,
  path: string,
  errors: string[],
  scriptIds: ReadonlySet<string>,
  battleIds: ReadonlySet<string>,
): void {
  if (!isRecord(raw)) {
    errors.push(`${path}: 动作必须是对象`);
    return;
  }
  const type = raw.type;
  if (!isNonEmptyString(type)) {
    errors.push(`${path}.type: 必须是非空字符串`);
    return;
  }
  switch (type) {
    case 'play-script':
      if (raw.waitForEnd !== undefined && typeof raw.waitForEnd !== 'boolean') {
        errors.push(`${path}.waitForEnd: 必须是布尔值`);
      }
      if (!isNonEmptyString(raw.script)) {
        errors.push(`${path}.script: 必须是非空字符串`);
      } else if (!scriptIds.has(raw.script)) {
        errors.push(`${path}.script: 引用的剧本 "${raw.script}" 不存在`);
      }
      break;
    case 'set-state':
      if (!isNonEmptyString(raw.key)) errors.push(`${path}.key: 必须是非空字符串`);
      if (!('value' in raw)) errors.push(`${path}.value: 缺少 value`);
      break;
    case 'battle':
      if (!isNonEmptyString(raw.battleId)) {
        errors.push(`${path}.battleId: 必须是非空字符串`);
      } else if (battleIds.size > 0 && !battleIds.has(raw.battleId)) {
        errors.push(`${path}.battleId: 引用的战斗 "${raw.battleId}" 未在 battles 中声明`);
      }
      if (raw.returnPoint !== undefined && !isNonEmptyString(raw.returnPoint)) {
        errors.push(`${path}.returnPoint: 必须是非空字符串`);
      }
      break;
    case 'teleport':
      if (!isNonEmptyString(raw.point)) errors.push(`${path}.point: 必须是非空字符串`);
      break;
    case 'notify':
      if (!isNonEmptyString(raw.text)) errors.push(`${path}.text: 必须是非空字符串`);
      break;
    case 'ending-card':
      if (!isNonEmptyString(raw.id)) errors.push(`${path}.id: 必须是非空字符串`);
      break;
    default:
      errors.push(`${path}.type: 不支持的动作类型 "${type}"`);
  }
}

function validateTriggers(
  raw: unknown,
  path: string,
  errors: string[],
  scriptIds: ReadonlySet<string>,
  battleIds: ReadonlySet<string>,
  strictDataMap: boolean,
): void {
  if (!Array.isArray(raw)) {
    errors.push(`${path}: 必须是数组`);
    return;
  }
  const triggerIds = new Set<string>();
  raw.forEach((trigger, index) => {
    const triggerPath = `${path}[${index}]`;
    if (!isRecord(trigger)) {
      errors.push(`${triggerPath}: 触发器必须是对象`);
      return;
    }
    if (!isNonEmptyString(trigger.id)) {
      errors.push(`${triggerPath}.id: 必须是非空字符串`);
    } else {
      if (triggerIds.has(trigger.id)) {
        errors.push(`${triggerPath}.id: 触发器 id 重复 "${trigger.id}"`);
      }
      triggerIds.add(trigger.id);
    }
    if (!('when' in trigger)) errors.push(`${triggerPath}.when: 缺少条件表达式`);
    else validateConditionExpr(trigger.when, `${triggerPath}.when`, errors);

    if (!('do' in trigger)) {
      errors.push(`${triggerPath}.do: 缺少动作`);
    } else if (Array.isArray(trigger.do)) {
      if (trigger.do.length === 0) errors.push(`${triggerPath}.do: 动作数组不能为空`);
      trigger.do.forEach((action, actionIndex) =>
        validateTriggerAction(
          action,
          `${triggerPath}.do[${actionIndex}]`,
          errors,
          scriptIds,
          battleIds,
        ),
      );
    } else {
      validateTriggerAction(trigger.do, `${triggerPath}.do`, errors, scriptIds, battleIds);
    }

    if (strictDataMap) {
      const actions = Array.isArray(trigger.do) ? trigger.do : [trigger.do];
      const playScripts = actions.filter(
        (action) => isRecord(action) && action.type === 'play-script',
      );
      if (playScripts.length > 1) {
        errors.push(
          `${triggerPath}.do: 同一触发器至多允许一个 play-script 动作（DataMapScene 一次只能启动一段对话）`,
        );
      }
    }

    if (trigger.once !== undefined && typeof trigger.once !== 'boolean') {
      errors.push(`${triggerPath}.once: 必须是布尔值`);
    }
    if (trigger.priority !== undefined && !isFiniteNumber(trigger.priority)) {
      errors.push(`${triggerPath}.priority: 必须是有限数字`);
    }
    if (
      trigger.cooldownMs !== undefined &&
      (!isFiniteNumber(trigger.cooldownMs) || trigger.cooldownMs < 0)
    ) {
      errors.push(`${triggerPath}.cooldownMs: 必须是非负有限数字`);
    }
  });
}

// ---------------------------------------------------------------------------
// 宫苑 / 敌人 / 状态 schema / UI
// ---------------------------------------------------------------------------

function validateGarden(raw: unknown, path: string, errors: string[]): void {
  if (!isRecord(raw)) {
    errors.push(`${path}: 必须是 GardenDef 对象`);
    return;
  }
  for (const key of ['tiles', 'overhead', 'props'] as const) {
    if (!Array.isArray(raw[key])) errors.push(`${path}.${key}: 必须是数组`);
  }
  for (const key of ['water', 'koi', 'canopies', 'lotus', 'lanterns'] as const) {
    if (raw[key] !== undefined && !Array.isArray(raw[key])) {
      errors.push(`${path}.${key}: 必须是数组`);
    }
  }

  if (Array.isArray(raw.tiles)) {
    raw.tiles.forEach((tile, index) => {
      const p = `${path}.tiles[${index}]`;
      if (!isRecord(tile)) {
        errors.push(`${p}: 必须是对象`);
        return;
      }
      if (!isNonEmptyString(tile.key)) errors.push(`${p}.key: 必须是非空字符串`);
      for (const key of ['cols', 'rows', 'tileSize'] as const) {
        const value = tile[key];
        if (!isFiniteNumber(value) || value <= 0) errors.push(`${p}.${key}: 必须是正数`);
      }
      if (tile.origin !== undefined) {
        if (!isRecord(tile.origin) || !isFiniteNumber(tile.origin.x) || !isFiniteNumber(tile.origin.y)) {
          errors.push(`${p}.origin: 必须是 { x, y } 数字坐标`);
        }
      }
    });
  }

  if (Array.isArray(raw.overhead)) {
    raw.overhead.forEach((seg, index) => {
      const p = `${path}.overhead[${index}]`;
      if (!isRecord(seg)) {
        errors.push(`${p}: 必须是对象`);
        return;
      }
      for (const key of ['col', 'row'] as const) {
        if (!isFiniteNumber(seg[key]) || (seg[key] as number) < 0) {
          errors.push(`${p}.${key}: 必须是非负数字`);
        }
      }
      for (const key of ['cols', 'rows'] as const) {
        if (!isFiniteNumber(seg[key]) || (seg[key] as number) <= 0) {
          errors.push(`${p}.${key}: 必须是正数`);
        }
      }
      if (seg.texture !== undefined && !isNonEmptyString(seg.texture)) {
        errors.push(`${p}.texture: 必须是非空字符串`);
      }
    });
  }

  if (Array.isArray(raw.props)) {
    const propIds = new Set<string>();
    raw.props.forEach((prop, index) => {
      const p = `${path}.props[${index}]`;
      if (!isRecord(prop)) {
        errors.push(`${p}: 必须是对象`);
        return;
      }
      if (!isNonEmptyString(prop.id)) {
        errors.push(`${p}.id: 必须是非空字符串`);
      } else {
        if (propIds.has(prop.id)) errors.push(`${p}.id: 立物 id 重复 "${prop.id}"`);
        propIds.add(prop.id);
      }
      if (!isNonEmptyString(prop.kind)) errors.push(`${p}.kind: 必须是非空字符串`);
      if (!isNonEmptyString(prop.asset)) errors.push(`${p}.asset: 必须是非空字符串`);
      if (!isTilePair(prop.at)) errors.push(`${p}.at: 必须是 [列, 行] 数字对`);
      if (prop.scale !== undefined && (!isFiniteNumber(prop.scale) || prop.scale <= 0)) {
        errors.push(`${p}.scale: 必须是正数`);
      }
    });
  }

  if (Array.isArray(raw.water)) {
    raw.water.forEach((water, index) => {
      const p = `${path}.water[${index}]`;
      if (!isRecord(water)) {
        errors.push(`${p}: 必须是对象`);
        return;
      }
      if (!isTileRect(water.rect)) errors.push(`${p}.rect: 必须是 [c0,r0,c1,r1] 合法格矩形`);
      if (water.texture !== undefined && !isNonEmptyString(water.texture)) {
        errors.push(`${p}.texture: 必须是非空字符串`);
      }
      if (
        water.surfaceAlpha !== undefined &&
        (!isFiniteNumber(water.surfaceAlpha) || water.surfaceAlpha < 0 || water.surfaceAlpha > 1)
      ) {
        errors.push(`${p}.surfaceAlpha: 必须是 0..1 之间的数字`);
      }
    });
  }

  if (Array.isArray(raw.koi)) {
    raw.koi.forEach((koi, index) => {
      const p = `${path}.koi[${index}]`;
      if (!isRecord(koi)) {
        errors.push(`${p}: 必须是对象`);
        return;
      }
      if (!isNonEmptyString(koi.asset)) errors.push(`${p}.asset: 必须是非空字符串`);
      if (koi.rect !== undefined && !isTileRect(koi.rect)) {
        errors.push(`${p}.rect: 必须是 [c0,r0,c1,r1] 合法格矩形`);
      }
      if (koi.frames !== undefined && (!isFiniteNumber(koi.frames) || koi.frames <= 0)) {
        errors.push(`${p}.frames: 必须是正数`);
      }
      if (koi.frameMs !== undefined && (!isFiniteNumber(koi.frameMs) || koi.frameMs <= 0)) {
        errors.push(`${p}.frameMs: 必须是正数`);
      }
      if (koi.count !== undefined && (!isFiniteNumber(koi.count) || koi.count < 0)) {
        errors.push(`${p}.count: 必须是非负数字`);
      }
      if (koi.seed !== undefined && !isFiniteNumber(koi.seed)) {
        errors.push(`${p}.seed: 必须是有限数字`);
      }
    });
  }

  if (Array.isArray(raw.canopies)) {
    raw.canopies.forEach((canopy, index) => {
      const p = `${path}.canopies[${index}]`;
      if (!isRecord(canopy)) {
        errors.push(`${p}: 必须是对象`);
        return;
      }
      if (!Array.isArray(canopy.tiles) || canopy.tiles.length === 0) {
        errors.push(`${p}.tiles: 必须是非空格坐标数组`);
      } else {
        canopy.tiles.forEach((tile, tileIndex) => {
          if (!isTilePair(tile)) errors.push(`${p}.tiles[${tileIndex}]: 必须是 [列, 行] 数字对`);
        });
      }
      if (
        canopy.fadeAlpha !== undefined &&
        (!isFiniteNumber(canopy.fadeAlpha) || canopy.fadeAlpha < 0 || canopy.fadeAlpha > 1)
      ) {
        errors.push(`${p}.fadeAlpha: 必须是 0..1 之间的数字`);
      }
    });
  }

  if (Array.isArray(raw.lotus)) {
    raw.lotus.forEach((lotus, index) => {
      const p = `${path}.lotus[${index}]`;
      if (!isRecord(lotus)) {
        errors.push(`${p}: 必须是对象`);
        return;
      }
      if (!isTileRect(lotus.rect)) errors.push(`${p}.rect: 必须是 [c0,r0,c1,r1] 合法格矩形`);
      if (!isNonEmptyString(lotus.asset)) errors.push(`${p}.asset: 必须是非空字符串`);
    });
  }

  if (Array.isArray(raw.lanterns)) {
    raw.lanterns.forEach((lantern, index) => {
      const p = `${path}.lanterns[${index}]`;
      if (!isRecord(lantern)) {
        errors.push(`${p}: 必须是对象`);
        return;
      }
      if (!isTilePair(lantern.at)) errors.push(`${p}.at: 必须是 [列, 行] 数字对`);
    });
  }
}

function validateEnemies(raw: unknown, path: string, errors: string[]): void {
  if (!isRecord(raw)) {
    errors.push(`${path}: 必须是 EnemyFieldDef 对象`);
    return;
  }
  if (!Array.isArray(raw.patrols)) {
    errors.push(`${path}.patrols: 必须是数组`);
  } else {
    const unitIds = new Set<string>();
    raw.patrols.forEach((unit, index) => {
      const p = `${path}.patrols[${index}]`;
      if (!isRecord(unit)) {
        errors.push(`${p}: 必须是对象`);
        return;
      }
      if (!isNonEmptyString(unit.id)) {
        errors.push(`${p}.id: 必须是非空字符串`);
      } else {
        if (unitIds.has(unit.id)) errors.push(`${p}.id: 敌人 id 重复 "${unit.id}"`);
        unitIds.add(unit.id);
      }
      if (!isNonEmptyString(unit.kind)) errors.push(`${p}.kind: 必须是非空字符串`);
      if (unit.path === undefined && unit.at === undefined) {
        errors.push(`${p}: 必须至少提供 path 或 at`);
      }
      if (unit.path !== undefined) {
        if (!Array.isArray(unit.path) || unit.path.length === 0) {
          errors.push(`${p}.path: 必须是非空格坐标数组`);
        } else {
          unit.path.forEach((tile, tileIndex) => {
            if (!isTilePair(tile)) errors.push(`${p}.path[${tileIndex}]: 必须是 [列, 行] 数字对`);
          });
        }
      }
      if (unit.at !== undefined && !isTilePair(unit.at)) {
        errors.push(`${p}.at: 必须是 [列, 行] 数字对`);
      }
      if (
        unit.vision !== undefined &&
        (!isRecord(unit.vision) ||
          !isFiniteNumber(unit.vision.fovDeg) ||
          !isFiniteNumber(unit.vision.rangeTiles))
      ) {
        errors.push(`${p}.vision: 必须是 { fovDeg, rangeTiles } 数字对象`);
      }
      for (const key of ['speed', 'chaseSpeed', 'pauseMs', 'scanDeg', 'respawnMs'] as const) {
        if (unit[key] !== undefined && (!isFiniteNumber(unit[key]) || (unit[key] as number) < 0)) {
          errors.push(`${p}.${key}: 必须是非负数字`);
        }
      }
      if (unit.abilities !== undefined) {
        if (!Array.isArray(unit.abilities)) {
          errors.push(`${p}.abilities: 必须是数组`);
        } else {
          unit.abilities.forEach((ability, abilityIndex) => {
            if (!isRecord(ability) || !isNonEmptyString(ability.kind)) {
              errors.push(`${p}.abilities[${abilityIndex}]: 必须包含非空 kind`);
            }
          });
        }
      }
    });
  }

  if (raw.respawn !== undefined) {
    if (!isRecord(raw.respawn)) {
      errors.push(`${path}.respawn: 必须是对象`);
    } else {
      for (const key of ['defaultMs', 'flowerMs', 'clockMs'] as const) {
        const value = raw.respawn[key];
        if (value !== undefined && (!isFiniteNumber(value) || value < 0)) {
          errors.push(`${path}.respawn.${key}: 必须是非负数字`);
        }
      }
    }
  }

  if (raw.battleGroups !== undefined) {
    if (!Array.isArray(raw.battleGroups)) {
      errors.push(`${path}.battleGroups: 必须是数组`);
    } else {
      const groupIds = new Set<string>();
      raw.battleGroups.forEach((group, index) => {
        const p = `${path}.battleGroups[${index}]`;
        if (!isRecord(group)) {
          errors.push(`${p}: 必须是对象`);
          return;
        }
        if (!isNonEmptyString(group.id)) {
          errors.push(`${p}.id: 必须是非空字符串`);
        } else {
          if (groupIds.has(group.id)) errors.push(`${p}.id: 分组 id 重复 "${group.id}"`);
          groupIds.add(group.id);
        }
        if (!isNonEmptyString(group.battleId)) errors.push(`${p}.battleId: 必须是非空字符串`);
        if (
          !Array.isArray(group.unitIds) ||
          group.unitIds.length === 0 ||
          !group.unitIds.every((id) => isNonEmptyString(id))
        ) {
          errors.push(`${p}.unitIds: 必须是非空字符串数组`);
        }
      });
    }
  }
}

function validateStateSchema(raw: unknown, path: string, errors: string[]): void {
  if (!isRecord(raw)) {
    errors.push(`${path}: 必须是 StateSchema 对象`);
    return;
  }
  if (!isRecord(raw.fields)) {
    errors.push(`${path}.fields: 必须是字段名 → StateFieldSchema 的对象`);
  } else {
    for (const [name, field] of Object.entries(raw.fields)) {
      const p = `${path}.fields.${name}`;
      if (!isRecord(field)) {
        errors.push(`${p}: 必须是对象`);
        continue;
      }
      if (!isNonEmptyString(field.type) || !STATE_FIELD_TYPES.has(field.type)) {
        errors.push(`${p}.type: 不支持的状态字段类型 "${String(field.type)}"`);
      }
      for (const key of ['min', 'max'] as const) {
        if (field[key] !== undefined && !isFiniteNumber(field[key])) {
          errors.push(`${p}.${key}: 必须是有限数字`);
        }
      }
      if (
        field.maxLength !== undefined &&
        (!isFiniteNumber(field.maxLength) || field.maxLength < 0)
      ) {
        errors.push(`${p}.maxLength: 必须是非负数字`);
      }
      if (field.pattern !== undefined) {
        if (typeof field.pattern !== 'string') {
          errors.push(`${p}.pattern: 必须是字符串`);
        } else {
          try {
            new RegExp(field.pattern);
          } catch {
            errors.push(`${p}.pattern: 非法正则 "${field.pattern}"`);
          }
        }
      }
    }
  }
  for (const key of ['maxExplored', 'maxCleared', 'maxChests'] as const) {
    if (raw[key] !== undefined && (!isFiniteNumber(raw[key]) || (raw[key] as number) < 0)) {
      errors.push(`${path}.${key}: 必须是非负数字`);
    }
  }
  for (const key of ['chestIdPattern', 'exploredKeyPattern'] as const) {
    if (raw[key] !== undefined) {
      if (typeof raw[key] !== 'string') {
        errors.push(`${path}.${key}: 必须是字符串`);
      } else {
        try {
          new RegExp(raw[key] as string);
        } catch {
          errors.push(`${path}.${key}: 非法正则 "${raw[key] as string}"`);
        }
      }
    }
  }
}

function validateMapUi(raw: unknown, path: string, errors: string[]): void {
  if (!isRecord(raw)) {
    errors.push(`${path}: 必须是 MapUiDef 对象`);
    return;
  }
  for (const key of ['location', 'chapter'] as const) {
    if (raw[key] !== undefined && !isNonEmptyString(raw[key])) {
      errors.push(`${path}.${key}: 必须是非空字符串`);
    }
  }
  if (raw.slots !== undefined) {
    if (!Array.isArray(raw.slots)) {
      errors.push(`${path}.slots: 必须是数组`);
    } else {
      const slotIds = new Set<string>();
      raw.slots.forEach((slot, index) => {
        const p = `${path}.slots[${index}]`;
        if (!isRecord(slot)) {
          errors.push(`${p}: 必须是对象`);
          return;
        }
        if (!isNonEmptyString(slot.id)) {
          errors.push(`${p}.id: 必须是非空字符串`);
        } else {
          if (slotIds.has(slot.id)) errors.push(`${p}.id: 槽位 id 重复 "${slot.id}"`);
          slotIds.add(slot.id);
        }
        if (!isNonEmptyString(slot.kind) || !UI_SLOT_KINDS.has(slot.kind)) {
          errors.push(`${p}.kind: 不支持的槽位类型 "${String(slot.kind)}"`);
        }
        if (slot.order !== undefined && !isFiniteNumber(slot.order)) {
          errors.push(`${p}.order: 必须是有限数字`);
        }
        if (slot.visible !== undefined) validateConditionExpr(slot.visible, `${p}.visible`, errors);
      });
    }
  }
  if (raw.extraActions !== undefined) {
    if (!Array.isArray(raw.extraActions)) {
      errors.push(`${path}.extraActions: 必须是数组`);
    } else {
      const actionIds = new Set<string>();
      raw.extraActions.forEach((action, index) => {
        const p = `${path}.extraActions[${index}]`;
        if (!isRecord(action)) {
          errors.push(`${p}: 必须是对象`);
          return;
        }
        if (!isNonEmptyString(action.id)) {
          errors.push(`${p}.id: 必须是非空字符串`);
        } else {
          if (actionIds.has(action.id)) errors.push(`${p}.id: 动作 id 重复 "${action.id}"`);
          actionIds.add(action.id);
        }
        if (!isNonEmptyString(action.slot)) errors.push(`${p}.slot: 必须是非空字符串`);
        if (!isNonEmptyString(action.label)) errors.push(`${p}.label: 必须是非空字符串`);
        if (action.icon !== undefined && !isNonEmptyString(action.icon)) {
          errors.push(`${p}.icon: 必须是非空字符串`);
        }
        if (action.visibleWhen !== undefined) {
          validateConditionExpr(action.visibleWhen, `${p}.visibleWhen`, errors);
        }
        if (action.enabledWhen !== undefined) {
          validateConditionExpr(action.enabledWhen, `${p}.enabledWhen`, errors);
        }
      });
    }
  }
  if (raw.modals !== undefined) {
    if (!Array.isArray(raw.modals)) {
      errors.push(`${path}.modals: 必须是数组`);
    } else {
      const modalIds = new Set<string>();
      raw.modals.forEach((modal, index) => {
        const p = `${path}.modals[${index}]`;
        if (!isRecord(modal)) {
          errors.push(`${p}: 必须是对象`);
          return;
        }
        if (!isNonEmptyString(modal.id)) {
          errors.push(`${p}.id: 必须是非空字符串`);
        } else {
          if (modalIds.has(modal.id)) errors.push(`${p}.id: 弹窗 id 重复 "${modal.id}"`);
          modalIds.add(modal.id);
        }
        if (!isNonEmptyString(modal.kind) || !UI_MODAL_KINDS.has(modal.kind)) {
          errors.push(`${p}.kind: 不支持的弹窗类型 "${String(modal.kind)}"`);
        }
      });
    }
  }
}

// ---------------------------------------------------------------------------
// 顶层校验
// ---------------------------------------------------------------------------

function validateFeatures(
  raw: unknown,
  path: string,
  errors: string[],
  strictDataMap: boolean,
): void {
  if (!Array.isArray(raw)) {
    errors.push(`${path}: 必须是数组`);
    return;
  }
  const instanceIds = new Set<string>();
  raw.forEach((entry, index) => {
    const p = `${path}[${index}]`;
    if (!isRecord(entry)) {
      errors.push(`${p}: 必须是对象`);
      return;
    }
    if (entry.id !== undefined) {
      if (!isNonEmptyString(entry.id)) {
        errors.push(`${p}.id: 必须是非空字符串`);
      } else if (instanceIds.has(entry.id)) {
        errors.push(`${p}.id: feature 实例 id 重复 "${entry.id}"`);
      } else {
        instanceIds.add(entry.id);
      }
    }
    if (!isNonEmptyString(entry.feature)) {
      errors.push(`${p}.feature: 必须是非空字符串`);
      return;
    }
    if (!('config' in entry)) errors.push(`${p}.config: 缺少 config 字段`);
    const feature = getFeature(entry.feature);
    if (!feature) {
      errors.push(`${p}.feature: 未注册的 feature "${entry.feature}"`);
      return;
    }
    let parsed: unknown;
    try {
      parsed = feature.parseConfig(entry.config);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      errors.push(`${p}.config: feature "${entry.feature}" 配置非法：${message}`);
    }
    if (strictDataMap && entry.feature === 'chests' && isRecord(parsed)) {
      const chestIds = parsed.chestIds;
      const chests = parsed.chests;
      if (
        Array.isArray(chestIds) &&
        (!Array.isArray(chests) || chests.length !== chestIds.length)
      ) {
        const entityCount = Array.isArray(chests) ? chests.length : 0;
        errors.push(
          `${p}.config: DataMap 宝箱声明了 ${chestIds.length} 个 chestIds，但只有 ${entityCount} 个 chests 实体定义（必须一一对应，不能只注册不落地）`,
        );
      }
    }
  });
}

function validateStory(
  raw: unknown,
  path: string,
  errors: string[],
  battleIds: ReadonlySet<string>,
  strictDataMap: boolean,
): void {
  if (!isRecord(raw)) {
    errors.push(`${path}: 必须是 MapStoryDef 对象`);
    return;
  }
  const scriptIds = validateScripts(raw.scripts, `${path}.scripts`, errors, strictDataMap);
  validateTriggers(
    raw.triggers,
    `${path}.triggers`,
    errors,
    scriptIds,
    battleIds,
    strictDataMap,
  );
}

function validateGuide(
  raw: unknown,
  path: string,
  errors: string[],
  points: Record<string, unknown> | undefined,
): void {
  if (!isRecord(raw)) {
    errors.push(`${path}: 必须是 GuideDef 对象`);
    return;
  }
  if (!Array.isArray(raw.stages)) {
    errors.push(`${path}.stages: 必须是数组`);
  } else {
    const questIds = new Map<string, string>();
    const stageIds = new Set<string>();
    raw.stages.forEach((stage, index) =>
      validateStage(stage, `${path}.stages[${index}]`, errors, questIds, stageIds, points),
    );
  }
  if (raw.fallbackObjective !== undefined && !isNonEmptyString(raw.fallbackObjective)) {
    errors.push(`${path}.fallbackObjective: 必须是非空字符串`);
  }
  if (raw.completed !== undefined) validateConditionExpr(raw.completed, `${path}.completed`, errors);
}

/**
 * 校验一张地图数据包。永远不抛异常，返回 `{ ok, errors }`。
 */
export function validateExploreMapDef(
  def: unknown,
  options: ValidateExploreMapOptions = {},
): MapValidationResult {
  const errors: string[] = [];
  try {
    if (!isRecord(def)) {
      return { ok: false, errors: ['地图定义必须是对象'] };
    }
    const strictDataMap =
      options.dataMapRuntime === true ||
      (options.dataMapRuntime === undefined && def.sceneKey === SCENE_KEYS.exploreTemplate);

    // 必需元数据
    if (!isNonEmptyString(def.id)) {
      errors.push('id: 必须是非空字符串');
    } else if (!ID_PATTERN.test(def.id)) {
      errors.push(`id: 非法 id "${def.id}"（小写字母开头，仅小写字母/数字/-）`);
    }

    if (!isNonEmptyString(def.sceneKey)) {
      errors.push('sceneKey: 必须是非空字符串');
    } else if (!SCENE_KEY_SET.has(def.sceneKey)) {
      errors.push(`sceneKey: 未知场景 key "${def.sceneKey}"`);
    }

    if (!isNonEmptyString(def.title)) errors.push('title: 必须是非空字符串');

    if (!isNonEmptyString(def.checkpoint)) {
      errors.push('checkpoint: 必须是非空字符串');
    } else if (!CHECKPOINT_SET.has(def.checkpoint)) {
      errors.push(`checkpoint: 未知检查点 "${def.checkpoint}"`);
    }

    if (!isNonEmptyString(def.saveModule)) {
      errors.push('saveModule: 必须是非空字符串');
    } else if (!SAVE_MODULE_SET.has(def.saveModule)) {
      errors.push(`saveModule: 未知存档模块 "${def.saveModule}"`);
    }

    if (!isNonEmptyString(def.bgm)) {
      errors.push('bgm: 必须是非空字符串');
    } else if (!BGM_SET.has(def.bgm)) {
      errors.push(`bgm: 未知 BGM "${def.bgm}"`);
    }

    if (!isRecord(def.assets)) {
      errors.push('assets: 必须是 { bundle, stageRequires } 对象');
    } else {
      if (!isNonEmptyString(def.assets.bundle)) errors.push('assets.bundle: 必须是非空字符串');
      if (
        !Array.isArray(def.assets.stageRequires) ||
        def.assets.stageRequires.length === 0 ||
        !def.assets.stageRequires.every((id) => isNonEmptyString(id))
      ) {
        errors.push('assets.stageRequires: 必须是非空字符串数组');
      }
      if (
        def.assets.battleBundles !== undefined &&
        (!Array.isArray(def.assets.battleBundles) ||
          !def.assets.battleBundles.every((id) => isNonEmptyString(id)))
      ) {
        errors.push('assets.battleBundles: 必须是非空字符串数组');
      }
    }

    if (!Array.isArray(def.tags) || !def.tags.every((tag) => isNonEmptyString(tag))) {
      errors.push('tags: 必须是非空字符串数组');
    }

    if (
      def.status !== undefined &&
      def.status !== 'metadata' &&
      def.status !== 'ready'
    ) {
      errors.push('status: 只能是 "metadata" 或 "ready"');
    }

    if (def.description !== undefined && typeof def.description !== 'string') {
      errors.push('description: 必须是字符串');
    }

    // 命名点位
    let points: Record<string, unknown> | undefined;
    if (def.points !== undefined) {
      if (!isRecord(def.points)) {
        errors.push('points: 必须是 点位名 → { x, y } 的对象');
      } else {
        points = def.points;
        for (const [name, point] of Object.entries(def.points)) {
          if (!isRecord(point) || !isFiniteNumber(point.x) || !isFiniteNumber(point.y)) {
            errors.push(`points.${name}: 必须是 { x, y } 数字坐标`);
          }
        }
      }
    }

    // 房间：复用既有 validateRoom（纯函数）
    if (!isRecord(def.room)) {
      errors.push('room: 必须是 RoomDef 对象');
    } else {
      try {
        const roomErrors = validateRoom(def.room as unknown as RoomDef);
        roomErrors.forEach((message) => errors.push(`room: ${message}`));
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        errors.push(`room: 房间结构非法（${message}）`);
      }
    }

    validateGarden(def.garden, 'garden', errors);
    validateEnemies(def.enemies, 'enemies', errors);
    validateFeatures(def.features, 'features', errors, strictDataMap);

    // 战斗表
    const battleIds = new Set<string>();
    if (def.battles !== undefined) {
      if (!Array.isArray(def.battles)) {
        errors.push('battles: 必须是数组');
      } else {
        const ids = new Set<string>();
        def.battles.forEach((battle, index) => {
          const p = `battles[${index}]`;
          if (!isRecord(battle)) {
            errors.push(`${p}: 必须是对象`);
            return;
          }
          if (!isNonEmptyString(battle.id)) {
            errors.push(`${p}.id: 必须是非空字符串`);
          } else {
            if (ids.has(battle.id)) errors.push(`${p}.id: 战斗 id 重复 "${battle.id}"`);
            ids.add(battle.id);
          }
          if (!isNonEmptyString(battle.battleId)) {
            errors.push(`${p}.battleId: 必须是非空字符串`);
          } else {
            battleIds.add(battle.battleId);
          }
          if (battle.when !== undefined) {
            validateConditionExpr(battle.when, `${p}.when`, errors);
          }
        });
      }
    }

    if (Array.isArray(def.features)) {
      const pointNames = new Set(Object.keys(isRecord(def.points) ? def.points : {}));
      const fields = isRecord(def.state) && isRecord(def.state.fields) ? def.state.fields : {};
      const actors = new Set(['player']);
      const routeIds = new Set(battleIds);
      if (Array.isArray(def.battles)) for (const route of def.battles) {
        if (isRecord(route) && isNonEmptyString(route.id)) routeIds.add(route.id);
      }
      const checkPoint = (id: unknown, path: string): void => {
        if (id !== undefined && (!isNonEmptyString(id) || !pointNames.has(id))) errors.push(`${path}: 未声明点位 "${String(id)}"`);
      };
      const checkActor = (id: unknown, path: string): void => {
        if (id !== undefined && (!isNonEmptyString(id) || !actors.has(id))) errors.push(`${path}: 未声明演员 "${String(id)}"`);
      };
      const cue = (value: unknown, path: string): void => {
        if (!isRecord(value)) return;
        checkPoint(value.teleport, `${path}.teleport`);
        if (isRecord(value.camera)) checkPoint(value.camera.point, `${path}.camera.point`);
        if (Array.isArray(value.move)) value.move.forEach((move, i) => {
          if (!isRecord(move)) return;
          checkPoint(move.point, `${path}.move[${i}].point`);
          checkActor(move.actor, `${path}.move[${i}].actor`);
        });
        for (const key of ['show', 'hide'] as const) if (Array.isArray(value[key])) {
          value[key].forEach((id, i) => checkActor(id, `${path}.${key}[${i}]`));
        }
        for (const key of ['gesture', 'tint'] as const) if (isRecord(value[key])) checkActor(value[key].actor, `${path}.${key}.actor`);
        checkActor(value.target, `${path}.target`);
      };
      const steps = (value: unknown, path: string): void => {
        if (!Array.isArray(value)) return;
        value.forEach((step, i) => {
          if (!isRecord(step)) return;
          const p = `${path}[${i}]`;
          cue(step.cue, `${p}.cue`);
          if (isRecord(step.cues)) Object.entries(step.cues).forEach(([key, value]) => cue(value, `${p}.cues.${key}`));
          if (isRecord(step.choice) && isRecord(step.choice.branches)) {
            Object.entries(step.choice.branches).forEach(([key, value]) => steps([value], `${p}.choice.branches.${key}`));
          }
        });
      };
      def.features.forEach((entry, index) => {
        if (!isRecord(entry) || entry.feature !== 'story-sequence' || !isRecord(entry.config)) return;
        const cfg = entry.config, prefix = `features[${index}].config`;
        if (Array.isArray(cfg.actors)) cfg.actors.forEach((actor) => { if (isRecord(actor) && isNonEmptyString(actor.id)) actors.add(actor.id); });
        if (Array.isArray(cfg.actors)) cfg.actors.forEach((actor, i) => {
          if (isRecord(actor)) checkPoint(actor.point, `${prefix}.actors[${i}].point`);
        });
        if (Array.isArray(cfg.sequences)) cfg.sequences.forEach((seq, i) => {
          if (!isRecord(seq)) return;
          const p = `${prefix}.sequences[${i}]`;
          if (isRecord(seq.start)) checkPoint(seq.start.point, `${p}.start.point`);
          if (seq.seen !== undefined && (!isNonEmptyString(seq.seen) || !Object.prototype.hasOwnProperty.call(fields, seq.seen))) {
            errors.push(`${p}.seen: 未声明状态字段 "${String(seq.seen)}"`);
          }
          if (isRecord(seq.finish)) {
            checkPoint(seq.finish.teleport, `${p}.finish.teleport`);
            if (seq.finish.battle !== undefined && !routeIds.has(String(seq.finish.battle))) errors.push(`${p}.finish.battle: 未声明战斗 "${String(seq.finish.battle)}"`);
          }
          steps(seq.steps, `${p}.steps`); steps(seq.revisit, `${p}.revisit`);
        });
      });
    }
    validateStory(def.story, 'story', errors, battleIds, strictDataMap);
    validateGuide(def.guide, 'guide', errors, points);

    if (def.state !== undefined) validateStateSchema(def.state, 'state', errors);
    if (def.ui !== undefined) validateMapUi(def.ui, 'ui', errors);

    if (def.entry !== undefined) {
      if (!isRecord(def.entry)) {
        errors.push('entry: 必须是对象');
      } else {
        for (const key of ['point', 'spot'] as const) {
          if (def.entry[key] !== undefined && !isNonEmptyString(def.entry[key])) {
            errors.push(`entry.${key}: 必须是非空字符串`);
          }
        }
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    errors.push(`校验器内部错误：${message}`);
  }

  return { ok: errors.length === 0, errors };
}

/** 断言式便捷检查（返回 boolean，不抛异常）。 */
export function isValidExploreMapDef(
  def: unknown,
  options: ValidateExploreMapOptions = {},
): def is ExploreMapDef {
  return validateExploreMapDef(def, options).ok;
}
