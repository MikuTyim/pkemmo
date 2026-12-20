/** W3 场景层：与 public/art/v3/scene/manifest.json 同源，运行时按 6×6 网格缩放。 */
export interface SceneLayerDef {
  id: string;
  file: string;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  tint?: 'multiply';
}

export const SCENE_DIR = 'art/v3/scene/';
/** 对齐公式锚点：390 设计稿的 6×6 网格宽与场景核心底边 */
export const SCENE_GRID_WIDTH = 362;
export const SCENE_STAGE_BOTTOM = 676;
export const SCENE_LAYERS: readonly SceneLayerDef[] = [
  { id: 'bg-yard-sky', file: 'bg-yard-sky@2x.webp', x: 0, y: 0, w: 390, h: 340, z: 0 },
  { id: 'bg-yard-far', file: 'bg-yard-far@2x.webp', x: 0, y: 90, w: 390, h: 250, z: 10 },
  { id: 'bg-yard-ground-grass', file: 'bg-yard-ground-grass@2x.webp', x: 0, y: 305, w: 390, h: 467, z: 20 },
  { id: 'bg-yard-ground-dirt', file: 'bg-yard-ground-dirt@2x.webp', x: 0, y: 500, w: 184, h: 176, z: 22 },
  { id: 'bg-yard-ground-path', file: 'bg-yard-ground-path@2x.webp', x: 106, y: 318, w: 178, h: 454, z: 24 },
  { id: 'bg-yard-fence', file: 'bg-yard-fence@2x.webp', x: 0, y: 200, w: 390, h: 145, z: 26 },
  { id: 'prop-yard-sign', file: 'prop-yard-sign@2x.webp', x: 230, y: 230, w: 68, h: 108, z: 40 },
  { id: 'prop-yard-stones', file: 'prop-yard-stones@2x.webp', x: 246, y: 418, w: 120, h: 70, z: 42 },
  { id: 'prop-yard-broom', file: 'prop-yard-broom@2x.webp', x: 24, y: 260, w: 76, h: 126, z: 44 },
  { id: 'prop-yard-jar', file: 'prop-yard-jar@2x.webp', x: 42, y: 566, w: 64, h: 82, z: 68 },
  { id: 'prop-yard-grass-tuft', file: 'prop-yard-grass-tuft@2x.webp', x: 290, y: 598, w: 88, h: 68, z: 70, tint: 'multiply' },
];
