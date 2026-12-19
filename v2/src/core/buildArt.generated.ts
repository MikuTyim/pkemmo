// 由 scripts/import-build-assets.py 生成，勿手改。
// 数据源：A-02 atlas / A-04a world+scenery atlas / signs@1x；只产出 1024 运行单页。
// 锚点为 1x 裁剪图像素偏移；镜像态锚点已换回未翻转图坐标（运行时 scaleX=-1）。

export interface BuildArtView {
  w: number;
  h: number;
  trimX: number;
  trimY: number;
}

export interface BuildArtState {
  view: 'nw' | 'ne';
  flipX: boolean;
  /** 运行时锚点（未翻转裁剪图坐标） */
  ax: number;
  ay: number;
  /** manifest per-state pivot（画布坐标）；镜像态满足 x' = W − x */
  pivotX: number;
  pivotY: number;
  signDx: number | null;
  signDy: number | null;
}

export interface BuildArtSign {
  key: string;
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
  canvasW: number;
  canvasH: number;
  views: Record<'nw' | 'ne', BuildArtView>;
  states: Record<'nw' | 'ne' | 'nw_m' | 'ne_m', BuildArtState>;
  sign: BuildArtSign | null;
}

export interface DecorArt {
  set: string;
  name: string;
  fw: number;
  fh: number;
  w: number;
  h: number;
  ax: number;
  ay: number;
}

export interface BuildArtAtlasMeta {
  image: string;
  size: number;
  usedHeight: number;
  usedPx: number;
  pagePx: number;
  frameCount: number;
}

