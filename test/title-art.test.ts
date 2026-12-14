import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { BUNDLES } from '../src/assets/bundles';
import { TITLE_ART } from '../src/assets/keys';
import { execFileSync } from 'node:child_process';
import { expect, it } from 'vitest';

// 直接读打包用的 WebP。取色区对应 ART-STYLE §4 的角色锚点，容许压缩色差。
it('D01 · 标题保留矿工红光、天蓝小白和金殿，下缘给菜单留暗区', () => {
  const data = execFileSync('python3', ['-c', `
import json
from PIL import Image
with Image.open('public/assets/img/title/title_dream.webp') as image:
    rgb = image.convert('RGB')
    def count(box, color):
        return sum(n for n, pixel in rgb.crop(box).getcolors(100000) if color(*pixel))
    print(json.dumps({
        'size': image.size,
        'eye': count((530,425,596,480), lambda r,g,b: r>175 and g<85),
        'spirit': count((574,940,648,1058), lambda r,g,b: b>200 and b-r>65 and g>150),
        'palace': count((340,690,766,899), lambda r,g,b: r-b>75 and r>165),
        'bottom': max(high for _,high in rgb.crop((50,1390,1030,1900)).getextrema()),
    }))
`], { encoding: 'utf8' });
  const art = JSON.parse(data);
  expect(art.size).toEqual([1080, 1920]);
  expect(art.eye).toBeGreaterThan(700);
  expect(art.spirit).toBeGreaterThan(4000);
  expect(art.palace).toBeGreaterThan(18000);
  expect(art.bottom).toBeLessThan(85);
});

it('D02 · 默认 key 逐字节保留 5a45e86 原图，梦境图和图集只随标题包释放', () => {
  const byKey = new Map(BUNDLES.title.assets.map(a => [a.key, a]));
  const original = byKey.get(TITLE_ART.background)!;
  expect(original.url).toBe('assets/img/title/title_bg.webp');
  expect(createHash('sha256').update(readFileSync(`public/${original.url}`)).digest('hex'))
    .toBe('8020d26467598c75d8f4e3b68a0440737c441034d9891334601fcb82ef351db9');
  expect(byKey.get(TITLE_ART.dream)?.url).toBe('assets/img/title/title_dream.webp');
  expect(byKey.get(TITLE_ART.layers)?.url).toBe('assets/img/title/title_layers.webp');
  expect(BUNDLES.title.persistent).toBeFalsy();
});

it('D02 · 近景已补掉原本的小白，独立裁片有蓝光，额外图集小于 40 KiB', () => {
  const path = 'public/assets/img/title/title_layers.webp';
  expect(readFileSync(path).byteLength).toBeLessThan(40 * 1024);
  const info = execFileSync('python3', ['-c', `
from PIL import Image
import sys,json
im = Image.open(sys.argv[1]).convert('RGBA')
def highlights(box):
    return sum(n for n,(r,g,b,a) in im.crop(box).getcolors(100000) if a>180 and b>220 and g>190)
print(json.dumps([im.size, highlights((134,64,200,164)), highlights((252,220,364,364))]))
`, path], { encoding: 'utf8' });
  const [size, residue, spirit] = JSON.parse(info);
  expect(size).toEqual([480, 432]);
  expect(residue).toBeLessThan(100);
  expect(spirit).toBeGreaterThan(1500);
});

it('D02 · 每次进入标题重取正式进度，和菜单共用快照，减弱时跳过所有图层 tween', () => {
  const scene = readFileSync('src/scenes/title-scene.ts', 'utf8');
  expect(scene).toMatch(/override create\(\): void \{\s*applyCamera\(this\);\s*this.progress = loadProgress\(\);/);
  expect(scene).toContain('const dream = this.progress !== null && this.textures.exists(TITLE_ART.dream)');
  expect(scene).toMatch(/const progress = this.progress;\s*const menu = titleMenuLayout\(progress\)/);
  expect(scene).toContain('this.events.once(Phaser.Scenes.Events.SHUTDOWN');
  expect(scene).toContain("media.removeEventListener('change', refresh)");
  const art = readFileSync('src/ui/title-backdrop.ts', 'utf8');
  expect(art).toContain('dream ? TITLE_ART.dream : TITLE_ART.background');
  expect(art).toContain('if (reduced) return result;');
  expect(art.indexOf('if (reduced)')).toBeLessThan(art.indexOf('scene.tweens.add('));
  expect(art).toMatch(/if \(!dream \|\| !scene.textures.exists\(TITLE_ART.layers\)\) return result;/);
});
