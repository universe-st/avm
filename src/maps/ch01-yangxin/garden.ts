import type { GardenDef } from '../../explore/types';
import { characterDepth, LAYERS } from '../../render/layers';
import { YANGXIN_TERRAIN } from './assets';

export const YANGXIN_STANDEES = [
  {
    "name": "tree-bloom",
    "key": "img.map.ch01.cining.standee.treeBloom",
    "x": 1104.0,
    "y": 1152,
    "w": 600,
    "h": 475,
    "col": 11,
    "row": 11,
    "probes": [
      {
        "col": 11,
        "row": 11,
        "weight": 1
      }
    ]
  },
  {
    "name": "tree-bloom",
    "key": "img.map.ch01.cining.standee.treeBloom",
    "x": 2736.0,
    "y": 1152,
    "w": 600,
    "h": 475,
    "col": 28,
    "row": 11,
    "probes": [
      {
        "col": 28,
        "row": 11,
        "weight": 1
      }
    ]
  },
  {
    "name": "crane",
    "key": "img.map.ch01.kunning.standee.crane",
    "x": 1488.0,
    "y": 1056,
    "w": 160,
    "h": 217,
    "col": 15,
    "row": 10,
    "probes": [
      {
        "col": 15,
        "row": 10,
        "weight": 1
      }
    ]
  },
  {
    "name": "crane",
    "key": "img.map.ch01.kunning.standee.crane",
    "x": 2448.0,
    "y": 1056,
    "w": 160,
    "h": 217,
    "col": 25,
    "row": 10,
    "probes": [
      {
        "col": 25,
        "row": 10,
        "weight": 1
      }
    ]
  },
  {
    "name": "censer",
    "key": "img.map.ch01.kunning.standee.censer",
    "x": 1488.0,
    "y": 1536,
    "w": 192,
    "h": 200,
    "col": 15,
    "row": 15,
    "probes": [
      {
        "col": 15,
        "row": 15,
        "weight": 1
      }
    ]
  },
  {
    "name": "censer",
    "key": "img.map.ch01.kunning.standee.censer",
    "x": 2448.0,
    "y": 1536,
    "w": 192,
    "h": 200,
    "col": 25,
    "row": 15,
    "probes": [
      {
        "col": 25,
        "row": 15,
        "weight": 1
      }
    ]
  },
  {
    "name": "rockery",
    "key": "img.map.ch01.cining.standee.rockery",
    "x": 528.0,
    "y": 4128,
    "w": 240,
    "h": 192,
    "col": 5,
    "row": 42,
    "probes": [
      {
        "col": 5,
        "row": 42,
        "weight": 1
      }
    ]
  },
  {
    "name": "rockery",
    "key": "img.map.ch01.cining.standee.rockery",
    "x": 3312.0,
    "y": 4224,
    "w": 240,
    "h": 192,
    "col": 34,
    "row": 43,
    "probes": [
      {
        "col": 34,
        "row": 43,
        "weight": 1
      }
    ]
  },
  {
    "name": "tree-bloom",
    "key": "img.map.ch01.cining.standee.treeBloom",
    "x": 624.0,
    "y": 3456,
    "w": 480,
    "h": 380,
    "col": 6,
    "row": 35,
    "probes": [
      {
        "col": 6,
        "row": 35,
        "weight": 1
      }
    ]
  },
  {
    "name": "tree-bloom",
    "key": "img.map.ch01.cining.standee.treeBloom",
    "x": 3216.0,
    "y": 3552,
    "w": 480,
    "h": 380,
    "col": 33,
    "row": 36,
    "probes": [
      {
        "col": 33,
        "row": 36,
        "weight": 1
      }
    ]
  },
  {
    "name": "flowerpot",
    "key": "img.map.ch01.kunning.standee.flowerpot",
    "x": 528.0,
    "y": 2400,
    "w": 170,
    "h": 155,
    "col": 5,
    "row": 24,
    "probes": [
      {
        "col": 5,
        "row": 24,
        "weight": 1
      }
    ]
  },
  {
    "name": "flowerpot",
    "key": "img.map.ch01.kunning.standee.flowerpot",
    "x": 3408.0,
    "y": 2304,
    "w": 170,
    "h": 155,
    "col": 35,
    "row": 23,
    "probes": [
      {
        "col": 35,
        "row": 23,
        "weight": 1
      }
    ]
  },
  {
    "name": "flowerpot",
    "key": "img.map.ch01.kunning.standee.flowerpot",
    "x": 2352.0,
    "y": 4704,
    "w": 170,
    "h": 155,
    "col": 24,
    "row": 48,
    "probes": [
      {
        "col": 24,
        "row": 48,
        "weight": 1
      }
    ]
  },
  {
    "name": "peony",
    "key": "img.map.ch01.cining.standee.peonyMain",
    "x": 1488.0,
    "y": 4800,
    "w": 192,
    "h": 130,
    "col": 15,
    "row": 49,
    "probes": [
      {
        "col": 15,
        "row": 49,
        "weight": 1
      }
    ]
  },
  {
    "name": "peony",
    "key": "img.map.ch01.cining.standee.peonyMain",
    "x": 1584.0,
    "y": 4512,
    "w": 192,
    "h": 130,
    "col": 16,
    "row": 46,
    "probes": [
      {
        "col": 16,
        "row": 46,
        "weight": 1
      }
    ]
  },
  {
    "name": "peony",
    "key": "img.map.ch01.cining.standee.peonyMain",
    "x": 2256.0,
    "y": 4992,
    "w": 192,
    "h": 130,
    "col": 23,
    "row": 51,
    "probes": [
      {
        "col": 23,
        "row": 51,
        "weight": 1
      }
    ]
  },
  {
    "name": "lantern",
    "key": "img.map.ch01.cining.standee.lantern",
    "x": 1488.0,
    "y": 2400,
    "w": 130,
    "h": 222,
    "col": 15,
    "row": 24,
    "probes": [
      {
        "col": 15,
        "row": 24,
        "weight": 1
      }
    ]
  },
  {
    "name": "lantern",
    "key": "img.map.ch01.cining.standee.lantern",
    "x": 2352.0,
    "y": 2400,
    "w": 130,
    "h": 222,
    "col": 24,
    "row": 24,
    "probes": [
      {
        "col": 24,
        "row": 24,
        "weight": 1
      }
    ]
  },
  {
    "name": "lantern",
    "key": "img.map.ch01.cining.standee.lantern",
    "x": 1488.0,
    "y": 3168,
    "w": 130,
    "h": 222,
    "col": 15,
    "row": 32,
    "probes": [
      {
        "col": 15,
        "row": 32,
        "weight": 1
      }
    ]
  },
  {
    "name": "lantern",
    "key": "img.map.ch01.cining.standee.lantern",
    "x": 2352.0,
    "y": 3168,
    "w": 130,
    "h": 222,
    "col": 24,
    "row": 32,
    "probes": [
      {
        "col": 24,
        "row": 32,
        "weight": 1
      }
    ]
  },
  {
    "name": "lantern",
    "key": "img.map.ch01.cining.standee.lantern",
    "x": 1488.0,
    "y": 3936,
    "w": 130,
    "h": 222,
    "col": 15,
    "row": 40,
    "probes": [
      {
        "col": 15,
        "row": 40,
        "weight": 1
      }
    ]
  },
  {
    "name": "lantern",
    "key": "img.map.ch01.cining.standee.lantern",
    "x": 2352.0,
    "y": 3936,
    "w": 130,
    "h": 222,
    "col": 24,
    "row": 40,
    "probes": [
      {
        "col": 24,
        "row": 40,
        "weight": 1
      }
    ]
  },
  {
    "name": "lantern",
    "key": "img.map.ch01.cining.standee.lantern",
    "x": 1488.0,
    "y": 4704,
    "w": 130,
    "h": 222,
    "col": 15,
    "row": 48,
    "probes": [
      {
        "col": 15,
        "row": 48,
        "weight": 1
      }
    ]
  },
  {
    "name": "lantern",
    "key": "img.map.ch01.cining.standee.lantern",
    "x": 2352.0,
    "y": 4704,
    "w": 130,
    "h": 222,
    "col": 24,
    "row": 48,
    "probes": [
      {
        "col": 24,
        "row": 48,
        "weight": 1
      }
    ]
  },
  {
    "name": "menu",
    "key": "img.map.ch01.yangxin.standee.menu",
    "x": 3408.0,
    "y": 2688,
    "w": 272,
    "h": 228,
    "col": 35,
    "row": 27,
    "probes": [
      {
        "col": 35,
        "row": 27,
        "weight": 1
      }
    ]
  },
  {
    "name": "box",
    "key": "img.map.ch01.yangxin.standee.box",
    "x": 624.0,
    "y": 2880,
    "w": 272,
    "h": 202,
    "col": 6,
    "row": 29,
    "probes": [
      {
        "col": 6,
        "row": 29,
        "weight": 1
      }
    ]
  },
  {
    "name": "screen",
    "key": "img.map.ch01.yangxin.standee.screen",
    "x": 3072.0,
    "y": 2976,
    "w": 384,
    "h": 323,
    "col": 31,
    "row": 30,
    "probes": [
      {
        "col": 31,
        "row": 30,
        "weight": 1
      }
    ]
  },
  {
    "name": "window",
    "key": "img.map.ch01.yangxin.standee.window",
    "x": 1104.0,
    "y": 2208,
    "w": 288,
    "h": 234,
    "col": 11,
    "row": 22,
    "probes": [
      {
        "col": 11,
        "row": 22,
        "weight": 1
      }
    ]
  },
  {
    "name": "gate",
    "key": "img.map.ch01.yangxin.standee.gate",
    "x": 1968.0,
    "y": 2208,
    "w": 960,
    "h": 465,
    "col": 20,
    "row": 22,
    "probes": [
      {
        "col": 20,
        "row": 22,
        "weight": 1
      }
    ]
  }
];
export const YANGXIN_GARDEN: GardenDef = {
 tiles:YANGXIN_TERRAIN.map((b,i)=>({key:b.key,cols:20,rows:14,tileSize:96,origin:{x:(i%2)*1920,y:Math.floor(i/2)*1344}})),overhead:[],props:[],field:{
 standees:{items:YANGXIN_STANDEES,depth:(y)=>characterDepth(y,5376)},canopyNames:['tree-bloom'],treeOcclusionImmediateInReduced:true,
 petals:{style:'drifting',depth:LAYERS.background+5,skipWhenReduced:true,sources:[{x:1104,y:900,rx:300,ry:180,kind:'bloom'},{x:2736,y:900,rx:300,ry:180,kind:'bloom'}]}
 }};
