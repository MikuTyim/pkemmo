import type {
  AchievementDef,
  ConsumableDef,
  DailyGoalDef,
  DialogueLine,
  FurnitureDef,
  JournalTemplate,
  MementoDef,
  RecipeDef,
  VisitorDef,
} from './types.ts';

/** 以下内容表按 P-03 文案、P-05 ID/数量、P-06 价格与绒币口径落库。 */

export const VISITOR_CATALOG: VisitorDef[] = [
  {
    "id": "VS-01",
    "name": "苔苔",
    "tags": [
      "湿润",
      "阴凉"
    ],
    "periods": [
      "morning",
      "day"
    ],
    "intro": "背着苔藓、走路没有声音的小兽",
    "story": "苔苔的背上有层薄薄的苔，走路时像一小块会移动的石头。它总在清晨出现，先在门口站一会儿，确认院子里没有吵闹的声音才肯进来。它喜欢湿润的墙角，会把落叶一片片码整齐。有人说它原本就住在这里，只是换了个样子回来看看。",
    "arrivalLines": [
      "苔苔在门口停下，先看了看地面。",
      "它把一片叶子放在你脚边，然后退开半步。",
      "它蹲在湿润的墙角，安静地待着。"
    ],
    "friendLine": "它把一小团苔藓放进你手心，凉凉的。",
    "giftLine": "苔苔留下了一小丛苔球盆栽。",
    "friendGiftId": "FU-09",
    "firstMeetCoins": 10,
    "friendCoins": 10
  },
  {
    "id": "VS-02",
    "name": "砾砾",
    "tags": [
      "向阳",
      "温暖"
    ],
    "periods": [
      "day",
      "dusk"
    ],
    "intro": "身上有裂纹、爱晒太阳的石兽",
    "story": "砾砾身上有细小的裂纹，走起路来会掉下一点石粉。它喜欢晒太阳，来的时候总带着一身土，在院子里找最暖的那块地趴下。它不太会表达，喜欢什么就往你门口堆什么：石头、树枝、半块陶片。朋友之后，它会把最圆的那块石头留给你。",
    "arrivalLines": [
      "砾砾在院门口抖了抖身上的土。",
      "它挑了一块晒得到太阳的地，趴下了。",
      "它把一块石头推到你脚边，又推远一点。"
    ],
    "friendLine": "它把最圆的那块石头放在你手心，很认真。",
    "giftLine": "砾砾留下了一张蜜栗烤饼的方子。",
    "friendGiftId": "RC-07",
    "firstMeetCoins": 10,
    "friendCoins": 10
  },
  {
    "id": "VS-03",
    "name": "铃兰",
    "tags": [
      "花香",
      "湿润"
    ],
    "periods": [
      "morning",
      "day"
    ],
    "intro": "带着花香、走路会响的花灵",
    "story": "铃兰来的时候，院子里会先有一点花香。它个子很小，走路时花枝会轻轻晃，像有人提着一串小铃铛。它只在花开的日子出门，进门先绕着植物走一圈，再找个背风的位置坐下。它不太说话，但会记得你院子里每一种花的味道。",
    "arrivalLines": [
      "铃兰站在花丛边，身上的花枝轻轻响。",
      "它低头闻了闻苔球盆栽。",
      "它在背风的角落坐下，把花枝收拢。"
    ],
    "friendLine": "它把一小束铃兰放在门槛上，转身就走了。",
    "giftLine": "铃兰留下了一丛铃兰。",
    "friendGiftId": "FU-10",
    "firstMeetCoins": 10,
    "friendCoins": 10
  },
  {
    "id": "VS-04",
    "name": "纸灯",
    "tags": [
      "温暖",
      "安静"
    ],
    "periods": [
      "dusk",
      "night"
    ],
    "intro": "提灯照路的灯灵",
    "story": "纸灯提着一盏小灯，黄昏时沿着小路慢慢走过来。它从不敲门，只把灯放在院门口，让晚归的人知道这里有光。它喜欢温暖的角落，会在灯下坐很久，看火苗一跳一跳。有人说它是在等一个很久没回来的人，也有人说它只是喜欢灯。",
    "arrivalLines": [
      "纸灯把灯放在门口，自己在灯下坐下了。",
      "它看着火苗，很久没有动。",
      "它把灯往你这边挪了挪。"
    ],
    "friendLine": "它把灯留了一晚，说下次再来取。",
    "giftLine": "纸灯留下了一盏纸灯笼。",
    "friendGiftId": "FU-15",
    "firstMeetCoins": 10,
    "friendCoins": 10
  },
  {
    "id": "VS-05",
    "name": "潮仔",
    "tags": [
      "湿润",
      "向阳"
    ],
    "periods": [
      "day",
      "dusk"
    ],
    "intro": "一路滴水的水泡小兽",
    "story": "潮仔从溪边来，一路走一路滴水。它身上的水膜会随着呼吸起伏，太阳底下亮得像一小块会动的水。它喜欢潮湿和向阳交界的地方，常常一半身子在光里，一半在影里。它胆子不大，被吓到会缩成一团，过一会儿又自己滚回来。",
    "arrivalLines": [
      "潮仔在门口留下一串水印。",
      "它缩成一团，又慢慢摊开。",
      "它挑了个半明半暗的位置，蹲下了。"
    ],
    "friendLine": "它把一颗凉凉的水珠弹到你手背上。",
    "giftLine": "潮仔留下了一碗潮泡果冻盏的方子。",
    "friendGiftId": "RC-06",
    "firstMeetCoins": 10,
    "friendCoins": 10
  },
  {
    "id": "VS-06",
    "name": "星眠",
    "tags": [
      "安静",
      "阴凉"
    ],
    "periods": [
      "night",
      "morning"
    ],
    "intro": "把星星当路标的夜行小兽",
    "story": "星眠白天睡觉，夜里才出门。它把星星当作路标，走到哪里都先抬头看一会儿。来你院子的时候，它会在最高的地方坐下，尾巴垂下来，一摇一摇。它记得每一颗亮过的星，也记得每一个在夜里还亮着灯的院子。",
    "arrivalLines": [
      "星眠在屋顶坐下，先抬头看了看天。",
      "它的尾巴垂下来，轻轻晃。",
      "它数着星星，数到一半停了。"
    ],
    "friendLine": "它指了指天上最亮的那颗，像是把地址告诉了你。",
    "giftLine": "星眠留下了一只陶土小兽。",
    "friendGiftId": "FU-20",
    "firstMeetCoins": 10,
    "friendCoins": 10
  },
  {
    "id": "VS-07",
    "name": "蜜栗",
    "tags": [
      "花香",
      "温暖"
    ],
    "periods": [
      "day",
      "dusk"
    ],
    "intro": "背着口袋来交换的松鼠",
    "story": "蜜栗背着一只小口袋，里面装着它一路上捡的坚果。它来院子是为了交换：放下一样，拿走一样，从不白拿。它喜欢花香和温暖的地方，会在灶台边等很久，等一点甜的味道。朋友之后，它会把口袋底下的那点好东西倒给你。",
    "arrivalLines": [
      "蜜栗把口袋放在地上，先数了数里面的东西。",
      "它在灶台边坐下，鼻子动了动。",
      "它推过来一颗栗子，又推回去。"
    ],
    "friendLine": "它把口袋翻过来，倒出一小堆栗子。",
    "giftLine": "蜜栗留下了一张蜜栗酥的方子。",
    "friendGiftId": "RC-04",
    "firstMeetCoins": 10,
    "friendCoins": 10
  },
  {
    "id": "VS-08",
    "name": "雾生",
    "tags": [
      "阴凉",
      "安静"
    ],
    "periods": [
      "morning",
      "night"
    ],
    "intro": "起雾时才出现的雾灵",
    "story": "雾生来的时候没有声音，院子里先起一层薄雾，然后它才出现。它没有固定的形状，远看像一件挂着的旧衣服。它记得每个院子的味道，来过一次就会再来。它不进屋，只在雾最浓的地方站着，等雾散了就走。",
    "arrivalLines": [
      "院子里起了一层雾，雾生站在雾里。",
      "它没有动，只是轮廓轻轻晃了一下。",
      "雾散了一点，它往阴影里退了半步。"
    ],
    "friendLine": "它把一缕雾放进你的手心，凉的，很快就散了。",
    "giftLine": "雾生留下了一根月光灯柱。",
    "friendGiftId": "FU-16",
    "firstMeetCoins": 10,
    "friendCoins": 10
  }
];

