// 由 scripts/build-outfits-art.py 从 manifest.json 生成，请勿手改。
// 画布 512×640 @2x；box 为件层在帧内的落点，file 指向 1x WebP（绘制时按 box 拉伸回 @2x）。

export type BodyGroup = 's1' | 's2' | 's3';
export type FamilyId = 'bud' | 'crystal' | 'tide';
export type WearSlot = 'head' | 'body' | 'hand' | 'foot' | 'back' | 'acc';

export interface ArtPiece {
  file: string;
  box: [number, number, number, number];
}

export interface OutfitArtDef {
  id: string;
  slot: WearSlot;
  layer: string;
  z: number;
  price: number;
  thumb: string;
  gate: { holes: number; inFrame: boolean; coverMin: number | null };
  pieces: Record<BodyGroup, ArtPiece>;
}

export interface BodyArtDef {
  body: string;
  face: Record<'brow' | 'eye' | 'mouth', Record<string, string>>;
  wear: Record<WearSlot, ArtPiece>;
}

export const ART_FRAME = {"width": 512, "height": 640, "footX": 256, "footY": 600, "scale": 2} as const;

export const ART_LAYER_ORDER = ["wear_back", "body_base", "wear_foot", "wear_body", "wear_pattern", "head_base", "face_brow", "face_eye", "face_mouth", "wear_head", "wear_hand", "wear_acc", "rim"] as const;

export const OUTFIT_SLOT_LAYER = {"head": "wear_head", "body": "wear_body", "hand": "wear_hand", "foot": "wear_foot", "back": "wear_back", "acc": "wear_acc"} as const;

export const PATTERN_ART: Record<FamilyId, string> = {
  "bud": "art/v3/pattern/bud.webp",
  "crystal": "art/v3/pattern/crystal.webp",
  "tide": "art/v3/pattern/tide.webp"
};

