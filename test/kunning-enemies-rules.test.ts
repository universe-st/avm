import { describe, expect, it } from 'vitest';
import {
  KUNNING_ATTACK_KEY,
  KUNNING_DISGUISE_LABEL,
  KUNNING_DISGUISE_MS,
  KUNNING_EXPOSURE_GRACE_MS,
  KUNNING_RESPAWN_NOTICE,
  kunningAttackHidden,
  kunningBackstabGivesDisguise,
  kunningCanAct,
  kunningDisguiseActive,
  kunningDisguiseKind,
  kunningDisguiseRemainingMs,
  kunningPatrolCleared,
  kunningPatrolIgnoresPlayer,
  kunningPatrolKind,
  kunningPatrolLabel,
  kunningRespawnPoint,
  kunningRevealFromState,
  markKunningPatrolCleared,
  noKunningDisguise,
  startKunningDisguise,
  tickKunningDisguise,
  tickKunningPatrolRespawns,
} from '../src/map/core/kunning-enemy-rules';
import { newKunningState, KUNNING_RESPAWN_MS } from '../src/app/kunning-state';
import { KUNNING_PATROLS, kunningRoom } from '../src/map/rooms/ch01-kunning';
import { tileCenter } from '../src/map/core/room';
import { stealthCountdownCritical, formatStealthCountdown } from '../src/map/core/stealth';

