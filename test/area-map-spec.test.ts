import { describe, expect, it } from 'vitest';
import {
  buildAreaMapSpec,
  facingWedgeRad,
  markerGroupCenter,
  pushGroupMarker,
  type AreaMapGroupMarker,
} from '../src/explore/area-map-spec';
import type { RoomDef } from '../src/map/types';

const room: RoomDef = {
  id: 'test.room',
  chapter: 'ch01',
  title: '测试',
  size: [8, 8],
  tileSize: 96,
  origin: { x: 0, y: 0 },
  ascii: Array.from({ length: 8 }, () => '########'),
  spawn: { at: [1, 1], facing: 'down' },
  interactables: [],
};

describe('area-map-spec 标记几何 helper', () => {
  it('markerGroupCenter 取包围盒中心格（floor((min+max)/2)），空组返回 null', () => {
    expect(markerGroupCenter(undefined)).toBeNull();
    expect(markerGroupCenter([])).toBeNull();
    expect(markerGroupCenter([[2, 3], [5, 7]])).toEqual({ col: 3, row: 5 });
    expect(markerGroupCenter([[1, 1], [2, 2], [3, 1]])).toEqual({ col: 2, row: 1 });
  });

  it('pushGroupMarker 整组未探索不画；有任一格已知则按整组包围盒中心画一个标记', () => {
    const markers: AreaMapGroupMarker<'door' | 'bridge'>[] = [];
    const knownSet = new Set(['2,3']);
    const known = (col: number, row: number): boolean => knownSet.has(`${col},${row}`);
    pushGroupMarker(markers, 'door', undefined, true, known);
    pushGroupMarker(markers, 'door', [], true, known);
    pushGroupMarker(markers, 'door', [[6, 6], [7, 7]], true, known);
    expect(markers).toEqual([]);
    // 只探索了组内一格 [2,3]，但中心按整组 [[2,3],[5,7]] 的包围盒算（含未探索的 [5,7]）。
    pushGroupMarker(markers, 'bridge', [[2, 3], [5, 7]], false, known);
    expect(markers).toEqual([{ kind: 'bridge', col: 3, row: 5, open: false }]);
  });
});

describe('buildAreaMapSpec 通用规格组装', () => {
  it('原样传递 room/explored/terrain/zones/markers/player，并由 facingWedge 算朝向', () => {
    const explored = new Set(['1,1']);
    const blocks = [{ key: 'terrain-0', col: 0, row: 0, cols: 4, rows: 4 }];
    const zones = [{ title: '西花院', rect: [1, 1, 3, 3] as const }];
    const markers = [{ kind: 'door' as const, col: 2, row: 2, open: true }];
    const player = { x: 123, y: 456 };
    const spec = buildAreaMapSpec({
      room,
      tile: 12,
      explored,
      terrain: { blocks },
      zones,
      markers,
      player,
      facing: 'left',
      facingWedge: facingWedgeRad,
    });
    expect(spec.room).toBe(room);
    expect(spec.tile).toBe(12);
    expect(spec.explored).toBe(explored);
    expect(spec.terrain.blocks).toBe(blocks);
    expect(spec.zones).toBe(zones);
    expect(spec.markers).toBe(markers);
    expect(spec.player).toBe(player);
    expect(spec.facingRad).toBe(Math.PI);
  });

  it('blocks 便捷入参自动包成 terrain.blocks；facingRad 显式值优先', () => {
    const blocks = [{ key: 'terrain-0', col: 0, row: 0, cols: 4, rows: 4 }];
    const spec = buildAreaMapSpec({
      room,
      tile: 10,
      explored: new Set(),
      blocks,
      facing: 'up',
      facingRad: 1.25,
      facingWedge: () => 0,
    });
    expect(spec.terrain.blocks).toBe(blocks);
    expect(spec.facingRad).toBe(1.25);
    expect(buildAreaMapSpec({ room, tile: 10, explored: new Set() }).facingRad).toBeUndefined();
  });
});

describe('facingWedgeRad', () => {
  it('八方向角度与原慈宁宫朝向扇形一致', () => {
    expect(facingWedgeRad('up')).toBe(-Math.PI / 2);
    expect(facingWedgeRad('upRight')).toBe(-Math.PI / 4);
    expect(facingWedgeRad('right')).toBe(0);
    expect(facingWedgeRad('downRight')).toBe(Math.PI / 4);
    expect(facingWedgeRad('down')).toBe(Math.PI / 2);
    expect(facingWedgeRad('downLeft')).toBe((Math.PI * 3) / 4);
    expect(facingWedgeRad('left')).toBe(Math.PI);
    expect(facingWedgeRad('upLeft')).toBe((-Math.PI * 3) / 4);
  });
});
