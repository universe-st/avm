import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { BUNDLES } from '../src/assets/bundles';
import { UI_ICON_KEYS } from '../src/assets/keys';
import { starterRun } from '../src/rpg/run-state';
import { attributeCards } from '../src/ui/rpg-menu-model';

describe('D05a 手机图标', () => {
  it('按属性键绑定七个不同图形，攻防和战斗使用同一符号', () => {
    const run = starterRun();
    expect(attributeCards(run, run.party[0]!).map(card => card.iconKey)).toEqual([
      UI_ICON_KEYS.life, UI_ICON_KEYS.attack, UI_ICON_KEYS.guard, UI_ICON_KEYS.dodge,
      UI_ICON_KEYS.crit, UI_ICON_KEYS.speed, UI_ICON_KEYS.will,
    ]);
  });

  it('缩到 16px 后保留可见笔画，单色掩模依然可区分', () => {
    const icons = ['life', 'attack', 'guard', 'dodge', 'crit', 'speed', 'will', 'buff', 'thrust', 'backstab'] as const;
    const files = icons.map(id => {
      const asset = BUNDLES.core.assets.find(entry => entry.key === UI_ICON_KEYS[id]);
      expect(asset?.kind).toBe('image');
      return `public/${asset!.url}`;
    });
    execFileSync('python3', ['-c', `
from PIL import Image
import sys
masks = {}
for path in sys.argv[1:]:
    image = Image.open(path)
    assert image.size == (96, 96) and image.mode == 'RGBA', path
    alpha = image.getchannel('A').resize((16,16), Image.Resampling.LANCZOS)
    mask = {i for i in range(256) if alpha.getpixel((i%16,i//16)) >= 96}
    assert len(mask) >= 30, (path, len(mask))
    for other, prev in masks.items():
        assert len(mask ^ prev) >= 24, (path, other)
    masks[path] = mask
`, ...files]);
  });

  it('攻击键跟随状态换纹理，失去目标和场景销毁时收回锁定标', () => {
    const hud = readFileSync('src/ui/ch01-kitchen-hud.ts', 'utf8');
    expect(hud).toContain("icon.setTexture(state === 'backstab' ? UI_ICON_KEYS.backstab : UI_ICON_KEYS.attack)");
    // 2026-12-20 邮件 260-A：锁定角标/脚底环随锁定反馈一起收进公共控制器。
    const controller = readFileSync('src/world/explore-attack-controller.ts', 'utf8');
    expect(controller).toContain('lock.setPosition(pose.lockX, pose.lockY).setVisible(true)');
    expect(controller).toContain('this.lock?.setVisible(false)');
    expect(controller).toContain('this.lock?.destroy()');
  });
});