export const FURNITURE_CATALOG: FurnitureDef[] = [
  {
    "id": "FU-01",
    "name": "苔垫矮凳",
    "category": "seat",
    "tags": [
      "温暖"
    ],
    "costs": [
      {
        "material": "wood",
        "amount": 2
      },
      {
        "material": "fiber",
        "amount": 2
      }
    ],
    "extraSource": "引导赠送 1 件",
    "unlock": {
      "kind": "craft",
      "note": "在布置模式用材料合成"
    },
    "artKey": "fu-01-seat",
    "artId": "fu-01-seat",
    "footprint": 1,
    "rot": 4,
    "layer": 0,
    "seatY": 0.55
  },
  {
    "id": "FU-02",
    "name": "藤编摇椅",
    "category": "seat",
    "tags": [
      "安静",
      "向阳"
    ],
    "costs": [
      {
        "material": "wood",
        "amount": 5
      },
      {
        "material": "fiber",
        "amount": 4
      }
    ],
    "extraSource": "",
    "unlock": {
      "kind": "craft",
      "note": "在布置模式用材料合成"
    },
    "artKey": "fu-02-seat",
    "artId": "fu-02-seat",
    "footprint": 2,
    "rot": 2,
    "layer": 0,
    "seatY": 0.5
  },
  {
    "id": "FU-03",
    "name": "原木长凳",
    "category": "seat",
    "tags": [
      "向阳"
    ],
    "costs": [
      {
        "material": "wood",
        "amount": 3
      },
      {
        "material": "fiber",
        "amount": 1
      }
    ],
    "extraSource": "",
    "unlock": {
      "kind": "craft",
      "note": "在布置模式用材料合成"
    },
    "artKey": "fu-03-seat",
    "artId": "fu-03-seat",
    "footprint": 2,
    "rot": 4,
    "layer": 0,
    "seatY": 0.55
  },
  {
    "id": "FU-04",
    "name": "蒲团",
    "category": "seat",
    "tags": [
      "安静",
      "温暖"
    ],
    "costs": [
      {
        "material": "fiber",
        "amount": 4
      }
    ],
    "extraSource": "",
    "unlock": {
      "kind": "craft",
      "note": "在布置模式用材料合成"
    },
    "artKey": "fu-04-seat",
    "artId": "fu-04-seat",
    "footprint": 1,
    "rot": 4,
    "layer": 0,
    "seatY": 0.6
  },
  {
    "id": "FU-05",
    "name": "苔石小几",
    "category": "table",
    "tags": [
      "阴凉"
    ],
    "costs": [
      {
        "material": "ore",
        "amount": 3
      },
      {
        "material": "wood",
        "amount": 1
      }
    ],
    "extraSource": "",
    "unlock": {
      "kind": "craft",
      "note": "在布置模式用材料合成"
    },
    "artKey": "fu-05-table",
    "artId": "fu-05-table",
    "footprint": 1,
    "rot": 4,
    "layer": 1
  },
  {
    "id": "FU-06",
    "name": "木作茶台",
    "category": "table",
    "tags": [
      "温暖",
      "安静"
    ],
    "costs": [
      {
        "material": "wood",
        "amount": 6
      },
      {
        "material": "fiber",
        "amount": 3
      }
    ],
    "extraSource": "",
    "unlock": {
      "kind": "craft",
      "note": "在布置模式用材料合成"
    },
    "artKey": "fu-06-table",
    "artId": "fu-06-table",
    "footprint": 2,
    "rot": 4,
    "layer": 1
  },
  {
    "id": "FU-07",
    "name": "露台矮桌",
    "category": "table",
    "tags": [
      "湿润"
    ],
    "costs": [
      {
        "material": "wood",
        "amount": 3
      },
      {
        "material": "dew",
        "amount": 2
      }
    ],
    "extraSource": "",
    "unlock": {
      "kind": "craft",
      "note": "在布置模式用材料合成"
    },
    "artKey": "fu-07-table",
    "artId": "fu-07-table",
    "footprint": 2,
    "rot": 4,
    "layer": 1
  },
  {
    "id": "FU-08",
    "name": "石砌灶台",
    "category": "table",
    "tags": [
      "温暖"
    ],
    "costs": [
      {
        "material": "ore",
        "amount": 6
      },
      {
        "material": "wood",
        "amount": 3
      }
    ],
    "extraSource": "",
    "unlock": {
      "kind": "craft",
      "note": "在布置模式用材料合成"
    },
    "artKey": "fu-08-table",
    "artId": "fu-08-table",
    "footprint": 2,
    "rot": 2,
    "layer": 1
  },
  {
    "id": "FU-09",
    "name": "苔球盆栽",
    "category": "plant",
    "tags": [
      "湿润",
      "阴凉"
    ],
    "costs": [
      {
        "material": "dew",
        "amount": 2
      },
      {
        "material": "fiber",
        "amount": 1
      }
    ],
    "extraSource": "VS-01 朋友",
    "unlock": {
      "kind": "craft",
      "note": "在布置模式用材料合成"
    },
    "artKey": "fu-09-plant",
    "artId": "fu-09-plant",
    "footprint": 1,
    "rot": 4,
    "layer": 0
  },
  {
    "id": "FU-10",
    "name": "铃兰丛",
    "category": "plant",
    "tags": [
      "花香",
      "湿润"
    ],
    "costs": [
      {
        "material": "dew",
        "amount": 3
      },
      {
        "material": "fiber",
        "amount": 2
      }
    ],
    "extraSource": "VS-03 朋友",
    "unlock": {
      "kind": "craft",
      "note": "在布置模式用材料合成"
    },
    "artKey": "fu-10-plant",
    "artId": "fu-10-plant",
    "footprint": 1,
    "rot": 4,
    "layer": 0
  },
  {
    "id": "FU-11",
    "name": "小竹丛",
    "category": "plant",
    "tags": [
      "向阳",
      "安静"
    ],
    "costs": [
      {
        "material": "wood",
        "amount": 2
      },
      {
        "material": "dew",
        "amount": 2
      }
    ],
    "extraSource": "",
    "unlock": {
      "kind": "craft",
      "note": "在布置模式用材料合成"
    },
    "artKey": "fu-11-plant",
    "artId": "fu-11-plant",
    "footprint": 2,
    "rot": 4,
    "layer": 0
  },
  {
    "id": "FU-12",
    "name": "藤蔓架",
    "category": "plant",
    "tags": [
      "花香",
      "阴凉"
    ],
    "costs": [
      {
        "material": "wood",
        "amount": 6
      },
      {
        "material": "fiber",
        "amount": 6
      }
    ],
    "extraSource": "",
    "unlock": {
      "kind": "craft",
      "note": "在布置模式用材料合成"
    },
    "artKey": "fu-12-plant",
    "artId": "fu-12-plant",
    "footprint": 2,
    "rot": 4,
    "layer": 0
  },
  {
    "id": "FU-13",
    "name": "星苔圃",
    "category": "plant",
    "tags": [
      "湿润",
      "向阳"
    ],
    "costs": [
      {
        "material": "dew",
        "amount": 4
      },
      {
        "material": "ore",
        "amount": 1
      }
    ],
    "extraSource": "",
    "unlock": {
      "kind": "craft",
      "note": "在布置模式用材料合成"
    },
    "artKey": "fu-13-plant",
    "artId": "fu-13-plant",
    "footprint": 2,
    "rot": 4,
    "layer": 0
  },
  {
    "id": "FU-14",
    "name": "萤石灯",
    "category": "lamp",
    "tags": [
      "温暖",
      "阴凉"
    ],
    "costs": [
      {
        "material": "ore",
        "amount": 3
      },
      {
        "material": "dew",
        "amount": 1
      }
    ],
    "extraSource": "",
    "unlock": {
      "kind": "craft",
      "note": "在布置模式用材料合成"
    },
    "artKey": "fu-14-lamp",
    "artId": "fu-14-lamp",
    "footprint": 1,
    "rot": 4,
    "layer": 0
  },
  {
    "id": "FU-15",
    "name": "纸灯笼",
    "category": "lamp",
    "tags": [
      "温暖"
    ],
    "costs": [
      {
        "material": "fiber",
        "amount": 3
      },
      {
        "material": "wood",
        "amount": 1
      }
    ],
    "extraSource": "VS-04 朋友",
    "unlock": {
      "kind": "craft",
      "note": "在布置模式用材料合成"
    },
    "artKey": "fu-15-lamp",
    "artId": "fu-15-lamp",
    "footprint": 1,
    "rot": 4,
    "layer": 0
  },
  {
    "id": "FU-16",
    "name": "月光灯柱",
    "category": "lamp",
    "tags": [
      "安静",
      "阴凉"
    ],
    "costs": [
      {
        "material": "ore",
        "amount": 4
      },
      {
        "material": "wood",
        "amount": 2
      }
    ],
    "extraSource": "VS-08 朋友",
    "unlock": {
      "kind": "craft",
      "note": "在布置模式用材料合成"
    },
    "artKey": "fu-16-lamp",
    "artId": "fu-16-lamp",
    "footprint": 2,
    "rot": 4,
    "layer": 0
  },
  {
    "id": "FU-17",
    "name": "旧木信箱",
    "category": "decor",
    "tags": [
      "安静"
    ],
    "costs": [
      {
        "material": "wood",
        "amount": 4
      },
      {
        "material": "ore",
        "amount": 1
      }
    ],
    "extraSource": "",
    "unlock": {
      "kind": "craft",
      "note": "在布置模式用材料合成"
    },
    "artKey": "fu-17-decor",
    "artId": "fu-17-decor",
    "footprint": 1,
    "rot": 2,
    "layer": 0
  },
  {
    "id": "FU-18",
    "name": "石臼水景",
    "category": "decor",
    "tags": [
      "湿润",
      "安静"
    ],
    "costs": [
      {
        "material": "ore",
        "amount": 5
      },
      {
        "material": "dew",
        "amount": 3
      }
    ],
    "extraSource": "图鉴·访客 4/8",
    "unlock": {
      "kind": "craft",
      "note": "在布置模式用材料合成"
    },
    "artKey": "fu-18-decor",
    "artId": "fu-18-decor",
    "footprint": 2,
    "rot": 4,
    "layer": 0
  },
  {
    "id": "FU-19",
    "name": "风车小旗",
    "category": "decor",
    "tags": [
      "向阳"
    ],
    "costs": [
      {
        "material": "wood",
        "amount": 2
      },
      {
        "material": "fiber",
        "amount": 2
      }
    ],
    "extraSource": "",
    "unlock": {
      "kind": "craft",
      "note": "在布置模式用材料合成"
    },
    "artKey": "fu-19-decor",
    "artId": "fu-19-decor",
    "footprint": 2,
    "rot": 2,
    "layer": 0
  },
  {
    "id": "FU-20",
    "name": "陶土小兽",
    "category": "decor",
    "tags": [
      "温暖"
    ],
    "costs": [
      {
        "material": "ore",
        "amount": 2
      },
      {
        "material": "dew",
        "amount": 1
      }
    ],
    "extraSource": "VS-06 朋友",
    "unlock": {
      "kind": "craft",
      "note": "在布置模式用材料合成"
    },
    "artKey": "fu-20-decor",
    "artId": "fu-20-decor",
    "footprint": 1,
    "rot": 4,
    "layer": 0
  },
  {
    "id": "FU-21",
    "name": "花枝挂架",
    "category": "plant",
    "tags": [
      "花香",
      "向阳"
    ],
    "costs": [
      {
        "material": "wood",
        "amount": 2
      },
      {
        "material": "fiber",
        "amount": 1
      }
    ],
    "extraSource": "",
    "unlock": {
      "kind": "craft",
      "note": "在布置模式用材料合成"
    },
    "artKey": "fu-21-plant",
    "artId": "fu-21-plant",
    "footprint": 1,
    "rot": 4,
    "layer": 0
  },
  {
    "id": "FU-22",
    "name": "湿苔石盆",
    "category": "plant",
    "tags": [
      "花香",
      "阴凉"
    ],
    "costs": [
      {
        "material": "ore",
        "amount": 1
      },
      {
        "material": "dew",
        "amount": 2
      }
    ],
    "extraSource": "",
    "unlock": {
      "kind": "craft",
      "note": "在布置模式用材料合成"
    },
    "artKey": "fu-22-plant",
    "artId": "fu-22-plant",
    "footprint": 1,
    "rot": 4,
    "layer": 0
  },
  {
    "id": "FU-23",
    "name": "香草晾台",
    "category": "decor",
    "tags": [
      "花香",
      "湿润"
    ],
    "costs": [
      {
        "material": "dew",
        "amount": 2
      },
      {
        "material": "fiber",
        "amount": 2
      }
    ],
    "extraSource": "",
    "unlock": {
      "kind": "craft",
      "note": "在布置模式用材料合成"
    },
    "artKey": "fu-23-decor",
    "artId": "fu-23-decor",
    "footprint": 1,
    "rot": 4,
    "layer": 0
  },
  {
    "id": "FU-24",
    "name": "干花小束",
    "category": "decor",
    "tags": [
      "花香"
    ],
    "costs": [
      {
        "material": "fiber",
        "amount": 1
      },
      {
        "material": "wood",
        "amount": 3
      }
    ],
    "extraSource": "",
    "unlock": {
      "kind": "craft",
      "note": "在布置模式用材料合成"
    },
    "artKey": "fu-24-decor",
    "artId": "fu-24-decor",
    "footprint": 2,
    "rot": 4,
    "layer": 0
  },
];

