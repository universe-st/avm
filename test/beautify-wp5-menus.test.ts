import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { listStages } from '../src/dev/stage-catalog';
import { bgmMenuItems } from '../src/audio/bgm-menu-model';

/**
 * WP5「菜单与面板」美化的护栏（源码级）。
 *
 * 这些 UI 文件会拉起 Phaser / Compose，Node 里 import 不了，所以按源码断言——和
 * `test/card-kit.test.ts` / `test/quests.test.ts` 同一套做法。守住四件事：
 * 1. 卡头 / 金线 / 进度条 / 图标按钮都走 `src/ui/card-kit.ts`，不在各文件里各写一套；
 * 2. 每个 `mvvm.modal.open()` 都套 `MODAL_NO_AUTOFOCUS` + `modalTransition()`，且不手写 tween；
 * 3. 颜色只取主题令牌（不写十六进制 / `0x` 字面量），插画只用 bundle 里的真实文件；
 * 4. 文案、数值、规则、存档格式一个字没动；测试入口的清单仍只来自舞台目录 / BGM_TRACKS。
 */

const read = (path: string): string => readFileSync(path, 'utf8');

// 像素字体的缺字表：`avm-tokens.ts` 会 import 主题（拉起 Phaser），Node 里读不了，这里按源码取。
const DISPLAY_FONT_MISSING = (() => {
  const match = read('src/theme/avm-tokens.ts').match(/DISPLAY_FONT_MISSING =\s*'([^']*)'/);
  expect(match, '读不到 DISPLAY_FONT_MISSING').not.toBeNull();
  return match?.[1] ?? '';
})();

const GAME_MENU = read('src/ui/game-menu.ts');
const SAVE_SLOTS = read('src/ui/save-slots.ts');
const RPG_MENU = read('src/ui/rpg-menu.ts');
const QUEST_PANEL = read('src/ui/quest-panel.ts');
const STAGE_LIST = read('src/ui/stage-list-modal.ts');
const CH01_MODALS = read('src/ui/ch01-modals.ts');
const KITCHEN_MODALS = read('src/ui/kitchen-modals.ts');
const STORY_CHOICE = read('src/ui/story-choice.ts');

const ALL_FILES: readonly [string, string][] = [
  ['src/ui/game-menu.ts', GAME_MENU],
  ['src/ui/save-slots.ts', SAVE_SLOTS],
  ['src/ui/rpg-menu.ts', RPG_MENU],
  ['src/ui/quest-panel.ts', QUEST_PANEL],
  ['src/ui/stage-list-modal.ts', STAGE_LIST],
  ['src/ui/ch01-modals.ts', CH01_MODALS],
  ['src/ui/kitchen-modals.ts', KITCHEN_MODALS],
  ['src/ui/story-choice.ts', STORY_CHOICE],
];

const count = (source: string, needle: string): number => source.split(needle).length - 1;

