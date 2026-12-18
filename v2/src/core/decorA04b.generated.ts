// 由 scripts/import-decor-a04b.mjs 生成，勿手改。
// 数据源：A-04b 交付页 deco-a04b-atlas@2x.json；坐标已按 §3.2 / §8.2 换算为 1x。

export interface DecorA04bArt {
  /** 去掉 deco- 前缀的 manifest id：<set>-<nn> */
  id: string;
  set: string;
  label: string;
  /** 占地格数（只用于碰撞 / 阴影 / 深度） */
  fw: number;
  fh: number;
  /** 1x 裁切宽高（世界像素） */
  w: number;
  h: number;
  /** 1x 裁切图内支点偏移 */
  ax: number;
  ay: number;
  /** 1x 裁切框（相对 80×96 设计格） */
  trim: { x: number; y: number; w: number; h: number };
}

export const DECOR_A04B_ART: Record<string, DecorA04bArt> = {
  "autumn-01": {
    "id": "autumn-01",
    "set": "autumn",
    "label": "晒匾架",
    "fw": 2,
    "fh": 2,
    "w": 53,
    "h": 62,
    "ax": 26,
    "ay": 62,
    "trim": {
      "x": 14,
      "y": 30,
      "w": 53,
      "h": 62
    }
  },
  "autumn-02": {
    "id": "autumn-02",
    "set": "autumn",
    "label": "辣椒串",
    "fw": 1,
    "fh": 2,
    "w": 51,
    "h": 70,
    "ax": 25,
    "ay": 70,
    "trim": {
      "x": 15,
      "y": 22,
      "w": 51,
      "h": 70
    }
  },
  "autumn-03": {
    "id": "autumn-03",
    "set": "autumn",
    "label": "玉米垛",
    "fw": 1,
    "fh": 1,
    "w": 37,
    "h": 59,
    "ax": 18,
    "ay": 59,
    "trim": {
      "x": 22,
      "y": 33,
      "w": 37,
      "h": 59
    }
  },
  "autumn-04": {
    "id": "autumn-04",
    "set": "autumn",
    "label": "南瓜堆",
    "fw": 1,
    "fh": 1,
    "w": 45,
    "h": 37,
    "ax": 22,
    "ay": 37,
    "trim": {
      "x": 18,
      "y": 55,
      "w": 45,
      "h": 37
    }
  },
  "autumn-05": {
    "id": "autumn-05",
    "set": "autumn",
    "label": "谷筐",
    "fw": 1,
    "fh": 1,
    "w": 35,
    "h": 34,
    "ax": 17,
    "ay": 34,
    "trim": {
      "x": 23,
      "y": 58,
      "w": 35,
      "h": 34
    }
  },
  "autumn-06": {
    "id": "autumn-06",
    "set": "autumn",
    "label": "簸箕",
    "fw": 1,
    "fh": 1,
    "w": 45,
    "h": 31,
    "ax": 22,
    "ay": 31,
    "trim": {
      "x": 18,
      "y": 61,
      "w": 45,
      "h": 31
    }
  },
  "bamboo-01": {
    "id": "bamboo-01",
    "set": "bamboo",
    "label": "新篁",
    "fw": 2,
    "fh": 2,
    "w": 64,
    "h": 73,
    "ax": 31,
    "ay": 73,
    "trim": {
      "x": 9,
      "y": 19,
      "w": 64,
      "h": 73
    }
  },
  "bamboo-02": {
    "id": "bamboo-02",
    "set": "bamboo",
    "label": "竹篱",
    "fw": 2,
    "fh": 1,
    "w": 53,
    "h": 36,
    "ax": 26,
    "ay": 36,
    "trim": {
      "x": 14,
      "y": 56,
      "w": 53,
      "h": 36
    }
  },
  "bamboo-03": {
    "id": "bamboo-03",
    "set": "bamboo",
    "label": "石笋",
    "fw": 1,
    "fh": 1,
    "w": 25,
    "h": 64,
    "ax": 12,
    "ay": 64,
    "trim": {
      "x": 28,
      "y": 28,
      "w": 25,
      "h": 64
    }
  },
  "bamboo-04": {
    "id": "bamboo-04",
    "set": "bamboo",
    "label": "竹笕",
    "fw": 2,
    "fh": 1,
    "w": 51,
    "h": 56,
    "ax": 25,
    "ay": 56,
    "trim": {
      "x": 15,
      "y": 36,
      "w": 51,
      "h": 56
    }
  },
  "bamboo-05": {
    "id": "bamboo-05",
    "set": "bamboo",
    "label": "竹灯",
    "fw": 1,
    "fh": 1,
    "w": 35,
    "h": 58,
    "ax": 12,
    "ay": 58,
    "trim": {
      "x": 28,
      "y": 34,
      "w": 35,
      "h": 58
    }
  },
  "bamboo-06": {
    "id": "bamboo-06",
    "set": "bamboo",
    "label": "竹榻",
    "fw": 2,
    "fh": 1,
    "w": 49,
    "h": 26,
    "ax": 24,
    "ay": 26,
    "trim": {
      "x": 16,
      "y": 66,
      "w": 49,
      "h": 26
    }
  },
  "chess-01": {
    "id": "chess-01",
    "set": "chess",
    "label": "棋桌",
    "fw": 2,
    "fh": 2,
    "w": 51,
    "h": 41,
    "ax": 25,
    "ay": 41,
    "trim": {
      "x": 15,
      "y": 51,
      "w": 51,
      "h": 41
    }
  },
  "chess-02": {
    "id": "chess-02",
    "set": "chess",
    "label": "蒲团",
    "fw": 1,
    "fh": 1,
    "w": 35,
    "h": 23,
    "ax": 17,
    "ay": 23,
    "trim": {
      "x": 23,
      "y": 69,
      "w": 35,
      "h": 23
    }
  },
  "chess-03": {
    "id": "chess-03",
    "set": "chess",
    "label": "茶炉",
    "fw": 1,
    "fh": 1,
    "w": 33,
    "h": 66,
    "ax": 16,
    "ay": 66,
    "trim": {
      "x": 24,
      "y": 26,
      "w": 33,
      "h": 66
    }
  },
  "chess-04": {
    "id": "chess-04",
    "set": "chess",
    "label": "灯笼",
    "fw": 1,
    "fh": 1,
    "w": 37,
    "h": 62,
    "ax": 12,
    "ay": 62,
    "trim": {
      "x": 28,
      "y": 30,
      "w": 37,
      "h": 62
    }
  },
  "chess-05": {
    "id": "chess-05",
    "set": "chess",
    "label": "棋谱架",
    "fw": 1,
    "fh": 1,
    "w": 37,
    "h": 44,
    "ax": 18,
    "ay": 44,
    "trim": {
      "x": 22,
      "y": 48,
      "w": 37,
      "h": 44
    }
  },
  "chess-06": {
    "id": "chess-06",
    "set": "chess",
    "label": "酒瓮",
    "fw": 1,
    "fh": 1,
    "w": 33,
    "h": 49,
    "ax": 16,
    "ay": 49,
    "trim": {
      "x": 24,
      "y": 43,
      "w": 33,
      "h": 49
    }
  },
  "flowers-01": {
    "id": "flowers-01",
    "set": "flowers",
    "label": "花架",
    "fw": 2,
    "fh": 2,
    "w": 53,
    "h": 64,
    "ax": 26,
    "ay": 64,
    "trim": {
      "x": 14,
      "y": 28,
      "w": 53,
      "h": 64
    }
  },
  "flowers-02": {
    "id": "flowers-02",
    "set": "flowers",
    "label": "陶盆",
    "fw": 1,
    "fh": 1,
    "w": 25,
    "h": 52,
    "ax": 12,
    "ay": 52,
    "trim": {
      "x": 28,
      "y": 40,
      "w": 25,
      "h": 52
    }
  },
  "flowers-03": {
    "id": "flowers-03",
    "set": "flowers",
    "label": "藤蔓",
    "fw": 1,
    "fh": 2,
    "w": 31,
    "h": 74,
    "ax": 15,
    "ay": 74,
    "trim": {
      "x": 25,
      "y": 18,
      "w": 31,
      "h": 74
    }
  },
  "flowers-04": {
    "id": "flowers-04",
    "set": "flowers",
    "label": "菜畦",
    "fw": 2,
    "fh": 1,
    "w": 55,
    "h": 26,
    "ax": 27,
    "ay": 26,
    "trim": {
      "x": 13,
      "y": 66,
      "w": 55,
      "h": 26
    }
  },
  "flowers-05": {
    "id": "flowers-05",
    "set": "flowers",
    "label": "香草束",
    "fw": 1,
    "fh": 1,
    "w": 51,
    "h": 63,
    "ax": 25,
    "ay": 63,
    "trim": {
      "x": 15,
      "y": 29,
      "w": 51,
      "h": 63
    }
  },
  "flowers-06": {
    "id": "flowers-06",
    "set": "flowers",
    "label": "蜂箱",
    "fw": 1,
    "fh": 1,
    "w": 39,
    "h": 57,
    "ax": 19,
    "ay": 57,
    "trim": {
      "x": 21,
      "y": 35,
      "w": 39,
      "h": 57
    }
  },
  "moss-01": {
    "id": "moss-01",
    "set": "moss",
    "label": "苔石",
    "fw": 2,
    "fh": 2,
    "w": 54,
    "h": 35,
    "ax": 26,
    "ay": 35,
    "trim": {
      "x": 14,
      "y": 57,
      "w": 54,
      "h": 35
    }
  },
  "moss-02": {
    "id": "moss-02",
    "set": "moss",
    "label": "涌泉",
    "fw": 2,
    "fh": 2,
    "w": 59,
    "h": 26,
    "ax": 29,
    "ay": 26,
    "trim": {
      "x": 11,
      "y": 66,
      "w": 59,
      "h": 26
    }
  },
  "moss-03": {
    "id": "moss-03",
    "set": "moss",
    "label": "石臼",
    "fw": 1,
    "fh": 1,
    "w": 40,
    "h": 51,
    "ax": 18,
    "ay": 51,
    "trim": {
      "x": 22,
      "y": 41,
      "w": 40,
      "h": 51
    }
  },
  "moss-04": {
    "id": "moss-04",
    "set": "moss",
    "label": "汀步",
    "fw": 2,
    "fh": 1,
    "w": 59,
    "h": 30,
    "ax": 29,
    "ay": 30,
    "trim": {
      "x": 11,
      "y": 62,
      "w": 59,
      "h": 30
    }
  },
  "moss-05": {
    "id": "moss-05",
    "set": "moss",
    "label": "石灯",
    "fw": 1,
    "fh": 1,
    "w": 27,
    "h": 59,
    "ax": 13,
    "ay": 59,
    "trim": {
      "x": 27,
      "y": 33,
      "w": 27,
      "h": 59
    }
  },
  "moss-06": {
    "id": "moss-06",
    "set": "moss",
    "label": "水缸",
    "fw": 1,
    "fh": 1,
    "w": 38,
    "h": 50,
    "ax": 18,
    "ay": 50,
    "trim": {
      "x": 22,
      "y": 42,
      "w": 38,
      "h": 50
    }
  }
};

export const DECOR_A04B_ASSET_KEYS: readonly string[] = [
  "deco-autumn-01",
  "deco-autumn-02",
  "deco-autumn-03",
  "deco-autumn-04",
  "deco-autumn-05",
  "deco-autumn-06",
  "deco-bamboo-01",
  "deco-bamboo-02",
  "deco-bamboo-03",
  "deco-bamboo-04",
  "deco-bamboo-05",
  "deco-bamboo-06",
  "deco-chess-01",
  "deco-chess-02",
  "deco-chess-03",
  "deco-chess-04",
  "deco-chess-05",
  "deco-chess-06",
  "deco-flowers-01",
  "deco-flowers-02",
  "deco-flowers-03",
  "deco-flowers-04",
  "deco-flowers-05",
  "deco-flowers-06",
  "deco-moss-01",
  "deco-moss-02",
  "deco-moss-03",
  "deco-moss-04",
  "deco-moss-05",
  "deco-moss-06"
];
