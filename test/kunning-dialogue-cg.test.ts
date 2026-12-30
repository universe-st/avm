import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { KUNNING_ASSET_KEYS } from '../src/assets/keys';
import { KUNNING_SCRIPT, type KunningScriptId } from '../src/story/ch01-kunning';
import type { DialogueLine } from '../src/story/dialogue';
import { reducePortraitForLine } from '../src/story/portraits';
import {
  KUNNING_EDICT_REJECT_COOLDOWN_MS,
  planKunningSegment,
  shouldTriggerKunningEdictRejected,
} from '../src/world/kunning-script-cues';

const sceneSource = readFileSync(
  new URL('../src/scenes/ch01-kunning-scene.ts', import.meta.url),
  'utf8',
);

/**
 * 模拟场景行同步纯逻辑（与 `Ch01KunningScene.handleDialogueEvents` / `syncLineCg` / `finishDialogue` 同序）：
 * 1) 跑行前 cues（只记录日志，不碰 CG——相框卡已删除）；
 * 2) `syncLineCg`：有 `line.cg` 则 show，否则 hide；
 * 3) `portrait.alignForLine(line)`（归约 `reducePortraitForLine`）。
 */
function simulateLine(
  line: DialogueLine,
  state: { cgKey: string | null; portrait: { key: string; side: 'left' | 'right' } | null },
): void {
  state.cgKey = line.cg !== undefined ? line.cg : null;
  const step = reducePortraitForLine(line, state.portrait);
  if (step.action === 'hide') state.portrait = null;
  else if (step.action === 'show') state.portrait = { key: step.key, side: step.side };
}

function simulateFinishDialogue(state: { cgKey: string | null; portrait: unknown }): void {
  // finishDialogue：portrait.hide + cg.hide + clearCueArtifacts（自然播完与 skipDialogue 共用此收口）。
  state.portrait = null;
  state.cgKey = null;
}

