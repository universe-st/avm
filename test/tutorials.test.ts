import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  closeShowingTutorial,
  EMPTY_TUTORIAL_QUEUE,
  enqueueTutorial,
  isTutorialId,
  TUTORIAL_IDS,
  TUTORIAL_TIPS,
  tutorialQueueLength,
  tutorialTip,
  type TutorialId,
} from '../src/story/tutorials';

/**
 * 新手指引的护栏（2026-12-11 邮件 uid=255 第 4、7 条）。
 *
 * 三件事值得守：
 * 1. **文案排版上限**：卡片 620 宽、390×844 实机上每条最多 2 行、最多 5 条，
 *    超了就会溢出卡片（用户第 7 条要的是"美化和动态效果"，不是一张溢出的卡）；
 * 2. **"一次只显示一条"的队列**：两个触发条件同时命中时串行，且看过的不再进队；
 * 3. **接线**：每个场景的触发点唯一、且不会在"读档/重打回来"时重复弹。
 */
describe('新手指引文案', () => {
  it('id 表与文案表一一对应', () => {
    expect(Object.keys(TUTORIAL_TIPS)).toHaveLength(TUTORIAL_IDS.length);
    for (const id of TUTORIAL_IDS) {
      expect(TUTORIAL_TIPS[id].id).toBe(id);
      expect(tutorialTip(id)).toBe(TUTORIAL_TIPS[id]);
      expect(isTutorialId(id)).toBe(true);
    }
    expect(isTutorialId('dorm.nope')).toBe(false);
    expect(isTutorialId(42)).toBe(false);
  });

  /**
   * 一行的宽度（em）：正文 26px、卡片内容宽 ≈ 540 设计 px ≈ 20 em。
   *
   * CJK/全角 = 1、ASCII 字母数字 ≈ 0.55、空格 ≈ 0.3 —— 实测 `md` 字号下一行
   * 大约放得下 20 em（「意志点用来放技能；普通攻击和待机是保底动作。」正好在 20 字后折行）。
   * 留 0.5 em 余量：19.5 em 以内保证**每条只占一行**。
   */
  const emWidth = (line: string): number => {
    let em = 0;
    for (const ch of line) {
      em += /\s/.test(ch) ? 0.3 : /[\x20-\x7f]/.test(ch) ? 0.55 : 1;
    }
    return em;
  };

  it('最多 5 条、每条一行装得下（620 宽卡片在 390 屏上不溢出）', () => {
    for (const id of TUTORIAL_IDS) {
      for (const touch of [false, true]) {
        const tip = tutorialTip(id, touch);
        const tag = `${id}${touch ? '（触屏）' : ''}`;
        expect(tip.title.length, `${tag} 标题过长`).toBeGreaterThan(0);
        expect(tip.title.length, `${tag} 标题过长`).toBeLessThanOrEqual(20);
        expect(tip.lines.length, `${tag} 条数超出`).toBeGreaterThan(0);
        expect(tip.lines.length, `${tag} 条数超出`).toBeLessThanOrEqual(5);
        for (const line of tip.lines) {
          expect(line.trim(), `${tag} 空行`).not.toBe('');
          // `Label` 的 `maxLines: 2` 超了会**截断**（不加省略号）：一条必须一行装下，
          // 否则长句被硬拆成「20 字 + 剩 N 字」再把后面的内容挤掉（2026-12-11 实测踩过）。
          expect(emWidth(line), `${tag} 的「${line}」超过一行（${emWidth(line)} em）`).toBeLessThanOrEqual(19.5);
        }
      }
    }
  });

  it('偷袭文案与现行规则一致（背刺不进战斗，不是旧规则）', () => {
    const lines = TUTORIAL_TIPS['kitchen.controls'].lines.join('\n');
    // 2026-12-11 邮件第 5 条：背后偷袭不进战斗、变成对方的样子 10 秒。
    expect(lines).toContain('偷袭');
    expect(lines).toContain('不进战斗');
    expect(lines).toContain('10 秒');
    // 旧的"偷袭即进入战斗"写法不能再出现。
    expect(lines).not.toContain('偷袭进入战斗');
    expect(lines).not.toContain('偷袭开战');
    // 被发现后按 K 攻击，按头顶的「?」/「!」决定先手。
    expect(lines).toContain('攻击');
    expect(lines).toContain('?');
    expect(lines).toContain('!');
  });

  it('四个场景各有一条，覆盖邮件第 4 条的四处引导', () => {
    expect(TUTORIAL_IDS).toEqual([
      'dorm.quests',
      'dorm.menu',
      'kitchen.controls',
      'battle.kitchen',
    ]);
    // 寝室任务：任务列表 / 追踪 / 蓝圈 / 只能追一条。
    const dormQuests = TUTORIAL_TIPS['dorm.quests'].lines.join('\n');
    for (const keyword of ['任务', '追踪', '蓝', '只能追一条']) {
      expect(dormQuests).toContain(keyword);
    }
    // 寝室菜单：角色 / 物品 / 翻找。
    const dormMenu = TUTORIAL_TIPS['dorm.menu'].lines.join('\n');
    for (const keyword of ['角色', '物品', 'HP']) {
      expect(dormMenu).toContain(keyword);
    }
    // 御膳房探索：地图 / 偷袭 / 潜行。
    const kitchen = TUTORIAL_TIPS['kitchen.controls'].lines.join('\n');
    for (const keyword of ['地图', '偷袭', 'Shift']) {
      expect(kitchen).toContain(keyword);
    }
    // 御膳房战斗：技能 / 跑条 / 意志 / 防御。
    const battle = TUTORIAL_TIPS['battle.kitchen'].lines.join('\n');
    for (const keyword of ['技能', '跑条', '意志', '防御']) {
      expect(battle).toContain(keyword);
    }
  });

  /**
   * A09：观察动作分设备，保留跑步、墙体和地图提示。
   */
  it('触屏变体：手机点「偷袭」「攻击」「潜行」，不出现 K / Shift', () => {
    const desktop = TUTORIAL_TIPS['kitchen.controls'];
    const touch = tutorialTip('kitchen.controls', true);
    expect(touch.lines).toHaveLength(5);
    expect(desktop.lines[0]).toMatch(/按住 R 跑步.*视锥.*墙/);
    expect(touch.lines[0]).toBe('左手推摇杆移动，墙会挡住视线。');
    expect(touch.lines[1]).toMatch(/右侧空白滑动转向.*地图/);
    expect(desktop.lines[1]).toMatch(/右侧空白拖鼠标转向.*地图/);
    expect(touch.lines.join('')).not.toMatch(/R|K|Shift/);
    const lines = touch.lines.join('\n');
    expect(lines).toContain('偷袭');
    expect(lines).toContain('攻击');
    expect(lines).toContain('潜行');
    // 规则信息必须保留：不进战斗 / 变身 10 秒 / ? 先手 / ! 按速度 / 贴墙。
    for (const keyword of ['不进战斗', '10 秒', '?', '!', '按速度', '贴墙']) {
      expect(lines).toContain(keyword);
    }
    // 手机没有实体键：不能出现桌面键位。
    expect(touch.lines[2]).not.toContain('K');
    expect(touch.lines[3]).not.toContain('K');
    expect(lines).not.toContain('Shift');
    // 桌面三行保持原文（键位提示仍在）。
    expect(desktop.lines[2]).toContain('K');
    expect(desktop.lines[3]).toContain('K');
    expect(desktop.lines[4]).toContain('Shift');
  });

  it('寝室任务和御膳房操作按设备调整，其余教程两端一致', () => {
    for (const id of TUTORIAL_IDS) {
      if (id === 'dorm.quests') {
        expect(tutorialTip(id, true).lines[0]).toContain('摇杆');
        expect(tutorialTip(id, false).lines[0]).toContain('WASD');
        continue;
      }
      if (id === 'kitchen.controls') continue;
      expect(tutorialTip(id, true), `${id} 不该有触屏变体`).toEqual(tutorialTip(id, false));
    }
  });
});