export const BODY_ART: Record<FamilyId, Record<BodyGroup, BodyArtDef>> = {
  "bud": {
    "s1": {
      "body": "art/v3/actor/bud/s1/body.webp",
      "face": {
        "brow": {
          "calm": "art/v3/actor/bud/s1/face/brow-calm.webp",
          "happy": "art/v3/actor/bud/s1/face/brow-happy.webp",
          "sleepy": "art/v3/actor/bud/s1/face/brow-sleepy.webp",
          "hungry": "art/v3/actor/bud/s1/face/brow-hungry.webp"
        },
        "eye": {
          "open": "art/v3/actor/bud/s1/face/eye-open.webp",
          "half": "art/v3/actor/bud/s1/face/eye-half.webp",
          "closed": "art/v3/actor/bud/s1/face/eye-closed.webp",
          "happy": "art/v3/actor/bud/s1/face/eye-happy.webp",
          "sleepy": "art/v3/actor/bud/s1/face/eye-sleepy.webp",
          "hungry": "art/v3/actor/bud/s1/face/eye-hungry.webp"
        },
        "mouth": {
          "calm": "art/v3/actor/bud/s1/face/mouth-calm.webp",
          "happy": "art/v3/actor/bud/s1/face/mouth-happy.webp",
          "sleepy": "art/v3/actor/bud/s1/face/mouth-sleepy.webp",
          "hungry": "art/v3/actor/bud/s1/face/mouth-hungry.webp"
        }
      },
      "wear": {
        "head": {
          "file": "art/v3/actor/bud/s1/wear/head.webp",
          "box": [
            190,
            160,
            275,
            236
          ]
        },
        "body": {
          "file": "art/v3/actor/bud/s1/wear/body.webp",
          "box": [
            122,
            347,
            390,
            518
          ]
        },
        "hand": {
          "file": "art/v3/actor/bud/s1/wear/hand.webp",
          "box": [
            309,
            364,
            454,
            555
          ]
        },
        "foot": {
          "file": "art/v3/actor/bud/s1/wear/foot.webp",
          "box": [
            172,
            501,
            348,
            611
          ]
        },
        "back": {
          "file": "art/v3/actor/bud/s1/wear/back.webp",
          "box": [
            148,
            328,
            364,
            481
          ]
        },
        "acc": {
          "file": "art/v3/actor/bud/s1/wear/acc.webp",
          "box": [
            230,
            342,
            287,
            395
          ]
        }
      }
    },
    "s2": {
      "body": "art/v3/actor/bud/s2/body.webp",
      "face": {
        "brow": {
          "calm": "art/v3/actor/bud/s2/face/brow-calm.webp",
          "happy": "art/v3/actor/bud/s2/face/brow-happy.webp",
          "sleepy": "art/v3/actor/bud/s2/face/brow-sleepy.webp",
          "hungry": "art/v3/actor/bud/s2/face/brow-hungry.webp"
        },
        "eye": {
          "open": "art/v3/actor/bud/s2/face/eye-open.webp",
          "half": "art/v3/actor/bud/s2/face/eye-half.webp",
          "closed": "art/v3/actor/bud/s2/face/eye-closed.webp",
          "happy": "art/v3/actor/bud/s2/face/eye-happy.webp",
          "sleepy": "art/v3/actor/bud/s2/face/eye-sleepy.webp",
          "hungry": "art/v3/actor/bud/s2/face/eye-hungry.webp"
        },
        "mouth": {
          "calm": "art/v3/actor/bud/s2/face/mouth-calm.webp",
          "happy": "art/v3/actor/bud/s2/face/mouth-happy.webp",
          "sleepy": "art/v3/actor/bud/s2/face/mouth-sleepy.webp",
          "hungry": "art/v3/actor/bud/s2/face/mouth-hungry.webp"
        }
      },
      "wear": {
        "head": {
          "file": "art/v3/actor/bud/s2/wear/head.webp",
          "box": [
            184,
            114,
            269,
            190
          ]
        },
        "body": {
          "file": "art/v3/actor/bud/s2/wear/body.webp",
          "box": [
            120,
            345,
            421,
            556
          ]
        },
        "hand": {
          "file": "art/v3/actor/bud/s2/wear/hand.webp",
          "box": [
            297,
            364,
            442,
            555
          ]
        },
        "foot": {
          "file": "art/v3/actor/bud/s2/wear/foot.webp",
          "box": [
            179,
            539,
            334,
            613
          ]
        },
        "back": {
          "file": "art/v3/actor/bud/s2/wear/back.webp",
          "box": [
            148,
            334,
            364,
            487
          ]
        },
        "acc": {
          "file": "art/v3/actor/bud/s2/wear/acc.webp",
          "box": [
            232,
            372,
            287,
            447
          ]
        }
      }
    },
    "s3": {
      "body": "art/v3/actor/bud/s3/body.webp",
      "face": {
        "brow": {
          "calm": "art/v3/actor/bud/s3/face/brow-calm.webp",
          "happy": "art/v3/actor/bud/s3/face/brow-happy.webp",
          "sleepy": "art/v3/actor/bud/s3/face/brow-sleepy.webp",
          "hungry": "art/v3/actor/bud/s3/face/brow-hungry.webp"
        },
        "eye": {
          "open": "art/v3/actor/bud/s3/face/eye-open.webp",
          "half": "art/v3/actor/bud/s3/face/eye-half.webp",
          "closed": "art/v3/actor/bud/s3/face/eye-closed.webp",
          "happy": "art/v3/actor/bud/s3/face/eye-happy.webp",
          "sleepy": "art/v3/actor/bud/s3/face/eye-sleepy.webp",
          "hungry": "art/v3/actor/bud/s3/face/eye-hungry.webp"
        },
        "mouth": {
          "calm": "art/v3/actor/bud/s3/face/mouth-calm.webp",
          "happy": "art/v3/actor/bud/s3/face/mouth-happy.webp",
          "sleepy": "art/v3/actor/bud/s3/face/mouth-sleepy.webp",
          "hungry": "art/v3/actor/bud/s3/face/mouth-hungry.webp"
        }
      },
      "wear": {
        "head": {
          "file": "art/v3/actor/bud/s3/wear/head.webp",
          "box": [
            178,
            60,
            263,
            136
          ]
        },
        "body": {
          "file": "art/v3/actor/bud/s3/wear/body.webp",
          "box": [
            87,
            233,
            435,
            580
          ]
        },
        "hand": {
          "file": "art/v3/actor/bud/s3/wear/hand.webp",
          "box": [
            339,
            282,
            484,
            473
          ]
        },
        "foot": {
          "file": "art/v3/actor/bud/s3/wear/foot.webp",
          "box": [
            189,
            559,
            320,
            611
          ]
        },
        "back": {
          "file": "art/v3/actor/bud/s3/wear/back.webp",
          "box": [
            148,
            296,
            364,
            449
          ]
        },
        "acc": {
          "file": "art/v3/actor/bud/s3/wear/acc.webp",
          "box": [
            228,
            274,
            295,
            357
          ]
        }
      }
    }
  },
  "crystal": {
    "s1": {
      "body": "art/v3/actor/crystal/s1/body.webp",
      "face": {
        "brow": {
          "calm": "art/v3/actor/crystal/s1/face/brow-calm.webp",
          "happy": "art/v3/actor/crystal/s1/face/brow-happy.webp",
          "sleepy": "art/v3/actor/crystal/s1/face/brow-sleepy.webp",
          "hungry": "art/v3/actor/crystal/s1/face/brow-hungry.webp"
        },
        "eye": {
          "open": "art/v3/actor/crystal/s1/face/eye-open.webp",
          "half": "art/v3/actor/crystal/s1/face/eye-half.webp",
          "closed": "art/v3/actor/crystal/s1/face/eye-closed.webp",
          "happy": "art/v3/actor/crystal/s1/face/eye-happy.webp",
          "sleepy": "art/v3/actor/crystal/s1/face/eye-sleepy.webp",
          "hungry": "art/v3/actor/crystal/s1/face/eye-hungry.webp"
        },
        "mouth": {
          "calm": "art/v3/actor/crystal/s1/face/mouth-calm.webp",
          "happy": "art/v3/actor/crystal/s1/face/mouth-happy.webp",
          "sleepy": "art/v3/actor/crystal/s1/face/mouth-sleepy.webp",
          "hungry": "art/v3/actor/crystal/s1/face/mouth-hungry.webp"
        }
      },
      "wear": {
        "head": {
          "file": "art/v3/actor/crystal/s1/wear/head.webp",
          "box": [
            170,
            131,
            261,
            249
          ]
        },
        "body": {
          "file": "art/v3/actor/crystal/s1/wear/body.webp",
          "box": [
            161,
            393,
            352,
            530
          ]
        },
        "hand": {
          "file": "art/v3/actor/crystal/s1/wear/hand.webp",
          "box": [
            289,
            466,
            398,
            590
          ]
        },
        "foot": {
          "file": "art/v3/actor/crystal/s1/wear/foot.webp",
          "box": [
            177,
            509,
            342,
            612
          ]
        },
        "back": {
          "file": "art/v3/actor/crystal/s1/wear/back.webp",
          "box": [
            162,
            356,
            351,
            505
          ]
        },
        "acc": {
          "file": "art/v3/actor/crystal/s1/wear/acc.webp",
          "box": [
            234,
            394,
            281,
            441
          ]
        }
      }
    },
    "s2": {
      "body": "art/v3/actor/crystal/s2/body.webp",
      "face": {
        "brow": {
          "calm": "art/v3/actor/crystal/s2/face/brow-calm.webp",
          "happy": "art/v3/actor/crystal/s2/face/brow-happy.webp",
          "sleepy": "art/v3/actor/crystal/s2/face/brow-sleepy.webp",
          "hungry": "art/v3/actor/crystal/s2/face/brow-hungry.webp"
        },
        "eye": {
          "open": "art/v3/actor/crystal/s2/face/eye-open.webp",
          "half": "art/v3/actor/crystal/s2/face/eye-half.webp",
          "closed": "art/v3/actor/crystal/s2/face/eye-closed.webp",
          "happy": "art/v3/actor/crystal/s2/face/eye-happy.webp",
          "sleepy": "art/v3/actor/crystal/s2/face/eye-sleepy.webp",
          "hungry": "art/v3/actor/crystal/s2/face/eye-hungry.webp"
        },
        "mouth": {
          "calm": "art/v3/actor/crystal/s2/face/mouth-calm.webp",
          "happy": "art/v3/actor/crystal/s2/face/mouth-happy.webp",
          "sleepy": "art/v3/actor/crystal/s2/face/mouth-sleepy.webp",
          "hungry": "art/v3/actor/crystal/s2/face/mouth-hungry.webp"
        }
      },
      "wear": {
        "head": {
          "file": "art/v3/actor/crystal/s2/wear/head.webp",
          "box": [
            162,
            121,
            253,
            239
          ]
        },
        "body": {
          "file": "art/v3/actor/crystal/s2/wear/body.webp",
          "box": [
            106,
            341,
            410,
            524
          ]
        },
        "hand": {
          "file": "art/v3/actor/crystal/s2/wear/hand.webp",
          "box": [
            283,
            438,
            392,
            562
          ]
        },
        "foot": {
          "file": "art/v3/actor/crystal/s2/wear/foot.webp",
          "box": [
            174,
            503,
            322,
            613
          ]
        },
        "back": {
          "file": "art/v3/actor/crystal/s2/wear/back.webp",
          "box": [
            162,
            326,
            351,
            475
          ]
        },
        "acc": {
          "file": "art/v3/actor/crystal/s2/wear/acc.webp",
          "box": [
            234,
            342,
            283,
            391
          ]
        }
      }
    },
    "s3": {
      "body": "art/v3/actor/crystal/s3/body.webp",
      "face": {
        "brow": {
          "calm": "art/v3/actor/crystal/s3/face/brow-calm.webp",
          "happy": "art/v3/actor/crystal/s3/face/brow-happy.webp",
          "sleepy": "art/v3/actor/crystal/s3/face/brow-sleepy.webp",
          "hungry": "art/v3/actor/crystal/s3/face/brow-hungry.webp"
        },
        "eye": {
          "open": "art/v3/actor/crystal/s3/face/eye-open.webp",
          "half": "art/v3/actor/crystal/s3/face/eye-half.webp",
          "closed": "art/v3/actor/crystal/s3/face/eye-closed.webp",
          "happy": "art/v3/actor/crystal/s3/face/eye-happy.webp",
          "sleepy": "art/v3/actor/crystal/s3/face/eye-sleepy.webp",
          "hungry": "art/v3/actor/crystal/s3/face/eye-hungry.webp"
        },
        "mouth": {
          "calm": "art/v3/actor/crystal/s3/face/mouth-calm.webp",
          "happy": "art/v3/actor/crystal/s3/face/mouth-happy.webp",
          "sleepy": "art/v3/actor/crystal/s3/face/mouth-sleepy.webp",
          "hungry": "art/v3/actor/crystal/s3/face/mouth-hungry.webp"
        }
      },
      "wear": {
        "head": {
          "file": "art/v3/actor/crystal/s3/wear/head.webp",
          "box": [
            168,
            39,
            259,
            157
          ]
        },
        "body": {
          "file": "art/v3/actor/crystal/s3/wear/body.webp",
          "box": [
            85,
            239,
            428,
            604
          ]
        },
        "hand": {
          "file": "art/v3/actor/crystal/s3/wear/hand.webp",
          "box": [
            305,
            428,
            414,
            552
          ]
        },
        "foot": {
          "file": "art/v3/actor/crystal/s3/wear/foot.webp",
          "box": [
            203,
            585,
            314,
            611
          ]
        },
        "back": {
          "file": "art/v3/actor/crystal/s3/wear/back.webp",
          "box": [
            162,
            256,
            351,
            405
          ]
        },
        "acc": {
          "file": "art/v3/actor/crystal/s3/wear/acc.webp",
          "box": [
            230,
            278,
            291,
            339
          ]
        }
      }
    }
  },
  "tide": {
    "s1": {
      "body": "art/v3/actor/tide/s1/body.webp",
      "face": {
        "brow": {
          "calm": "art/v3/actor/tide/s1/face/brow-calm.webp",
          "happy": "art/v3/actor/tide/s1/face/brow-happy.webp",
          "sleepy": "art/v3/actor/tide/s1/face/brow-sleepy.webp",
          "hungry": "art/v3/actor/tide/s1/face/brow-hungry.webp"
        },
        "eye": {
          "open": "art/v3/actor/tide/s1/face/eye-open.webp",
          "half": "art/v3/actor/tide/s1/face/eye-half.webp",
          "closed": "art/v3/actor/tide/s1/face/eye-closed.webp",
          "happy": "art/v3/actor/tide/s1/face/eye-happy.webp",
          "sleepy": "art/v3/actor/tide/s1/face/eye-sleepy.webp",
          "hungry": "art/v3/actor/tide/s1/face/eye-hungry.webp"
        },
        "mouth": {
          "calm": "art/v3/actor/tide/s1/face/mouth-calm.webp",
          "happy": "art/v3/actor/tide/s1/face/mouth-happy.webp",
          "sleepy": "art/v3/actor/tide/s1/face/mouth-sleepy.webp",
          "hungry": "art/v3/actor/tide/s1/face/mouth-hungry.webp"
        }
      },
      "wear": {
        "head": {
          "file": "art/v3/actor/tide/s1/wear/head.webp",
          "box": [
            167,
            144,
            282,
            263
          ]
        },
        "body": {
          "file": "art/v3/actor/tide/s1/wear/body.webp",
          "box": [
            155,
            383,
            363,
            530
          ]
        },
        "hand": {
          "file": "art/v3/actor/tide/s1/wear/hand.webp",
          "box": [
            294,
            464,
            407,
            547
          ]
        },
        "foot": {
          "file": "art/v3/actor/tide/s1/wear/foot.webp",
          "box": [
            185,
            509,
            332,
            611
          ]
        },
        "back": {
          "file": "art/v3/actor/tide/s1/wear/back.webp",
          "box": [
            144,
            390,
            368,
            515
          ]
        },
        "acc": {
          "file": "art/v3/actor/tide/s1/wear/acc.webp",
          "box": [
            222,
            388,
            289,
            440
          ]
        }
      }
    },
    "s2": {
      "body": "art/v3/actor/tide/s2/body.webp",
      "face": {
        "brow": {
          "calm": "art/v3/actor/tide/s2/face/brow-calm.webp",
          "happy": "art/v3/actor/tide/s2/face/brow-happy.webp",
          "sleepy": "art/v3/actor/tide/s2/face/brow-sleepy.webp",
          "hungry": "art/v3/actor/tide/s2/face/brow-hungry.webp"
        },
        "eye": {
          "open": "art/v3/actor/tide/s2/face/eye-open.webp",
          "half": "art/v3/actor/tide/s2/face/eye-half.webp",
          "closed": "art/v3/actor/tide/s2/face/eye-closed.webp",
          "happy": "art/v3/actor/tide/s2/face/eye-happy.webp",
          "sleepy": "art/v3/actor/tide/s2/face/eye-sleepy.webp",
          "hungry": "art/v3/actor/tide/s2/face/eye-hungry.webp"
        },
        "mouth": {
          "calm": "art/v3/actor/tide/s2/face/mouth-calm.webp",
          "happy": "art/v3/actor/tide/s2/face/mouth-happy.webp",
          "sleepy": "art/v3/actor/tide/s2/face/mouth-sleepy.webp",
          "hungry": "art/v3/actor/tide/s2/face/mouth-hungry.webp"
        }
      },
      "wear": {
        "head": {
          "file": "art/v3/actor/tide/s2/wear/head.webp",
          "box": [
            151,
            110,
            266,
            229
          ]
        },
        "body": {
          "file": "art/v3/actor/tide/s2/wear/body.webp",
          "box": [
            71,
            323,
            433,
            564
          ]
        },
        "hand": {
          "file": "art/v3/actor/tide/s2/wear/hand.webp",
          "box": [
            294,
            458,
            407,
            541
          ]
        },
        "foot": {
          "file": "art/v3/actor/tide/s2/wear/foot.webp",
          "box": [
            185,
            543,
            330,
            612
          ]
        },
        "back": {
          "file": "art/v3/actor/tide/s2/wear/back.webp",
          "box": [
            144,
            356,
            368,
            481
          ]
        },
        "acc": {
          "file": "art/v3/actor/tide/s2/wear/acc.webp",
          "box": [
            224,
            378,
            291,
            437
          ]
        }
      }
    },
    "s3": {
      "body": "art/v3/actor/tide/s3/body.webp",
      "face": {
        "brow": {
          "calm": "art/v3/actor/tide/s3/face/brow-calm.webp",
          "happy": "art/v3/actor/tide/s3/face/brow-happy.webp",
          "sleepy": "art/v3/actor/tide/s3/face/brow-sleepy.webp",
          "hungry": "art/v3/actor/tide/s3/face/brow-hungry.webp"
        },
        "eye": {
          "open": "art/v3/actor/tide/s3/face/eye-open.webp",
          "half": "art/v3/actor/tide/s3/face/eye-half.webp",
          "closed": "art/v3/actor/tide/s3/face/eye-closed.webp",
          "happy": "art/v3/actor/tide/s3/face/eye-happy.webp",
          "sleepy": "art/v3/actor/tide/s3/face/eye-sleepy.webp",
          "hungry": "art/v3/actor/tide/s3/face/eye-hungry.webp"
        },
        "mouth": {
          "calm": "art/v3/actor/tide/s3/face/mouth-calm.webp",
          "happy": "art/v3/actor/tide/s3/face/mouth-happy.webp",
          "sleepy": "art/v3/actor/tide/s3/face/mouth-sleepy.webp",
          "hungry": "art/v3/actor/tide/s3/face/mouth-hungry.webp"
        }
      },
      "wear": {
        "head": {
          "file": "art/v3/actor/tide/s3/wear/head.webp",
          "box": [
            147,
            82,
            262,
            201
          ]
        },
        "body": {
          "file": "art/v3/actor/tide/s3/wear/body.webp",
          "box": [
            43,
            293,
            470,
            598
          ]
        },
        "hand": {
          "file": "art/v3/actor/tide/s3/wear/hand.webp",
          "box": [
            316,
            434,
            429,
            517
          ]
        },
        "foot": {
          "file": "art/v3/actor/tide/s3/wear/foot.webp",
          "box": [
            203,
            578,
            305,
            610
          ]
        },
        "back": {
          "file": "art/v3/actor/tide/s3/wear/back.webp",
          "box": [
            144,
            322,
            368,
            447
          ]
        },
        "acc": {
          "file": "art/v3/actor/tide/s3/wear/acc.webp",
          "box": [
            316,
            318,
            370,
            373
          ]
        }
      }
    }
  }
};

