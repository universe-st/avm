import { TriggerEngine } from '../../triggers';
import type { ExploreFeature, FeatureContext, FeatureRuntime, MapAction, TriggerRuleDef } from '../../types';
import type { SequenceChoice, SequenceCue, SequenceSpeech, SequenceStep, SequenceVideo, StorySequence, StorySequenceConfig } from '../../../story/sequence';

/** 注入表现端。注册表可在 Node 加载；时钟、弹窗、演员和视频只在游戏中创建。 */
export interface SequencePresentation {
  cue(cue: SequenceCue): void;
  wait(ms: number, done: () => void): void;
  choose(choice: SequenceChoice, done: (id: string) => void): void;
  video(video: SequenceVideo, done: () => void): void;
  finish(keepShot: boolean): void;
  destroy(): void;
  debug(): unknown;
}

const text = (value: unknown): value is string => typeof value === 'string' && !!value.trim();
const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
function assert(ok: unknown, field: string): asserts ok {
  if (!ok) throw new Error(`story-sequence: ${field} 配置无效`);
}

function parseConfig(raw: unknown): StorySequenceConfig {
  const cfg = raw as StorySequenceConfig;
  assert(Array.isArray(cfg?.sequences) && cfg.sequences.length, 'sequences');
  assert(cfg.actors === undefined || Array.isArray(cfg.actors), 'actors');
  const actors = new Set(['player']);
  for (const a of cfg.actors ?? []) {
    assert(text(a?.id) && !actors.has(a.id) && text(a.point) && text(a.still?.down)
      && positive(a.scale) && positive(a.foot) && a.foot <= 1 && (!a.walk || positive(a.frames)), 'actor');
    actors.add(a.id);
  }
  function validateCue(c: SequenceCue): void {
    assert(c && typeof c === 'object', 'cue');
    for (const name of [...(c.show ?? []), ...(c.hide ?? []), c.target, c.tint?.actor, c.gesture?.actor]) {
      assert(name === undefined || actors.has(name), `actor ${name}`);
    }
    for (const m of c.move ?? []) assert(actors.has(m.actor) && text(m.point) && text(m.face), 'move');
    if (c.camera) assert(text(c.camera.point), 'camera');
  }
  function speech(s: SequenceSpeech): void {
    assert(Array.isArray(s?.lines) && s.lines.length && s.lines.every(l => text(l?.text)), 'lines');
    for (const [i, c] of Object.entries(s.cues ?? {})) {
      assert(s.lines[Number(i)] !== undefined, `cue ${i}`);
      validateCue(c);
    }
  }
  function validateSteps(steps: readonly SequenceStep[]): void {
    assert(Array.isArray(steps) && steps.length, 'steps');
    for (const step of steps) {
      assert(step && typeof step === 'object', 'step');
      if ('lines' in step) speech(step);
      else if ('choice' in step) {
        const c: SequenceChoice = step.choice;
        assert(text(c?.title) && Array.isArray(c.items) && c.items.length, 'choice');
        assert(c.timeoutMs === undefined || (positive(c.timeoutMs) && c.items.length === 1), 'timeoutMs');
        const ids = new Set<string>();
        for (const item of c.items) {
          assert(text(item?.id) && text(item.label) && !ids.has(item.id), 'choice.item');
          ids.add(item.id);
          if (c.branches) speech(c.branches[item.id]!);
        }
      } else if ('video' in step) {
        assert(text(step.video?.key) && text(step.video.poster) && positive(step.video.maxMs), 'video');
      } else {
        assert('cue' in step && Number.isFinite(step.waitMs) && step.waitMs >= 0, 'cue');
        validateCue(step.cue);
      }
    }
  }
  const ids = new Set<string>();
  for (const seq of cfg.sequences) {
    assert(text(seq?.id) && !ids.has(seq.id), 'id');
    ids.add(seq.id);
    if (seq.once || seq.revisit) assert(text(seq.seen), 'seen');
    const start: StorySequence['start'] = seq.start;
    if (start) {
      if ('point' in start) assert(text(start.point) && positive(start.radius), 'point');
      else if ('rect' in start) assert(Array.isArray(start.rect) && start.rect.length === 4 && start.rect.every(Number.isFinite), 'rect');
      else assert(('first' in start && start.first) || ('signal' in start && text(start.signal)) || ('preview' in start && text(start.preview)), 'start');
    }
    validateSteps(seq.steps);
    if (seq.revisit) validateSteps(seq.revisit);
  }
  return cfg;
}

