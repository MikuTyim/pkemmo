// 由 scripts/sync-art.mjs 从 a1-furniture-24 生成，请勿手改。
// 源头：A-13 v1（identity/manifest.identity.json）

export type CrownFamily = 'bud' | 'crystal' | 'tide' | 'ember' | 'chime' | 'gloomcap';
export type CrownStage = 's1' | 's2' | 's3';

export interface CrownArt {
  artId: string;
  family: CrownFamily;
  stage: CrownStage;
  /** 整帧 512×640 @2x 内的贴图 */
  file: string;
  size: [number, number];
  pivot: [number, number];
  anchor: [number, number];
  box: [number, number, number, number];
}

export interface NameplateArt {
  artId: string;
  family: CrownFamily;
  file: string;
  size: [number, number];
  slice: [number, number, number, number];
}

export const CROWN_ART: CrownArt[] = [
  {
    "artId": "crown-bud-s1",
    "family": "bud",
    "stage": "s1",
    "file": "art/v3/identity/crown/crown-bud-s1@2x.webp",
    "size": [
      86,
      68
    ],
    "pivot": [
      43.2,
      65
    ],
    "anchor": [
      256,
      229
    ],
    "box": [
      -43.2,
      -65,
      42.8,
      2.8
    ]
  },
  {
    "artId": "crown-bud-s2",
    "family": "bud",
    "stage": "s2",
    "file": "art/v3/identity/crown/crown-bud-s2@2x.webp",
    "size": [
      93,
      74
    ],
    "pivot": [
      46.8,
      70.8
    ],
    "anchor": [
      256,
      156
    ],
    "box": [
      -46.8,
      -70.8,
      46.2,
      2.8
    ]
  },
  {
    "artId": "crown-bud-s3",
    "family": "bud",
    "stage": "s3",
    "file": "art/v3/identity/crown/crown-bud-s3@2x.webp",
    "size": [
      96,
      50
    ],
    "pivot": [
      48.2,
      47.5
    ],
    "anchor": [
      256,
      52
    ],
    "box": [
      -48.2,
      -47.5,
      47.8,
      2.8
    ]
  },
  {
    "artId": "crown-crystal-s1",
    "family": "crystal",
    "stage": "s1",
    "file": "art/v3/identity/crown/crown-crystal-s1@2x.webp",
    "size": [
      86,
      68
    ],
    "pivot": [
      43.2,
      65.2
    ],
    "anchor": [
      256,
      218
    ],
    "box": [
      -43.2,
      -65.2,
      43.2,
      2.8
    ]
  },
  {
    "artId": "crown-crystal-s2",
    "family": "crystal",
    "stage": "s2",
    "file": "art/v3/identity/crown/crown-crystal-s2@2x.webp",
    "size": [
      94,
      74
    ],
    "pivot": [
      46.8,
      71.2
    ],
    "anchor": [
      256,
      197
    ],
    "box": [
      -46.8,
      -71.2,
      46.8,
      2.8
    ]
  },
  {
    "artId": "crown-crystal-s3",
    "family": "crystal",
    "stage": "s3",
    "file": "art/v3/identity/crown/crown-crystal-s3@2x.webp",
    "size": [
      100,
      64
    ],
    "pivot": [
      50.2,
      61.5
    ],
    "anchor": [
      256,
      73
    ],
    "box": [
      -50.2,
      -61.5,
      50.2,
      2.8
    ]
  },
  {
    "artId": "crown-tide-s1",
    "family": "tide",
    "stage": "s1",
    "file": "art/v3/identity/crown/crown-tide-s1@2x.webp",
    "size": [
      92,
      56
    ],
    "pivot": [
      46,
      53.5
    ],
    "anchor": [
      256,
      229
    ],
    "box": [
      -46,
      -53.5,
      45.5,
      2.8
    ]
  },
  {
    "artId": "crown-tide-s2",
    "family": "tide",
    "stage": "s2",
    "file": "art/v3/identity/crown/crown-tide-s2@2x.webp",
    "size": [
      99,
      61
    ],
    "pivot": [
      49.8,
      58.2
    ],
    "anchor": [
      256,
      135
    ],
    "box": [
      -49.8,
      -58.2,
      49.5,
      2.8
    ]
  },
  {
    "artId": "crown-tide-s3",
    "family": "tide",
    "stage": "s3",
    "file": "art/v3/identity/crown/crown-tide-s3@2x.webp",
    "size": [
      106,
      53
    ],
    "pivot": [
      53.2,
      50.5
    ],
    "anchor": [
      256,
      94
    ],
    "box": [
      -53.2,
      -50.5,
      53,
      2.8
    ]
  },
  {
    "artId": "crown-ember-s1",
    "family": "ember",
    "stage": "s1",
    "file": "art/v3/identity/crown/crown-ember-s1@2x.webp",
    "size": [
      86,
      68
    ],
    "pivot": [
      43.2,
      65.2
    ],
    "anchor": [
      256,
      226
    ],
    "box": [
      -43.2,
      -65.2,
      42.8,
      2.8
    ]
  },
  {
    "artId": "crown-ember-s2",
    "family": "ember",
    "stage": "s2",
    "file": "art/v3/identity/crown/crown-ember-s2@2x.webp",
    "size": [
      93,
      74
    ],
    "pivot": [
      46.8,
      71.2
    ],
    "anchor": [
      256,
      173
    ],
    "box": [
      -46.8,
      -71.2,
      46.2,
      2.8
    ]
  },
  {
    "artId": "crown-ember-s3",
    "family": "ember",
    "stage": "s3",
    "file": "art/v3/identity/crown/crown-ember-s3@2x.webp",
    "size": [
      94,
      52
    ],
    "pivot": [
      47.5,
      49.8
    ],
    "anchor": [
      256,
      79
    ],
    "box": [
      -47.5,
      -49.8,
      47,
      2.8
    ]
  },
  {
    "artId": "crown-chime-s1",
    "family": "chime",
    "stage": "s1",
    "file": "art/v3/identity/crown/crown-chime-s1@2x.webp",
    "size": [
      86,
      68
    ],
    "pivot": [
      43.2,
      65.8
    ],
    "anchor": [
      256,
      230
    ],
    "box": [
      -43.2,
      -65.8,
      42.8,
      2.8
    ]
  },
  {
    "artId": "crown-chime-s2",
    "family": "chime",
    "stage": "s2",
    "file": "art/v3/identity/crown/crown-chime-s2@2x.webp",
    "size": [
      93,
      74
    ],
    "pivot": [
      46.8,
      71.5
    ],
    "anchor": [
      256,
      173
    ],
    "box": [
      -46.8,
      -71.5,
      46.2,
      2.8
    ]
  },
  {
    "artId": "crown-chime-s3",
    "family": "chime",
    "stage": "s3",
    "file": "art/v3/identity/crown/crown-chime-s3@2x.webp",
    "size": [
      94,
      54
    ],
    "pivot": [
      47.5,
      50.8
    ],
    "anchor": [
      256,
      79
    ],
    "box": [
      -47.5,
      -50.8,
      47,
      2.8
    ]
  },
  {
    "artId": "crown-gloomcap-s1",
    "family": "gloomcap",
    "stage": "s1",
    "file": "art/v3/identity/crown/crown-gloomcap-s1@2x.webp",
    "size": [
      105,
      44
    ],
    "pivot": [
      52.5,
      41.8
    ],
    "anchor": [
      256,
      175
    ],
    "box": [
      -52.5,
      -41.8,
      52.5,
      2.8
    ]
  },
  {
    "artId": "crown-gloomcap-s2",
    "family": "gloomcap",
    "stage": "s2",
    "file": "art/v3/identity/crown/crown-gloomcap-s2@2x.webp",
    "size": [
      112,
      49
    ],
    "pivot": [
      56,
      46
    ],
    "anchor": [
      256,
      122
    ],
    "box": [
      -56,
      -46,
      56,
      2.8
    ]
  },
  {
    "artId": "crown-gloomcap-s3",
    "family": "gloomcap",
    "stage": "s3",
    "file": "art/v3/identity/crown/crown-gloomcap-s3@2x.webp",
    "size": [
      96,
      26
    ],
    "pivot": [
      48.2,
      23.5
    ],
    "anchor": [
      256,
      31
    ],
    "box": [
      -48.2,
      -23.5,
      48.2,
      2.8
    ]
  }
];