describe('新手指引队列（一次只显示一条）', () => {
  const never = (): boolean => false;

  it('空队列：第一条立刻显示', () => {
    const state = enqueueTutorial(EMPTY_TUTORIAL_QUEUE, 'dorm.quests', never);
    expect(state.showing).toBe('dorm.quests');
    expect(state.pending).toEqual([]);
    expect(tutorialQueueLength(state)).toBe(1);
  });

  it('两条同时满足：第二条排队，关掉第一条才轮到它', () => {
    let state = enqueueTutorial(EMPTY_TUTORIAL_QUEUE, 'dorm.quests', never);
    state = enqueueTutorial(state, 'dorm.menu', never);
    expect(state.showing).toBe('dorm.quests');
    expect(state.pending).toEqual(['dorm.menu']);

    state = closeShowingTutorial(state);
    expect(state.showing).toBe('dorm.menu');
    expect(state.pending).toEqual([]);

    state = closeShowingTutorial(state);
    expect(state.showing).toBeNull();
    expect(tutorialQueueLength(state)).toBe(0);
  });

  it('已看过 / 已在队列里的 id 不再进队（同一次会话不重复弹）', () => {
    const seen = new Set<TutorialId>(['dorm.menu']);
    const hasSeen = (id: TutorialId): boolean => seen.has(id);
    let state = enqueueTutorial(EMPTY_TUTORIAL_QUEUE, 'dorm.menu', hasSeen);
    expect(state).toBe(EMPTY_TUTORIAL_QUEUE);

    state = enqueueTutorial(state, 'dorm.quests', hasSeen);
    const again = enqueueTutorial(state, 'dorm.quests', hasSeen);
    expect(again).toBe(state);
    seen.add('dorm.quests');
    // 看过之后再触发：原样返回（不排队、不重弹）。
    expect(enqueueTutorial(EMPTY_TUTORIAL_QUEUE, 'dorm.quests', hasSeen)).toBe(EMPTY_TUTORIAL_QUEUE);
  });

  it('关空队列是幂等的（场景销毁兜底关一次不会把队列推进两次）', () => {
    const state = { pending: [], showing: null } as const;
    expect(closeShowingTutorial(state)).toBe(state);
    const one = enqueueTutorial(EMPTY_TUTORIAL_QUEUE, 'battle.kitchen', never);
    expect(closeShowingTutorial(closeShowingTutorial(one))).toEqual({ pending: [], showing: null });
  });
});

