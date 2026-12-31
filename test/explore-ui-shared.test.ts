import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Phase 1 · UI 去重结构护栏（WP1a）。
 *
 * 这些 UI 文件会拉起 Phaser / Compose，Node 里不能直接 import，因此按源码断言：
 * 1. `src/ui/explore-hud.ts` 是唯一 HUD 实现；cining-hud / kunning-hud 只做兼容包装；
 * 2. 两图差异全部落在可选模型字段/包装默认值上，默认值与重构前逐项一致；
 * 3. `src/ui/explore-modals.ts` 收拢确认框 / 卡片 / 看图弹窗外壳，原 modal 文件只传配置；
 * 4. 导出的函数名、类型名与关键文案 / 宽度 / 间距 / 图尺寸算法保持原样。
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
const count = (source: string, needle: string): number => source.split(needle).length - 1;

const EXPLORE_HUD = read('src/ui/explore-hud.ts');
const CINING_HUD = read('src/ui/cining-hud.ts');
const KUNNING_HUD = read('src/ui/kunning-hud.ts');
const EXPLORE_MODALS = read('src/ui/explore-modals.ts');
const KUNNING_ENDING = read('src/ui/kunning-ending-card.ts');
const KUNNING_EDICT = read('src/ui/kunning-edict-modal.ts');
const KITCHEN_MODALS = read('src/ui/kitchen-modals.ts');

