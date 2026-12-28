import type { FirstBattleTalkBeat, FirstBattleTalkLine } from './ch01-first-battle';

/**
 * 首次触发「梦域幻影 → 矿工」蚀变时的四句对话（用户 2026-12-28 原文）。
 *
 * 只播一次（设备级 `battle.minerInfiltration` 标记，跨周目不再播）；复用战斗场景的
 * 底部对话面板 + 立绘，不写新对话系统。
 */
const xiaobai = (text: string): FirstBattleTalkLine => ({
  speaker: '白色小精灵',
  text,
  tone: 'xiaobai',
});

const zhou = (
  text: string,
  portraitEmotion: FirstBattleTalkLine['portraitEmotion'],
): FirstBattleTalkLine => ({
  speaker: '周全',
  text,
  tone: 'zhou',
  portraitEmotion,
});

export const MINER_INFILTRATION_BEATS: readonly FirstBattleTalkBeat[] = [
  {
    kind: 'line',
    line: xiaobai('小心，矿工会侵蚀并伪装成梦域幻影的相貌。'),
  },
  {
    kind: 'line',
    line: zhou('这就有些棘手了……这些矿工伪造的幻影难道你认不出来？', 'frown'),
  },
  {
    kind: 'line',
    line: xiaobai('否认。但是非必要我并不会提醒你。你早晚要面对矿工，和他们的战斗能令你积累更多经验。'),
  },
  {
    kind: 'line',
    line: zhou('好吧……', 'awkward'),
  },
];