export const BUILD_ART: Record<string, BuildArt> = {
  "field": {
    "id": "field",
    "name": "田圃",
    "pack": "A-02",
    "w": 97,
    "h": 53,
    "overhangPx": 0,
    "canvasW": 120,
    "canvasH": 82,
    "views": {
      "nw": {
        "w": 97,
        "h": 53,
        "trimX": 12,
        "trimY": 28
      },
      "ne": {
        "w": 97,
        "h": 53,
        "trimX": 12,
        "trimY": 28
      }
    },
    "states": {
      "nw": {
        "view": "nw",
        "flipX": false,
        "ax": 48.0,
        "ay": 52.0,
        "pivotX": 60.0,
        "pivotY": 80.0,
        "signDx": null,
        "signDy": null
      },
      "ne": {
        "view": "ne",
        "flipX": false,
        "ax": 48.0,
        "ay": 52.0,
        "pivotX": 60.0,
        "pivotY": 80.0,
        "signDx": null,
        "signDy": null
      },
      "nw_m": {
        "view": "nw",
        "flipX": true,
        "ax": 48.0,
        "ay": 52.0,
        "pivotX": 60.0,
        "pivotY": 80.0,
        "signDx": null,
        "signDy": null
      },
      "ne_m": {
        "view": "ne",
        "flipX": true,
        "ax": 48.0,
        "ay": 52.0,
        "pivotX": 60.0,
        "pivotY": 80.0,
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
    "canvasW": 184,
    "canvasH": 191,
    "views": {
      "nw": {
        "w": 169,
        "h": 156,
        "trimX": 8,
        "trimY": 34
      },
      "ne": {
        "w": 169,
        "h": 156,
        "trimX": 8,
        "trimY": 34
      }
    },
    "states": {
      "nw": {
        "view": "nw",
        "flipX": false,
        "ax": 84.0,
        "ay": 155.0,
        "pivotX": 92.0,
        "pivotY": 189.0,
        "signDx": -35.84,
        "signDy": -54.08
      },
      "ne": {
        "view": "ne",
        "flipX": false,
        "ax": 84.0,
        "ay": 155.0,
        "pivotX": 92.0,
        "pivotY": 189.0,
        "signDx": -35.84,
        "signDy": -54.08
      },
      "nw_m": {
        "view": "nw",
        "flipX": true,
        "ax": 84.0,
        "ay": 155.0,
        "pivotX": 92.0,
        "pivotY": 189.0,
        "signDx": 35.84,
        "signDy": -54.08
      },
      "ne_m": {
        "view": "ne",
        "flipX": true,
        "ax": 84.0,
        "ay": 155.0,
        "pivotX": 92.0,
        "pivotY": 189.0,
        "signDx": 35.84,
        "signDy": -54.08
      }
    },
    "sign": {
      "key": "sign-xieshan",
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
    "canvasW": 136,
    "canvasH": 129,
    "views": {
      "nw": {
        "w": 117,
        "h": 96,
        "trimX": 0,
        "trimY": 33
      },
      "ne": {
        "w": 116,
        "h": 96,
        "trimX": 20,
        "trimY": 33
      }
    },
    "states": {
      "nw": {
        "view": "nw",
        "flipX": false,
        "ax": 68.0,
        "ay": 94.0,
        "pivotX": 68.0,
        "pivotY": 127.0,
        "signDx": -24.0,
        "signDy": -30.0
      },
      "ne": {
        "view": "ne",
        "flipX": false,
        "ax": 48.0,
        "ay": 94.0,
        "pivotX": 68.0,
        "pivotY": 127.0,
        "signDx": -24.0,
        "signDy": -30.0
      },
      "nw_m": {
        "view": "nw",
        "flipX": true,
        "ax": 68.0,
        "ay": 94.0,
        "pivotX": 68.0,
        "pivotY": 127.0,
        "signDx": 24.0,
        "signDy": -30.0
      },
      "ne_m": {
        "view": "ne",
        "flipX": true,
        "ax": 48.0,
        "ay": 94.0,
        "pivotX": 68.0,
        "pivotY": 127.0,
        "signDx": 24.0,
        "signDy": -30.0
      }
    },
    "sign": {
      "key": "sign-shoushe",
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
    "canvasW": 56,
    "canvasH": 84,
    "views": {
      "nw": {
        "w": 33,
        "h": 67,
        "trimX": 12,
        "trimY": 14
      },
      "ne": {
        "w": 33,
        "h": 67,
        "trimX": 12,
        "trimY": 14
      }
    },
    "states": {
      "nw": {
        "view": "nw",
        "flipX": false,
        "ax": 16.0,
        "ay": 68.0,
        "pivotX": 28.0,
        "pivotY": 82.0,
        "signDx": null,
        "signDy": null
      },
      "ne": {
        "view": "ne",
        "flipX": false,
        "ax": 16.0,
        "ay": 68.0,
        "pivotX": 28.0,
        "pivotY": 82.0,
        "signDx": null,
        "signDy": null
      },
      "nw_m": {
        "view": "nw",
        "flipX": true,
        "ax": 16.0,
        "ay": 68.0,
        "pivotX": 28.0,
        "pivotY": 82.0,
        "signDx": null,
        "signDy": null
      },
      "ne_m": {
        "view": "ne",
        "flipX": true,
        "ax": 16.0,
        "ay": 68.0,
        "pivotX": 28.0,
        "pivotY": 82.0,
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
    "canvasW": 160,
    "canvasH": 134,
    "views": {
      "nw": {
        "w": 93,
        "h": 109,
        "trimX": 34,
        "trimY": 25
      },
      "ne": {
        "w": 93,
        "h": 109,
        "trimX": 34,
        "trimY": 25
      }
    },
    "states": {
      "nw": {
        "view": "nw",
        "flipX": false,
        "ax": 54.0,
        "ay": 107.0,
        "pivotX": 88.0,
        "pivotY": 132.0,
        "signDx": -21.12,
        "signDy": -39.44
      },
      "ne": {
        "view": "ne",
        "flipX": false,
        "ax": 38.0,
        "ay": 107.0,
        "pivotX": 72.0,
        "pivotY": 132.0,
        "signDx": 21.12,
        "signDy": -39.44
      },
      "nw_m": {
        "view": "nw",
        "flipX": true,
        "ax": 54.0,
        "ay": 107.0,
        "pivotX": 72.0,
        "pivotY": 132.0,
        "signDx": 21.12,
        "signDy": -39.44
      },
      "ne_m": {
        "view": "ne",
        "flipX": true,
        "ax": 38.0,
        "ay": 107.0,
        "pivotX": 88.0,
        "pivotY": 132.0,
        "signDx": -21.12,
        "signDy": -39.44
      }
    },
    "sign": {
      "key": "sign-mian",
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
    "canvasW": 120,
    "canvasH": 126,
    "views": {
      "nw": {
        "w": 85,
        "h": 100,
        "trimX": 19,
        "trimY": 25
      },
      "ne": {
        "w": 85,
        "h": 100,
        "trimX": 17,
        "trimY": 25
      }
    },
    "states": {
      "nw": {
        "view": "nw",
        "flipX": false,
        "ax": 49.0,
        "ay": 99.0,
        "pivotX": 68.0,
        "pivotY": 124.0,
        "signDx": null,
        "signDy": null
      },
      "ne": {
        "view": "ne",
        "flipX": false,
        "ax": 35.0,
        "ay": 99.0,
        "pivotX": 52.0,
        "pivotY": 124.0,
        "signDx": null,
        "signDy": null
      },
      "nw_m": {
        "view": "nw",
        "flipX": true,
        "ax": 49.0,
        "ay": 99.0,
        "pivotX": 52.0,
        "pivotY": 124.0,
        "signDx": null,
        "signDy": null
      },
      "ne_m": {
        "view": "ne",
        "flipX": true,
        "ax": 35.0,
        "ay": 99.0,
        "pivotX": 68.0,
        "pivotY": 124.0,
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
    "canvasW": 160,
    "canvasH": 150,
    "views": {
      "nw": {
        "w": 97,
        "h": 126,
        "trimX": 32,
        "trimY": 23
      },
      "ne": {
        "w": 97,
        "h": 126,
        "trimX": 32,
        "trimY": 23
      }
    },
    "states": {
      "nw": {
        "view": "nw",
        "flipX": false,
        "ax": 40.0,
        "ay": 125.0,
        "pivotX": 72.0,
        "pivotY": 148.0,
        "signDx": -12.8,
        "signDy": -47.6
      },
      "ne": {
        "view": "ne",
        "flipX": false,
        "ax": 56.0,
        "ay": 125.0,
        "pivotX": 88.0,
        "pivotY": 148.0,
        "signDx": 12.8,
        "signDy": -47.6
      },
      "nw_m": {
        "view": "nw",
        "flipX": true,
        "ax": 40.0,
        "ay": 125.0,
        "pivotX": 88.0,
        "pivotY": 148.0,
        "signDx": 12.8,
        "signDy": -47.6
      },
      "ne_m": {
        "view": "ne",
        "flipX": true,
        "ax": 56.0,
        "ay": 125.0,
        "pivotX": 72.0,
        "pivotY": 148.0,
        "signDx": -12.8,
        "signDy": -47.6
      }
    },
    "sign": {
      "key": "sign-cang",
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
    "canvasW": 144,
    "canvasH": 150,
    "views": {
      "nw": {
        "w": 106,
        "h": 127,
        "trimX": 19,
        "trimY": 22
      },
      "ne": {
        "w": 106,
        "h": 127,
        "trimX": 20,
        "trimY": 22
      }
    },
    "states": {
      "nw": {
        "view": "nw",
        "flipX": false,
        "ax": 53.0,
        "ay": 126.0,
        "pivotX": 72.0,
        "pivotY": 148.0,
        "signDx": -44.0,
        "signDy": -34.5
      },
      "ne": {
        "view": "ne",
        "flipX": false,
        "ax": 52.0,
        "ay": 126.0,
        "pivotX": 72.0,
        "pivotY": 148.0,
        "signDx": 44.0,
        "signDy": -34.5
      },
      "nw_m": {
        "view": "nw",
        "flipX": true,
        "ax": 53.0,
        "ay": 126.0,
        "pivotX": 72.0,
        "pivotY": 148.0,
        "signDx": 44.0,
        "signDy": -34.5
      },
      "ne_m": {
        "view": "ne",
        "flipX": true,
        "ax": 52.0,
        "ay": 126.0,
        "pivotX": 72.0,
        "pivotY": 148.0,
        "signDx": -44.0,
        "signDy": -34.5
      }
    },
    "sign": {
      "key": "sign-cha-compact",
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
    "canvasW": 56,
    "canvasH": 88,
    "views": {
      "nw": {
        "w": 29,
        "h": 63,
        "trimX": 14,
        "trimY": 22
      },
      "ne": {
        "w": 29,
        "h": 63,
        "trimX": 14,
        "trimY": 22
      }
    },
    "states": {
      "nw": {
        "view": "nw",
        "flipX": false,
        "ax": 14.0,
        "ay": 64.0,
        "pivotX": 28.0,
        "pivotY": 86.0,
        "signDx": null,
        "signDy": null
      },
      "ne": {
        "view": "ne",
        "flipX": false,
        "ax": 14.0,
        "ay": 64.0,
        "pivotX": 28.0,
        "pivotY": 86.0,
        "signDx": null,
        "signDy": null
      },
      "nw_m": {
        "view": "nw",
        "flipX": true,
        "ax": 14.0,
        "ay": 64.0,
        "pivotX": 28.0,
        "pivotY": 86.0,
        "signDx": null,
        "signDy": null
      },
      "ne_m": {
        "view": "ne",
        "flipX": true,
        "ax": 14.0,
        "ay": 64.0,
        "pivotX": 28.0,
        "pivotY": 86.0,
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
    "canvasW": 112,
    "canvasH": 138,
    "views": {
      "nw": {
        "w": 79,
        "h": 125,
        "trimX": 17,
        "trimY": 12
      },
      "ne": {
        "w": 79,
        "h": 125,
        "trimX": 17,
        "trimY": 12
      }
    },
    "states": {
      "nw": {
        "view": "nw",
        "flipX": false,
        "ax": 55.0,
        "ay": 124.0,
        "pivotX": 72.0,
        "pivotY": 136.0,
        "signDx": -42.72,
        "signDy": -32.5
      },
      "ne": {
        "view": "ne",
        "flipX": false,
        "ax": 23.0,
        "ay": 124.0,
        "pivotX": 40.0,
        "pivotY": 136.0,
        "signDx": 42.72,
        "signDy": -32.5
      },
      "nw_m": {
        "view": "nw",
        "flipX": true,
        "ax": 55.0,
        "ay": 124.0,
        "pivotX": 40.0,
        "pivotY": 136.0,
        "signDx": 42.72,
        "signDy": -32.5
      },
      "ne_m": {
        "view": "ne",
        "flipX": true,
        "ax": 23.0,
        "ay": 124.0,
        "pivotX": 72.0,
        "pivotY": 136.0,
        "signDx": -42.72,
        "signDy": -32.5
      }
    },
    "sign": {
      "key": "sign-xianshan-compact",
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

export const BUILD_ART_ATLAS: BuildArtAtlasMeta = {
  "image": "buildings@1x.png",
  "size": 1024,
  "usedHeight": 322,
  "usedPx": 235732,
  "pagePx": 1048576,
  "frameCount": 31
};
