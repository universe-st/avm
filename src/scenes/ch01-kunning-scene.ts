import { audioDirector } from '../audio/audio-director';
import { controlSettings, settings } from '../app/settings';
import type { ControlSettings } from '../app/settings';
import { buildKunningHud, kunningSlots } from '../ui/kunning-hud';
import type { ExploreActionSlots } from '../explore/scene-types';
import { KunningSceneCore } from '../world/kunning-scene-core';

/**
 * 第一章第四节 · 坤宁宫宫苑探索场景（`ch01-kunning`）入口类。
 *
 * 通用生命周期/输入/移动/视野/对话面板/HUD/菜单/地图/存读档/战斗转场/驱逐/调试钩子
 * 在 `ExploreScene`；坤宁宫专属触发、演出、世界模块与存档状态在 `KunningSceneCore`
 * （`src/world/kunning-scene-core.ts`，继承 `ExploreScene`）；本文件只保留舞台注册与
 * 坤宁宫 HUD 的 `content()` 装配。
 */
export class Ch01KunningScene extends KunningSceneCore {
  protected override actionSlots(controls: ControlSettings): ExploreActionSlots {
    return kunningSlots(controls);
  }

  protected override content(): void {
    buildKunningHud({
      controls: controlSettings(this.preview),
      location: '坤宁宫 / 宫苑',
      objective: this.objective,
      dialogueVisible: this.dialogueVisible,
      dialogueBoxVisible: this.dialogueBoxVisible,
      cinematicShot: this.cinematicShot,
      autoRemaining: this.reading.remaining,
      dialogueSpeaker: this.dialogueSpeaker,
      dialogueTone: this.dialogueTone,
      dialogueText: this.dialogueText,
      dialogueHint: this.dialogueHint,
      dialoguePageIndex: this.dialoguePageIndex,
      largeDialogue: this.largeDialogue,
      dialoguePageCount: this.dialoguePageCount,
      onSkipDialogue: () => {
        audioDirector.playClick();
        this.cancelAutoAdvance();
        this.story.request(this.mvvm, () => this.skipScriptForHud(), () => this.scheduleAutoAdvance());
      },
      story: this.story,
      onFast: () => {
        audioDirector.playClick();
        this.story.toggle();
        this.scheduleAutoAdvance();
      },
      onAuto: () => {
        audioDirector.playClick();
        settings.autoAdvance = this.story.fast.value || !settings.autoAdvance;
        this.story.fast.value = false;
        this.scheduleAutoAdvance();
      },
      onHistory: () => {
        audioDirector.playClick();
        this.openHistory();
      },
      questSummary: this.questSummary,
      questsAvailable: this.questsAvailable,
      onQuests: () => this.openQuests(),
      notice: this.notice,
      interactLabel: this.interactLabel,
      interactAvailable: this.interactAvailable,
      attackLabel: this.attackLabel,
      attackAvailable: this.attackAvailable,
      attackState: this.attackState,
      backstabDisguised: this.backstabDisguised,
      attackHidden: this.attackHidden,
      sneakOn: this.sneakOn,
      sneakReady: this.sneakReady,
      sneakHint: this.sneakHint,
      disguiseVisible: this.disguiseVisible,
      disguiseName: this.disguiseName,
      disguiseClock: this.disguiseClock,
      disguiseCritical: this.disguiseCritical,
      actionHidden: this.actionHidden,
      overlayOpen: this.overlayOpen,
      onMenu: () => {
        audioDirector.playClick();
        this.openMenu();
      },
      onMap: () => {
        audioDirector.playClick();
        if (this.mapOpen) this.closeMap();
        else this.openMapForHud();
      },
      onInteract: () => this.interact(),
      onAttack: () => this.attack(),
      onSneak: () => this.toggleSneak(),
      trackActive: this.trackActive,
      trackAvailable: this.trackAvailable,
      onTrack: () => this.onTrackAction(),
      makeIcon: (key, size, tint) => this.add.image(0, 0, key).setOrigin(0, 0).setDisplaySize(size, size).setTint(tint),
    });
  }}