describe('坤宁宫闪回全屏 CG：逐行同步与任意跳过点收敛', () => {
  const seg = KUNNING_SCRIPT.edictPile;
  const plan = planKunningSegment(seg);

  it('只有 edictPile 第 5/6 行带 flashbackA/B 全屏 CG，其余全部剧本行不带这两张 CG', () => {
    expect(seg.lines[4]?.cg).toBe(KUNNING_ASSET_KEYS.cg.flashbackA);
    expect(seg.lines[5]?.cg).toBe(KUNNING_ASSET_KEYS.cg.flashbackB);
    for (let i = 0; i < seg.lines.length; i += 1) {
      if (i !== 4 && i !== 5) expect(seg.lines[i]?.cg).toBeUndefined();
    }
    for (const id of Object.keys(KUNNING_SCRIPT) as KunningScriptId[]) {
      if (id === 'edictPile') continue;
      for (const line of KUNNING_SCRIPT[id].lines) {
        expect(line.cg).not.toBe(KUNNING_ASSET_KEYS.cg.flashbackA);
        expect(line.cg).not.toBe(KUNNING_ASSET_KEYS.cg.flashbackB);
      }
    }
  });

  it('cue 计划：flashback-warm 在第 5 行前、flashback-shatter 在第 7 行前且第 5 行前不出现 shatter', () => {
    expect(plan.cuesBeforeLine[4]).toContain('flashback-warm');
    expect(plan.cuesBeforeLine[4]).not.toContain('flashback-shatter');
    expect(plan.cuesBeforeLine[5]).not.toContain('flashback-shatter');
    expect(plan.cuesBeforeLine[6]).toContain('flashback-shatter');
    expect(plan.trailingCues).toEqual([]);
  });

  it('CG 行立绘归约全部 hide（不叠半身立绘），第 7 行恢复周全 awkward 立绘', () => {
    const l5 = seg.lines[4]!;
    const l6 = seg.lines[5]!;
    const l7 = seg.lines[6]!;
    expect(reducePortraitForLine(l5, { key: 'img.char.portrait.zhou' }).action).toBe('hide');
    expect(reducePortraitForLine(l6, { key: 'img.char.portrait.zhou' }).action).toBe('hide');
    const back = reducePortraitForLine(l7, null);
    expect(back.action).toBe('show');
    expect(l7.portraitEmotion).toBe('awkward');
  });

  it('自然播完路径：CG-A → CG-B → 第 7 行收 CG 回立绘 → 收尾对话关闭且 cgKey 恒 null', () => {
    const state = { cgKey: null as string | null, portrait: null as { key: string; side: 'left' | 'right' } | null };
    const seen: string[] = [];
    for (let i = 0; i < seg.lines.length; i += 1) {
      simulateLine(seg.lines[i]!, state);
      seen.push(state.cgKey ?? 'none');
      if (i < 4) expect(state.cgKey).toBeNull();
      if (i === 4) {
        expect(state.cgKey).toBe(KUNNING_ASSET_KEYS.cg.flashbackA);
        expect(state.portrait).toBeNull();
      }
      if (i === 5) {
        expect(state.cgKey).toBe(KUNNING_ASSET_KEYS.cg.flashbackB);
        expect(state.portrait).toBeNull();
      }
      if (i === 6) {
        expect(state.cgKey).toBeNull();
        expect(state.portrait).not.toBeNull();
      }
    }
    expect(seen[4]).toBe(KUNNING_ASSET_KEYS.cg.flashbackA);
    expect(seen[5]).toBe(KUNNING_ASSET_KEYS.cg.flashbackB);
    expect(seen[6]).toBe('none');
    simulateFinishDialogue(state);
    expect(state.cgKey).toBeNull();
    expect(state.portrait).toBeNull();
  });

  it('每一个 lineIndex 当跳过点（含第 5 行=idx4、第 6 行=idx5）经 finishDialogue 都收掉 CG，即使 onDone 续播 clueFound 也不会重开闪回', () => {
    for (let stopAt = 0; stopAt < seg.lines.length; stopAt += 1) {
      const state = { cgKey: null as string | null, portrait: null as { key: string; side: 'left' | 'right' } | null };
      for (let i = 0; i <= stopAt; i += 1) simulateLine(seg.lines[i]!, state);
      // skipDialogue → story.reset() → finishDialogue()
      simulateFinishDialogue(state);
      expect(state.cgKey, `在 lineIndex=${stopAt} 跳过应无残留 CG`).toBeNull();
      expect(state.portrait).toBeNull();
      // 模拟 readWastePile 的 onDone 链式续播 clueFound：clueFound 首行无 cg，首行显示后 cgKey 仍 null。
      const nextFirst = KUNNING_SCRIPT.clueFound.lines[0]!;
      simulateLine(nextFirst, state);
      expect(state.cgKey, `在 lineIndex=${stopAt} 跳过续播 clueFound 后不得弹回闪回 CG`).toBeNull();
    }
  });

  it('场景源码护栏：CgOverlay 生命周期、行同步、warp/切场景/收尾/关档全收口', () => {
    expect(sceneSource).toContain('this.cg = new CgOverlay(this, this.reduced)');
    expect(sceneSource).toContain('this.cg?.destroy();');
    expect(sceneSource).toContain('private syncLineCg(line: DialogueLine): void');
    const alignIdx = sceneSource.indexOf('this.portrait?.alignForLine(event.line);');
    const syncIdx = sceneSource.indexOf('this.syncLineCg(event.line);');
    expect(syncIdx).toBeGreaterThan(0);
    expect(Math.abs(alignIdx - syncIdx)).toBeLessThan(220);
    // finishDialogue 中必须同时 hide portrait 和 cg
    const finishStart = sceneSource.indexOf('private finishDialogue(): void {');
    const finishEnd = sceneSource.indexOf('private skipDialogue(): void {', finishStart);
    const finishBody = sceneSource.slice(finishStart, finishEnd);
    expect(finishBody).toContain('this.cg?.hide()');
    expect(finishBody).toContain('this.clearCueArtifacts()');
    // skipDialogue 必须收口到 finishDialogue
    const skipStart = sceneSource.indexOf('private skipDialogue(): void {');
    expect(sceneSource.slice(skipStart, skipStart + 260)).toContain('this.finishDialogue()');
    expect(sceneSource).not.toContain('flashbackOverlay');
    expect(sceneSource).not.toContain('spawnFlashbackOverlay');
    expect(sceneSource).toContain('cgKey: this.cg?.currentKey ?? null');
    // 跟随相机地图必须把 CgOverlay 的图和分级层钉到 scrollFactor(0)，否则 CG 落在镜头外
    expect(sceneSource).toContain('private pinCgToScreen(): void');
    expect(sceneSource).toContain('this.pinCgToScreen()');
    expect(sceneSource).toContain('(depth === LAYERS.cg || depth === LAYERS.cg + 1)');
  });
});

