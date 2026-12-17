// WebGL draw call 计数器：包裹原型方法，用于如实统计 PixiJS 的每帧 GPU 绘制次数。

let counter = 0;
let installed = false;

type GLMethod = (...args: unknown[]) => unknown;

/** 在每个渲染器初始化前调用一次即可；重复调用安全 */
export function installGLCounter(): void {
  if (installed) return;
  installed = true;
  const protos: unknown[] = [];
  if (typeof WebGLRenderingContext !== 'undefined') protos.push(WebGLRenderingContext.prototype);
  if (typeof WebGL2RenderingContext !== 'undefined') protos.push(WebGL2RenderingContext.prototype);
  const methods = ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced'];

  for (const proto of protos) {
    for (const m of methods) {
      const target = proto as Record<string, GLMethod | undefined>;
      const orig = target[m];
      if (typeof orig !== 'function') continue;
      target[m] = function patched(this: unknown, ...args: unknown[]): unknown {
        counter += 1;
        return orig.apply(this, args);
      };
    }
  }
}

export function resetGLCounter(): void {
  counter = 0;
}

export function readGLCounter(): number {
  return counter;
}
