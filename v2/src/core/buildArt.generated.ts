// 由 scripts/import-build-assets.py 生成，勿手改。
// 数据源：A-02 atlas / A-04a world+scenery atlas / signs@1x；锚点为 1x 裁剪图像素偏移。

export interface BuildArtState {
  view: 'nw' | 'ne';
  flipX: boolean;
  ax: number;
  ay: number;
  signDx: number | null;
  signDy: number | null;
}

export interface BuildArtSign {
  key: string;
  file: string;
  w: number;
  h: number;
  ax: number;
  ay: number;
  text: string;
  kind: 'plaque' | 'banner';
}

export interface BuildArt {
  id: string;
  name: string;
  pack: 'A-02' | 'A-04a';
  w: number;
  h: number;
  overhangPx: number;
  views: Record<'nw' | 'ne', { file: string; w: number; h: number }>;
  states: Record<'nw' | 'ne' | 'nw_m' | 'ne_m', BuildArtState>;
  sign: BuildArtSign | null;
}

export interface DecorArt {
  set: string;
  name: string;
  file: string;
  fw: number;
  fh: number;
  w: number;
  h: number;
  ax: number;
  ay: number;
}

export const BUILD_ART: Record<string, BuildArt> = {
  "field": {
    "id": "field",
    "name": "田圃",
    "pack": "A-02",
    "w": 97,
    "h": 53,
    "overhangPx": 0,
    "views": {
      "nw": {
        "file": "build-field-nw.png",
        "w": 97,
        "h": 53
      },
      "ne": {
        "file": "build-field-ne.png",
        "w": 97,
        "h": 53
      }
    },
    "states": {
      "nw": {
        "view": "nw",
        "flipX": false,
        "ax": 48.0,
        "ay": 52.0,
        "signDx": null,
        "signDy": null
      },
      "ne": {
        "view": "ne",
        "flipX": false,
        "ax": 48.0,
        "ay": 52.0,
        "signDx": null,
        "signDy": null
      },
      "nw_m": {
        "view": "nw",
        "flipX": true,
        "ax": 48.0,
        "ay": 52.0,
        "signDx": null,
        "signDy": null
      },
      "ne_m": {
        "view": "ne",
        "flipX": true,
        "ax": 48.0,
        "ay": 52.0,
        "signDx": null,
        "signDy": null
      }
    },
    "sign": null
  },
  "inn": {
    "id": "inn",
    "name": "歇山客栈",
    "pack": "A-02",
    "w": 169,
    "h": 156,
    "overhangPx": 4,
    "views": {
      "nw": {
        "file": "build-inn-nw.png",
        "w": 169,
        "h": 156
      },
      "ne": {
        "file": "build-inn-ne.png",
        "w": 169,
        "h": 156
      }
    },
    "states": {
      "nw": {
        "view": "nw",
        "flipX": false,
        "ax": 84.0,
        "ay": 155.0,
        "signDx": -35.84,
        "signDy": -54.08
      },
      "ne": {
        "view": "ne",
        "flipX": false,
        "ax": 84.0,
        "ay": 155.0,
        "signDx": -35.84,
        "signDy": -54.08
      },
      "nw_m": {
        "view": "nw",
        "flipX": true,
        "ax": 84.0,
        "ay": 155.0,
        "signDx": 35.84,
        "signDy": -54.08
      },
      "ne_m": {
        "view": "ne",
        "flipX": true,
        "ax": 84.0,
        "ay": 155.0,
        "signDx": 35.84,
        "signDy": -54.08
      }
    },
    "sign": {
      "key": "sign-xieshan",
      "file": "sign-xieshan.png",
      "w": 72,
      "h": 36,
      "ax": 36.0,
      "ay": 36.0,
      "text": "歇山",
      "kind": "plaque"
    }
  },
  "pen": {
    "id": "pen",
    "name": "兽舍",
    "pack": "A-02",
    "w": 117,
    "h": 96,
    "overhangPx": 20,
    "views": {
      "nw": {
        "file": "build-pen-nw.png",
        "w": 117,
        "h": 96
      },
      "ne": {
        "file": "build-pen-ne.png",
        "w": 116,
        "h": 96
      }
    },
    "states": {
      "nw": {
        "view": "nw",
        "flipX": false,
        "ax": 68.0,
        "ay": 94.0,
        "signDx": -24.0,
        "signDy": -30.0
      },
      "ne": {
        "view": "ne",
        "flipX": false,
        "ax": 48.0,
        "ay": 94.0,
        "signDx": -24.0,
        "signDy": -30.0
      },
      "nw_m": {
        "view": "nw",
        "flipX": true,
        "ax": 68.0,
        "ay": 94.0,
        "signDx": 24.0,
        "signDy": -30.0
      },
      "ne_m": {
        "view": "ne",
        "flipX": true,
        "ax": 48.0,
        "ay": 94.0,
        "signDx": 24.0,
        "signDy": -30.0
      }
    },
    "sign": {
      "key": "sign-shoushe",
      "file": "sign-shoushe.png",
      "w": 72,
      "h": 36,
      "ax": 36.0,
      "ay": 36.0,
      "text": "兽舍",
      "kind": "plaque"
    }
  },
  "lamp": {
    "id": "lamp",
    "name": "灯台",
    "pack": "A-02",
    "w": 33,
    "h": 67,
    "overhangPx": 0,
    "views": {
      "nw": {
        "file": "build-lamp-nw.png",
        "w": 33,
        "h": 67
      },
      "ne": {
        "file": "build-lamp-ne.png",
        "w": 33,
        "h": 67
      }
    },
    "states": {
      "nw": {
        "view": "nw",
        "flipX": false,
        "ax": 16.0,
        "ay": 68.0,
        "signDx": null,
        "signDy": null
      },
      "ne": {
        "view": "ne",
        "flipX": false,
        "ax": 16.0,
        "ay": 68.0,
        "signDx": null,
        "signDy": null
      },
      "nw_m": {
        "view": "nw",
        "flipX": true,
        "ax": 16.0,
        "ay": 68.0,
        "signDx": null,
        "signDy": null
      },
      "ne_m": {
        "view": "ne",
        "flipX": true,
        "ax": 16.0,
        "ay": 68.0,
        "signDx": null,
        "signDy": null
      }
    },
    "sign": null
  },
  "noodle": {
    "id": "noodle",
    "name": "面坊",
    "pack": "A-04a",
    "w": 93,
    "h": 109,
    "overhangPx": 6,
    "views": {
      "nw": {
        "file": "build-noodle-nw.png",
        "w": 93,
        "h": 109
      },
      "ne": {
        "file": "build-noodle-ne.png",
        "w": 93,
        "h": 109
      }
    },
    "states": {
      "nw": {
        "view": "nw",
        "flipX": false,
        "ax": 54.0,
        "ay": 107.0,
        "signDx": -21.12,
        "signDy": -39.44
      },
      "ne": {
        "view": "ne",
        "flipX": false,
        "ax": 38.0,
        "ay": 107.0,
        "signDx": 21.12,
        "signDy": -39.44
      },
      "nw_m": {
        "view": "nw",
        "flipX": true,
        "ax": 38.0,
        "ay": 107.0,
        "signDx": 21.12,
        "signDy": -39.44
      },
      "ne_m": {
        "view": "ne",
        "flipX": true,
        "ax": 54.0,
        "ay": 107.0,
        "signDx": -21.12,
        "signDy": -39.44
      }
    },
    "sign": {
      "key": "sign-mian",
      "file": "sign-mian.png",
      "w": 60,
      "h": 32,
      "ax": 30.0,
      "ay": 32.0,
      "text": "面",
      "kind": "plaque"
    }
  },
  "wood": {
    "id": "wood",
    "name": "木作坊",
    "pack": "A-04a",
    "w": 85,
    "h": 100,
    "overhangPx": 3,
    "views": {
      "nw": {
        "file": "build-wood-nw.png",
        "w": 85,
        "h": 100
      },
      "ne": {
        "file": "build-wood-ne.png",
        "w": 85,
        "h": 100
      }
    },
    "states": {
      "nw": {
        "view": "nw",
        "flipX": false,
        "ax": 49.0,
        "ay": 99.0,
        "signDx": null,
        "signDy": null
      },
      "ne": {
        "view": "ne",
        "flipX": false,
        "ax": 35.0,
        "ay": 99.0,
        "signDx": null,
        "signDy": null
      },
      "nw_m": {
        "view": "nw",
        "flipX": true,
        "ax": 33.0,
        "ay": 99.0,
        "signDx": null,
        "signDy": null
      },
      "ne_m": {
        "view": "ne",
        "flipX": true,
        "ax": 51.0,
        "ay": 99.0,
        "signDx": null,
        "signDy": null
      }
    },
    "sign": null
  },
  "granary": {
    "id": "granary",
    "name": "仓房",
    "pack": "A-04a",
    "w": 97,
    "h": 126,
    "overhangPx": 11,
    "views": {
      "nw": {
        "file": "build-granary-nw.png",
        "w": 97,
        "h": 126
      },
      "ne": {
        "file": "build-granary-ne.png",
        "w": 97,
        "h": 126
      }
    },
    "states": {
      "nw": {
        "view": "nw",
        "flipX": false,
        "ax": 40.0,
        "ay": 125.0,
        "signDx": -12.8,
        "signDy": -47.6
      },
      "ne": {
        "view": "ne",
        "flipX": false,
        "ax": 56.0,
        "ay": 125.0,
        "signDx": 12.8,
        "signDy": -47.6
      },
      "nw_m": {
        "view": "nw",
        "flipX": true,
        "ax": 56.0,
        "ay": 125.0,
        "signDx": 12.8,
        "signDy": -47.6
      },
      "ne_m": {
        "view": "ne",
        "flipX": true,
        "ax": 40.0,
        "ay": 125.0,
        "signDx": -12.8,
        "signDy": -47.6
      }
    },
    "sign": {
      "key": "sign-cang",
      "file": "sign-cang.png",
      "w": 60,
      "h": 32,
      "ax": 30.0,
      "ay": 32.0,
      "text": "仓",
      "kind": "plaque"
    }
  },
  "tea": {
    "id": "tea",
    "name": "茶棚",
    "pack": "A-04a",
    "w": 106,
    "h": 127,
    "overhangPx": 11,
    "views": {
      "nw": {
        "file": "build-tea-nw.png",
        "w": 106,
        "h": 127
      },
      "ne": {
        "file": "build-tea-ne.png",
        "w": 106,
        "h": 127
      }
    },
    "states": {
      "nw": {
        "view": "nw",
        "flipX": false,
        "ax": 53.0,
        "ay": 126.0,
        "signDx": -44.0,
        "signDy": -34.5
      },
      "ne": {
        "view": "ne",
        "flipX": false,
        "ax": 52.0,
        "ay": 126.0,
        "signDx": 44.0,
        "signDy": -34.5
      },
      "nw_m": {
        "view": "nw",
        "flipX": true,
        "ax": 53.0,
        "ay": 126.0,
        "signDx": 44.0,
        "signDy": -34.5
      },
      "ne_m": {
        "view": "ne",
        "flipX": true,
        "ax": 52.0,
        "ay": 126.0,
        "signDx": -44.0,
        "signDy": -34.5
      }
    },
    "sign": {
      "key": "sign-cha-compact",
      "file": "sign-cha-compact.png",
      "w": 31,
      "h": 61,
      "ax": 15.0,
      "ay": 56.52,
      "text": "茶",
      "kind": "banner"
    }
  },
  "lantern": {
    "id": "lantern",
    "name": "石灯",
    "pack": "A-04a",
    "w": 29,
    "h": 63,
    "overhangPx": 0,
    "views": {
      "nw": {
        "file": "build-lantern-nw.png",
        "w": 29,
        "h": 63
      },
      "ne": {
        "file": "build-lantern-ne.png",
        "w": 29,
        "h": 63
      }
    },
    "states": {
      "nw": {
        "view": "nw",
        "flipX": false,
        "ax": 14.0,
        "ay": 64.0,
        "signDx": null,
        "signDy": null
      },
      "ne": {
        "view": "ne",
        "flipX": false,
        "ax": 14.0,
        "ay": 64.0,
        "signDx": null,
        "signDy": null
      },
      "nw_m": {
        "view": "nw",
        "flipX": true,
        "ax": 14.0,
        "ay": 64.0,
        "signDx": null,
        "signDy": null
      },
      "ne_m": {
        "view": "ne",
        "flipX": true,
        "ax": 14.0,
        "ay": 64.0,
        "signDx": null,
        "signDy": null
      }
    },
    "sign": null
  },
  "gate": {
    "id": "gate",
    "name": "门楼",
    "pack": "A-04a",
    "w": 79,
    "h": 125,
    "overhangPx": 10,
    "views": {
      "nw": {
        "file": "build-gate-nw.png",
        "w": 79,
        "h": 125
      },
      "ne": {
        "file": "build-gate-ne.png",
        "w": 79,
        "h": 125
      }
    },
    "states": {
      "nw": {
        "view": "nw",
        "flipX": false,
        "ax": 55.0,
        "ay": 124.0,
        "signDx": -42.72,
        "signDy": -32.5
      },
      "ne": {
        "view": "ne",
        "flipX": false,
        "ax": 23.0,
        "ay": 124.0,
        "signDx": 42.72,
        "signDy": -32.5
      },
      "nw_m": {
        "view": "nw",
        "flipX": true,
        "ax": 23.0,
        "ay": 124.0,
        "signDx": 42.72,
        "signDy": -32.5
      },
      "ne_m": {
        "view": "ne",
        "flipX": true,
        "ax": 55.0,
        "ay": 124.0,
        "signDx": -42.72,
        "signDy": -32.5
      }
    },
    "sign": {
      "key": "sign-xianshan-compact",
      "file": "sign-xianshan-compact.png",
      "w": 31,
      "h": 61,
      "ax": 15.0,
      "ay": 56.52,
      "text": "闲山",
      "kind": "banner"
    }
  }
};