export const NAMEPLATE_ART = [
  {
    "artId": "plate-bud",
    "family": "bud",
    "file": "art/v3/identity/nameplate/nameplate-bud@2x.webp",
    "size": [
      320,
      88
    ],
    "slice": [
      28,
      28,
      20,
      20
    ]
  },
  {
    "artId": "plate-crystal",
    "family": "crystal",
    "file": "art/v3/identity/nameplate/nameplate-crystal@2x.webp",
    "size": [
      320,
      88
    ],
    "slice": [
      28,
      28,
      20,
      20
    ]
  },
  {
    "artId": "plate-tide",
    "family": "tide",
    "file": "art/v3/identity/nameplate/nameplate-tide@2x.webp",
    "size": [
      320,
      88
    ],
    "slice": [
      28,
      28,
      20,
      20
    ]
  },
  {
    "artId": "plate-ember",
    "family": "ember",
    "file": "art/v3/identity/nameplate/nameplate-ember@2x.webp",
    "size": [
      320,
      88
    ],
    "slice": [
      28,
      28,
      20,
      20
    ]
  },
  {
    "artId": "plate-chime",
    "family": "chime",
    "file": "art/v3/identity/nameplate/nameplate-chime@2x.webp",
    "size": [
      320,
      88
    ],
    "slice": [
      28,
      28,
      20,
      20
    ]
  },
  {
    "artId": "plate-gloomcap",
    "family": "gloomcap",
    "file": "art/v3/identity/nameplate/nameplate-gloomcap@2x.webp",
    "size": [
      320,
      88
    ],
    "slice": [
      28,
      28,
      20,
      20
    ]
  }
] as NameplateArt[];

export function crownFor(family: CrownFamily, stage: CrownStage): CrownArt | null {
  return CROWN_ART.find((item) => item.family === family && item.stage === stage) ?? null;
}

export function nameplateFor(family: CrownFamily): NameplateArt | null {
  return NAMEPLATE_ART.find((item) => item.family === family) ?? null;
}