function create(ctx: FeatureContext, cfg: StorySequenceConfig): FeatureRuntime {
  const stage = ctx.stage;
  const view = stage?.presentSequence(stage, ctx, cfg.actors ?? []);
  const engine = new TriggerEngine();
  const rules: TriggerRuleDef[] = cfg.sequences.map(seq => ({
    id: seq.id, when: { computed: seq.id, eq: true }, do: [],
  }));
  let active: StorySequence | null = null;
  let stopped = false;
  let index = 0;
  let generation = 0;
  let queue: readonly SequenceStep[] = [];
  const choices: string[] = [];
  const launched = new Set<string>();
  const seen = (seq: StorySequence) => !!seq.seen && ctx.state.get(seq.seen) === true;
  const allowed = (seq: StorySequence) => !stopped && !active && !(seq.once && seen(seq));

  // 每拍发一个令牌。旧场景/上一个按钮/跳过后的延迟回调不能再推进当前拍。
  function finish(success: boolean): void {
    const seq = active;
    if (!seq || !stage || stopped) return;
    active = null;
    generation++;
    const result = success ? seq.finish : undefined;
    view?.finish(!!result?.battle);
    if (result?.teleport) ctx.world.teleport(result.teleport);
    if (result?.form !== undefined) stage.setForm(result.form);
    if (success && seq.seen) ctx.state.set(seq.seen, true);
    stage.lock(false);
    if (result?.battle) ctx.world.requestBattle(result.battle);
    if (result?.battle) launched.add(seq.id);
  }
  function advance(branch?: SequenceSpeech): void {
    if (!stage || !view || !active || stopped || !stage.isAlive()) return;
    const step = branch ?? queue[index++];
    if (!step) return finish(true);
    const token = ++generation;
    const current = () => token === generation && !stopped && stage.isAlive();
    const next = () => { if (current()) advance(); };
    if ('lines' in step) {
      const started = stage.dialogue(step.lines, skipped => {
        if (!current()) return;
        if (skipped) finish(true); else advance();
      }, i => {
        const cue = step.cues?.[i];
        if (current() && cue) view.cue(cue);
      });
      if (!started && current()) finish(false);
    } else if ('choice' in step) {
      view.choose(step.choice, id => {
        if (!current()) return;
        choices.push(id);
        advance(step.choice.branches?.[id]);
      });
    } else if ('video' in step) view.video(step.video, next);
    else {
      view.cue(step.cue);
      view.wait(step.waitMs, next);
    }
  }
  function run(seq: StorySequence): boolean {
    if (!stage || !view || !allowed(seq) || stage.busy() || !stage.isAlive()) return false;
    active = seq;
    index = 0;
    choices.length = 0;
    queue = seen(seq) && seq.revisit ? seq.revisit : seq.steps;
    stage.lock(true);
    advance();
    return true;
  }
  function trigger(signal?: string): boolean {
    if (!stage || active || stopped || stage.busy()) return false;
    const { room, player } = stage;
    const x = Math.floor((player.position.x - room.origin.x) / room.tileSize);
    const y = Math.floor((player.position.y - room.origin.y) / room.tileSize);
    const computed: Record<string, boolean> = {};
    for (const seq of cfg.sequences) {
      const s = seq.start;
      if (!s || !allowed(seq)) continue;
      if (seq.finish?.battle && seen(seq) && launched.has(seq.id)) continue;
      if (signal !== undefined) computed[seq.id] = 'signal' in s && signal === s.signal;
      else if ('first' in s) computed[seq.id] = !seen(seq);
      else if ('preview' in s) computed[seq.id] = stage.preview && s.preview === stage.previewPhase;
      else if ('rect' in s) computed[seq.id] = x >= s.rect[0] && x <= s.rect[2] && y >= s.rect[1] && y <= s.rect[3];
      else if ('point' in s && !s.label) {
        const p = ctx.points[s.point];
        computed[seq.id] = !!p && Math.hypot(player.position.x - p.x, player.position.y - p.y) <= s.radius;
      }
    }
    const next = engine.next(rules, { computed, worldFree: true });
    const seq = next && cfg.sequences.find(candidate => candidate.id === next.id);
    // 已完成演出却未完成切场的存档只重试交接，不重放或重发奖励。
    if (seq?.finish?.battle && seen(seq)) {
      active = seq;
      finish(true);
      return true;
    }
    return !!seq && run(seq);
  }
  const actions: MapAction[] = [];
  for (const seq of cfg.sequences) {
    const s = seq.start;
    if (s && 'point' in s && s.label) actions.push({ id: seq.id, point: s.point, label: s.label,
      radius: s.radius, kind: 'interact', get available() { return allowed(seq); }, invoke: () => run(seq) });
  }
  return {
    update: () => { trigger(); }, signal: trigger,
    actions: () => stopped || active ? [] : actions,
    debug: () => ({ sequence: active?.id ?? null, index, choices: [...choices], view: view?.debug() }),
    destroy() {
      if (stopped) return;
      stopped = true;
      active = null;
      generation++;
      engine.reset();
      view?.destroy();
    },
  };
}

export const storySequenceFeature: ExploreFeature<StorySequenceConfig> = { id: 'story-sequence', parseConfig, create };
