// 由 scripts/sync-art.mjs 从 a1-furniture-24 生成，请勿手改。
// 源头：A-12 v2（furniture/manifest.furniture.json）

export interface FurnitureArtSource {
  artId: string;
  fuId: string;
  category: string;
  footprint: 1 | 2;
  /** 0=back（契兽之后），1=front（契兽之前） */
  layer: 0 | 1;
  rot: 2 | 4;
  /** 件层裁切框，相对 footprint 左上角 @2x；可为负 */
  box: [number, number, number, number];
  /** 影子裁切框，同坐标系 @2x */
  shadowBox: [number, number, number, number];
  /** 锚点在图片内的像素位置 @2x */
  pivot: [number, number];
  /** 锚点在 footprint 坐标系的位置 @2x：1×1 [44,88]，2×2 [88,176] */
  pivotLocal: [number, number];
  /** 图片原始尺寸 @2x */
  size: [number, number];
  body: string;
  shadow: string;
  icon: string;
}

export const FURNITURE_ART: FurnitureArtSource[] = [
  {
    "artId": "fu-01-seat",
    "fuId": "01",
    "category": "seat",
    "footprint": 1,
    "layer": 0,
    "rot": 4,
    "box": [
      5.5,
      18.2,
      83.8,
      90
    ],
    "shadowBox": [
      9,
      72,
      80,
      96
    ],
    "pivot": [
      38.5,
      69.8
    ],
    "pivotLocal": [
      44,
      88
    ],
    "size": [
      78,
      72
    ],
    "body": "art/v3/furniture/seat/fu-01-seat@2x.webp",
    "shadow": "art/v3/furniture/shadow/fu-01-seat-shadow@2x.png",
    "icon": "art/v3/furniture/icon/fu-01-seat-icon.webp"
  },
  {
    "artId": "fu-02-seat",
    "fuId": "02",
    "category": "seat",
    "footprint": 2,
    "layer": 0,
    "rot": 2,
    "box": [
      13.2,
      26.8,
      163,
      172.2
    ],
    "shadowBox": [
      19,
      145,
      160,
      184
    ],
    "pivot": [
      74.8,
      149.2
    ],
    "pivotLocal": [
      88,
      176
    ],
    "size": [
      150,
      146
    ],
    "body": "art/v3/furniture/seat/fu-02-seat@2x.webp",
    "shadow": "art/v3/furniture/shadow/fu-02-seat-shadow@2x.png",
    "icon": "art/v3/furniture/icon/fu-02-seat-icon.webp"
  },
  {
    "artId": "fu-03-seat",
    "fuId": "03",
    "category": "seat",
    "footprint": 2,
    "layer": 0,
    "rot": 4,
    "box": [
      8.8,
      71,
      167.5,
      172.8
    ],
    "shadowBox": [
      11,
      147,
      166,
      184
    ],
    "pivot": [
      79.2,
      105
    ],
    "pivotLocal": [
      88,
      176
    ],
    "size": [
      159,
      102
    ],
    "body": "art/v3/furniture/seat/fu-03-seat@2x.webp",
    "shadow": "art/v3/furniture/shadow/fu-03-seat-shadow@2x.png",
    "icon": "art/v3/furniture/icon/fu-03-seat-icon.webp"
  },
  {
    "artId": "fu-04-seat",
    "fuId": "04",
    "category": "seat",
    "footprint": 1,
    "layer": 0,
    "rot": 4,
    "box": [
      7.5,
      35.5,
      80.8,
      88.8
    ],
    "shadowBox": [
      7,
      67,
      82,
      95
    ],
    "pivot": [
      36.5,
      52.5
    ],
    "pivotLocal": [
      44,
      88
    ],
    "size": [
      73,
      53
    ],
    "body": "art/v3/furniture/seat/fu-04-seat@2x.webp",
    "shadow": "art/v3/furniture/shadow/fu-04-seat-shadow@2x.png",
    "icon": "art/v3/furniture/icon/fu-04-seat-icon.webp"
  },
  {
    "artId": "fu-05-table",
    "fuId": "05",
    "category": "table",
    "footprint": 1,
    "layer": 1,
    "rot": 4,
    "box": [
      5.5,
      25.5,
      83.2,
      87.5
    ],
    "shadowBox": [
      10,
      71,
      79,
      96
    ],
    "pivot": [
      38.5,
      62.5
    ],
    "pivotLocal": [
      44,
      88
    ],
    "size": [
      78,
      62
    ],
    "body": "art/v3/furniture/table/fu-05-table@2x.webp",
    "shadow": "art/v3/furniture/shadow/fu-05-table-shadow@2x.png",
    "icon": "art/v3/furniture/icon/fu-05-table-icon.webp"
  },
  {
    "artId": "fu-06-table",
    "fuId": "06",
    "category": "table",
    "footprint": 2,
    "layer": 1,
    "rot": 4,
    "box": [
      10.8,
      47.5,
      164.8,
      170.8
    ],
    "shadowBox": [
      13,
      147,
      164,
      184
    ],
    "pivot": [
      77.2,
      128.5
    ],
    "pivotLocal": [
      88,
      176
    ],
    "size": [
      154,
      123
    ],
    "body": "art/v3/furniture/table/fu-06-table@2x.webp",
    "shadow": "art/v3/furniture/shadow/fu-06-table-shadow@2x.png",
    "icon": "art/v3/furniture/icon/fu-06-table-icon.webp"
  },
  {
    "artId": "fu-07-table",
    "fuId": "07",
    "category": "table",
    "footprint": 2,
    "layer": 1,
    "rot": 4,
    "box": [
      6.8,
      81.5,
      168.8,
      170.8
    ],
    "shadowBox": [
      9,
      147,
      168,
      184
    ],
    "pivot": [
      81.2,
      94.5
    ],
    "pivotLocal": [
      88,
      176
    ],
    "size": [
      162,
      89
    ],
    "body": "art/v3/furniture/table/fu-07-table@2x.webp",
    "shadow": "art/v3/furniture/shadow/fu-07-table-shadow@2x.png",
    "icon": "art/v3/furniture/icon/fu-07-table-icon.webp"
  },
  {
    "artId": "fu-08-table",
    "fuId": "08",
    "category": "table",
    "footprint": 2,
    "layer": 1,
    "rot": 2,
    "box": [
      4.5,
      40.5,
      172.5,
      175.2
    ],
    "shadowBox": [
      13,
      145,
      164,
      186
    ],
    "pivot": [
      83.5,
      135.5
    ],
    "pivotLocal": [
      88,
      176
    ],
    "size": [
      168,
      135
    ],
    "body": "art/v3/furniture/table/fu-08-table@2x.webp",
    "shadow": "art/v3/furniture/shadow/fu-08-table-shadow@2x.png",
    "icon": "art/v3/furniture/icon/fu-08-table-icon.webp"
  },
  {
    "artId": "fu-09-plant",
    "fuId": "09",
    "category": "plant",
    "footprint": 1,
    "layer": 0,
    "rot": 4,
    "box": [
      17.5,
      9.5,
      70.8,
      84.8
    ],
    "shadowBox": [
      13,
      71,
      76,
      96
    ],
    "pivot": [
      26.5,
      78.5
    ],
    "pivotLocal": [
      44,
      88
    ],
    "size": [
      53,
      75
    ],
    "body": "art/v3/furniture/plant/fu-09-plant@2x.webp",
    "shadow": "art/v3/furniture/shadow/fu-09-plant-shadow@2x.png",
    "icon": "art/v3/furniture/icon/fu-09-plant-icon.webp"
  },
  {
    "artId": "fu-10-plant",
    "fuId": "10",
    "category": "plant",
    "footprint": 1,
    "layer": 0,
    "rot": 4,
    "box": [
      7.2,
      9.5,
      80.8,
      89.8
    ],
    "shadowBox": [
      20,
      73,
      72,
      97
    ],
    "pivot": [
      36.8,
      78.5
    ],
    "pivotLocal": [
      44,
      88
    ],
    "size": [
      74,
      80
    ],
    "body": "art/v3/furniture/plant/fu-10-plant@2x.webp",
    "shadow": "art/v3/furniture/shadow/fu-10-plant-shadow@2x.png",
    "icon": "art/v3/furniture/icon/fu-10-plant-icon.webp"
  },
  {
    "artId": "fu-11-plant",
    "fuId": "11",
    "category": "plant",
    "footprint": 2,
    "layer": 0,
    "rot": 4,
    "box": [
      27.5,
      -7.2,
      154.8,
      178.8
    ],
    "shadowBox": [
      27,
      151,
      156,
      186
    ],
    "pivot": [
      60.5,
      183.2
    ],
    "pivotLocal": [
      88,
      176
    ],
    "size": [
      127,
      186
    ],
    "body": "art/v3/furniture/plant/fu-11-plant@2x.webp",
    "shadow": "art/v3/furniture/shadow/fu-11-plant-shadow@2x.png",
    "icon": "art/v3/furniture/icon/fu-11-plant-icon.webp"
  },
  {
    "artId": "fu-12-plant",
    "fuId": "12",
    "category": "plant",
    "footprint": 2,
    "layer": 0,
    "rot": 4,
    "box": [
      21.5,
      27.5,
      154.8,
      174.8
    ],
    "shadowBox": [
      19,
      151,
      162,
      186
    ],
    "pivot": [
      66.5,
      148.5
    ],
    "pivotLocal": [
      88,
      176
    ],
    "size": [
      133,
      147
    ],
    "body": "art/v3/furniture/plant/fu-12-plant@2x.webp",
    "shadow": "art/v3/furniture/shadow/fu-12-plant-shadow@2x.png",
    "icon": "art/v3/furniture/icon/fu-12-plant-icon.webp"
  },
  {
    "artId": "fu-13-plant",
    "fuId": "13",
    "category": "plant",
    "footprint": 2,
    "layer": 0,
    "rot": 4,
    "box": [
      13.5,
      109.2,
      162.8,
      174.8
    ],
    "shadowBox": [
      19,
      149,
      160,
      184
    ],
    "pivot": [
      74.5,
      66.8
    ],
    "pivotLocal": [
      88,
      176
    ],
    "size": [
      149,
      66
    ],
    "body": "art/v3/furniture/plant/fu-13-plant@2x.webp",
    "shadow": "art/v3/furniture/shadow/fu-13-plant-shadow@2x.png",
    "icon": "art/v3/furniture/icon/fu-13-plant-icon.webp"
  },
  {
    "artId": "fu-14-lamp",
    "fuId": "14",
    "category": "lamp",
    "footprint": 1,
    "layer": 0,
    "rot": 4,
    "box": [
      16.5,
      21.5,
      70.8,
      91.2
    ],
    "shadowBox": [
      18,
      73,
      71,
      96
    ],
    "pivot": [
      27.5,
      66.5
    ],
    "pivotLocal": [
      44,
      88
    ],
    "size": [
      54,
      70
    ],
    "body": "art/v3/furniture/lamp/fu-14-lamp@2x.webp",
    "shadow": "art/v3/furniture/shadow/fu-14-lamp-shadow@2x.png",
    "icon": "art/v3/furniture/icon/fu-14-lamp-icon.webp"
  },
  {
    "artId": "fu-15-lamp",
    "fuId": "15",
    "category": "lamp",
    "footprint": 1,
    "layer": 0,
    "rot": 4,
    "box": [
      19.8,
      25.5,
      68.5,
      88.8
    ],
    "shadowBox": [
      28,
      75,
      63,
      96
    ],
    "pivot": [
      24.2,
      62.5
    ],
    "pivotLocal": [
      44,
      88
    ],
    "size": [
      49,
      63
    ],
    "body": "art/v3/furniture/lamp/fu-15-lamp@2x.webp",
    "shadow": "art/v3/furniture/shadow/fu-15-lamp-shadow@2x.png",
    "icon": "art/v3/furniture/icon/fu-15-lamp-icon.webp"
  },
  {
    "artId": "fu-16-lamp",
    "fuId": "16",
    "category": "lamp",
    "footprint": 2,
    "layer": 0,
    "rot": 4,
    "box": [
      59.5,
      15.5,
      118.8,
      174.8
    ],
    "shadowBox": [
      53,
      151,
      126,
      184
    ],
    "pivot": [
      28.5,
      160.5
    ],
    "pivotLocal": [
      88,
      176
    ],
    "size": [
      59,
      159
    ],
    "body": "art/v3/furniture/lamp/fu-16-lamp@2x.webp",
    "shadow": "art/v3/furniture/shadow/fu-16-lamp-shadow@2x.png",
    "icon": "art/v3/furniture/icon/fu-16-lamp-icon.webp"
  },
  {
    "artId": "fu-17-decor",
    "fuId": "17",
    "category": "decor",
    "footprint": 1,
    "layer": 0,
    "rot": 2,
    "box": [
      19,
      18.8,
      74.8,
      88.8
    ],
    "shadowBox": [
      20,
      73,
      73,
      96
    ],
    "pivot": [
      25,
      69.2
    ],
    "pivotLocal": [
      44,
      88
    ],
    "size": [
      56,
      70
    ],
    "body": "art/v3/furniture/decor/fu-17-decor@2x.webp",
    "shadow": "art/v3/furniture/shadow/fu-17-decor-shadow@2x.png",
    "icon": "art/v3/furniture/icon/fu-17-decor-icon.webp"
  },
  {
    "artId": "fu-18-decor",
    "fuId": "18",
    "category": "decor",
    "footprint": 2,
    "layer": 0,
    "rot": 4,
    "box": [
      11.5,
      61.5,
      158,
      170.5
    ],
    "shadowBox": [
      17,
      149,
      162,
      186
    ],
    "pivot": [
      76.5,
      114.5
    ],
    "pivotLocal": [
      88,
      176
    ],
    "size": [
      146,
      109
    ],
    "body": "art/v3/furniture/decor/fu-18-decor@2x.webp",
    "shadow": "art/v3/furniture/shadow/fu-18-decor-shadow@2x.png",
    "icon": "art/v3/furniture/icon/fu-18-decor-icon.webp"
  },
  {
    "artId": "fu-19-decor",
    "fuId": "19",
    "category": "decor",
    "footprint": 2,
    "layer": 0,
    "rot": 2,
    "box": [
      49.5,
      21.5,
      142.8,
      178.2
    ],
    "shadowBox": [
      55,
      153,
      128,
      186
    ],
    "pivot": [
      38.5,
      154.5
    ],
    "pivotLocal": [
      88,
      176
    ],
    "size": [
      93,
      157
    ],
    "body": "art/v3/furniture/decor/fu-19-decor@2x.webp",
    "shadow": "art/v3/furniture/shadow/fu-19-decor-shadow@2x.png",
    "icon": "art/v3/furniture/icon/fu-19-decor-icon.webp"
  },
  {
    "artId": "fu-20-decor",
    "fuId": "20",
    "category": "decor",
    "footprint": 1,
    "layer": 0,
    "rot": 4,
    "box": [
      15.5,
      19.5,
      72.8,
      88.8
    ],
    "shadowBox": [
      15,
      71,
      74,
      96
    ],
    "pivot": [
      28.5,
      68.5
    ],
    "pivotLocal": [
      44,
      88
    ],
    "size": [
      57,
      69
    ],
    "body": "art/v3/furniture/decor/fu-20-decor@2x.webp",
    "shadow": "art/v3/furniture/shadow/fu-20-decor-shadow@2x.png",
    "icon": "art/v3/furniture/icon/fu-20-decor-icon.webp"
  },
  {
    "artId": "fu-21-plant",
    "fuId": "21",
    "category": "plant",
    "footprint": 1,
    "layer": 0,
    "rot": 4,
    "box": [
      9.5,
      33.5,
      77.8,
      88.8
    ],
    "shadowBox": [
      12,
      73,
      79,
      96
    ],
    "pivot": [
      34.5,
      54.5
    ],
    "pivotLocal": [
      44,
      88
    ],
    "size": [
      68,
      55
    ],
    "body": "art/v3/furniture/plant/fu-21-plant@2x.webp",
    "shadow": "art/v3/furniture/shadow/fu-21-plant-shadow@2x.png",
    "icon": "art/v3/furniture/icon/fu-21-plant-icon.webp"
  },
  {
    "artId": "fu-22-plant",
    "fuId": "22",
    "category": "plant",
    "footprint": 1,
    "layer": 0,
    "rot": 4,
    "box": [
      7.2,
      43,
      80.2,
      83.8
    ],
    "shadowBox": [
      8,
      71,
      81,
      96
    ],
    "pivot": [
      36.8,
      45
    ],
    "pivotLocal": [
      44,
      88
    ],
    "size": [
      73,
      41
    ],
    "body": "art/v3/furniture/plant/fu-22-plant@2x.webp",
    "shadow": "art/v3/furniture/shadow/fu-22-plant-shadow@2x.png",
    "icon": "art/v3/furniture/icon/fu-22-plant-icon.webp"
  },
  {
    "artId": "fu-23-decor",
    "fuId": "23",
    "category": "decor",
    "footprint": 1,
    "layer": 0,
    "rot": 4,
    "box": [
      11.5,
      20.8,
      76.8,
      88.8
    ],
    "shadowBox": [
      12,
      73,
      79,
      96
    ],
    "pivot": [
      32.5,
      67.2
    ],
    "pivotLocal": [
      44,
      88
    ],
    "size": [
      65,
      68
    ],
    "body": "art/v3/furniture/decor/fu-23-decor@2x.webp",
    "shadow": "art/v3/furniture/shadow/fu-23-decor-shadow@2x.png",
    "icon": "art/v3/furniture/icon/fu-23-decor-icon.webp"
  },
  {
    "artId": "fu-24-decor",
    "fuId": "24",
    "category": "decor",
    "footprint": 2,
    "layer": 0,
    "rot": 4,
    "box": [
      31.5,
      10,
      144.5,
      173
    ],
    "shadowBox": [
      51,
      149,
      130,
      184
    ],
    "pivot": [
      56.5,
      166
    ],
    "pivotLocal": [
      88,
      176
    ],
    "size": [
      113,
      163
    ],
    "body": "art/v3/furniture/decor/fu-24-decor@2x.webp",
    "shadow": "art/v3/furniture/shadow/fu-24-decor-shadow@2x.png",
    "icon": "art/v3/furniture/icon/fu-24-decor-icon.webp"
  }
];
