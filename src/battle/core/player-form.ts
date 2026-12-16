import { PLAYER_SKILL_JIELITUSI, PLAYER_SKILL_POFU } from '../data/skills';

/**
 * 周全的**战斗形态**：手里有没有「解」。
 *
 * 金殿第一场（`battle.ch01.first`）的玩家技能表是空的——他还没在御膳房拿到「解」，
 * 所以待机 / 格挡 / 出招都必须是**空手**；御膳房遭遇战（`battle.ch01.kitchen`）开始
 * `buildPartyFromRun()` 产出的队伍里已经有 `player.jielitusi`，这时才换匕首素材。
 *
 * 判定只看**玩家单位自己的技能表**——不看场景名、不看关卡 id、不看有没有「解」字样的标记：
 * 场景只消费这里的结果去挑素材（见 `BATTLE_PLAYER_FORMS` / `BATTLE_PLAYER_STRIKES`）。
 * 这样「金殿不能出现匕首」是数据保证的，不靠场景里的 if 记着。
 */

/** 拥有它 = 已经拿到「解」。真值在 `data/skills.ts`，这里只引用。 */
export const DAGGER_SKILL_ID = PLAYER_SKILL_JIELITUSI;
/**
 * 心图解禁的「破釜突刺」：同样要求手里有匕首。
 *
 * 它总是与解离突刺一起出现（同一份技能表），列进来只是为了让「只有心图技能」的
 * 数据也别把玩家渲染成空手。
 */
const POFU_SKILL = PLAYER_SKILL_POFU;

export type PlayerBattleForm = 'bare' | 'dagger';

/** 出招轨道：决定播哪一条帧动画（素材映射在 `src/assets/keys.ts`）。 */
export type PlayerStrikeTrack = 'bare-thrust' | 'dagger-jab' | 'dagger-dissolve';

export interface PlayerFormSource {
  readonly skills?: readonly string[] | undefined;
}

/** 玩家单位是否已经拥有「解」（解离突刺）。空单位/旧数据一律当作没有。 */
export function playerHasDagger(unit: PlayerFormSource | null | undefined): boolean {
  return (
    unit?.skills?.includes(DAGGER_SKILL_ID) === true || unit?.skills?.includes(POFU_SKILL) === true
  );
}

/** 有「解」→ `dagger`（匕首素材），没有 → `bare`（空手素材）。 */
export function playerBattleForm(unit: PlayerFormSource | null | undefined): PlayerBattleForm {
  return playerHasDagger(unit) ? 'dagger' : 'bare';
}

/**
 * 这一刀用哪条动画。
 *
 * - 空手：只有一条（原先那条拳/突刺条），任何招式都退回它；
 * - 匕首：`player.jielitusi` / `player.pofu`（心图解禁）走专属的冲刺条（更长、更帅），
 *   其余（`player.basic` / 未知招式）走短促的匕首刺击条 —— 两者**不共用**。
 *
 * 未知 skillId（数据漏项 / 道具攻击）按基础攻击处理，绝不因为查不到就播解离突刺。
 */
export function playerStrikeTrack(
  form: PlayerBattleForm,
  skillId: string | null | undefined,
): PlayerStrikeTrack {
  if (form === 'bare') return 'bare-thrust';
  return skillId === DAGGER_SKILL_ID || skillId === POFU_SKILL ? 'dagger-dissolve' : 'dagger-jab';
}