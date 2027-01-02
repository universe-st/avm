import type { EnemyFieldDef } from '../../explore/types';

export const YANGXIN_ENEMIES: EnemyFieldDef = {
  "patrols": [
    {
      "id": "yield.south.west",
      "kind": "eunuch",
      "at": [
        17,
        50
      ],
      "facing": "right",
      "role": "yield",
      "speed": 0,
      "pauseMs": 2800,
      "scanDeg": 0,
      "vision": {
        "fovDeg": 60,
        "rangeTiles": 3
      },
      "yieldTo": [
        "jiangfei"
      ],
      "label": "宫廷太监"
    },
    {
      "id": "yield.south.east",
      "kind": "eunuch",
      "at": [
        23,
        50
      ],
      "facing": "left",
      "role": "yield",
      "speed": 0,
      "pauseMs": 2800,
      "scanDeg": 0,
      "vision": {
        "fovDeg": 60,
        "rangeTiles": 3
      },
      "yieldTo": [
        "jiangfei"
      ],
      "label": "宫廷太监"
    },
    {
      "id": "yield.front.west",
      "kind": "guard",
      "at": [
        15,
        43
      ],
      "facing": "right",
      "role": "yield",
      "speed": 0,
      "pauseMs": 2800,
      "scanDeg": 0,
      "vision": {
        "fovDeg": 60,
        "rangeTiles": 3
      },
      "yieldTo": [
        "jiangfei"
      ],
      "label": "金吾卫"
    },
    {
      "id": "yield.front.east",
      "kind": "guard",
      "at": [
        24,
        43
      ],
      "facing": "left",
      "role": "yield",
      "speed": 0,
      "pauseMs": 2800,
      "scanDeg": 0,
      "vision": {
        "fovDeg": 60,
        "rangeTiles": 3
      },
      "yieldTo": [
        "jiangfei"
      ],
      "label": "金吾卫"
    },
    {
      "id": "yield.west",
      "kind": "eunuch",
      "at": [
        7,
        25
      ],
      "facing": "down",
      "role": "yield",
      "speed": 0,
      "pauseMs": 2800,
      "scanDeg": 0,
      "vision": {
        "fovDeg": 60,
        "rangeTiles": 3
      },
      "yieldTo": [
        "jiangfei"
      ],
      "label": "宫廷太监"
    },
    {
      "id": "scrutiny.center",
      "kind": "eunuch",
      "role": "scrutiny",
      "path": [
        [
          18,
          26
        ],
        [
          23,
          26
        ]
      ],
      "speed": 75,
      "pauseMs": 2800,
      "scanDeg": 30,
      "vision": {
        "fovDeg": 64,
        "rangeTiles": 3.7
      },
      "label": "内廷眼线"
    },
    {
      "id": "scrutiny.west",
      "kind": "eunuch",
      "role": "scrutiny",
      "path": [
        [
          9,
          32
        ],
        [
          9,
          38
        ]
      ],
      "speed": 68,
      "pauseMs": 3000,
      "scanDeg": 25,
      "vision": {
        "fovDeg": 60,
        "rangeTiles": 3.3
      },
      "label": "内廷眼线"
    },
    {
      "id": "scrutiny.east",
      "kind": "eunuch",
      "role": "scrutiny",
      "path": [
        [
          30,
          37
        ],
        [
          30,
          42
        ]
      ],
      "speed": 68,
      "pauseMs": 3000,
      "scanDeg": 25,
      "vision": {
        "fovDeg": 60,
        "rangeTiles": 3.3
      },
      "label": "内廷眼线"
    }
  ],
  "abilities": []
};
