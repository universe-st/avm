import type { BgmId } from '../audio/bgm-tracks';
import { CH01_FIRST_BATTLE_ID } from './data/ch01-first';
import { CH01_YANGXIN_BATTLE_ID } from './data/yangxin-battle';
import {
  CH01_KUNNING_BATTLE_ID,
  CH01_KUNNING_BOSS_BATTLE_ID,
  CH01_KUNNING_GATE_BATTLE_ID,
} from './data/kunning-battle';

/** 判定战斗入口曲只需要这两个字段（`BattleSetup` 直接传进来即可）。 */
export interface BattleBgmSetup {
  readonly id: string;
  readonly chase?: boolean;
}

/**
 * 战斗场景「开场卡关闭 / 跳过开场」那一刻的**入口曲**（entry cue）。
 *
 * - 第一场「梦域 · 金殿」对矿工·清除单元 → `ch01Dream`《清除协议》：
 *   2026-12-28 用户原话「选A，并且用作第一场和矿工战斗的bgm。」——A 即重做的《清除协议》。
 * - 御膳房被追击进入战斗（`chase: true`）→ `ch01KitchenChase`《梁上君子 · 追击》。
 * - 坤宁宫蒋妃 Boss 战 → `ch01KunningBoss`《小皇帝的心事》战斗重制版（2026-12-31 邮件 uid=294）。
 * - 其余战斗 → `undefined`：沿用 `battle-ch01` 的场景绑定《刺王杀驾》。
 *
 * 返回的只是曲目 id；调用方用 `sceneTrack(id)` 包成入口 cue 传给 `enterScene`（从 0 起播），
 * **不写 `SCENE_BGM`、不 `bindScene`**——否则其它战斗（御膳房正面开打、慈宁宫、沙盒）也会被改掉。
 */
export function battleEntryBgmId(setup: BattleBgmSetup): BgmId | undefined {
  if (setup.id === CH01_YANGXIN_BATTLE_ID) return 'ch01EliteChu';
  if (setup.id === CH01_FIRST_BATTLE_ID) return 'ch01Dream';
  if (setup.id === CH01_KUNNING_BOSS_BATTLE_ID) return 'ch01KunningBoss';
  // 其余坤宁宫战斗（普通遭遇 / 突围）沿用场景绑定《刺王杀驾》，不被追击入口曲覆盖。
  if (
    setup.id === CH01_KUNNING_BATTLE_ID ||
    setup.id === CH01_KUNNING_GATE_BATTLE_ID ||
    setup.id.startsWith('battle.ch01.kunning')
  ) {
    return undefined;
  }
  if (setup.chase === true) return 'ch01KitchenChase';
  return undefined;
}
