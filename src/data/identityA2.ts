/**
 * A-2 识标与门口双客 · 运行时数据表（由 manifest.a2-identity.json 生成，勿手改）
 *
 * 生成脚本：`node scripts/sync-a2-art.mjs`
 * 源头：`qishou-a2-identity-v1`（release-batch1，2026-12-19）
 * 约定：
 *  - 族徽查表键 = `family`（bud／crystal／tide／ember／chime／gloomcap），不用 `artFamily`；
 *  - 图集 1024×256 @2x，格间无 gutter，可线性采样；
 *  - 关 mipmap：64 逻辑 px 下会糊掉 2px 描边；
 *  - 牌展示 128 逻辑 px，最低 96；
 *  - 族徽按 `socket.emblemRect`（相对牌左上角 @2x）叠入，不另出组合图。
 */

export type A2Guest = 'human' | 'beast';

export type A2Slot = 'gate' | 'yardBeast';

export type A2Family = 'bud' | 'crystal' | 'tide' | 'ember' | 'chime' | 'gloomcap';

export interface A2Cell {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface A2DoorSign {
  artId: string;
  guest: A2Guest;
  slot: A2Slot;
  /** 建议展示逻辑 px */
  displayLogical: number;
  /** 最低逻辑 px（低于此底签图形不可读） */
  minLogical: number;
  /** 小屏建议逻辑 px */
  smallLogical: number;
  /** 底边中点（@2x 局部坐标） */
  pivot: [number, number];
  /** 吊环中心 */
  hangPoint: [number, number];
  socket: {
    center: [number, number];
    innerDiameter: number;
    /** 族徽叠入矩形（相对牌左上角 @2x） */
    emblemRect: [number, number, number, number];
  };
}

export interface A2Emblem {
  artId: string;
  family: A2Family;
  displayLogical: number;
  disc: { center: [number, number]; diameter: number };
}

export const A2_ATLAS = {
  path: 'art/v3/a2/atlas-guests-a2@2x.webp',
  width: 1024,
  height: 256,
  scale: 2,
  /** 图集关 mipmap；线性采样由绘制端设置 */
  mipmap: false,
} as const;

const CELLS: Record<string, A2Cell> = {
  'door-human': { x: 0, y: 0, w: 256, h: 256 },
  'door-beast': { x: 256, y: 0, w: 256, h: 256 },
  'emblem-bud': { x: 512, y: 0, w: 128, h: 128 },
  'emblem-crystal': { x: 640, y: 0, w: 128, h: 128 },
  'emblem-tide': { x: 768, y: 0, w: 128, h: 128 },
  'emblem-ember': { x: 896, y: 0, w: 128, h: 128 },
  'emblem-chime': { x: 512, y: 128, w: 128, h: 128 },
  'emblem-gloomcap': { x: 640, y: 128, w: 128, h: 128 },
};

export const A2_DOOR_SIGNS: Record<A2Guest, A2DoorSign> = {
  human: {
    artId: 'door-human',
    guest: 'human',
    slot: 'gate',
    displayLogical: 128,
    minLogical: 96,
    smallLogical: 112,
    pivot: [128, 256],
    hangPoint: [128, 19],
    socket: {
      center: [128, 114],
      innerDiameter: 108,
      emblemRect: [64, 52, 128, 128],
    },
  },
  beast: {
    artId: 'door-beast',
    guest: 'beast',
    slot: 'yardBeast',
    displayLogical: 128,
    minLogical: 96,
    smallLogical: 112,
    pivot: [128, 256],
    hangPoint: [128, 19],
    socket: {
      center: [128, 114],
      innerDiameter: 108,
      emblemRect: [64, 52, 128, 128],
    },
  },
};

export const A2_EMBLEMS: A2Emblem[] = [
  { artId: 'emblem-bud', family: 'bud', displayLogical: 64, disc: { center: [64, 64], diameter: 104 } },
  { artId: 'emblem-crystal', family: 'crystal', displayLogical: 64, disc: { center: [64, 64], diameter: 104 } },
  { artId: 'emblem-tide', family: 'tide', displayLogical: 64, disc: { center: [64, 64], diameter: 104 } },
  { artId: 'emblem-ember', family: 'ember', displayLogical: 64, disc: { center: [64, 64], diameter: 104 } },
  { artId: 'emblem-chime', family: 'chime', displayLogical: 64, disc: { center: [64, 64], diameter: 104 } },
  { artId: 'emblem-gloomcap', family: 'gloomcap', displayLogical: 64, disc: { center: [64, 64], diameter: 104 } },
];

const EMBLEM_BY_FAMILY = new Map<string, A2Emblem>(
  A2_EMBLEMS.map((item) => [item.family, item])
);

/** 族徽查表：键必须是 `family`；未知族返回 null，不回落 `artFamily` */
export function emblemFor(family: string | null | undefined): A2Emblem | null {
  if (!family) return null;
  return EMBLEM_BY_FAMILY.get(family) ?? null;
}

/** 牌内族徽格位；未知 artId 返回 null */
export function cellOf(artId: string): A2Cell | null {
  return CELLS[artId] ?? null;
}
