import type { FirstBattleTalkLine } from './ch01-first-battle';

/** 5-C：命中后的插话、场外号令及极限闪避后的撤离。 */
export const CHU_HIT_LINES: readonly FirstBattleTalkLine[] = [
  { speaker: '周全', tone: 'zhou', portraitEmotion: 'shocked', text: '这家伙后面长眼睛的吗？！胳膊肘还能往后拐着劈？！' },
  { speaker: '小白', tone: 'xiaobai', text: '确认：精英级矿工采用全向伺服关节与强化外甲，常规背袭难以一击瓦解。保持距离，注意规避双锯重斩！' },
];

export const CHU_ORDER_LINES: readonly FirstBattleTalkLine[] = [
  { speaker: '郑卿', tone: 'zheng', portraitEmotion: 'frown', text: '斩了这妖人！' },
];

export const CHU_EXTRACTION_LINES: readonly FirstBattleTalkLine[] = [
  { speaker: '周全', tone: 'zhou', portraitEmotion: 'shocked', text: '（奇怪……我什么时候反应这么快了？）' },
  { speaker: '小白', tone: 'xiaobai', text: '警告！敌方精英单元已进入过载清除态，且周边护卫正在合围。继续滞留将导致意识载体不可逆损伤！' },
  { speaker: '小白', tone: 'xiaobai', text: '紧急指令：强制脱离当前梦域——执行！' },
  { speaker: '周全', tone: 'zhou', portraitEmotion: 'shocked', text: '等等老郑还——！' },
];