export const RECIPE_CATALOG: RecipeDef[] = [
  {
    "id": "RC-01",
    "name": "苔露团",
    "ingredients": [
      {
        "itemId": "ing-dew",
        "qty": 2
      }
    ],
    "description": "湿润清甜，入口像含了一口清晨。",
    "reaction": "它先舔了舔，才整个含住。",
    "unlock": {
      "kind": "default",
      "note": "初始即可料理"
    }
  },
  {
    "id": "RC-02",
    "name": "棱糖",
    "ingredients": [
      {
        "itemId": "ing-prism",
        "qty": 2
      }
    ],
    "description": "咬下去脆生生地响，甜味慢慢才上来。",
    "reaction": "它被响声吓了一跳，又咬了一口。",
    "unlock": {
      "kind": "condition",
      "value": "ingredient:ing-prism",
      "note": "首次获得棱果后解锁"
    }
  },
  {
    "id": "RC-03",
    "name": "潮泡冻",
    "ingredients": [
      {
        "itemId": "ing-bubble",
        "qty": 2
      }
    ],
    "description": "会轻轻晃，凉气从舌尖走到耳朵。",
    "reaction": "它抖了一下耳朵，眼睛亮了。",
    "unlock": {
      "kind": "condition",
      "value": "ingredient:ing-bubble",
      "note": "首次获得潮泡后解锁"
    }
  },
  {
    "id": "RC-04",
    "name": "蜜栗酥",
    "ingredients": [
      {
        "itemId": "ing-chestnut",
        "qty": 2
      },
      {
        "itemId": "ing-dew",
        "qty": 1
      }
    ],
    "description": "外层酥，里面是热的栗子泥。",
    "reaction": "它小口小口地吃，怕掉渣。",
    "unlock": {
      "kind": "visitorFriend",
      "value": "VS-07",
      "note": "蜜栗成为朋友或首次做出后解锁"
    }
  },
  {
    "id": "RC-05",
    "name": "三色露羹",
    "ingredients": [
      {
        "itemId": "ing-dew",
        "qty": 2
      },
      {
        "itemId": "ing-prism",
        "qty": 1
      },
      {
        "itemId": "ing-bubble",
        "qty": 1
      }
    ],
    "description": "三种颜色不混，舀起来像一小截彩虹。",
    "reaction": "它先挑了自己最喜欢的那个颜色。",
    "unlock": {
      "kind": "condition",
      "value": "ingredients:all",
      "note": "四种食材齐备后可见"
    }
  },
  {
    "id": "RC-06",
    "name": "潮泡果冻盏",
    "ingredients": [
      {
        "itemId": "ing-bubble",
        "qty": 2
      },
      {
        "itemId": "ing-prism",
        "qty": 1
      }
    ],
    "description": "盛在小盏里，晃一下会有回声似的。",
    "reaction": "它用爪子碰了碰，看它晃。",
    "unlock": {
      "kind": "visitorFriend",
      "value": "VS-05",
      "note": "潮仔成为朋友或首次做出后解锁"
    }
  },
  {
    "id": "RC-07",
    "name": "蜜栗烤饼",
    "ingredients": [
      {
        "itemId": "ing-chestnut",
        "qty": 2
      },
      {
        "itemId": "ing-dew",
        "qty": 1
      }
    ],
    "description": "烤到边缘微焦，掰开有热气。",
    "reaction": "它把最烫的那块留到了最后。",
    "unlock": {
      "kind": "visitorFriend",
      "value": "VS-02",
      "note": "砾砾成为朋友或首次做出后解锁"
    }
  },
  {
    "id": "RC-08",
    "name": "苔露浓汤",
    "ingredients": [
      {
        "itemId": "ing-dew",
        "qty": 3
      },
      {
        "itemId": "ing-bubble",
        "qty": 1
      }
    ],
    "description": "很稠，喝完之后肚子是暖的。",
    "reaction": "它喝完趴了一会儿，不肯动。",
    "unlock": {
      "kind": "condition",
      "value": "cook:grade-a",
      "note": "火候 A 以上完成一次后解锁"
    }
  },
  {
    "id": "RC-09",
    "name": "棱果脆片",
    "ingredients": [
      {
        "itemId": "ing-prism",
        "qty": 2
      },
      {
        "itemId": "ing-chestnut",
        "qty": 1
      }
    ],
    "description": "薄得透光，嚼起来停不下来。",
    "reaction": "它吃得很响，自己也愣了一下。",
    "unlock": {
      "kind": "condition",
      "value": "cook:grade-a",
      "note": "火候 A 以上完成一次后解锁"
    }
  },
  {
    "id": "RC-10",
    "name": "四味小釜",
    "ingredients": [
      {
        "itemId": "ing-dew",
        "qty": 1
      },
      {
        "itemId": "ing-prism",
        "qty": 1
      },
      {
        "itemId": "ing-bubble",
        "qty": 2
      },
      {
        "itemId": "ing-chestnut",
        "qty": 1
      }
    ],
    "description": "四种味道各占一角，最后又混在一起。",
    "reaction": "它每个角都尝了一遍，才决定从哪开始。",
    "unlock": {
      "kind": "condition",
      "value": "ingredients:all-four",
      "note": "拥有全部 4 种食材后解锁"
    }
  },
  {
    "id": "RC-11",
    "name": "月见团子",
    "ingredients": [
      {
        "itemId": "ing-dew",
        "qty": 2
      },
      {
        "itemId": "ing-chestnut",
        "qty": 2
      },
      {
        "itemId": "ing-prism",
        "qty": 1
      }
    ],
    "description": "软，甜，适合放在夜里吃。",
    "reaction": "它吃到一半抬头看了看月亮。",
    "unlock": {
      "kind": "condition",
      "value": "cook:night",
      "note": "夜间（20:00–06:00）做出 1 道菜后解锁"
    }
  },
  {
    "id": "RC-12",
    "name": "潮声暖锅",
    "ingredients": [
      {
        "itemId": "ing-bubble",
        "qty": 3
      },
      {
        "itemId": "ing-dew",
        "qty": 2
      },
      {
        "itemId": "ing-chestnut",
        "qty": 1
      }
    ],
    "description": "一边煮一边听，像把溪水端上了桌。",
    "reaction": "它把鼻子凑到锅边，被热气熏得眯起眼。",
    "unlock": {
      "kind": "condition",
      "value": "goal:5",
      "note": "完成每日目标 5 次后解锁"
    }
  }
];