describe('带无玺废谕去养心殿被拒：纯逻辑 latch 不连弹、不占 gateInterrogated', () => {
  const base = {
    edictClue: true,
    jiangfeiForm: false,
    bossDefeated: false,
    disguised: false,
    inRange: true,
    busy: false,
    nowMs: 0,
    lastRejectedAtMs: -1,
  };

  it('条件齐备首次为真；贴门不动在 15000ms 冷却内不连弹、到 15000ms 才可再播', () => {
    expect(KUNNING_EDICT_REJECT_COOLDOWN_MS).toBe(15_000);
    expect(shouldTriggerKunningEdictRejected(base)).toBe(true);
    const playedAt = 1000;
    const lastRejectedAtMs = playedAt;
    expect(shouldTriggerKunningEdictRejected({ ...base, nowMs: playedAt + 1, lastRejectedAtMs })).toBe(false);
    expect(shouldTriggerKunningEdictRejected({ ...base, nowMs: playedAt + 14_999, lastRejectedAtMs })).toBe(false);
    expect(shouldTriggerKunningEdictRejected({ ...base, nowMs: playedAt + 15_000, lastRejectedAtMs })).toBe(true);

    // 模拟玩家贴门站 60 秒（每 100ms 检查一次，触发后更新 lastRejectedAtMs）
    let last = -1;
    const fired: number[] = [];
    for (let t = 0; t <= 60_000; t += 100) {
      if (shouldTriggerKunningEdictRejected({ ...base, nowMs: t, lastRejectedAtMs: last })) {
        fired.push(t);
        last = t;
      }
    }
    expect(fired.length).toBeLessThanOrEqual(5);
    for (let i = 1; i < fired.length; i += 1) {
      expect(fired[i]! - fired[i - 1]!).toBeGreaterThanOrEqual(15_000);
    }
  });

  it('伪装中（照旧走盘问）、菜单/对话占用中、超距、蒋妃形态或已击败蒋妃均不触发', () => {
    expect(shouldTriggerKunningEdictRejected({ ...base, disguised: true })).toBe(false);
    expect(shouldTriggerKunningEdictRejected({ ...base, busy: true })).toBe(false);
    expect(shouldTriggerKunningEdictRejected({ ...base, inRange: false })).toBe(false);
    expect(shouldTriggerKunningEdictRejected({ ...base, jiangfeiForm: true })).toBe(false);
    expect(shouldTriggerKunningEdictRejected({ ...base, bossDefeated: true })).toBe(false);
    expect(shouldTriggerKunningEdictRejected({ ...base, edictClue: false })).toBe(false);
  });

  it('场景接线：latch 在 init 复位、播时不写 gateInterrogated、不改 state 字段写档；段内说话人已登记', () => {
    expect(sceneSource).toContain('this.lastEdictRejectedAt = -1');
    const fnStart = sceneSource.indexOf('private tryEdictRejected(');
    const fnEnd = sceneSource.indexOf('private completeGatePass(', fnStart);
    expect(fnStart).toBeGreaterThan(0);
    expect(fnEnd).toBeGreaterThan(fnStart);
    const fnBody = sceneSource.slice(fnStart, fnEnd);
    expect(fnBody).not.toContain('gateInterrogated = true');
    expect(fnBody).not.toContain('commitStateNow');
    expect(fnBody).toContain('this.startScript(\'gateEdictRejected\')');
    expect(sceneSource).toContain("this.startScript('gateInterrogate'");
    expect(sceneSource).toContain('state.gateInterrogated = true');
  });
});
