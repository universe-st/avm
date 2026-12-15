import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUNDLES } from '../src/assets/bundles';
import { PORTRAIT_ASSET_KEYS, RPG_UI_ASSET_KEYS } from '../src/assets/keys';
import { ZHOU_QUAN } from '../src/rpg/characters';
import { characterUiInfo } from '../src/ui/rpg-menu-model';

describe('D05b 角色档案与界面层次', () => {
  it('档案与头像、对话分键，只有周全有这张档案图', () => {
    const hero = characterUiInfo(ZHOU_QUAN.id);
    expect(hero.portraitKey).toBe(RPG_UI_ASSET_KEYS.profile.zhouQuan);
    expect(hero.avatarKey).toBe(RPG_UI_ASSET_KEYS.avatar.zhouQuan);
    expect(new Set([hero.avatarKey, hero.portraitKey, PORTRAIT_ASSET_KEYS.zhou]).size).toBe(3);
    expect(characterUiInfo('other').portraitKey).toBeUndefined();
  });

  it('core 档案图为两倍框宽高，保留透明外缘和头顶', () => {
    const profile = BUNDLES.core.assets.find(asset => asset.key === RPG_UI_ASSET_KEYS.profile.zhouQuan);
    expect(profile?.kind).toBe('image');
    execFileSync('python3', ['-c', `
from PIL import Image
import sys
im = Image.open(sys.argv[1])
assert im.mode == 'RGBA' and im.size == (448,560)
x,y,r,b = im.getchannel('A').point(lambda v: 255 if v>96 else 0).getbbox()
assert 0 < x < 60 and 0 < y < 24 and 388 < r < 448 and b == 560
`, `public/${profile!.url}`]);
  });

  it('装饰只附在卡头，保持零交互、静态、各自主题', () => {
    const ui = (name: string) => readFileSync(`src/ui/${name}.ts`, 'utf8');
    expect(ui('game-menu')).toContain("ornament: 'bookmark'");
    expect(ui('quest-panel')).toContain("ornament: 'scroll'");
    expect(ui('battle-ch01-modals')).toContain("ornament: 'scanner'");
    expect(ui('header-ornament')).toContain("position: 'absolute'");
    expect(ui('header-ornament')).not.toMatch(/interactive|tween|onActivate|0x[\da-f]{6}/i);
  });
});