describe('坤宁宫敌人纯规则（10 秒太监伪装 / 蒋妃让路 / 30 秒重刷）', () => {
  it('基础常量：伪装 10 秒、宽限 2.5 秒、名牌「太监」、攻击键 K、重刷 30 秒', () => {
    expect(KUNNING_DISGUISE_MS).toBe(10_000);
    expect(KUNNING_EXPOSURE_GRACE_MS).toBe(2_500);
    expect(KUNNING_DISGUISE_LABEL).toBe('太监');
    expect(KUNNING_ATTACK_KEY).toBe('K');
    expect(KUNNING_RESPAWN_MS).toBe(30_000);
    expect(KUNNING_RESPAWN_NOTICE.length).toBeGreaterThan(0);
  });

  it('10 秒伪装计时：开启 → 递减 → 临界 → 到点自动结束', () => {
    let state = startKunningDisguise('south.0', 'eunuch');
    expect(kunningDisguiseActive(state)).toBe(true);
    expect(kunningDisguiseKind(state)).toBe('eunuch');
    expect(kunningDisguiseRemainingMs(state)).toBe(10_000);
    state = tickKunningDisguise(state, 4_000);
    expect(kunningDisguiseActive(state)).toBe(true);
    expect(kunningDisguiseRemainingMs(state)).toBe(6_000);
    state = tickKunningDisguise(state, 3_200);
    expect(kunningDisguiseRemainingMs(state)).toBe(2_800);
    expect(stealthCountdownCritical(kunningDisguiseRemainingMs(state))).toBe(true);
    expect(formatStealthCountdown(kunningDisguiseRemainingMs(state))).toBe('03');
    state = tickKunningDisguise(state, 9_999);
    expect(kunningDisguiseActive(state)).toBe(false);
    expect(kunningDisguiseRemainingMs(state)).toBe(0);
    expect(kunningDisguiseKind(state)).toBeNull();
  });

  it('没有伪装时保持 idle；计时器下限为 0', () => {
    const idle = noKunningDisguise();
    expect(kunningDisguiseActive(idle)).toBe(false);
    expect(tickKunningDisguise(idle, 500).remainingMs).toBe(0);
  });

  it('攻击槽映射：蒋妃形态隐藏；伪装期名牌唯一真值「太监」', () => {
    expect(kunningAttackHidden({ jiangfeiForm: true })).toBe(true);
    expect(kunningAttackHidden({ jiangfeiForm: false })).toBe(false);
    expect(KUNNING_DISGUISE_LABEL).toBe('太监');
  });

  it('蒋妃形态 / 伪装期的行动门控：不发起攻击、巡逻不认破', () => {
    expect(kunningPatrolIgnoresPlayer({ jiangfeiForm: true, disguised: false, busy: false, paused: false })).toBe(true);
    expect(kunningPatrolIgnoresPlayer({ jiangfeiForm: false, disguised: true, busy: false, paused: false })).toBe(true);
    expect(kunningPatrolIgnoresPlayer({ jiangfeiForm: false, disguised: false, busy: false, paused: false })).toBe(false);
    expect(kunningCanAct({ jiangfeiForm: true, disguised: false, busy: false, paused: false })).toBe(false);
    expect(kunningCanAct({ jiangfeiForm: false, disguised: false, busy: true, paused: false })).toBe(false);
    expect(kunningCanAct({ jiangfeiForm: false, disguised: false, busy: false, paused: true })).toBe(false);
    expect(kunningCanAct({ jiangfeiForm: false, disguised: false, busy: false, paused: false })).toBe(true);
  });

  it('背刺口径：太监·幻影给伪装；金吾卫进战斗；金吾卫伪装不给伪装', () => {
    expect(kunningBackstabGivesDisguise('eunuch')).toBe(true);
    expect(kunningBackstabGivesDisguise('guard')).toBe(false);
    expect(kunningPatrolKind(KUNNING_PATROLS.find((p) => p.kind === 'phantom') ?? KUNNING_PATROLS[0]!)).toBe('eunuch');
    expect(kunningPatrolKind(KUNNING_PATROLS.find((p) => p.kind === 'guard') ?? KUNNING_PATROLS[0]!)).toBe('guard');
    expect(kunningPatrolLabel(KUNNING_PATROLS[0]!)).toBe('太监·幻影');
    expect(kunningPatrolLabel({ ...KUNNING_PATROLS[0]!, label: undefined })).toBe('太监·幻影');
    expect(kunningPatrolLabel({ ...KUNNING_PATROLS[0]!, kind: 'guard', label: undefined })).toBe('金吾卫');
  });

  it('巡逻清除 → 30 秒重刷：cleared/respawnMs 就地写入，倒数到点重刷回原位', () => {
    const state = newKunningState();
    const target = KUNNING_PATROLS[0]!;
    expect(kunningPatrolCleared(state.cleared, target.id)).toBe(false);
    markKunningPatrolCleared(state, target.id);
    expect(state.cleared).toContain(target.id);
    expect(state.respawnMs[target.id]).toBe(30_000);
    expect(kunningPatrolCleared(state.cleared, target.id)).toBe(true);

    let respawned: string[] = [];
    for (let i = 0; i < 29; i += 1) {
      respawned = tickKunningPatrolRespawns(state, 1_000);
      expect(respawned).toEqual([]);
    }
    expect(state.respawnMs[target.id]).toBe(1_000);
    respawned = tickKunningPatrolRespawns(state, 1_000);
    expect(respawned).toEqual([target.id]);
    expect(state.cleared).not.toContain(target.id);
    expect(state.respawnMs[target.id]).toBeUndefined();
  });

  it('重刷位置按 PatrolDef.path[0] 重建（巡逻起点），不是玩家遇敌点', () => {
    const room = kunningRoom({ innerOpen: false, yangxinOpen: false });
    for (const def of KUNNING_PATROLS.slice(0, 4)) {
      const expected = tileCenter(room, def.path[0]![0], def.path[0]![1]);
      expect(kunningRespawnPoint(room, def)).toEqual(expected);
    }
  });

  it('12 名巡逻：7 太监·幻影 + 5 金吾卫，id 唯一且 label 正确', () => {
    expect(KUNNING_PATROLS.length).toBe(12);
    expect(new Set(KUNNING_PATROLS.map((p) => p.id)).size).toBe(12);
    expect(KUNNING_PATROLS.filter((p) => p.kind === 'phantom').length).toBe(7);
    expect(KUNNING_PATROLS.filter((p) => p.kind === 'guard').length).toBe(5);
    expect(KUNNING_PATROLS.every((p) => p.label === '太监·幻影' || p.label === '金吾卫')).toBe(true);
  });

  it('雾态三态：visible → full；已探索 → silhouette；未知 → hidden', () => {
    expect(kunningRevealFromState({ inVisibleTile: true, lineOfSight: true, distanceTiles: 1 })).toBe('full');
    expect(kunningRevealFromState({ inVisibleTile: false, lineOfSight: false, distanceTiles: 9 })).toBe('hidden');
    expect(kunningRevealFromState({ inVisibleTile: false, lineOfSight: true, distanceTiles: 2 })).toBe('silhouette');
  });
});