export const OUTFIT_ART: Record<string, OutfitArtDef> = {
  "DR-01": {
    "id": "DR-01",
    "slot": "head",
    "layer": "wear_head",
    "z": 10,
    "price": 60,
    "thumb": "art/v3/thumbs/dr-01.webp",
    "gate": {
      "holes": 0,
      "inFrame": true,
      "coverMin": null
    },
    "pieces": {
      "s1": {
        "file": "art/v3/outfits/dr-01-s1.webp",
        "box": [
          135,
          141,
          226,
          241
        ]
      },
      "s2": {
        "file": "art/v3/outfits/dr-01-s2.webp",
        "box": [
          111,
          121,
          209,
          227
        ]
      },
      "s3": {
        "file": "art/v3/outfits/dr-01-s3.webp",
        "box": [
          108,
          0,
          213,
          114
        ]
      }
    }
  },
  "DR-02": {
    "id": "DR-02",
    "slot": "head",
    "layer": "wear_head",
    "z": 10,
    "price": 80,
    "thumb": "art/v3/thumbs/dr-02.webp",
    "gate": {
      "holes": 0,
      "inFrame": true,
      "coverMin": null
    },
    "pieces": {
      "s1": {
        "file": "art/v3/outfits/dr-02-s1.webp",
        "box": [
          63,
          134,
          450,
          303
        ]
      },
      "s2": {
        "file": "art/v3/outfits/dr-02-s2.webp",
        "box": [
          26,
          67,
          486,
          289
        ]
      },
      "s3": {
        "file": "art/v3/outfits/dr-02-s3.webp",
        "box": [
          22,
          0,
          490,
          177
        ]
      }
    }
  },
  "DR-03": {
    "id": "DR-03",
    "slot": "head",
    "layer": "wear_head",
    "z": 10,
    "price": 100,
    "thumb": "art/v3/thumbs/dr-03.webp",
    "gate": {
      "holes": 0,
      "inFrame": true,
      "coverMin": null
    },
    "pieces": {
      "s1": {
        "file": "art/v3/outfits/dr-03-s1.webp",
        "box": [
          171,
          191,
          340,
          249
        ]
      },
      "s2": {
        "file": "art/v3/outfits/dr-03-s2.webp",
        "box": [
          150,
          169,
          360,
          234
        ]
      },
      "s3": {
        "file": "art/v3/outfits/dr-03-s3.webp",
        "box": [
          150,
          50,
          360,
          119
        ]
      }
    }
  },
  "DR-04": {
    "id": "DR-04",
    "slot": "head",
    "layer": "wear_head",
    "z": 10,
    "price": 110,
    "thumb": "art/v3/thumbs/dr-04.webp",
    "gate": {
      "holes": 0,
      "inFrame": true,
      "coverMin": null
    },
    "pieces": {
      "s1": {
        "file": "art/v3/outfits/dr-04-s1.webp",
        "box": [
          94,
          104,
          418,
          234
        ]
      },
      "s2": {
        "file": "art/v3/outfits/dr-04-s2.webp",
        "box": [
          54,
          81,
          458,
          220
        ]
      },
      "s3": {
        "file": "art/v3/outfits/dr-04-s3.webp",
        "box": [
          54,
          0,
          458,
          106
        ]
      }
    }
  },
  "DR-05": {
    "id": "DR-05",
    "slot": "head",
    "layer": "wear_head",
    "z": 10,
    "price": 120,
    "thumb": "art/v3/thumbs/dr-05.webp",
    "gate": {
      "holes": 0,
      "inFrame": true,
      "coverMin": null
    },
    "pieces": {
      "s1": {
        "file": "art/v3/outfits/dr-05-s1.webp",
        "box": [
          285,
          147,
          397,
          265
        ]
      },
      "s2": {
        "file": "art/v3/outfits/dr-05-s2.webp",
        "box": [
          305,
          126,
          425,
          253
        ]
      },
      "s3": {
        "file": "art/v3/outfits/dr-05-s3.webp",
        "box": [
          301,
          5,
          428,
          140
        ]
      }
    }
  },
  "DR-06": {
    "id": "DR-06",
    "slot": "body",
    "layer": "wear_body",
    "z": 4,
    "price": 90,
    "thumb": "art/v3/thumbs/dr-06.webp",
    "gate": {
      "holes": 0,
      "inFrame": true,
      "coverMin": 0.981
    },
    "pieces": {
      "s1": {
        "file": "art/v3/outfits/dr-06-s1.webp",
        "box": [
          110,
          330,
          397,
          554
        ]
      },
      "s2": {
        "file": "art/v3/outfits/dr-06-s2.webp",
        "box": [
          107,
          328,
          407,
          572
        ]
      },
      "s3": {
        "file": "art/v3/outfits/dr-06-s3.webp",
        "box": [
          112,
          217,
          400,
          598
        ]
      }
    }
  },
  "DR-07": {
    "id": "DR-07",
    "slot": "body",
    "layer": "wear_body",
    "z": 4,
    "price": 100,
    "thumb": "art/v3/thumbs/dr-07.webp",
    "gate": {
      "holes": 0,
      "inFrame": true,
      "coverMin": 0.992
    },
    "pieces": {
      "s1": {
        "file": "art/v3/outfits/dr-07-s1.webp",
        "box": [
          110,
          352,
          397,
          516
        ]
      },
      "s2": {
        "file": "art/v3/outfits/dr-07-s2.webp",
        "box": [
          107,
          352,
          407,
          527
        ]
      },
      "s3": {
        "file": "art/v3/outfits/dr-07-s3.webp",
        "box": [
          114,
          242,
          398,
          494
        ]
      }
    }
  },
  "DR-08": {
    "id": "DR-08",
    "slot": "body",
    "layer": "wear_body",
    "z": 4,
    "price": 110,
    "thumb": "art/v3/thumbs/dr-08.webp",
    "gate": {
      "holes": 0,
      "inFrame": true,
      "coverMin": 0.96
    },
    "pieces": {
      "s1": {
        "file": "art/v3/outfits/dr-08-s1.webp",
        "box": [
          139,
          344,
          373,
          510
        ]
      },
      "s2": {
        "file": "art/v3/outfits/dr-08-s2.webp",
        "box": [
          130,
          342,
          382,
          529
        ]
      },
      "s3": {
        "file": "art/v3/outfits/dr-08-s3.webp",
        "box": [
          121,
          229,
          391,
          497
        ]
      }
    }
  },
  "DR-09": {
    "id": "DR-09",
    "slot": "body",
    "layer": "wear_body",
    "z": 4,
    "price": 80,
    "thumb": "art/v3/thumbs/dr-09.webp",
    "gate": {
      "holes": 0,
      "inFrame": true,
      "coverMin": 1.0
    },
    "pieces": {
      "s1": {
        "file": "art/v3/outfits/dr-09-s1.webp",
        "box": [
          110,
          407,
          419,
          520
        ]
      },
      "s2": {
        "file": "art/v3/outfits/dr-09-s2.webp",
        "box": [
          107,
          423,
          440,
          543
        ]
      },
      "s3": {
        "file": "art/v3/outfits/dr-09-s3.webp",
        "box": [
          111,
          387,
          385,
          514
        ]
      }
    }
  },
  "DR-10": {
    "id": "DR-10",
    "slot": "hand",
    "layer": "wear_hand",
    "z": 11,
    "price": 50,
    "thumb": "art/v3/thumbs/dr-10.webp",
    "gate": {
      "holes": 0,
      "inFrame": true,
      "coverMin": null
    },
    "pieces": {
      "s1": {
        "file": "art/v3/outfits/dr-10-s1.webp",
        "box": [
          307,
          435,
          393,
          494
        ]
      },
      "s2": {
        "file": "art/v3/outfits/dr-10-s2.webp",
        "box": [
          311,
          437,
          402,
          500
        ]
      },
      "s3": {
        "file": "art/v3/outfits/dr-10-s3.webp",
        "box": [
          252,
          414,
          348,
          479
        ]
      }
    }
  },
  "DR-11": {
    "id": "DR-11",
    "slot": "hand",
    "layer": "wear_hand",
    "z": 11,
    "price": 60,
    "thumb": "art/v3/thumbs/dr-11.webp",
    "gate": {
      "holes": 0,
      "inFrame": true,
      "coverMin": null
    },
    "pieces": {
      "s1": {
        "file": "art/v3/outfits/dr-11-s1.webp",
        "box": [
          309,
          426,
          391,
          497
        ]
      },
      "s2": {
        "file": "art/v3/outfits/dr-11-s2.webp",
        "box": [
          313,
          428,
          400,
          503
        ]
      },
      "s3": {
        "file": "art/v3/outfits/dr-11-s3.webp",
        "box": [
          254,
          404,
          346,
          483
        ]
      }
    }
  },
  "DR-12": {
    "id": "DR-12",
    "slot": "hand",
    "layer": "wear_hand",
    "z": 11,
    "price": 70,
    "thumb": "art/v3/thumbs/dr-12.webp",
    "gate": {
      "holes": 0,
      "inFrame": true,
      "coverMin": null
    },
    "pieces": {
      "s1": {
        "file": "art/v3/outfits/dr-12-s1.webp",
        "box": [
          301,
          417,
          390,
          506
        ]
      },
      "s2": {
        "file": "art/v3/outfits/dr-12-s2.webp",
        "box": [
          304,
          418,
          400,
          512
        ]
      },
      "s3": {
        "file": "art/v3/outfits/dr-12-s3.webp",
        "box": [
          244,
          393,
          346,
          493
        ]
      }
    }
  },
  "DR-13": {
    "id": "DR-13",
    "slot": "hand",
    "layer": "wear_hand",
    "z": 11,
    "price": 40,
    "thumb": "art/v3/thumbs/dr-13.webp",
    "gate": {
      "holes": 0,
      "inFrame": true,
      "coverMin": null
    },
    "pieces": {
      "s1": {
        "file": "art/v3/outfits/dr-13-s1.webp",
        "box": [
          314,
          441,
          386,
          491
        ]
      },
      "s2": {
        "file": "art/v3/outfits/dr-13-s2.webp",
        "box": [
          318,
          444,
          395,
          496
        ]
      },
      "s3": {
        "file": "art/v3/outfits/dr-13-s3.webp",
        "box": [
          259,
          421,
          342,
          475
        ]
      }
    }
  },
  "DR-14": {
    "id": "DR-14",
    "slot": "foot",
    "layer": "wear_foot",
    "z": 3,
    "price": 60,
    "thumb": "art/v3/thumbs/dr-14.webp",
    "gate": {
      "holes": 0,
      "inFrame": true,
      "coverMin": null
    },
    "pieces": {
      "s1": {
        "file": "art/v3/outfits/dr-14-s1.webp",
        "box": [
          164,
          468,
          348,
          615
        ]
      },
      "s2": {
        "file": "art/v3/outfits/dr-14-s2.webp",
        "box": [
          167,
          508,
          346,
          615
        ]
      },
      "s3": {
        "file": "art/v3/outfits/dr-14-s3.webp",
        "box": [
          182,
          520,
          330,
          615
        ]
      }
    }
  },
  "DR-15": {
    "id": "DR-15",
    "slot": "foot",
    "layer": "wear_foot",
    "z": 3,
    "price": 50,
    "thumb": "art/v3/thumbs/dr-15.webp",
    "gate": {
      "holes": 0,
      "inFrame": true,
      "coverMin": null
    },
    "pieces": {
      "s1": {
        "file": "art/v3/outfits/dr-15-s1.webp",
        "box": [
          187,
          531,
          325,
          586
        ]
      },
      "s2": {
        "file": "art/v3/outfits/dr-15-s2.webp",
        "box": [
          188,
          537,
          326,
          592
        ]
      },
      "s3": {
        "file": "art/v3/outfits/dr-15-s3.webp",
        "box": [
          199,
          545,
          313,
          600
        ]
      }
    }
  },
  "DR-16": {
    "id": "DR-16",
    "slot": "foot",
    "layer": "wear_foot",
    "z": 3,
    "price": 70,
    "thumb": "art/v3/thumbs/dr-16.webp",
    "gate": {
      "holes": 0,
      "inFrame": true,
      "coverMin": null
    },
    "pieces": {
      "s1": {
        "file": "art/v3/outfits/dr-16-s1.webp",
        "box": [
          179,
          528,
          333,
          605
        ]
      },
      "s2": {
        "file": "art/v3/outfits/dr-16-s2.webp",
        "box": [
          180,
          530,
          334,
          607
        ]
      },
      "s3": {
        "file": "art/v3/outfits/dr-16-s3.webp",
        "box": [
          194,
          534,
          318,
          612
        ]
      }
    }
  },
  "DR-17": {
    "id": "DR-17",
    "slot": "back",
    "layer": "wear_back",
    "z": 1,
    "price": 100,
    "thumb": "art/v3/thumbs/dr-17.webp",
    "gate": {
      "holes": 0,
      "inFrame": true,
      "coverMin": null
    },
    "pieces": {
      "s1": {
        "file": "art/v3/outfits/dr-17-s1.webp",
        "box": [
          121,
          345,
          391,
          476
        ]
      },
      "s2": {
        "file": "art/v3/outfits/dr-17-s2.webp",
        "box": [
          111,
          354,
          401,
          495
        ]
      },
      "s3": {
        "file": "art/v3/outfits/dr-17-s3.webp",
        "box": [
          101,
          320,
          411,
          469
        ]
      }
    }
  },
  "DR-18": {
    "id": "DR-18",
    "slot": "back",
    "layer": "wear_back",
    "z": 1,
    "price": 70,
    "thumb": "art/v3/thumbs/dr-18.webp",
    "gate": {
      "holes": 0,
      "inFrame": true,
      "coverMin": null
    },
    "pieces": {
      "s1": {
        "file": "art/v3/outfits/dr-18-s1.webp",
        "box": [
          88,
          359,
          268,
          490
        ]
      },
      "s2": {
        "file": "art/v3/outfits/dr-18-s2.webp",
        "box": [
          75,
          369,
          268,
          509
        ]
      },
      "s3": {
        "file": "art/v3/outfits/dr-18-s3.webp",
        "box": [
          63,
          335,
          268,
          484
        ]
      }
    }
  },
  "DR-19": {
    "id": "DR-19",
    "slot": "back",
    "layer": "wear_back",
    "z": 1,
    "price": 90,
    "thumb": "art/v3/thumbs/dr-19.webp",
    "gate": {
      "holes": 0,
      "inFrame": true,
      "coverMin": null
    },
    "pieces": {
      "s1": {
        "file": "art/v3/outfits/dr-19-s1.webp",
        "box": [
          266,
          244,
          455,
          485
        ]
      },
      "s2": {
        "file": "art/v3/outfits/dr-19-s2.webp",
        "box": [
          267,
          245,
          470,
          505
        ]
      },
      "s3": {
        "file": "art/v3/outfits/dr-19-s3.webp",
        "box": [
          268,
          202,
          485,
          480
        ]
      }
    }
  },
  "DR-20": {
    "id": "DR-20",
    "slot": "back",
    "layer": "wear_back",
    "z": 1,
    "price": 80,
    "thumb": "art/v3/thumbs/dr-20.webp",
    "gate": {
      "holes": 0,
      "inFrame": true,
      "coverMin": null
    },
    "pieces": {
      "s1": {
        "file": "art/v3/outfits/dr-20-s1.webp",
        "box": [
          123,
          351,
          390,
          469
        ]
      },
      "s2": {
        "file": "art/v3/outfits/dr-20-s2.webp",
        "box": [
          110,
          351,
          402,
          488
        ]
      },
      "s3": {
        "file": "art/v3/outfits/dr-20-s3.webp",
        "box": [
          149,
          243,
          363,
          452
        ]
      }
    }
  },
  "DR-21": {
    "id": "DR-21",
    "slot": "acc",
    "layer": "wear_acc",
    "z": 12,
    "price": 60,
    "thumb": "art/v3/thumbs/dr-21.webp",
    "gate": {
      "holes": 0,
      "inFrame": true,
      "coverMin": null
    },
    "pieces": {
      "s1": {
        "file": "art/v3/outfits/dr-21-s1.webp",
        "box": [
          207,
          324,
          305,
          395
        ]
      },
      "s2": {
        "file": "art/v3/outfits/dr-21-s2.webp",
        "box": [
          203,
          321,
          309,
          397
        ]
      },
      "s3": {
        "file": "art/v3/outfits/dr-21-s3.webp",
        "box": [
          200,
          209,
          312,
          289
        ]
      }
    }
  },
  "DR-22": {
    "id": "DR-22",
    "slot": "acc",
    "layer": "wear_acc",
    "z": 12,
    "price": 90,
    "thumb": "art/v3/thumbs/dr-22.webp",
    "gate": {
      "holes": 0,
      "inFrame": true,
      "coverMin": null
    },
    "pieces": {
      "s1": {
        "file": "art/v3/outfits/dr-22-s1.webp",
        "box": [
          278,
          240,
          345,
          366
        ]
      },
      "s2": {
        "file": "art/v3/outfits/dr-22-s2.webp",
        "box": [
          280,
          227,
          352,
          366
        ]
      },
      "s3": {
        "file": "art/v3/outfits/dr-22-s3.webp",
        "box": [
          282,
          104,
          359,
          255
        ]
      }
    }
  },
  "DR-23": {
    "id": "DR-23",
    "slot": "acc",
    "layer": "wear_acc",
    "z": 12,
    "price": 50,
    "thumb": "art/v3/thumbs/dr-23.webp",
    "gate": {
      "holes": 0,
      "inFrame": true,
      "coverMin": null
    },
    "pieces": {
      "s1": {
        "file": "art/v3/outfits/dr-23-s1.webp",
        "box": [
          284,
          421,
          344,
          493
        ]
      },
      "s2": {
        "file": "art/v3/outfits/dr-23-s2.webp",
        "box": [
          287,
          437,
          351,
          513
        ]
      },
      "s3": {
        "file": "art/v3/outfits/dr-23-s3.webp",
        "box": [
          290,
          400,
          357,
          481
        ]
      }
    }
  },
  "DR-24": {
    "id": "DR-24",
    "slot": "acc",
    "layer": "wear_acc",
    "z": 12,
    "price": 120,
    "thumb": "art/v3/thumbs/dr-24.webp",
    "gate": {
      "holes": 0,
      "inFrame": true,
      "coverMin": null
    },
    "pieces": {
      "s1": {
        "file": "art/v3/outfits/dr-24-s1.webp",
        "box": [
          217,
          365,
          295,
          491
        ]
      },
      "s2": {
        "file": "art/v3/outfits/dr-24-s2.webp",
        "box": [
          214,
          365,
          298,
          501
        ]
      },
      "s3": {
        "file": "art/v3/outfits/dr-24-s3.webp",
        "box": [
          212,
          255,
          300,
          413
        ]
      }
    }
  }
};

export function findOutfitArt(id: string | null | undefined): OutfitArtDef | null {
  if (!id) return null;
  return OUTFIT_ART[id] ?? null;
}

/** 等级 → 体型组：1–4 幼体、5–9 成长体、10 成熟体 */
export function stageForLevel(level: number): BodyGroup {
  if (level >= 10) return 's3';
  if (level >= 5) return 's2';
  return 's1';
}
