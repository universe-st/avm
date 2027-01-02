import type { GuideDef } from '../../explore/types';

/** 两廊见闻完全可选，不在卷宗中预告未遇到的人物或强制补课。 */
export const YANGXIN_GUIDE: GuideDef = {
  stages: [{
    id: 'court', questId: 'yangxin.court', questTitle: '穿过前院',
    objective: '穿过前院，前往养心殿中庭寻找郑卿',
    when: { all: [{ field: 'openingSeen', eq: true }, { field: 'courtyardDone', ne: true }] },
    target: { point: 'courtyard' }, targetLabel: '丹陛玉院',
  }],
  completed: { field: 'courtyardDone', eq: true },
};
