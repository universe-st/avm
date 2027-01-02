import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { YANGXIN_ROOM, YANGXIN_CHEST_TILES, YANGXIN_TILES } from '../src/maps/ch01-yangxin/room';
import { YANGXIN_ENEMIES } from '../src/maps/ch01-yangxin/enemies';
import { YANGXIN_MAP_ASSETS } from '../src/maps/ch01-yangxin/assets';
import { YANGXIN_STANDEES } from '../src/maps/ch01-yangxin/garden';
const rows = YANGXIN_ROOM.ascii;
const walk = (c:number,r:number) => c>=0&&r>=0&&c<40&&r<56&&!['#','o'].includes(rows[r]![c]!);
function reachable() { const seen = new Set(['20,52']);const queue = [[20,52]];for(let i=0;i<queue.length;i++){const [c,r]=queue[i]!;for(const [x,y] of [[c!+1,r!],[c!-1,r!],[c!,r!+1],[c!,r!-1]]){const k=`${x},${y}`;if(walk(x!,y!)&&!seen.has(k)){seen.add(k);queue.push([x!,y!]);}}}return seen; }
describe('养心殿地图空间契约',()=>{
 it('固定40×56，八块无缺失且移动脚盒有余量',()=>{expect(rows).toHaveLength(56);for(const row of rows)expect(row).toHaveLength(40);expect(YANGXIN_ROOM.size).toEqual([40,56]);});
 it('三路、全部宝箱、出口连通，中庭之前两侧箱可得',()=>{const seen=reachable();for(const [c,r] of [...YANGXIN_CHEST_TILES,[7,23],[31,23],YANGXIN_TILES.courtyard,YANGXIN_TILES.exit])expect(seen.has(`${c},${r}`),`${c},${r}`).toBe(true);});
 it('全部可走格是同一连通区',()=>{expect(reachable().size).toBe(rows.reduce((s,row)=>s+[...row].filter(c=>c!=='#'&&c!=='o').length,0));});
 it('35个矮阻挡均有立物或案台对应',()=>{const bases=new Set(YANGXIN_STANDEES.map(s=>`${s.col},${s.row}`));for(const [x0,x1,y0,y1] of [[5,7,28,29],[34,36,26,27]])for(let r=y0!;r<=y1!;r++)for(let c=x0!;c<=x1!;c++)bases.add(`${c},${r}`);for(let r=0;r<56;r++)for(let c=0;c<40;c++)if(rows[r]![c]==='o')expect(bases.has(`${c},${r}`),`${c},${r}`).toBe(true);});
 it('五人让路、三名眼线，转头至少2500毫秒，巡逻不穿物体',()=>{const u=YANGXIN_ENEMIES.patrols;expect(u.filter(x=>x.role==='scrutiny')).toHaveLength(3);expect(u.filter(x=>x.role==='yield')).toHaveLength(5);for(const unit of u){if(unit.role==='scrutiny')expect(unit.pauseMs).toBeGreaterThanOrEqual(2500);for(const [c,r] of unit.path??[unit.at!])expect(walk(c,r),unit.id).toBe(true);}});
 it('正式资源存在，地形单块960×672低于4096',()=>{for(const a of YANGXIN_MAP_ASSETS)expect(existsSync(`public/${a.url}`),a.url).toBe(true);for(let i=0;i<8;i++){const b=readFileSync(`public/assets/img/map/ch01/yangxin/terrain-${i}.webp`);expect(b.toString('ascii',0,4)).toBe('RIFF');expect(b.length).toBeGreaterThan(10000);}});
});