describe('新手指引接线（源码级）', () => {
  const dorm = readFileSync('src/scenes/ch01-dorm-scene.ts', 'utf8');
  const kitchen = readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8');
  const battle = readFileSync('src/scenes/battle-ch01-scene.ts', 'utf8');

  it('教程卡与队列只有一套实现（`src/ui/tutorial-tip.ts`）', () => {
    const tip = readFileSync('src/ui/tutorial-tip.ts', 'utf8');
    // 入场动画交给框架的 modal 转场，不手写 tween（否则会绕过 reduced-motion）。
    expect(tip).toContain('MODAL_NO_AUTOFOCUS');
    expect(tip).toContain('dismissible: false');
    expect(tip).not.toContain('this.tweens');
    expect(tip).not.toContain('scene.tweens');
    // 颜色只取主题。
    expect(tip).toContain('AVM_THEME.colors.primary');
    expect(tip).toContain('AVM_THEME.colors.primaryHover');
    // 文案不在这里。
    expect(tip).not.toContain('点左上角');
    // 设备化文案：开卡时用统一输入形态判定，显式传给纯解析函数。
    expect(tip).toContain('isTouchUi');
    expect(tip).toContain('controlSettings(options.preview === true)');
    expect(tip).toContain('tutorialTip(options.id, isTouchUi(), controls.hand, controls.layout)');
  });

  it('寝室只在移动成功与写入成功后引导，不再由模态打断', () => {
    expect(dorm).not.toContain('new TutorialPresenter');
    expect(dorm).toMatch(/if \(moved\) \{[^}]*this.guide.move\(\)/);
    expect(dorm).toMatch(/if \(!this.bag.write\(run\)\)[^}]*return;\s*\}\s*this.guide.loot/);
  });

  it('御膳房：开始探索时讲一次，读档/战斗回来不重复', () => {
    expect(kitchen).toContain('this.queueTutorial(\'kitchen.controls\')');
    // `beginExplore()` 里必须先判「不是重打/读档回来」再触发。
    const enqueueIndex = kitchen.indexOf('this.queueTutorial(\'kitchen.controls\')');
    const guardIndex = kitchen.lastIndexOf('if (!this.retried && !this.restore)', enqueueIndex);
    expect(guardIndex).toBeGreaterThan(0);
    expect(enqueueIndex - guardIndex).toBeLessThan(400);
    // 旧的原生 HUD 教学面板必须已经删掉（同一件事不能两个入口）。
    expect(kitchen).not.toContain('tutorialVisible');
    const hud = readFileSync('src/ui/ch01-kitchen-hud.ts', 'utf8');
    expect(hud).not.toContain('tutorialVisible');
  });

  it('战斗：只有御膳房遭遇战弹战斗指引，开场卡关掉后才开始第一回合', () => {
    expect(battle).toContain("this.tutorial.enqueue('battle.kitchen')");
    expect(battle).toContain('this.setup.id !== CH01_KITCHEN_BATTLE_ID');
    // 开场卡的关闭回调里必须走教程（而不是直接 beginTurn）。
    expect(battle).toContain('this.startKitchenBattleTutorial();');
    const introClose = battle.indexOf('onClose: () => {');
    const tutorialCall = battle.indexOf('this.startKitchenBattleTutorial();', introClose);
    expect(tutorialCall).toBeGreaterThan(introClose);
  });
});
