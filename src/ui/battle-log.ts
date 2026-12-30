import { backstabFactor } from '../battle/core/damage';
import type { BattleLogEntry } from '../battle/types';

/** 底栏摘要的一行预算（设计字号 22px，22 字 ≈ 484px，在 720 宽面板的摘要列内）。 */
export const SUMMARY_MAX = 22;
const SUMMARY_HEAD = 10;
const SUMMARY_TAIL = 11;

/**
 * 把一条战斗记录压成底栏一行摘要。
 *
 * 旧版一律「前 10 字 + … + 后 11 字」，遇到带结果括注的命中记录会把括号拦腰截断：
 * 「解离突刺从背后扎进去…·背袭 ×1.5）。」——丢失伤害数字，还留下孤立的右括号。
 * 现在优先保留句尾的「（结果）」并把动作名缩成前缀（`解离突刺从…（-23 · 背袭 ×1.5）。`）；
 * 句中括注（名单里的括注）先整体去掉再判断是否放得下；都放不下才回到留头尾，
 * 且尾巴尽量从分隔符之后起、清掉孤立的收尾标点。完整原文始终在「记录」里可查。
 */
export function summarizeBattleText(text: string): string {
  if (text.length <= SUMMARY_MAX) return text;
  const detail = /（[^（）]*）[。！？]?$/.exec(text);
  if (detail) {
    const suffix = detail[0];
    const room = SUMMARY_MAX - suffix.length - 1;
    if (room >= 2) return `${text.slice(0, room)}…${suffix}`;
  }
  const stripped = text.replace(/（[^（）]*）/g, '');
  if (stripped.length <= SUMMARY_MAX) return stripped;
  const head = stripped.slice(0, SUMMARY_HEAD);
  let tailStart = stripped.length - SUMMARY_TAIL;
  const rest = stripped.slice(tailStart);
  const separator = rest.search(/[、，；：]/);
  if (separator >= 0 && tailStart + separator + 1 <= stripped.length - 6) {
    tailStart += separator + 1;
  }
  const tail = stripped.slice(tailStart).replace(/^[）)、，。；：·\s]+/, '');
  return `${head}…${tail}`;
}

const REDIRECT_LOG_RE = /^帝心所钟：(.+?)替(.+?)挡下了攻击。?$/;

/**
 * 把「帝心所钟：X 替蒋妃挡下了攻击。」与同一次行动的伤害句合成底栏一行摘要。
 * 始终保留「帝心所钟」「代承」与实际承伤者名、扣血数字，总长不超 `SUMMARY_MAX`。
 */
export function summarizeDixinRedirect(
  redirectText: string,
  actionText: string,
): string | null {
  const match = REDIRECT_LOG_RE.exec(redirectText);
  if (!match) return null;
  const bearer = match[1]!;
  const dodge = actionText.includes('闪到') || actionText.includes('闪避');
  const damage = /（-(\d+)/.exec(actionText)?.[1];
  if (dodge || damage === undefined) {
    const full = `帝心所钟·${bearer}代承·闪避`;
    if (full.length <= SUMMARY_MAX) return full;
    const room = Math.max(2, SUMMARY_MAX - '帝心所钟··代承·闪避'.length);
    return `帝心所钟·${bearer.slice(0, room)}…代承·闪避`.slice(0, SUMMARY_MAX);
  }
  const crit = actionText.includes('暴击') ? '·暴击' : actionText.includes('背袭') ? '·背袭' : '';
  const candidates = [
    `帝心所钟·${bearer}代承（-${damage}${crit}）`,
    `帝心所钟·${bearer}代承（-${damage}）`,
    `帝心所钟·代承（-${damage}）`,
  ];
  for (const candidate of candidates) {
    if (candidate.length <= SUMMARY_MAX) return candidate;
  }
  // 名字极长时优先保住「代承（-X）」结果尾，截断名字中段。
  const head = `帝心所钟·`;
  const tail = `…代承（-${damage}）`;
  const room = Math.max(1, SUMMARY_MAX - head.length - tail.length);
  return `${head}${bearer.slice(0, room)}${tail}`;
}

/** 回合横幅和受击转身仍可回查，不顶掉上一条行动；帝心所钟代承并入同次行动摘要。 */
export function battleSummary(log: readonly BattleLogEntry[]): string {
  for (let i = log.length - 1; i >= 0; --i) {
    if (log[i]!.detail) continue;
    const primary = log[i]!;
    // 同一次行动的代承说明（标记 detail 供记录弹窗折叠）与命中结果共享 seq；
    // 从该行动的记录组里找出代承句与实际命中句，让底栏也能直接看懂「谁替谁挡了、掉了多少血」。
    const group: BattleLogEntry[] = [];
    for (let j = i; j >= 0 && log[j]!.seq === primary.seq; --j) group.unshift(log[j]!);
    let redirect: BattleLogEntry | null = null;
    let hitEntry: BattleLogEntry | null = null;
    for (const entry of group) {
      if (REDIRECT_LOG_RE.test(entry.text)) redirect = entry;
      else if (hitEntry === null && /（-\d+/.test(entry.text)) hitEntry = entry;
    }
    if (redirect) {
      const synthesized = summarizeDixinRedirect(redirect.text, hitEntry?.text ?? primary.text);
      if (synthesized !== null) return synthesized;
    }
    return summarizeBattleText(primary.text);
  }
  return '';
}

/** 按追加位置编号。同一行动可以产生多条记录，seq 不能当唯一键。 */
export const LOG_PAGE_SIZE = 8;
export function battleLogPage(log: readonly BattleLogEntry[], requested: number) {
  const count = Math.max(1, Math.ceil(log.length / LOG_PAGE_SIZE));
  const page = Math.max(1, Math.min(count, requested));
  const start = (page - 1) * LOG_PAGE_SIZE;
  const lines = log.slice(start, start + LOG_PAGE_SIZE).map((entry, i) =>
    `${start + i + 1}　${entry.text}`);
  return { page, count, lines };
}

export function strikeBadge(crit?: boolean, backstab?: boolean, multiplier?: number): string {
  if (backstab) return crit ? '背袭 · 暴击' : `背袭 ×${backstabFactor(multiplier)}`;
  return crit ? '暴击' : '';
}