export const JOURNAL_CATALOG: JournalTemplate[] = [
  {
    "id": "JN-01",
    "trigger": "新档第一天",
    "text": "第一天，院子里只有风和它。",
    "tags": [
      "new"
    ],
    "time": "any",
    "weather": "any"
  },
  {
    "id": "JN-02",
    "trigger": "普通·晴",
    "text": "{name}在院子里追了一会儿蝴蝶，最后什么也没追到。",
    "tags": [
      "normal",
      "sunny"
    ],
    "time": "any",
    "weather": "sunny"
  },
  {
    "id": "JN-03",
    "trigger": "普通·心情高",
    "text": "今天没什么事，它把尾巴晒得很暖。",
    "tags": [
      "normal",
      "mood"
    ],
    "time": "any",
    "weather": "any"
  },
  {
    "id": "JN-04",
    "trigger": "有访客",
    "text": "{visitor}来过，和{name}并排坐了很久。",
    "tags": [
      "visitor"
    ],
    "time": "any",
    "weather": "any"
  },
  {
    "id": "JN-05",
    "trigger": "访客成朋友",
    "text": "{visitor}第三次来了，从此算是朋友。",
    "tags": [
      "visitor",
      "friend"
    ],
    "time": "any",
    "weather": "any"
  },
  {
    "id": "JN-06",
    "trigger": "散步·院外",
    "text": "你们沿着院外小径走了一圈，带回木片和草籽。",
    "tags": [
      "walk",
      "outside"
    ],
    "time": "any",
    "weather": "any"
  },
  {
    "id": "JN-07",
    "trigger": "散步·溪边",
    "text": "溪边很安静，{name}盯着水面看了很久。",
    "tags": [
      "walk",
      "stream"
    ],
    "time": "any",
    "weather": "any"
  },
  {
    "id": "JN-08",
    "trigger": "料理成功",
    "text": "今天做了{dish}，它把碗舔得发亮。",
    "tags": [
      "cook"
    ],
    "time": "any",
    "weather": "any"
  },
  {
    "id": "JN-09",
    "trigger": "学习",
    "text": "它记住了三张卡，第四张靠猜。",
    "tags": [
      "study"
    ],
    "time": "any",
    "weather": "any"
  },
  {
    "id": "JN-10",
    "trigger": "陪玩",
    "text": "它跳得很高，落地时晃了一下。",
    "tags": [
      "play"
    ],
    "time": "any",
    "weather": "any"
  },
  {
    "id": "JN-11",
    "trigger": "打理",
    "text": "梳完毛，它蓬松得像另一只契兽。",
    "tags": [
      "groom"
    ],
    "time": "any",
    "weather": "any"
  },
  {
    "id": "JN-12",
    "trigger": "布置",
    "text": "你把{fu}挪到了窗边，院子看起来不一样了。",
    "tags": [
      "homestead"
    ],
    "time": "any",
    "weather": "any"
  },
  {
    "id": "JN-13",
    "trigger": "换装",
    "text": "今天穿了{dr}，它走路的声音变了。",
    "tags": [
      "wardrobe"
    ],
    "time": "any",
    "weather": "any"
  },
  {
    "id": "JN-14",
    "trigger": "商城购买",
    "text": "你在商城挑了很久，最后买了{dr}。",
    "tags": [
      "shop",
      "wardrobe"
    ],
    "time": "any",
    "weather": "any"
  },
  {
    "id": "JN-15",
    "trigger": "升级",
    "text": "它长大了一点，影子也长了一点。",
    "tags": [
      "level"
    ],
    "time": "any",
    "weather": "any"
  },
  {
    "id": "JN-16",
    "trigger": "形态进阶",
    "text": "今天它换了形态，站在门口像个新来的。",
    "tags": [
      "level",
      "form"
    ],
    "time": "any",
    "weather": "any"
  },
  {
    "id": "JN-17",
    "trigger": "羁绊升档",
    "text": "它开始在你进门时先抬头。",
    "tags": [
      "bond"
    ],
    "time": "any",
    "weather": "any"
  },
  {
    "id": "JN-18",
    "trigger": "雨天（内部）",
    "text": "雨下了一天，它躲在屋檐下看水。",
    "tags": [
      "weather",
      "rain"
    ],
    "time": "any",
    "weather": "rainy"
  },
  {
    "id": "JN-19",
    "trigger": "雾天（内部）",
    "text": "雾很厚，院子只剩下轮廓。",
    "tags": [
      "weather",
      "fog"
    ],
    "time": "any",
    "weather": "foggy"
  },
  {
    "id": "JN-20",
    "trigger": "共鸣满",
    "text": "今天共鸣满了，它在灯下睡着了。",
    "tags": [
      "daily",
      "full"
    ],
    "time": "any",
    "weather": "any"
  },
  {
    "id": "JN-21",
    "trigger": "无访客",
    "text": "今天没有客人，院子很安静。",
    "tags": [
      "quiet"
    ],
    "time": "any",
    "weather": "any"
  },
  {
    "id": "JN-22",
    "trigger": "离线回归",
    "text": "你不在的时候，它把门口的叶子扫成了一小堆。",
    "tags": [
      "offline"
    ],
    "time": "any",
    "weather": "any"
  },
  {
    "id": "JN-23",
    "trigger": "拍照",
    "text": "今天拍了一张，它的鼻子占了半个画面。",
    "tags": [
      "photo"
    ],
    "time": "any",
    "weather": "any"
  },
  {
    "id": "JN-24",
    "trigger": "喂食",
    "text": "它把最好吃的那口留到了最后。",
    "tags": [
      "feed"
    ],
    "time": "any",
    "weather": "any"
  },
  {
    "id": "JN-25",
    "trigger": "新食谱",
    "text": "第一次做{dish}，火候刚好。",
    "tags": [
      "cook",
      "recipe"
    ],
    "time": "any",
    "weather": "any"
  },
  {
    "id": "JN-26",
    "trigger": "新家具",
    "text": "小院多了一件{fu}，它绕着看了三圈。",
    "tags": [
      "homestead",
      "furniture"
    ],
    "time": "any",
    "weather": "any"
  },
  {
    "id": "JN-27",
    "trigger": "图鉴点亮",
    "text": "图鉴又亮了一页。",
    "tags": [
      "codex"
    ],
    "time": "any",
    "weather": "any"
  },
  {
    "id": "JN-28",
    "trigger": "手帐满 7 天",
    "text": "手帐写到第七天，翻回去都是小事。",
    "tags": [
      "journal",
      "milestone"
    ],
    "time": "any",
    "weather": "any"
  },
  {
    "id": "JN-29",
    "trigger": "当月最后一天",
    "text": "这个月最后一天，院子里多了几样东西。",
    "tags": [
      "milestone"
    ],
    "time": "any",
    "weather": "any"
  },
  {
    "id": "JN-30",
    "trigger": "深夜进入",
    "text": "很晚了，它还醒着，陪你看了一会儿天。",
    "tags": [
      "night"
    ],
    "time": "night",
    "weather": "any"
  }
];

