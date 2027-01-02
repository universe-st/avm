import type Phaser from 'phaser';
import { ref } from '@phaser-mvvm/core';
import type { ModalHandle } from '@phaser-mvvm/phaser';
import { getViewportPlan } from '../../../app/viewport';
import { audioDirector } from '../../../audio/audio-director';
import { bgmManager } from '../../../audio/bgm-manager';
import { LAYERS, SCREEN_LAYERS } from '../../../render/layers';
import type { SequenceActor, SequenceCue, SequenceVideo } from '../../../story/sequence';
import { playCutsceneVideo, type CutsceneVideoHandle } from '../../../ui/cutscene-video';
import { EmotionBubble } from '../../../ui/emotion-bubble';
import { openStoryChoice } from '../../../ui/story-choice';
import { flashCut, ScriptCamera, screenRect, worldBurst } from '../../cues';
import type { FeatureContext, FeatureStage } from '../../types';
import { SequenceCast } from './actors';
import type { SequencePresentation } from './index';

/** 在演员所在的真实地图上演出，永远不改镜头倍率。待机、剧情、CG 同生命周期。 */
export function presentSequence(stage: FeatureStage, ctx: FeatureContext, actors: readonly SequenceActor[]): SequencePresentation {
  const { scene, player, reduced } = stage;
  const cast = new SequenceCast(stage, ctx, actors);
  const camera = new ScriptCamera({ scene, getPlayer: () => player, reduced: () => reduced });
  const bubble = new EmotionBubble(scene, reduced);
  const remaining = ref(0);
  const overlays = new Set<Phaser.GameObjects.GameObject>();
  let timeout: Phaser.Time.TimerEvent | null = null;
  let modal: ModalHandle | null = null;
  let movie: CutsceneVideoHandle | null = null;
  let dead = false;
  let currentChoice: string | null = null;
  const live = () => !dead && stage.isAlive();
  const tick = (_time: number, delta: number) => {
    if (!live()) return;
    if (timeout && currentChoice) remaining.value = timeout.getRemaining();
    cast.tick(Math.min(100, delta));
  };
  scene.events.on('update', tick);

  function cancel(): void {
    timeout?.remove(false);
    timeout = null;
  }
  function wait(ms: number, done: () => void): void {
    cancel();
    timeout = scene.time.delayedCall(ms, () => {
      timeout = null;
      if (live()) done();
    });
  }
  function clearOverlays(): void {
    for (const o of overlays) {
      scene.tweens.killTweensOf(o);
      o.destroy();
    }
    overlays.clear();
  }
  function still(video: SequenceVideo, done: () => void): void {
    if (!scene.textures.exists(video.poster)) return done();
    const { designWidth: w, designHeight: h } = getViewportPlan();
    overlays.add(screenRect(scene, { color: 0x1b1014, alpha: 1 }));
    const image = scene.add.image(w / 2, h / 2, video.poster).setDepth(SCREEN_LAYERS.cut + 1).setScrollFactor(0);
    image.setScale(Math.min(w / image.width, h / image.height));
    overlays.add(image);
    wait(1600, () => { clearOverlays(); done(); });
  }
  function effect(c: SequenceCue): void {
    const target = c.target ?? 'player';
    const head = cast.head(target);
    const pos = cast.position(target);
    const x = pos.x;
    const y = (head.y + pos.y) / 2;
    const pulse = (color: number, alpha: number) => flashCut(scene, { color, alpha, ms: 430, reduced });
    const burst = (color: number, radius: number) => worldBurst(scene, { x, y, radius, count: 20, color, reduced });
    switch (c.fx) {
      case 'flash': pulse(0xfff5dd, 0.86); break;
      case 'jolt':
        if (!reduced) scene.cameras.main.shake(175, 0.004);
        burst(0xffbd60, 104);
        break;
      case 'glint': worldBurst(scene, { x, y: head.y, color: 0xffec88, reduced, radius: 70 }); break;
      case 'alarm':
        pulse(0xdc1436, 0.24);
        burst(0xe44b5c, 110);
        burst(0x56c3ff, 78);
        break;
      case 'shatter': pulse(0xfffafa, 0.78); burst(0xffffff, 204); burst(0xffc773, 115); break;
      case 'smoke':
        for (let i = 0; i < 5 && !reduced; i++) {
          const puff = scene.add.circle(x + (i - 2) * 14, head.y, 13 + i * 2, 0xfffcf9, 0.8).setDepth(LAYERS.effects);
          scene.tweens.add({ targets: puff, y: head.y - 116 + i * 9, scale: 2, alpha: 0,
            duration: 670, delay: i * 62, onComplete: () => puff.destroy() });
        }
        break;
      case 'shade': overlays.add(screenRect(scene, { color: 0x15172f, alpha: 0.24, depth: LAYERS.effects - 1 })); break;
      case 'lattice': {
        const { designWidth: w, designHeight: h } = getViewportPlan();
        const g = scene.add.graphics().setScrollFactor(0).setDepth(LAYERS.effects);
        overlays.add(g);
        for (const edge of [0, w - 47]) {
          g.fillStyle(0x422429, 0.93).fillRect(edge, 0, 47, h);
          g.lineStyle(3, 0xc28b58, 0.95).strokeRect(edge + 5, 0, 37, h);
          for (let top = 12; top < h; top += 75) g.strokeRect(edge + 12, top, 23, 58);
        }
        break;
      }
      case 'blade': {
        const g = scene.add.graphics().setDepth(LAYERS.effects).setPosition(x + 25, y + 20);
        g.fillStyle(0x64ecff, 0.52).fillTriangle(0, -16, 116, -50, 9, 8);
        g.fillStyle(0xfcffff).fillTriangle(0, -10, 110, -47, 10, 3);
        if (!reduced) g.setScale(0.01);
        scene.tweens.add({ targets: g, scale: 1, duration: reduced ? 1 : 460, hold: 440,
          yoyo: true, onComplete: () => g.destroy() });
        break;
      }
    }
  }

  return {
    wait,
    cue(c) {
      if (c.clearFog) { cast.clear = true; stage.setFogVisible(false); }
      if (c.teleport) ctx.world.teleport(c.teleport);
      if (c.form !== undefined) stage.setForm(c.form);
      if (c.bgm === null) bgmManager.stop(0);
      else if (c.bgm) bgmManager.play(c.bgm, { hard: true });
      if (c.sfx) audioDirector.playSfxAt(c.sfx, { volume: 0.78, rate: 1 });
      for (const id of c.show ?? []) cast.show(id, true);
      for (const id of c.hide ?? []) cast.show(id, false);
      for (const move of c.move ?? []) cast.move(move.actor, move, move.face);
      if (c.tint) cast.tint(c.tint.actor, c.tint.color);
      cast.tick(0);
      if (c.camera) {
        const at = cast.destination(c.camera);
        camera.panCameraTo(at.x, at.y, c.camera.ms ?? 360);
      }
      if (c.fx) effect(c);
      if (c.gesture) {
        const head = cast.head(c.gesture.actor);
        bubble.show(c.gesture.emotion, head.x, head.y, 1300);
      }
    },
    choose(choice, done) {
      // 推进最后一页的点击不能穿透到新选项。
      wait(120, () => {
        currentChoice = choice.title;
        let picked = false;
        const pick = (id: string) => {
          if (!live() || picked) return;
          picked = true;
          cancel();
          currentChoice = null;
          modal = null;
          done(id);
        };
        const ms = choice.timeoutMs;
        if (ms) {
          remaining.value = ms;
          wait(ms, () => { modal?.close(); pick(choice.items[0]!.id); });
        }
        modal = openStoryChoice(stage.mvvm, {
          title: choice.title, items: choice.items, onPick: pick, autoFocus: !!ms,
          timeLimit: ms ? { totalMs: ms, remainingMs: () => remaining.value, label: '行动时机' } : undefined,
        });
      });
    },
    video(video, done) {
      clearOverlays();
      if (reduced || !scene.cache.video.exists(video.key)) return still(video, done);
      let failed = false;
      movie = playCutsceneVideo(scene, video.key, reason => {
        movie = null;
        if (!live()) return;
        cancel();
        if (reason === 'error' || failed) still(video, done);
        else done();
      });
      // 解码器卡在 playing 但不再发 ended/error 同样必须有出口。
      wait(video.maxMs, () => { failed = true; movie?.destroy(); });
    },
    finish(keepShot) {
      cancel();
      const obsolete = movie;
      movie = null;
      obsolete?.destroy();
      cast.settle();
      bubble.hide();
      clearOverlays();
      if (!keepShot) {
        if (cast.clear) stage.setFogVisible(true);
        cast.clear = false;
        cast.tick(0);
        if (camera.isDetached) camera.returnCameraToPlayer(true);
      }
    },
    destroy() {
      dead = true;
      scene.events.off('update', tick);
      cancel();
      modal?.close();
      movie?.destroy();
      clearOverlays();
      bubble.destroy();
      cast.destroy();
      camera.destroy();
    },
    debug: () => ({ choice: currentChoice, movie: !!movie, camera: camera.isDetached, clear: cast.clear }),
  };
}
