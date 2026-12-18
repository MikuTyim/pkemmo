// 建筑绘制参数：把 manifest 的四态锚点与匾额层偏移收在一处，
// 场景初始化、放置、幽灵预览共用，避免三处各写一遍导致锚点漂移。

import type { BuildDef } from './buildManifest.ts';
import { signPlacement, spriteAnchor, spriteKey, type Orientation } from './orientation.ts';

export interface BuildingPropArt {
  sprite: string;
  w: number;
  h: number;
  /** per-state 锚点（裁剪图内像素）；无真图资产时缺省，用图集帧默认值 */
  ax?: number;
  ay?: number;
  /** 匾额/竖幌层：独立精灵，永不翻转 */
  signSprite?: string;
  signDx?: number;
  signDy?: number;
}

export function buildingPropArt(def: BuildDef, o: Orientation): BuildingPropArt {
  const anchor = spriteAnchor(def, o);
  const sign = signPlacement(def, o);
  const art: BuildingPropArt = { sprite: spriteKey(def, o), w: def.w, h: def.h };
  if (anchor) {
    art.ax = anchor.ax;
    art.ay = anchor.ay;
  }
  if (sign) {
    art.signSprite = sign.sprite;
    art.signDx = sign.dx;
    art.signDy = sign.dy;
  }
  return art;
}
