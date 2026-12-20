import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CH01_AFTER_HANDOFF } from '../src/story/ch01-after';
import { isForbiddenLineStart } from '../src/story/dialogue';
import { DialoguePlayer, paginateText } from '../src/story/dialogue-player';

function advanceAll(player: DialoguePlayer) {
  const events = [...player.start()];
  for (let guard = 0; guard < 100 && player.state.phase !== 'complete'; guard += 1) {
    events.push(...player.requestAdvance());
  }
  return events;
}

describe('分页稳定化：不拆 token、不以标点起行', () => {
  it.each([68, 44])('pageChars=%i 时 token 回拉后仍过行首禁则且不丢字', (pageChars) => {
    const text = `${'甲'.repeat(pageChars - 3)}99.7%。${'乙'.repeat(10)}`;
    const pages = paginateText(text, pageChars);
    expect(pages.join('')).toBe(text);
    expect(pages.length).toBeGreaterThan(1);
    for (const page of pages.slice(1)) {
      expect(isForbiddenLineStart(page[0] ?? '')).toBe(false);
      expect(page[0]).not.toBe('。');
    }
    for (const page of pages) {
      expect(page.length).toBeLessThanOrEqual(pageChars + 8);
    }
    // 「99.7%。」必须整体留在同一页，不被拆成「99.7」与「%。」。
    expect(pages.some((page) => page.includes('99.7%。'))).toBe(true);
  });

  it('大字档下同一句分多页时，只有 pageIndex=0 的 line 事件带首屏标记', () => {
    const line = CH01_AFTER_HANDOFF[10]!;
    expect(line.sfx).toBeTruthy();
    const player = new DialoguePlayer([line], { pageChars: 44, typeMs: 0 });
    const events = advanceAll(player).filter((event) => event.type === 'line');
    expect(events.length).toBeGreaterThan(1);
    expect(events.filter((event) => event.type === 'line' && event.pageIndex === 0)).toHaveLength(1);
    expect(events.map((event) => (event.type === 'line' ? event.pageIndex : -1))).toEqual(
      [...Array(events.length).keys()],
    );
  });

  it('三个消费场景都只在本行第一页执行一次性音效/立绘等表现型副作用', () => {
    const dorm = readFileSync('src/scenes/ch01-dorm-scene.ts', 'utf8');
    const kitchen = readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8');
    const battle = readFileSync('src/scenes/battle-ch01-scene.ts', 'utf8');
    const dormBlock = dorm.slice(dorm.indexOf("if (event.type === 'line') {"), dorm.indexOf("} else if (event.type === 'type') {"));
    expect(dormBlock).toContain('const firstPage = event.pageIndex === 0;');
    expect(dormBlock).toMatch(/if \(firstPage\) \{[\s\S]*applyLineCue\(event\.line\)/);
    const kitchenBlock = kitchen.slice(kitchen.indexOf("if (event.type === 'line') {"), kitchen.indexOf("} else if (event.type === 'type') {"));
    expect(kitchenBlock).toContain('const firstPage = event.pageIndex === 0;');
    expect(kitchenBlock).toMatch(/if \(firstPage\) \{[\s\S]*playSfxAt\(event\.line\.sfx/);
    const battleBlock = battle.slice(battle.indexOf("if (event.type === 'line') {"), battle.indexOf("} else if (event.type === 'type') {"));
    expect(battleBlock).toContain('if (event.pageIndex === 0) this.portrait?.alignForLine(event.line);');
  });
});
