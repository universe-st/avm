import { execFileSync } from 'node:child_process';
import { expect, it } from 'vitest';

// 直接读打包用的 WebP。取色区对应 ART-STYLE §4 的角色锚点，容许压缩色差。
it('D01 · 标题保留矿工红光、天蓝小白和金殿，下缘给菜单留暗区', () => {
  const data = execFileSync('python3', ['-c', `
import json
from PIL import Image
with Image.open('public/assets/img/title/title_bg.webp') as image:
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
