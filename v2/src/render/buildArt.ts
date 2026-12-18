// A-02 / A-04a 建筑真图加载：把 public/assets/buildings 下的 1x PNG
// 解码成 SpriteDef，供启动时与程序化精灵一起打进同一张图集。
//
// 失败口径：单张图 404/解码失败时不抛错，只跳过；
// 由 buildManifest 的加载器统一报出缺失 key（启动即失败），避免两套错误信息。

import type { SpriteDef } from './atlas.ts';
import { BUILD_ART, DECOR_ART } from '../core/buildArt.generated.ts';

const BUILD_DIR = 'assets/buildings/';
const SCENERY_DIR = 'assets/scenery/';

async function loadCanvas(dir: string, file: string): Promise<HTMLCanvasElement | null> {
  const url = new URL(`${dir}${file}`, document.baseURI).href;
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
  } catch {
    console.warn(`[buildArt] 资产加载失败：${url}`);
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0);
  return canvas;
}

/**
 * 真图精灵：
 * - 建筑两面 build-<id>-nw / build-<id>-ne，默认锚点取该视图 nw 态 pivot；
 *   四态在场景里通过 DrawItem.ax/ay 覆盖，镜像态锚点已在生成数据里算好；
 * - 匾额/竖幌 sign-<词表>，锚点 = manifest 的 pivot * 画布 - trim 偏移。
 */
export async function loadBuildArtSprites(): Promise<SpriteDef[]> {
  const tasks: Array<Promise<SpriteDef | null>> = [];
  for (const art of Object.values(BUILD_ART)) {
    for (const view of ['nw', 'ne'] as const) {
      const meta = art.views[view];
      const state = art.states[view];
      tasks.push(
        loadCanvas(BUILD_DIR, meta.file).then((canvas) =>
          canvas ? { name: `build-${art.id}-${view}`, canvas, ax: state.ax, ay: state.ay } : null,
        ),
      );
    }
    if (art.sign) {
      const sign = art.sign;
      tasks.push(
        loadCanvas(BUILD_DIR, sign.file).then((canvas) =>
          canvas ? { name: sign.key, canvas, ax: sign.ax, ay: sign.ay } : null,
        ),
      );
    }
  }
  // 景致 5 套：A-04a scenery 1024² 图集合成后的 2×2 套系图
  for (const deco of Object.values(DECOR_ART)) {
    tasks.push(
      loadCanvas(SCENERY_DIR, deco.file).then((canvas) =>
        canvas ? { name: `deco-${deco.set}`, canvas, ax: deco.ax, ay: deco.ay } : null,
      ),
    );
  }
  const loaded = await Promise.all(tasks);
  return loaded.filter((s): s is SpriteDef => s !== null);
}