/** 去掉注释后的代码（源码级断言要查的是代码，不是注释里的旧文案）。 */
const codeOf = (source: string): string =>
  source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((line) => {
      const trimmed = line.trimStart();
      if (trimmed.startsWith('//')) return '';
      // 行尾注释：只认前面是空白 / 逗号 / 括号的 `//`，免得误伤字符串里的 `://`。
      return line.replace(/(\s|\(|,)\/\/.*$/, '$1');
    })
    .join('\n');

/* ------------------------------------------------------------------ *
 * 通用：模态转场 / 颜色 / 字体
 * ------------------------------------------------------------------ */

describe('WP5 · 模态转场与动效', () => {
  it('每个 modal.open 都套 MODAL_NO_AUTOFOCUS + modalTransition()（一扇不漏）', () => {
    for (const [path, source] of ALL_FILES) {
      const code = codeOf(source);
      const opens = count(code, 'mvvm.modal.open(');
      if (path === 'src/ui/rpg-menu.ts') {
        // 角色 / 物品页是 game-menu 里的页面片段，自己不开模态。
        expect(opens, path).toBe(0);
        continue;
      }
      expect(opens, path).toBeGreaterThan(0);
      if (path === 'src/ui/story-choice.ts') {
        // 选项层按调用点分流：只有传 `autoFocus: false` 才套「不自动聚焦」（见文件里的注释）。
        expect(code, path).toContain('...(options.autoFocus === false ? MODAL_NO_AUTOFOCUS : {})');
        expect(count(code, 'transition: modalTransition()'), path).toBe(opens);
        expect(source, path).toContain("from './modal-guard'");
        continue;
      }
      expect(count(code, '...MODAL_NO_AUTOFOCUS'), path).toBe(opens);
      expect(count(code, 'transition: modalTransition()'), path).toBe(opens);
      expect(source, path).toContain("from './modal-guard'");
    }
  });

  it('不手写 tween、不自己起计时器（入场 / 退场只交给框架）', () => {
    for (const [path, source] of ALL_FILES) {
      expect(source, path).not.toContain('tweens.add');
      expect(source, path).not.toContain('delayedCall');
    }
  });

  it('UI 里不写十六进制颜色（只取主题令牌）', () => {
    for (const [path, source] of ALL_FILES) {
      // 注释里的 `0xRRGGBB` 举例不算：只拦代码里的字面量（`= 0x…` / `: 0x…` / `'#xxxxxx'`）。
      const code = source
        .split('\n')
        .filter((line) => !line.trimStart().startsWith('*') && !line.trimStart().startsWith('//'))
        .join('\n');
      expect(code, path).not.toMatch(/#[0-9a-fA-F]{6}\b/);
      expect(code, path).not.toMatch(/[:=(]\s*0x[0-9a-fA-F]{6}\b/);
    }
  });

  it('像素字体的标题 / 标签都不含缺字（缺字会整串回落成黑体）', () => {
    const missing = new Set(Array.from(DISPLAY_FONT_MISSING));
    for (const [path, source] of ALL_FILES) {
      for (const match of source.matchAll(/displayFontStyle\(\s*\d+\s*,\s*([^)]*)\)/g)) {
        const arg = match[1] ?? '';
        // 只查字面量文案；表达式（`Lv.${…}` / 变量）取不到就跳过。
        const literal = arg.match(/^'([^']*)'$/);
        if (!literal) continue;
        for (const char of literal[1] ?? '') {
          expect(missing.has(char), `${path} 的「${literal[1]}」含缺字 ${char}`).toBe(false);
        }
      }
    }
  });
});

/* ------------------------------------------------------------------ *
 * 1. 统一卡头
 * ------------------------------------------------------------------ */

describe('WP5 · 统一卡头（card-kit）', () => {
  it('菜单根页 / 存档 / 任务 / 结束 / 失败都用 cardHeader，外壳零内边距', () => {
    for (const [path, source] of [
      ['src/ui/game-menu.ts', GAME_MENU],
      ['src/ui/save-slots.ts', SAVE_SLOTS],
      ['src/ui/quest-panel.ts', QUEST_PANEL],
      ['src/ui/ch01-modals.ts', CH01_MODALS],
      ['src/ui/kitchen-modals.ts', KITCHEN_MODALS],
      ['src/ui/stage-list-modal.ts', STAGE_LIST],
    ] as const) {
      expect(source, path).toContain("from './card-kit'");
      expect(source, path).toContain('cardHeader(');
      // 外壳：压边与金线要贴卡片边。
      expect(source, path).toMatch(/Panel\(\{ width: \d+, padding: 0, gap: 0, variant: 'surface'/);
    }
  });

  it('菜单 / 存档 / 结束卡的卡头下还有一道卡内金线（按钮行之上）', () => {
    expect(GAME_MENU).toContain("goldRule('fill')");
    expect(SAVE_SLOTS).toContain("goldRule('fill')");
    expect(KITCHEN_MODALS).toContain("goldRule('fill')");
  });

  it('换过卡头的文件里，「白标题 + 默认细线」已经不在了', () => {
    for (const [path, source] of ALL_FILES) {
      // 选项层（story-choice）不在这次换卡头的范围内：它是淡遮罩上的选项，不是卡片。
      if (path === 'src/ui/story-choice.ts') continue;
      expect(codeOf(source), path).not.toContain('Divider({})');
      expect(codeOf(source), path).not.toContain('Divider({ color: AVM_THEME.colors.border');
    }
  });
});

/* ------------------------------------------------------------------ *
 * 2/3. 角色页 / 物品页
 * ------------------------------------------------------------------ */

describe('WP5 · 角色页', () => {
  it('生命 / 经验走 card-kit 的真进度条，█░ 字符块已删', () => {
    expect(RPG_MENU).toContain("import { goldRule, progressBar } from './card-kit'");
    expect(RPG_MENU).toContain('progressBar(');
    expect(codeOf(RPG_MENU)).not.toContain('█');
    expect(codeOf(RPG_MENU)).not.toContain('░');
    // 生命 = 主题危险色、经验 = 鎏金。
    expect(RPG_MENU).toContain('fillColor: AVM_THEME.colors.danger');
    expect(RPG_MENU).toContain("tone: 'gold'");
  });

  it('属性卡坐在 surfaceAlt 底衬上（卡中卡）', () => {
    const from = RPG_MENU.indexOf('function statCard(');
    const body = RPG_MENU.slice(from, RPG_MENU.indexOf('function buildCharacterBody('));
    expect(body).toContain("variant: 'surfaceAlt'");
    expect(body).toContain('Button(');
  });

  it('属性说明窗：没有「关闭说明」按钮，点说明窗以外任意处收起', () => {
    expect(codeOf(RPG_MENU)).not.toContain('关闭说明');
    expect(codeOf(RPG_MENU)).not.toContain("Button('关闭说明'");
    expect(RPG_MENU).toContain('onPointerEvent');
    expect(RPG_MENU).toContain('点说明窗外收起');
    // 点击层必须在说明窗之前（下面），说明窗在最后（上面）。
    const clickLayer = RPG_MENU.indexOf('onPointerEvent');
    const lastPanel = RPG_MENU.lastIndexOf('position: \'absolute\'');
    expect(clickLayer).toBeGreaterThan(0);
    expect(lastPanel).toBeGreaterThan(clickLayer);
  });

  it('文案 / 数值来源没动', () => {
    for (const text of [
      '没有角色数据。',
      '属性 · 点击查看说明',
      '持续效果：暂无',
      '队伍 ${run.party.length}/4',
      '点说明窗外收起',
    ]) {
      expect(RPG_MENU).toContain(text);
    }
    expect(RPG_MENU).toContain('attributeCards(run, character)');
    expect(RPG_MENU).toContain('characterSummary(run, character)');
  });
});

describe('WP5 · 物品页', () => {
  it('左列表（筛选 + 条目）右详情，中间一条竖向细金线', () => {
    expect(RPG_MENU).toContain('ITEM_LIST_WIDTH');
    expect(RPG_MENU).toContain('ITEM_DETAIL_WIDTH');
    expect(RPG_MENU).toContain('ITEM_RULE_WIDTH');
    expect(RPG_MENU).toContain('color: CARD_TOKENS.gold');
    expect(RPG_MENU).toContain("['all', '全部']");
    expect(RPG_MENU).toContain("['story', '剧情']");
    expect(RPG_MENU).toContain("['consumable', '消耗']");
  });

  it('右列定宽（grow 列里的 fill 会回退到祖父内容盒，实测会右移压边）', () => {
    expect(RPG_MENU).not.toMatch(/Column\(\{ grow: 1, height: 'fill', padding: 10/);
    expect(RPG_MENU).toMatch(/Column\(\{ width: ITEM_DETAIL_WIDTH, height: 'fill'/);
  });

  it('图标与使用判定没动', () => {
    expect(RPG_MENU).toContain('ITEM_ICON_KEYS[id]');
    expect(RPG_MENU).toContain('RPG_UI_ASSET_KEYS.itemTile');
    expect(RPG_MENU).toContain('itemUseState(model.run.value, id, model.allowItemUse).enabled');
    expect(RPG_MENU).toContain('没有物品数据。');
    expect(RPG_MENU).toContain('这个分类暂时没有物品。');
  });
});

/* ------------------------------------------------------------------ *
 * 4. 任务面板
 * ------------------------------------------------------------------ */

describe('WP5 · 任务面板', () => {
  it('卡头换成 cardHeader，金线仍是主题主色的 Divider（quests 护栏的口径）', () => {
    expect(QUEST_PANEL).toContain('cardHeader(');
    expect(QUEST_PANEL).toContain('Divider({ color: GOLD_LINE');
    expect(QUEST_PANEL).toContain('const GOLD_LINE = AVM_THEME.colors.primary');
    expect(QUEST_PANEL).toContain("from '../theme/track-colors'");
    expect(QUEST_PANEL).toContain('glowColor: TRACK_SKY');
  });

  it('详情正文与分隔线之间有间距（一个根 Column 给 gap，不再被 Branch 包成零间距）', () => {
    const from = QUEST_PANEL.indexOf('detail: () => {');
    const body = QUEST_PANEL.slice(from, QUEST_PANEL.indexOf('/** 详情页的目标状态行'));
    expect(body).toContain("Column({ width: 'fill', gap: 12, alignItems: 'stretch' }");
    // 详情分支只有一个根（说明窗 / 列表也一样）。
    expect(count(body, "Column({ width: 'fill', gap: 12, alignItems: 'stretch' }")).toBe(1);
  });

  it('遮罩压暗：面板底边不再漏出被切一半的原生提示字', () => {
    const scrim = QUEST_PANEL.match(/scrim: (0\.\d+)/);
    expect(scrim).not.toBeNull();
    expect(Number(scrim?.[1] ?? 0)).toBeGreaterThanOrEqual(0.8);
  });

  it('判定与文案交给 src/story/quests.ts', () => {
    expect(QUEST_PANEL).toContain('canTrackQuest(quest)');
    expect(QUEST_PANEL).toContain('disabled: !canTrack');
    expect(QUEST_PANEL).toContain('这条任务没有明确的目标点，不能追踪。');
    expect(QUEST_PANEL).toContain('正在追踪这条任务。');
    expect(QUEST_PANEL).toContain('返回任务列表');
    expect(QUEST_PANEL).toContain('modal.widget.setScrollFactor(0)');
  });
});

/* ------------------------------------------------------------------ *
 * 5. 菜单根页 / 存档槽
 * ------------------------------------------------------------------ */

describe('WP5 · 菜单根页', () => {
  it('根页分组 + 图标按钮', () => {
    for (const key of ['UI_ICON_KEYS.save', 'UI_ICON_KEYS.load', 'UI_ICON_KEYS.volume', 'UI_ICON_KEYS.back', 'UI_ICON_KEYS.item']) {
      expect(GAME_MENU).toContain(key);
    }
    expect(GAME_MENU).toContain("iconButton('角色'");
    expect(GAME_MENU).toContain("iconButton('物品'");
    expect(GAME_MENU).toContain("iconButton('音量设置'");
    expect(GAME_MENU).toContain("iconButton('读取存档'");
    expect(GAME_MENU).toContain("iconButton('保存存档'");
    expect(GAME_MENU).toContain("iconButton('返回标题'");
    expect(GAME_MENU).toContain("iconButton('任务'");
    expect(GAME_MENU).toContain("menuGroupLabel('系统')");
  });

  it('「角色」用程序化人形图标（图标集里没有人物；标记类不引图片）', () => {
    expect(GAME_MENU).toContain('function personIcon(');
    expect(GAME_MENU).toContain('scene.add.graphics()');
  });

  it('文案与存档可用性提示没动', () => {
    expect(GAME_MENU).toContain("root: '暂停'");
    expect(GAME_MENU).toContain('自由探索时可随时存档');
    expect(GAME_MENU).toContain('options.availability.message');
    expect(GAME_MENU).toContain('disabled: !options.availability.allowed');
    expect(GAME_MENU).toContain("buildSettings(mvvm, options.preview, 'sound')");
  });
});

describe('WP5 · 存档槽', () => {
  it('槽位行有底衬 + 状态条；按钮名带槽号且 160 宽', () => {
    expect(SAVE_SLOTS).toContain("variant: 'surfaceAlt'");
    expect(SAVE_SLOTS).toContain('color: readable ? CARD_TOKENS.gold : AVM_THEME.colors.border');
    expect(SAVE_SLOTS).toContain('`读取第 ${summary.slot} 槽`');
    expect(SAVE_SLOTS).toContain('`覆盖第 ${summary.slot} 槽`');
    expect(SAVE_SLOTS).toContain('`存入第 ${summary.slot} 槽`');
    expect(SAVE_SLOTS).toContain('width: 160');
  });

  it('读档弹窗：卡头 + 金线 + 关闭按钮，文案没动', () => {
    expect(SAVE_SLOTS).toContain("cardHeader(options.title ?? '读取存档')");
    expect(SAVE_SLOTS).toContain("Button('关闭'");
    expect(SAVE_SLOTS).toContain("name: 'load-slots'");
    expect(SAVE_SLOTS).toContain('存档损坏，可用新存档覆盖');
    expect(SAVE_SLOTS).toContain('存档版本不兼容，可用新存档覆盖');
    expect(SAVE_SLOTS).toContain('modal.widget.setScrollFactor(0)');
  });
});

/* ------------------------------------------------------------------ *
 * 6. 测试入口
 * ------------------------------------------------------------------ */

describe('WP5 · 测试入口', () => {
  it('清单只来自 STAGE_CATALOG / BGM_TRACKS，不手写第二份', () => {
    expect(STAGE_LIST).toContain('listStages(true)');
    expect(STAGE_LIST).toContain('bgmMenuItems()');
    for (const stage of listStages(true)) {
      expect(STAGE_LIST, `舞台「${stage.title}」被写进了 UI`).not.toContain(stage.title);
    }
    for (const track of bgmMenuItems()) {
      expect(STAGE_LIST, `曲名「${track.label}」被写进了 UI`).not.toContain(track.label);
    }
    expect(STAGE_LIST).not.toContain('.mp3');
  });

  it('滚动视口按行高现算：不会把第 4 条按钮切一半', () => {
    // 视口高度 = 小标题 + n×(按钮 + 间距)；按钮高取主题 controlHeight.md，不写死数字。
    expect(STAGE_LIST).toContain('AVM_THEME.controlHeight.md');
    expect(STAGE_LIST).toContain('function stageListHeight(');
    expect(STAGE_LIST).toContain('STAGE_GROUP_LABEL_HEIGHT + rows * (STAGE_BUTTON_HEIGHT + STAGE_ROW_GAP)');
    expect(STAGE_LIST).not.toMatch(/const STAGE_LIST_HEIGHT = \d+/);
    expect(STAGE_LIST).not.toMatch(/const MUSIC_LIST_HEIGHT = \d+/);
    // 小标题给的是定高一行（行高不随字体浮动，视口才对得齐）。
    expect(STAGE_LIST).toContain('height: STAGE_GROUP_LABEL_HEIGHT');
    expect(STAGE_LIST).toContain('height: STAGE_BUTTON_HEIGHT');
  });

  it('dev 面板不写存档 / 进度', () => {
    expect(STAGE_LIST).not.toContain('saveProgress');
    expect(STAGE_LIST).not.toContain('saveRunState');
    expect(STAGE_LIST).not.toContain('localStorage');
  });
});

/* ------------------------------------------------------------------ *
 * 7. 失败卡 / 结束卡
 * ------------------------------------------------------------------ */

describe('WP5 · 失败卡 / 结束卡', () => {
  it('失败卡：危险色标题 + 红压边 + 插画（真实 bundle 文件）', () => {
    expect(KITCHEN_MODALS).toContain('function dangerCardHeader(');
    expect(KITCHEN_MODALS).toContain("color: cardAccent('danger')");
    expect(KITCHEN_MODALS).toContain("tone: 'danger'");
    expect(KITCHEN_MODALS).toContain('UI_CARD_KEYS.kitchenFail');
    // 几何与 cardHeader 同一组令牌。
    expect(KITCHEN_MODALS).toContain('height: CARD_TOKENS.pressHeight');
    expect(KITCHEN_MODALS).toContain('height: CARD_TOKENS.ruleThickness');
  });

  it('结束卡：cardHeader + 插画', () => {
    expect(KITCHEN_MODALS).toContain('cardHeader(KITCHEN_END_CARD.title');
    expect(KITCHEN_MODALS).toContain('UI_CARD_KEYS.kitchenEnd');
    expect(CH01_MODALS).toContain('cardHeader(CH01_END_CARD.title');
  });

  it('模态里不用运行时 canvas 纹理（真机上只剩空框）', () => {
    for (const [path, source] of [
      ['src/ui/kitchen-modals.ts', KITCHEN_MODALS],
      ['src/ui/ch01-modals.ts', CH01_MODALS],
    ] as const) {
      expect(source, path).not.toContain('fx-kit');
      expect(source, path).not.toContain('addSoftGlow');
      expect(source, path).not.toContain('addEdgeLight');
      expect(source, path).not.toContain('createCanvas');
    }
  });

  it('行踪暴露提示本段重试，保留章节去向', () => {
    expect(KITCHEN_MODALS).not.toContain('梦域把你吐了出去。');
    for (const text of ['行踪暴露', 'failure.restart', '重试', '重开本节', '返回标题？']) {
      expect(KITCHEN_MODALS).toContain(text);
    }
    for (const text of ['进入第二节 · 御膳房', '重看本节', '继续本节', '返回标题？']) {
      expect(CH01_MODALS).toContain(text);
    }
    expect(KITCHEN_MODALS).toContain('返回不会自动存档。「继续游戏」从剧情检查点开始，「读取存档」回到手动保存的位置。');
    expect(CH01_MODALS).toContain('返回不会自动存档。「继续游戏」从剧情检查点开始，「读取存档」回到手动保存的位置。');
  });
});

/* ------------------------------------------------------------------ *
 * 8. 选项层
 * ------------------------------------------------------------------ */

describe('WP5 · 选项层（story-choice）', () => {
  it('套上 modalTransition()，遮罩 / 不可关闭 / 不编号都没动', () => {
    expect(STORY_CHOICE).toContain('transition: modalTransition()');
    expect(STORY_CHOICE).toContain('dismissible: false');
    expect(STORY_CHOICE).toContain('scrim: 0.22');
    expect(STORY_CHOICE).toContain('Button(item.label,');
    // 场景侧的「延后一拍」不在这个文件里，这里也不许出现计时器。
    expect(STORY_CHOICE).not.toContain('delayedCall');
    expect(STORY_CHOICE).toContain('modal.widget.setScrollFactor(0)');
  });

  it('「不自动聚焦」按调用点分流：寝室两处菜单传 false，御膳房限时应答走缺省（一键应声）', () => {
    // 2026-12-12 回归：所有选项层都不自动聚焦时，御膳房应答按 Enter 没反应、2.5 秒后超时。
    expect(STORY_CHOICE).toContain('readonly autoFocus?: boolean;');
    expect(STORY_CHOICE).toContain('...(options.autoFocus === false ? MODAL_NO_AUTOFOCUS : {})');
    const dorm = read('src/scenes/ch01-dorm-scene.ts');
    const kitchen = read('src/scenes/ch01-kitchen-scene.ts');
    expect(count(codeOf(dorm), 'autoFocus: false')).toBe(2);
    expect(codeOf(kitchen)).not.toContain('autoFocus: false');
  });
});