export const ACHIEVEMENT_CATALOG: AchievementDef[] = [
  {
    "id": "AC-01",
    "name": "初次契约",
    "condition": "创建完成",
    "description": "你们的故事从一间空院子开始。",
    "metric": "contract",
    "target": 1,
    "coins": 20
  },
  {
    "id": "AC-02",
    "name": "第一件衣裳",
    "condition": "购买并穿上任意部位装扮",
    "description": "它今天看起来不太一样。",
    "metric": "parts_equipped",
    "target": 1,
    "coins": 20
  },
  {
    "id": "AC-03",
    "name": "第一位访客",
    "condition": "任意访客首次到访",
    "description": "有人循着灯光找来了。",
    "metric": "visitors_met",
    "target": 1,
    "coins": 20
  },
  {
    "id": "AC-04",
    "name": "第一位朋友",
    "condition": "任意访客到访 3 次",
    "description": "它开始记得门口的脚步。",
    "metric": "visitor_friends",
    "target": 1,
    "coins": 20
  },
  {
    "id": "AC-05",
    "name": "三样照看",
    "condition": "摸头、逗玩、梳毛、喂食中完成 3 类",
    "description": "它慢慢习惯了你的手。",
    "metric": "care_kinds",
    "target": 3,
    "coins": 20
  },
  {
    "id": "AC-06",
    "name": "七日手帐",
    "condition": "手帐记录 7 天",
    "description": "一周的小事，翻回去都在。",
    "metric": "journal_days",
    "target": 7,
    "coins": 20
  },
  {
    "id": "AC-07",
    "name": "换一身",
    "condition": "保存 1 套搭配预设",
    "description": "它今天看起来不太一样。",
    "metric": "wardrobe_presets",
    "target": 1,
    "coins": 20
  },
  {
    "id": "AC-08",
    "name": "三样花纹",
    "condition": "拥有或解锁 3 种花纹",
    "description": "它身上慢慢有了自己的纹路。",
    "metric": "patterns_unlocked",
    "target": 3,
    "coins": 20
  },
  {
    "id": "AC-09",
    "name": "亲近",
    "condition": "羁绊达到 40",
    "description": "它开始在你进门时先抬头。",
    "metric": "bond",
    "target": 40,
    "coins": 20
  },
  {
    "id": "AC-10",
    "name": "半本图鉴",
    "condition": "图鉴总解锁达到 20 条",
    "description": "本子厚了一半。",
    "metric": "codex_total",
    "target": 20,
    "coins": 20
  },
  {
    "id": "AC-11",
    "name": "十日小事",
    "condition": "累计完成每日目标 10 次",
    "description": "小事做久了，也成了日子。",
    "metric": "daily_goals",
    "target": 10,
    "coins": 20
  },
  {
    "id": "AC-12",
    "name": "六件衣裳",
    "condition": "拥有 6 件部位装扮",
    "description": "柜子开始有点满了。",
    "metric": "parts_owned",
    "target": 6,
    "coins": 20
  }
];