export const DECOR_ART: Record<string, DecorArt> = {
  "bamboo": {
    "set": "bamboo",
    "name": "夜竹听风",
    "file": "deco-bamboo.png",
    "fw": 2,
    "fh": 2,
    "w": 58,
    "h": 99,
    "ax": 22.0,
    "ay": 97.0
  },
  "moss": {
    "set": "moss",
    "name": "苔石听泉",
    "file": "deco-moss.png",
    "fw": 2,
    "fh": 2,
    "w": 62,
    "h": 37,
    "ax": 29.0,
    "ay": 38.0
  },
  "autumn": {
    "set": "autumn",
    "name": "晒秋",
    "file": "deco-autumn.png",
    "fw": 2,
    "fh": 2,
    "w": 71,
    "h": 70,
    "ax": 35.0,
    "ay": 71.0
  },
  "chess": {
    "set": "chess",
    "name": "月下棋局",
    "file": "deco-chess.png",
    "fw": 2,
    "fh": 2,
    "w": 71,
    "h": 73,
    "ax": 32.0,
    "ay": 72.0
  },
  "flowers": {
    "set": "flowers",
    "name": "篱边花事",
    "file": "deco-flowers.png",
    "fw": 2,
    "fh": 2,
    "w": 49,
    "h": 59,
    "ax": 16.0,
    "ay": 58.0
  }
};

export const BUILD_ART_ASSET_KEYS: readonly string[] = [
  "build-field-ne",
  "build-field-nw",
  "build-gate-ne",
  "build-gate-nw",
  "build-granary-ne",
  "build-granary-nw",
  "build-inn-ne",
  "build-inn-nw",
  "build-lamp-ne",
  "build-lamp-nw",
  "build-lantern-ne",
  "build-lantern-nw",
  "build-noodle-ne",
  "build-noodle-nw",
  "build-pen-ne",
  "build-pen-nw",
  "build-tea-ne",
  "build-tea-nw",
  "build-wood-ne",
  "build-wood-nw",
  "sign-cang",
  "sign-cha-compact",
  "sign-mian",
  "sign-shoushe",
  "sign-xianshan-compact",
  "sign-xieshan"
];

export const DECOR_ART_ASSET_KEYS: readonly string[] = [
  "deco-autumn",
  "deco-bamboo",
  "deco-chess",
  "deco-flowers",
  "deco-moss"
];