describe('探索 HUD · 唯一实现与薄包装', () => {
  it('explore-hud.ts 导出 ExploreHudModel / buildExploreHud / exploreSlots / actionKey', () => {
    expect(EXPLORE_HUD).toContain('export interface ExploreHudModel {');
    expect(EXPLORE_HUD).toContain('export function buildExploreHud(model: ExploreHudModel): void {');
    expect(EXPLORE_HUD).toContain('export function exploreSlots(controls: ControlSettings) {');
    expect(EXPLORE_HUD).toContain('export function actionKey(');
    // 唯一实现拥有全部实际接线，不在包装里各写一份。
    expect(EXPLORE_HUD).toContain('buildStageHeader({');
    expect(EXPLORE_HUD).toContain('buildDialoguePanel({');
    expect(EXPLORE_HUD).toContain('attackSlotPresentation({');
    expect(EXPLORE_HUD).toContain('decorateAttackButton(button, readState);');
    expect(EXPLORE_HUD).toContain('iconButton(readLabel, icon, {');
    expect(EXPLORE_HUD).toContain('keepDisabledActionReadable(button, readEnabled);');
  });

  it('explore-hud.ts 只接收数据/状态字段，不开放逐图样式开关', () => {
    for (const field of [
      'readonly location?: string;',
      'readonly dialogueBoxVisible?: Ref<boolean>;',
      'readonly cinematicShot?: Ref<boolean>;',
      'readonly attackHidden?: Ref<boolean>;',
      'readonly controlPrefix?: string;',
      'readonly extraActions?: () => void;',
    ]) {
      expect(EXPLORE_HUD).toContain(field);
    }
    // 上一轮残留的三个样式开关已删除：对话框 / 档签 / 菜单图标只保留唯一默认。
    for (const forbidden of ['disguiseTag', 'dialogueLayout', 'menuHiddenInDialogue']) {
      expect(EXPLORE_HUD).not.toContain(forbidden);
    }
    // 公共 HUD 不写死任何地图名（Phase 4 架构护栏），缺省档保持原慈宁宫通用行为。
    expect(EXPLORE_HUD).not.toMatch(/cining|kunning|kitchen/i);
    expect(EXPLORE_HUD).toContain("location: model.location ?? '探索地图'");
    expect(EXPLORE_HUD).toContain("chapter: model.chapter ?? '第一章 · 权力之梦'");
    expect(EXPLORE_HUD).toContain("Text('善变'");
    // 对话框直接铺 buildDialoguePanel，唯一 visible 源是 dialogueBoxVisible（贴底贴边）。
    expect(EXPLORE_HUD).toContain('visible: dialogueBoxVisible');
    expect(EXPLORE_HUD).toContain('model.extraActions?.();');
  });

  it('cining-hud.ts 是极薄包装：只保留原导出名 / 类型名并转调 buildExploreHud', () => {
    const cining = code(CINING_HUD);
    expect(cining).toContain("import { buildExploreHud, exploreSlots, type ExploreHudModel } from './explore-hud';");
    expect(cining).toContain('export function ciningSlots(controls: ControlSettings) {');
    expect(cining).toContain('return exploreSlots(controls);');
    expect(cining).toContain('export interface CiningHudModel {');
    expect(cining).toContain('export function buildCiningHud(model: CiningHudModel): void {');
    expect(cining).toContain('buildExploreHud(explore);');
    // 慈宁宫只传数据：地点、控件 name 前缀。
    expect(cining).toContain("location: model.location ?? '慈宁宫 / 宫苑',");
    expect(cining).toContain("controlPrefix: 'cining',");
    for (const forbidden of ['disguiseTag', 'dialogueLayout', 'menuHiddenInDialogue']) {
      expect(cining).not.toContain(forbidden);
    }
    // 不再私藏 HUD 实现或 Compose 布局。
    for (const forbidden of [
      "'@phaser-mvvm/widgets/compose'",
      'iconButton(',
      'buildStageHeader(',
      'buildDialoguePanel(',
      'attackSlotPresentation(',
      'decorateAttackButton(',
      'keepDisabledActionReadable(',
    ]) {
      expect(cining).not.toContain(forbidden);
    }
    // 分镜拍 / 让路形态字段已进公共契约，慈宁宫模型按需带 attackHidden 即可。
    expect(cining).toContain('readonly attackHidden?: Ref<boolean>;');
  });

  it('kunning-hud.ts 是极薄包装：只传坤宁宫数据（地点 / 控件前缀），样式走公共缺省', () => {
    const kunning = code(KUNNING_HUD);
    expect(kunning).toContain("import { buildExploreHud, exploreSlots, type ExploreHudModel } from './explore-hud';");
    expect(kunning).toContain('export function kunningSlots(controls: ControlSettings) {');
    expect(kunning).toContain('return exploreSlots(controls);');
    expect(kunning).toContain('export interface KunningHudModel {');
    expect(kunning).toContain('export function buildKunningHud(model: KunningHudModel): void {');
    expect(kunning).toContain('buildExploreHud(explore);');
    // 坤宁宫新增的三个可选字段原样保留在兼容类型里。
    expect(kunning).toContain('readonly dialogueBoxVisible?: Ref<boolean>;');
    expect(kunning).toContain('readonly cinematicShot?: Ref<boolean>;');
    expect(kunning).toContain('readonly attackHidden?: Ref<boolean>;');
    // 包装只传坤宁宫默认值，不复制实现。
    expect(kunning).toContain("location: model.location ?? '坤宁宫 / 宫苑',");
    expect(kunning).toContain("controlPrefix: 'kunning',");
    for (const forbidden of ['disguiseTag', 'dialogueLayout', 'menuHiddenInDialogue']) {
      expect(kunning).not.toContain(forbidden);
    }
    for (const forbidden of [
      "'@phaser-mvvm/widgets/compose'",
      'iconButton(',
      'buildStageHeader(',
      'buildDialoguePanel(',
      'attackSlotPresentation(',
      'decorateAttackButton(',
      'keepDisabledActionReadable(',
    ]) {
      expect(kunning).not.toContain(forbidden);
    }
  });

  it('两套包装之外的场景接线仍调用原导出名（回归保护）', () => {
    const ciningScene = read('src/scenes/ch01-cining-scene.ts');
    const kunningScene = read('src/scenes/ch01-kunning-scene.ts');
    expect(ciningScene).toContain("from '../ui/cining-hud'");
    expect(ciningScene).toContain('buildCiningHud({');
    expect(ciningScene).toContain('ciningSlots(');
    expect(kunningScene).toContain("from '../ui/kunning-hud'");
    expect(kunningScene).toContain('buildKunningHud({');
    expect(kunningScene).toContain('kunningSlots(');
  });
});