export const DIALOGUE_CATALOG: DialogueLine[] = [
  {
    "id": "A-01",
    "group": "greeting",
    "trigger": "创建完成",
    "text": "从今天起，这间院子有你一份。"
  },
  {
    "id": "A-02",
    "group": "greeting",
    "trigger": "取名确认",
    "text": "「{name}」，念起来像风穿过叶子。"
  },
  {
    "id": "A-03",
    "group": "greeting",
    "trigger": "初次见面·绒芽",
    "text": "它从苔丛里探出头，先看了看你的手。"
  },
  {
    "id": "A-04",
    "group": "greeting",
    "trigger": "初次见面·晶簇",
    "text": "碎晶在它身边转了一圈，像在打量你。"
  },
  {
    "id": "A-05",
    "group": "greeting",
    "trigger": "初次见面·潮涌",
    "text": "它鼓了一下，像刚醒来的水泡。"
  },
  {
    "id": "A-06",
    "group": "greeting",
    "trigger": "首次进入小院",
    "text": "院子还空着，正好留给你。"
  },
  {
    "id": "A-07",
    "group": "greeting",
    "trigger": "首次摸摸",
    "text": "它把额头抵过来，停了两秒。"
  },
  {
    "id": "A-08",
    "group": "greeting",
    "trigger": "首次喂食",
    "text": "它先闻了闻，才小口咬下去。"
  },
  {
    "id": "A-09",
    "group": "greeting",
    "trigger": "首次散步",
    "text": "它在门口等你，尾巴扫起一小片灰。"
  },
  {
    "id": "A-10",
    "group": "greeting",
    "trigger": "首日结束",
    "text": "灯还亮着，它已经趴在门槛边了。"
  },
  {
    "id": "B-01",
    "group": "time",
    "trigger": "清晨",
    "text": "它比你醒得早，正对着雾发呆。"
  },
  {
    "id": "B-02",
    "group": "time",
    "trigger": "清晨",
    "text": "叶尖的露水被它舔掉了一半。"
  },
  {
    "id": "B-03",
    "group": "time",
    "trigger": "清晨",
    "text": "它把门口的落叶推成一排。"
  },
  {
    "id": "B-04",
    "group": "time",
    "trigger": "清晨",
    "text": "它听见你的脚步，耳朵先转过来。"
  },
  {
    "id": "B-05",
    "group": "time",
    "trigger": "清晨",
    "text": "空气里有炊烟的味道，它吸了吸鼻子。"
  },
  {
    "id": "B-06",
    "group": "time",
    "trigger": "白天",
    "text": "它追着一只蝴蝶，绕了院子两圈。"
  },
  {
    "id": "B-07",
    "group": "time",
    "trigger": "白天",
    "text": "它把自己摊在阳光最厚的那块地上。"
  },
  {
    "id": "B-08",
    "group": "time",
    "trigger": "白天",
    "text": "它对着水盆里的自己看了很久。"
  },
  {
    "id": "B-09",
    "group": "time",
    "trigger": "白天",
    "text": "风把它的毛吹乱，它懒得理。"
  },
  {
    "id": "B-10",
    "group": "time",
    "trigger": "白天",
    "text": "它把一颗小石子拨来拨去，很认真。"
  },
  {
    "id": "B-11",
    "group": "time",
    "trigger": "黄昏",
    "text": "它坐在门槛上，看远处的云变颜色。"
  },
  {
    "id": "B-12",
    "group": "time",
    "trigger": "黄昏",
    "text": "它把玩具叼回来，放在你脚边。"
  },
  {
    "id": "B-13",
    "group": "time",
    "trigger": "黄昏",
    "text": "它打了个哈欠，眼睛还睁着。"
  },
  {
    "id": "B-14",
    "group": "time",
    "trigger": "黄昏",
    "text": "它数着归巢的鸟，数到第三只就忘了。"
  },
  {
    "id": "B-15",
    "group": "time",
    "trigger": "黄昏",
    "text": "斜光把它的影子拉得很长。"
  },
  {
    "id": "B-16",
    "group": "time",
    "trigger": "夜晚",
    "text": "它仰头看星星，尾巴轻轻拍地。"
  },
  {
    "id": "B-17",
    "group": "time",
    "trigger": "夜晚",
    "text": "它把身体缩成一团，只露出耳朵。"
  },
  {
    "id": "B-18",
    "group": "time",
    "trigger": "夜晚",
    "text": "萤火虫停在它鼻尖，它屏住呼吸。"
  },
  {
    "id": "B-19",
    "group": "time",
    "trigger": "夜晚",
    "text": "它听见远处的声音，抬头看了一会儿。"
  },
  {
    "id": "B-20",
    "group": "time",
    "trigger": "夜晚",
    "text": "它守在灯下，像在等谁回来。"
  },
  {
    "id": "C-01",
    "group": "mood",
    "trigger": "饱食 < 50",
    "text": "它的肚子轻轻叫了一声，它假装没听见。"
  },
  {
    "id": "C-02",
    "group": "mood",
    "trigger": "饱食 < 50",
    "text": "它看了看食盆，又看了看你。"
  },
  {
    "id": "C-03",
    "group": "mood",
    "trigger": "饱食 < 50",
    "text": "它把最后一点碎屑舔干净了。"
  },
  {
    "id": "C-04",
    "group": "mood",
    "trigger": "饱食 < 50",
    "text": "它趴着不动，省着力气。"
  },
  {
    "id": "C-05",
    "group": "mood",
    "trigger": "饱食 < 50",
    "text": "它闻到了厨房的方向。"
  },
  {
    "id": "C-06",
    "group": "mood",
    "trigger": "心情 < 50",
    "text": "它今天不太想动，只是看着门口。"
  },
  {
    "id": "C-07",
    "group": "mood",
    "trigger": "心情 < 50",
    "text": "它把脸埋进爪子里。"
  },
  {
    "id": "C-08",
    "group": "mood",
    "trigger": "心情 < 50",
    "text": "它对你摇了下尾巴，幅度很小。"
  },
  {
    "id": "C-09",
    "group": "mood",
    "trigger": "心情 < 50",
    "text": "它坐在角落，背对着院子。"
  },
  {
    "id": "C-10",
    "group": "mood",
    "trigger": "心情 < 50",
    "text": "它听见你叫它，过了会儿才回头。"
  },
  {
    "id": "C-11",
    "group": "mood",
    "trigger": "整洁 < 50",
    "text": "它的毛翘起一撮，怎么都压不下去。"
  },
  {
    "id": "C-12",
    "group": "mood",
    "trigger": "整洁 < 50",
    "text": "它抖了抖，落下一层灰。"
  },
  {
    "id": "C-13",
    "group": "mood",
    "trigger": "整洁 < 50",
    "text": "它蹭了蹭墙角，把灰蹭得更匀了。"
  },
  {
    "id": "C-14",
    "group": "mood",
    "trigger": "整洁 < 50",
    "text": "它的爪子上沾着泥，走一步一个印。"
  },
  {
    "id": "C-15",
    "group": "mood",
    "trigger": "整洁 < 50",
    "text": "它自己舔了舔，但没什么用。"
  },
  {
    "id": "D-01",
    "group": "interact",
    "trigger": "摸摸",
    "text": "它眯起眼睛，往你手心蹭。"
  },
  {
    "id": "D-02",
    "group": "interact",
    "trigger": "摸摸",
    "text": "它把头顶到你掌下，示意继续。"
  },
  {
    "id": "D-03",
    "group": "interact",
    "trigger": "摸摸",
    "text": "它抖了抖耳朵，没躲。"
  },
  {
    "id": "D-04",
    "group": "interact",
    "trigger": "摸摸",
    "text": "它舒服得打了个小呼噜。"
  },
  {
    "id": "D-05",
    "group": "interact",
    "trigger": "摸摸",
    "text": "它侧过头，让你摸到下巴。"
  },
  {
    "id": "D-06",
    "group": "interact",
    "trigger": "摸摸",
    "text": "它伸出爪子，轻轻搭在你手腕上。"
  },
  {
    "id": "D-07",
    "group": "interact",
    "trigger": "聊天",
    "text": "它认真听着，偶尔眨一下眼。"
  },
  {
    "id": "D-08",
    "group": "interact",
    "trigger": "聊天",
    "text": "你说到一半，它歪了歪头。"
  },
  {
    "id": "D-09",
    "group": "interact",
    "trigger": "聊天",
    "text": "它把爪子放在你鞋面上，像在回应。"
  },
  {
    "id": "D-10",
    "group": "interact",
    "trigger": "聊天",
    "text": "它打了个哈欠，又立刻坐直。"
  },
  {
    "id": "D-11",
    "group": "interact",
    "trigger": "聊天",
    "text": "它看向你说的方向，那里什么也没有。"
  },
  {
    "id": "D-12",
    "group": "interact",
    "trigger": "聊天",
    "text": "它舔了舔你的指尖，算是说完了。"
  },
  {
    "id": "D-13",
    "group": "interact",
    "trigger": "喂食",
    "text": "它小口小口地吃，怕掉渣。"
  },
  {
    "id": "D-14",
    "group": "interact",
    "trigger": "喂食",
    "text": "它吃到一半抬头看你，确认你还在。"
  },
  {
    "id": "D-15",
    "group": "interact",
    "trigger": "喂食",
    "text": "它把最好吃的那口留到了最后。"
  },
  {
    "id": "D-16",
    "group": "interact",
    "trigger": "喂食",
    "text": "它吃完舔了舔嘴角，很满足。"
  },
  {
    "id": "D-17",
    "group": "interact",
    "trigger": "拍照",
    "text": "它看见镜头，坐得比平时端正。"
  },
  {
    "id": "D-18",
    "group": "interact",
    "trigger": "拍照",
    "text": "它凑近镜头，鼻子占了大半个画面。"
  },
  {
    "id": "D-19",
    "group": "interact",
    "trigger": "拍照",
    "text": "它别过头，只给你一个侧脸。"
  },
  {
    "id": "D-20",
    "group": "interact",
    "trigger": "拍照",
    "text": "闪光亮起时，它眨了一下眼。"
  },
  {
    "id": "E-01",
    "group": "activity",
    "trigger": "学习前",
    "text": "它把书推到你们中间，等你翻开。"
  },
  {
    "id": "E-02",
    "group": "activity",
    "trigger": "学习后",
    "text": "它记住了三张卡，还有一张靠猜。"
  },
  {
    "id": "E-03",
    "group": "activity",
    "trigger": "陪玩前",
    "text": "它已经叼着球站在门口了。"
  },
  {
    "id": "E-04",
    "group": "activity",
    "trigger": "陪玩后",
    "text": "它喘着气，尾巴还在摇。"
  },
  {
    "id": "E-05",
    "group": "activity",
    "trigger": "散步前",
    "text": "它先跑到门口，又回来等你。"
  },
  {
    "id": "E-06",
    "group": "activity",
    "trigger": "散步后",
    "text": "它带回一身草籽和一段见闻。"
  },
  {
    "id": "E-07",
    "group": "activity",
    "trigger": "料理前",
    "text": "它蹲在灶台边，鼻子一动一动。"
  },
  {
    "id": "E-08",
    "group": "activity",
    "trigger": "料理后",
    "text": "它把碗舔得发亮，像新的一样。"
  },
  {
    "id": "E-09",
    "group": "activity",
    "trigger": "打理前",
    "text": "它看见梳子，先躲了一下。"
  },
  {
    "id": "E-10",
    "group": "activity",
    "trigger": "打理后",
    "text": "它变蓬松了，走路都轻。"
  },
  {
    "id": "E-11",
    "group": "activity",
    "trigger": "结算·普通",
    "text": "今天这样就很好。"
  },
  {
    "id": "E-12",
    "group": "activity",
    "trigger": "结算·升级",
    "text": "它好像又长大了一点点。"
  },
  {
    "id": "E-13",
    "group": "activity",
    "trigger": "结算·新图鉴",
    "text": "这一页，以后可以翻回来看。"
  },
  {
    "id": "E-14",
    "group": "activity",
    "trigger": "结算·材料",
    "text": "篮子里多了几样东西。"
  },
  {
    "id": "E-15",
    "group": "activity",
    "trigger": "结算·上限",
    "text": "今天的共鸣已经满了，明天继续。"
  },
  {
    "id": "F-01",
    "group": "visitor",
    "trigger": "门口有动静",
    "text": "门口有动静，它先站了起来。"
  },
  {
    "id": "F-02",
    "group": "visitor",
    "trigger": "访客进门",
    "text": "它把客人带到院子中间，像在介绍。"
  },
  {
    "id": "F-03",
    "group": "visitor",
    "trigger": "访客停留",
    "text": "它和客人并排坐着，谁也没说话。"
  },
  {
    "id": "F-04",
    "group": "visitor",
    "trigger": "访客离开",
    "text": "客人要走时，它送到门口。"
  },
  {
    "id": "F-05",
    "group": "visitor",
    "trigger": "访客坐下",
    "text": "它把最喜欢的垫子让给了客人。"
  },
  {
    "id": "F-06",
    "group": "visitor",
    "trigger": "访客带篮子",
    "text": "它偷偷闻了闻客人的篮子。"
  },
  {
    "id": "F-07",
    "group": "visitor",
    "trigger": "访客摸头",
    "text": "客人摸了摸它，它没有躲。"
  },
  {
    "id": "F-08",
    "group": "visitor",
    "trigger": "访客留礼",
    "text": "它把客人留下的东西叼给你。"
  },
  {
    "id": "F-09",
    "group": "visitor",
    "trigger": "访客走后",
    "text": "客人走后，它在门口坐了一会儿。"
  },
  {
    "id": "F-10",
    "group": "visitor",
    "trigger": "朋友访客",
    "text": "它记得这位客人来过。"
  },
  {
    "id": "G-01",
    "group": "wardrobe",
    "trigger": "试穿合身",
    "text": "这件和它今天的围巾很配。"
  },
  {
    "id": "G-02",
    "group": "wardrobe",
    "trigger": "换装",
    "text": "它转了个圈，让你看背面。"
  },
  {
    "id": "G-03",
    "group": "wardrobe",
    "trigger": "换鞋",
    "text": "戴上之后，它走路的声音变了。"
  },
  {
    "id": "G-04",
    "group": "wardrobe",
    "trigger": "换头饰",
    "text": "它好像不太习惯，但没摘下来。"
  },
  {
    "id": "G-05",
    "group": "wardrobe",
    "trigger": "换花纹",
    "text": "花纹在光下才看得出来。"
  },
  {
    "id": "G-06",
    "group": "wardrobe",
    "trigger": "换手套",
    "text": "它低头看了看自己的爪子。"
  },
  {
    "id": "G-07",
    "group": "wardrobe",
    "trigger": "换好整套",
    "text": "换好衣服，它去照了照水盆。"
  },
  {
    "id": "G-08",
    "group": "wardrobe",
    "trigger": "新购",
    "text": "它把这件当成了新朋友。"
  },
  {
    "id": "G-09",
    "group": "wardrobe",
    "trigger": "差一件",
    "text": "柜子里还差一件就齐了。"
  },
  {
    "id": "G-10",
    "group": "wardrobe",
    "trigger": "玩家挑选",
    "text": "它更喜欢你亲手挑的这件。"
  }
];

