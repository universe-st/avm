import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * 探索地图 UI 一致性护栏（2026-12-31）。
 *
 * 用户要求：「地图只是动数据，别的都复用；后续地图这种地方 UI 统一的」。
 * 上一轮重构虽然合并了实现，却把历史差异做成逐图样式开关保留下来
 * （dialogueLayout / menuHiddenInDialogue / disguiseTag、伪装电子屏 badge 配置、
 * 交互金圈尺寸、任务面板各自同步），坤宁宫因此和别的地图长得不一样。
 *
 * 这里锁住四件事，防止以后再把「样式」做成每图可配：
 * 1. 探索 HUD 没有样式开关，地图包装只传数据（地点 / 控件前缀）与状态；
 * 2. 善变头顶电子屏只有一份规格与文案（两位秒数），地图只配身份规则；
 * 3. 交互金圈规格只在 `EXPLORE_HIGHLIGHT_RING`，任何场景不得覆写尺寸/描边/深度；
 * 4. 任务面板唯一入口 `ExploreScene.openQuests()` → `questViewsForState()`，地图不得另写同步/闸门。
 */

const read = (path: string): string => readFileSync(path, 'utf8');
const code = (text: string): string =>
  text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((line) => {
      const trimmed = line.trimStart();
      if (trimmed.startsWith('//')) return '';
      return line.replace(/(\s|\(|,)\/\/.*$/, '$1');
    })
    .join('\n');

const HUD = code(read('src/ui/explore-hud.ts'));
const CINING_HUD = code(read('src/ui/cining-hud.ts'));
const KUNNING_HUD = code(read('src/ui/kunning-hud.ts'));
const DATA_MAP = code(read('src/explore/data-map-scene.ts'));
const CINING_SCENE = code(read('src/scenes/ch01-cining-scene.ts'));
const KUNNING_SCENE = code(read('src/scenes/ch01-kunning-scene.ts'));
const KUNNING_CORE = code(read('src/world/kunning-scene-core.ts'));
const BASE_SCENE = code(read('src/explore/explore-scene.ts'));
const KITCHEN = code(read('src/scenes/ch01-kitchen-scene.ts'));
const KUNNING_ENEMIES = code(read('src/world/kunning-enemies.ts'));
const CINING_ENEMIES = code(read('src/world/cining-enemies.ts'));
const DISGUISE = code(read('src/explore/features/enemies/disguise.ts'));
const FIELD_ENEMIES = code(read('src/explore/features/enemies/field-enemies.ts'));

describe('探索 HUD：只有数据差异，没有逐图样式开关', () => {
  it('共享 HUD 模型不再声明 disguiseTag / dialogueLayout / menuHiddenInDialogue', () => {
    for (const removed of ['disguiseTag', 'dialogueLayout', 'menuHiddenInDialogue']) {
      expect(HUD).not.toContain(removed);
      expect(CINING_HUD).not.toContain(removed);
      expect(KUNNING_HUD).not.toContain(removed);
      expect(DATA_MAP).not.toContain(removed);
      expect(CINING_SCENE).not.toContain(removed);
      expect(KUNNING_SCENE).not.toContain(removed);
    }
  });

  it('对话框只走唯一 buildDialoguePanel（贴底贴边），没有居中 stacked 变体', () => {
    expect(HUD).toContain('buildDialoguePanel({');
    expect(HUD).toContain('visible: dialogueBoxVisible');
    // 善变档签统一写「善变」，菜单图标不在对话中隐藏。
    expect(HUD).toContain("Text('善变'");
    expect(HUD).not.toContain('menuVisible:');
  });

  it('地图 HUD 包装只传数据（地点 / 控件 name 前缀），不传样式', () => {
    expect(CINING_HUD).toContain("location: model.location ?? '慈宁宫 / 宫苑',");
    expect(CINING_HUD).toContain("controlPrefix: 'cining',");
    expect(KUNNING_HUD).toContain("location: model.location ?? '坤宁宫 / 宫苑',");
    expect(KUNNING_HUD).toContain("controlPrefix: 'kunning',");
    for (const wrapper of [CINING_HUD, KUNNING_HUD]) {
      expect(wrapper).not.toContain('disguiseTag');
      expect(wrapper).not.toContain('dialogueLayout');
      expect(wrapper).not.toContain('menuHiddenInDialogue');
    }
  });
});

describe('善变电子屏：全图唯一规格与文案', () => {
  it('只有 DISGUISE_BADGE 一份规格，两位秒数，不再有「太监 Ns」分支', () => {
    expect(DISGUISE).toContain('export const DISGUISE_BADGE');
    expect(DISGUISE).toContain("normalTextColor: '#9ffbff'");
    expect(DISGUISE).toContain("criticalTextColor: '#ffd79a'");
    expect(DISGUISE).toContain('label: countdownBadgeLabel');
    expect(DISGUISE).not.toContain('eunuchSecondsBadgeLabel');
    expect(DISGUISE).not.toContain('太监 ${seconds}s');
    expect(DISGUISE).not.toContain('readonly glow');
  });

  it('地图敌人包装只配身份规则（labelFor / backstabGivesDisguise），不配电子屏样式', () => {
    expect(KUNNING_ENEMIES).not.toContain('badge:');
    expect(KUNNING_ENEMIES).not.toContain('eunuchSecondsBadgeLabel');
    expect(CINING_ENEMIES).not.toContain('badge:');
    expect(KUNNING_ENEMIES).toContain('backstabGivesDisguise:');
    expect(CINING_ENEMIES).toContain('labelFor:');
    // 通用敌人底座只读 DISGUISE_BADGE，不再读 options.disguise.badge。
    expect(FIELD_ENEMIES).toContain('DISGUISE_BADGE.width');
    expect(FIELD_ENEMIES).toContain('DISGUISE_BADGE.label(');
    expect(FIELD_ENEMIES).not.toContain('options.disguise?.badge');
  });
});

describe('交互金圈：唯一规格，场景只定位/显隐', () => {
  it('规格常量只在 share scene-types，基类按它创建并画在 effects+2', () => {
    const types = code(read('src/explore/scene-types.ts'));
    expect(types).toContain('export const EXPLORE_HIGHLIGHT_RING');
    expect(types).toContain('width: 180');
    expect(types).toContain('height: 78');
    expect(BASE_SCENE).toContain('EXPLORE_HIGHLIGHT_RING.width');
    expect(BASE_SCENE).toContain('EXPLORE_HIGHLIGHT_RING.stroke');
    expect(BASE_SCENE).toContain('.setDepth(LAYERS.effects + 2)');
    expect(BASE_SCENE).toContain('this.highlightRing.setPosition(action.at.x, action.at.y).setVisible(true);');
  });

  it('三张地图场景都不得覆写金圈尺寸/描边/深度', () => {
    for (const source of [KITCHEN, CINING_SCENE, KUNNING_CORE, KUNNING_SCENE]) {
      expect(source).not.toMatch(/highlightRing\??\.setSize\(/);
      expect(source).not.toMatch(/highlightRing\??\.setStrokeStyle\(/);
      expect(source).not.toMatch(/highlightRing[\s\S]{0,80}setDepth\(/);
    }
    expect(KITCHEN).not.toContain('setSize(180, 78)');
  });
});

describe('任务面板：唯一同步/入口，地图只提供 questViewsForState', () => {
  it('基类 openQuests 走 syncQuests（同一 questViewsForState 真值），闸门唯一', () => {
    expect(BASE_SCENE).toContain('protected questViewsForState(): readonly QuestView[]');
    expect(BASE_SCENE).toMatch(/protected canOpenQuests\(\): boolean \{/);
    expect(BASE_SCENE).toContain('protected syncQuests(): void {');
    expect(BASE_SCENE).toContain('const views = this.questViewsForState();');
    expect(BASE_SCENE).toContain('this.syncQuests();');
    expect(BASE_SCENE).toContain('this.questViews,');
  });

  it('坤宁宫接回 questViewsForState，不再私藏同步/闸门/金圈/警觉条/HUD 覆写', () => {
    expect(KUNNING_CORE).toContain('protected override questViewsForState(): readonly QuestView[]');
    expect(KUNNING_CORE).toContain('return this.state ? this.kunningQuestViews() : [];');
    for (const forbidden of [
      'syncKunningQuests',
      'canOpenKunningQuests',
      'override syncExposureBar',
      'override syncMarkersAndBar',
      'override syncHud',
      'attackHidden = ref(',
    ]) {
      expect(KUNNING_CORE).not.toContain(forbidden);
    }
  });

  it('三张图与后续数据地图都从 HUD 的 onQuests 调基类 openQuests', () => {
    for (const source of [CINING_SCENE, KUNNING_SCENE, DATA_MAP]) {
      expect(source).toContain('onQuests: () => this.openQuests()');
    }
  });
});

describe('警觉条 / 攻击槽：状态差异走公共读数，不另写一份 HUD 同步', () => {
  it('基类按敌人 HUD 读数（attackHidden / disguiseId）统一收起警觉条与攻击键', () => {
    expect(BASE_SCENE).toContain('this.attackHidden.value = enemies.attackHidden === true;');
    expect(BASE_SCENE).toContain('const unrecognized = enemies?.disguiseId != null || enemies?.attackHidden === true;');
    expect(BASE_SCENE).toContain('!!enemies && !blocked && !unrecognized');
  });
});