describe('探索通用模态 · explore-modals.ts', () => {
  it('导出确认 / 卡片 / 看图三个通用入口与图尺寸纯函数', () => {
    expect(EXPLORE_MODALS).toContain('export function openConfirmModal(mvvm: MVVMPlugin, options: ConfirmModalOptions): ModalHandle {');
    expect(EXPLORE_MODALS).toContain('export function openCardModal(mvvm: MVVMPlugin, options: CardModalOptions): ModalHandle {');
    expect(EXPLORE_MODALS).toContain('export function openImageReviewModal(mvvm: MVVMPlugin, options: ImageReviewModalOptions): ModalHandle {');
    expect(EXPLORE_MODALS).toContain('export function imageReviewModalSize(');
  });

  it('保留既有视觉规范：cardHeader / MODAL_NO_AUTOFOCUS / modalTransition / setScrollFactor(0) / 主题令牌', () => {
    expect(EXPLORE_MODALS).toContain("import { cardHeader } from './card-kit';");
    expect(EXPLORE_MODALS).toContain("import { MODAL_NO_AUTOFOCUS, modalTransition } from './modal-guard';");
    expect(EXPLORE_MODALS).toContain('cardHeader(options.title);');
    expect(EXPLORE_MODALS).toContain('...MODAL_NO_AUTOFOCUS,');
    expect(EXPLORE_MODALS).toContain('transition: modalTransition(),');
    expect(EXPLORE_MODALS).toContain('modal.widget.setScrollFactor(0);');
    expect(EXPLORE_MODALS).toContain("variant: 'surface', radius: 10, elevation: 10");
    expect(EXPLORE_MODALS).toContain("variant: 'surface', radius: 12, elevation: 10");
    // 不手写十六进制颜色 / 不绕开框架转场。
    expect(EXPLORE_MODALS).not.toMatch(/#[0-9a-fA-F]{6}\b/);
    expect(EXPLORE_MODALS).not.toMatch(/[:=(]\s*0x[0-9a-fA-F]{6}\b/);
    expect(EXPLORE_MODALS).not.toContain('tweens.add');
    expect(EXPLORE_MODALS).not.toContain('delayedCall');
  });

  it('openConfirmModal 保留原确认卡几何：Panel 580 默认 / 正文 padding 22 / 按钮行 gap 16 justify end', () => {
    expect(EXPLORE_MODALS).toContain('width: options.panelWidth ?? 580');
    expect(EXPLORE_MODALS).toContain("width: 'fill', padding: 22, gap: options.bodyGap ?? 14, alignItems: 'stretch'");
    expect(EXPLORE_MODALS).toContain("Row({ width: 'fill', gap: 16, justifyContent: 'end' }, () => {");
    expect(EXPLORE_MODALS).toContain('variant: \'secondary\',');
    expect(EXPLORE_MODALS).toContain('variant: \'primary\',');
  });

  it('imageReviewModalSize 与旧 kunningEdictModalImageSize 公式逐项一致', () => {
    expect(EXPLORE_MODALS).toContain('const sw = Math.max(1, srcW || 640);');
    expect(EXPLORE_MODALS).toContain('const sh = Math.max(1, srcH || 800);');
    expect(EXPLORE_MODALS).toContain('const panelWidth = Math.min(580, plan.designWidth - 64);');
    expect(EXPLORE_MODALS).toContain('let width = Math.min(panelWidth - 48, 468);');
    expect(EXPLORE_MODALS).toContain('const maxImageH = Math.max(200, Math.min(720, plan.designHeight * 0.54));');
    expect(EXPLORE_MODALS).toContain('return { width: Math.round(width), height: Math.round(height), panelWidth };');
  });
});

describe('坤宁宫模态包装 · 签名 / 文案 / 宽度 / 间距不变', () => {
  it('kunning-leave-modal.ts 已移除：南门不再弹「返回慈宁宫？」二次确认，正式流程直接 leaveToCiningNow', () => {
    expect(existsSync('src/ui/kunning-leave-modal.ts')).toBe(false);
    const scene = read('src/world/kunning-scene-core.ts');
    expect(scene).not.toContain('kunning-leave-modal');
    expect(scene).not.toContain('openKunningLeaveConfirm');
    expect(scene).not.toContain('leaveModal');
    expect(scene).not.toContain('返回慈宁宫？');
    expect(scene).not.toContain('继续留在坤宁宫');
    // 正式流程与预览统一：leaveToCining 保留安全前置判断后直接调用 leaveToCiningNow。
    const start = scene.indexOf('private leaveToCining(');
    expect(start).toBeGreaterThan(0);
    const end = scene.indexOf('private leaveToCiningNow(', start);
    expect(end).toBeGreaterThan(start);
    const body = scene.slice(start, end);
    expect(body).toContain('if (!this.ready || this.warping || this.expelling || this.pendingBattle !== null || this.scriptPlaying) return;');
    expect(body).toContain('this.leaveToCiningNow();');
    expect(body).not.toContain('this.preview');
    expect(body).not.toContain('openConfirmModal');
    // 结局卡「返回慈宁宫」同一入口：直接 leaveToCiningNow，不弹确认。
    const endingStart = scene.indexOf('private openEndingCard(');
    expect(endingStart).toBeGreaterThan(0);
    const endingEnd = scene.indexOf('\n  private ', endingStart + 10);
    const endingBody = scene.slice(endingStart, endingEnd > endingStart ? endingEnd : undefined);
    expect(endingBody).toMatch(/onReturnCining: \(\) => \{[\s\S]{0,160}this\.leaveToCiningNow\(\);/);
  });

  it('kunning-ending-card.ts 委托 openCardModal，560 宽 / 24 间距 / 双 200 按钮 / 可选返回慈宁宫不变', () => {
    expect(KUNNING_ENDING).toContain("import { openCardModal, type CardModalButton } from './explore-modals';");
    expect(KUNNING_ENDING).toContain('export function openKunningEndingCard(');
    expect(KUNNING_ENDING).toContain('return openCardModal(mvvm, {');
    expect(KUNNING_ENDING).toContain("title: '第一章 · 第四节 完',");
    expect(KUNNING_ENDING).toContain('panelWidth: 560,');
    expect(KUNNING_ENDING).toContain('bodyPadding: 24,');
    expect(KUNNING_ENDING).toContain('bodyGap: 14,');
    expect(KUNNING_ENDING).toContain("align: 'center',");
    expect(KUNNING_ENDING).toContain('养心殿尚未开放，后续章节待续。');
    expect(KUNNING_ENDING).toContain('坤宁宫已探索完成。你可以继续回走探索、在菜单中随时手动存档，或返回慈宁宫。');
    expect(KUNNING_ENDING).toContain("label: '继续探索',");
    expect(KUNNING_ENDING).toContain("label: '返回慈宁宫',");
    expect(KUNNING_ENDING).toContain('width: 200,');
    expect(KUNNING_ENDING).toContain('if (callbacks.onReturnCining) {');
    expect(KUNNING_ENDING).toContain('buttonRowJustify: \'center\',');
    expect(KUNNING_ENDING).toContain("name: 'kunning-ending',");
    expect(KUNNING_ENDING).toContain('scrim: 0.82,');
    expect(code(KUNNING_ENDING)).not.toContain('mvvm.modal.open(');
    expect(code(KUNNING_ENDING)).not.toContain('Panel(');
  });

  it('kunning-edict-modal.ts 委托 openImageReviewModal / imageReviewModalSize，图尺寸导出签名不变', () => {
    expect(KUNNING_EDICT).toContain("import { imageReviewModalSize, openImageReviewModal } from './explore-modals';");
    expect(KUNNING_EDICT).toContain('export function kunningEdictModalImageSize(srcW: number, srcH: number): { width: number; height: number; panelWidth: number } {');
    expect(KUNNING_EDICT).toContain('return imageReviewModalSize(srcW, srcH);');
    expect(KUNNING_EDICT).toContain('export function openKunningEdictReviewModal(');
    expect(KUNNING_EDICT).toContain('return openImageReviewModal(mvvm, {');
    expect(KUNNING_EDICT).toContain("title: '手谕残页 · 引泉图样',");
    expect(KUNNING_EDICT).toContain("caption: '两方莲池 · 四圈石狮 · 圈旁朱线箭头标示狮口朝向',");
    expect(KUNNING_EDICT).toContain("closeLabel: '收起图样',");
    expect(KUNNING_EDICT).toContain('scrim: 0.82,');
    expect(KUNNING_EDICT).toContain("name: 'kunning-edict-review',");
    expect(code(KUNNING_EDICT)).not.toContain('mvvm.modal.open(');
    expect(code(KUNNING_EDICT)).not.toContain('Panel(');
  });
});

describe('kitchen-modals.ts · 只有 openKitchenExitConfirm 改调通用确认模态', () => {
  it('openKitchenExitConfirm 委托 openConfirmModal，标题 / 默认说明 / 按钮 / 0.82 遮罩 / name 不变', () => {
    expect(KITCHEN_MODALS).toContain("import { openConfirmModal } from './explore-modals';");
    expect(KITCHEN_MODALS).toContain('return openConfirmModal(mvvm, {');
    expect(KITCHEN_MODALS).toContain("title: '返回标题？',");
    expect(KITCHEN_MODALS).toContain('返回不会自动存档。「继续游戏」从剧情检查点开始，「读取存档」回到手动保存的位置。');
    expect(KITCHEN_MODALS).toContain("cancelLabel: '继续潜入',");
    expect(KITCHEN_MODALS).toContain("confirmLabel: '返回标题',");
    expect(KITCHEN_MODALS).toContain('cancelWidth: 180,');
    expect(KITCHEN_MODALS).toContain('confirmWidth: 180,');
    expect(KITCHEN_MODALS).toContain('bodyGap: 14,');
    expect(KITCHEN_MODALS).toContain('scrim: 0.82,');
    expect(KITCHEN_MODALS).toContain("name: 'kitchen-exit',");
    expect(KITCHEN_MODALS).toContain('onConfirm: callbacks.onTitle,');
  });

  it('失败卡 / 结束卡未动：仍在 kitchen-modals 内直接 mvvm.modal.open（2 处）', () => {
    const kitchen = code(KITCHEN_MODALS);
    expect(KITCHEN_MODALS).toContain('export function openKitchenFailCard(');
    expect(KITCHEN_MODALS).toContain('export function openKitchenEndCard(');
    expect(KITCHEN_MODALS).toContain('function dangerCardHeader(');
    expect(count(kitchen, 'mvvm.modal.open(')).toBe(2);
    expect(count(kitchen, '...MODAL_NO_AUTOFOCUS')).toBe(2);
    expect(count(kitchen, 'transition: modalTransition()')).toBe(2);
    expect(KITCHEN_MODALS).toContain("name: 'kitchen-fail',");
    expect(KITCHEN_MODALS).toContain("name: 'kitchen-end',");
    // kitchen-exit 的 modal.open 已不在本文件里。
    expect(KITCHEN_MODALS).not.toContain("name: 'kitchen-exit',\n      onClose");
  });
});