export const DAILY_GOAL_CATALOG: DailyGoalDef[] = [
  {
    "id": "DG-1",
    "text": "远行 1 次",
    "kind": "always",
    "metric": "adventure",
    "target": 1
  },
  {
    "id": "DG-2",
    "text": "完成 1 次陪玩",
    "kind": "always",
    "metric": "play",
    "target": 1
  },
  {
    "id": "DG-3",
    "text": "完成 1 次学习",
    "kind": "always",
    "metric": "study",
    "target": 1
  },
  {
    "id": "DG-4",
    "text": "摸摸 3 次",
    "kind": "always",
    "metric": "touch",
    "target": 3
  },
  {
    "id": "DG-5",
    "text": "摆下 1 件家具",
    "kind": "always",
    "metric": "placed",
    "target": 1
  },
  {
    "id": "DG-6",
    "text": "打理 1 次",
    "kind": "always",
    "metric": "brush",
    "target": 1
  },
  {
    "id": "DG-7",
    "text": "给访客喂食或送礼 1 次",
    "kind": "conditional",
    "metric": "visitor_interact",
    "target": 1
  },
  {
    "id": "DG-8",
    "text": "布置或更换 1 件家具 / 装扮",
    "kind": "always",
    "metric": "decorate_or_dress",
    "target": 1
  }
];

export const CONSUMABLE_CATALOG: ConsumableDef[] = [
  {
    "id": "IT-01",
    "name": "苔露团·现成",
    "category": "food",
    "price": 12,
    "description": "不用开火，拆开就能吃。",
    "effect": "饱食 +30",
    "grants": [
      {
        "itemId": "food-rc-01",
        "qty": 1
      }
    ],
    "repeatable": true,
    "freeWhenUnlocked": false,
    "unlock": {
      "kind": "shop",
      "note": "商城常驻，12 绒币"
    },
    "artKey": "A-11"
  },
  {
    "id": "IT-02",
    "name": "棱糖·现成",
    "category": "food",
    "price": 16,
    "description": "脆的，适合当零嘴。",
    "effect": "饱食 +30",
    "grants": [
      {
        "itemId": "food-rc-02",
        "qty": 1
      }
    ],
    "repeatable": true,
    "freeWhenUnlocked": false,
    "unlock": {
      "kind": "shop",
      "note": "商城常驻，16 绒币"
    },
    "artKey": "A-11"
  },
  {
    "id": "IT-03",
    "name": "潮泡冻·现成",
    "category": "food",
    "price": 18,
    "description": "凉的，晃一晃再吃。",
    "effect": "饱食 +30",
    "grants": [
      {
        "itemId": "food-rc-03",
        "qty": 1
      }
    ],
    "repeatable": true,
    "freeWhenUnlocked": false,
    "unlock": {
      "kind": "shop",
      "note": "商城常驻，18 绒币"
    },
    "artKey": "A-11"
  },
  {
    "id": "IT-04",
    "name": "蜜栗酥·现成",
    "category": "food",
    "price": 20,
    "description": "还是温的。",
    "effect": "饱食 +30",
    "grants": [
      {
        "itemId": "food-rc-04",
        "qty": 1
      }
    ],
    "repeatable": true,
    "freeWhenUnlocked": false,
    "unlock": {
      "kind": "shop",
      "note": "商城常驻，20 绒币"
    },
    "artKey": "A-11"
  },
  {
    "id": "IT-05",
    "name": "材料包·木与纤维",
    "category": "material",
    "price": 30,
    "description": "三块木头，三束纤维。",
    "effect": "木 3、纤维 3",
    "grants": [
      {
        "itemId": "wood",
        "qty": 3
      },
      {
        "itemId": "fiber",
        "qty": 3
      }
    ],
    "repeatable": true,
    "freeWhenUnlocked": false,
    "unlock": {
      "kind": "shop",
      "note": "商城常驻，30 绒币"
    },
    "artKey": "A-11"
  },
  {
    "id": "IT-06",
    "name": "材料包·露与矿",
    "category": "material",
    "price": 40,
    "description": "三瓶露，三块矿。",
    "effect": "露 3、矿 3",
    "grants": [
      {
        "itemId": "dew",
        "qty": 3
      },
      {
        "itemId": "ore",
        "qty": 3
      }
    ],
    "repeatable": true,
    "freeWhenUnlocked": false,
    "unlock": {
      "kind": "shop",
      "note": "商城常驻，40 绒币"
    },
    "artKey": "A-11"
  },
  {
    "id": "IT-07",
    "name": "材料包·四味小包",
    "category": "material",
    "price": 50,
    "description": "四样各一点，够做一件小东西。",
    "effect": "木/纤维/露/矿 各 2",
    "grants": [
      {
        "itemId": "wood",
        "qty": 2
      },
      {
        "itemId": "fiber",
        "qty": 2
      },
      {
        "itemId": "dew",
        "qty": 2
      },
      {
        "itemId": "ore",
        "qty": 2
      }
    ],
    "repeatable": true,
    "freeWhenUnlocked": false,
    "unlock": {
      "kind": "shop",
      "note": "商城常驻，50 绒币"
    },
    "artKey": "A-11"
  },
  {
    "id": "IT-08",
    "name": "贴纸·苔点",
    "category": "sticker",
    "price": 15,
    "description": "贴在今天那一页。",
    "effect": "手帐贴纸 ×1",
    "grants": [
      {
        "itemId": "sticker-moss",
        "qty": 1
      }
    ],
    "repeatable": true,
    "freeWhenUnlocked": false,
    "unlock": {
      "kind": "shop",
      "note": "商城常驻，15 绒币"
    },
    "artKey": "A-11"
  },
  {
    "id": "IT-09",
    "name": "贴纸·铃兰",
    "category": "sticker",
    "price": 20,
    "description": "一点点花香。",
    "effect": "手帐贴纸 ×1",
    "grants": [
      {
        "itemId": "sticker-lily",
        "qty": 1
      }
    ],
    "repeatable": true,
    "freeWhenUnlocked": false,
    "unlock": {
      "kind": "shop",
      "note": "商城常驻，20 绒币"
    },
    "artKey": "A-11"
  },
  {
    "id": "IT-10",
    "name": "贴纸·锅气",
    "category": "sticker",
    "price": 25,
    "description": "给今天做的菜留个记号。",
    "effect": "手帐贴纸 ×1",
    "grants": [
      {
        "itemId": "sticker-wok",
        "qty": 1
      }
    ],
    "repeatable": true,
    "freeWhenUnlocked": true,
    "unlock": {
      "kind": "codex",
      "category": "recipes",
      "target": 8,
      "note": "图鉴·食谱达到 8/12 后免费送 1 张；仍可购买"
    },
    "artKey": "A-11"
  },
  {
    "id": "IT-11",
    "name": "留影边框·暖纸",
    "category": "postcard",
    "price": 40,
    "description": "米色的边，像旧照片。",
    "effect": "导出边框",
    "grants": [
      {
        "itemId": "border-warm-paper",
        "qty": 1
      }
    ],
    "repeatable": false,
    "freeWhenUnlocked": true,
    "unlock": {
      "kind": "codex",
      "category": "mementos",
      "target": 6,
      "note": "纪念图鉴达到 6/12 后免费送 1 个；仍可购买"
    },
    "artKey": "A-11"
  },
  {
    "id": "IT-12",
    "name": "留影边框·夜灯",
    "category": "postcard",
    "price": 60,
    "description": "夜里导出会好看。",
    "effect": "导出边框",
    "grants": [
      {
        "itemId": "border-night-lamp",
        "qty": 1
      }
    ],
    "repeatable": false,
    "freeWhenUnlocked": false,
    "unlock": {
      "kind": "shop",
      "note": "商城常驻，60 绒币"
    },
    "artKey": "A-11"
  }
];

export const MEMENTO_CATALOG: MementoDef[] = [
  {
    "id": "ME-01",
    "name": "苔纹挂坠",
    "kind": "decor",
    "flavor": "一小片苔藓被封在树脂里，还是软的。"
  },
  {
    "id": "ME-02",
    "name": "星屑贴纸",
    "kind": "sticker",
    "flavor": "撕下来时会掉一点亮粉。"
  },
  {
    "id": "ME-03",
    "name": "潮声贝壳",
    "kind": "decor",
    "flavor": "贴近耳朵，能听见很远的水。"
  },
  {
    "id": "ME-04",
    "name": "棱光碎晶",
    "kind": "sticker",
    "flavor": "换个角度就换一种颜色。"
  },
  {
    "id": "ME-05",
    "name": "绒羽绒球",
    "kind": "decor",
    "flavor": "轻得几乎没有重量。"
  },
  {
    "id": "ME-06",
    "name": "琥珀纽扣",
    "kind": "sticker",
    "flavor": "里面封着一根很细的草。"
  },
  {
    "id": "ME-07",
    "name": "铃兰书签",
    "kind": "sticker",
    "flavor": "夹在书里，很久还有香味。"
  },
  {
    "id": "ME-08",
    "name": "月白小灯",
    "kind": "decor",
    "flavor": "不插电，夜里自己会亮一会儿。"
  },
  {
    "id": "ME-09",
    "name": "藤编小篮",
    "kind": "decor",
    "flavor": "装不下什么，但很好看。"
  },
  {
    "id": "ME-10",
    "name": "雾色玻璃珠",
    "kind": "decor",
    "flavor": "对着光看，里面像有一层雾。"
  },
  {
    "id": "ME-11",
    "name": "蜜栗印章",
    "kind": "sticker",
    "flavor": "盖出来的图案像一颗栗子。"
  },
  {
    "id": "ME-12",
    "name": "旧木门牌",
    "kind": "decor",
    "flavor": "上面刻着一个看不清的名字。"
  }
];
