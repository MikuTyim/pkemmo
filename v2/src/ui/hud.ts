// HUD：DOM 覆盖层（不参与 canvas 渲染，避免污染 WebGL 的绘制统计）。
// 只有一条渲染路径，因此不再提供渲染器切换；启动能力不足时展示「当前设备不支持」页。

import {
  TIME_OF_DAY_ORDER,
  TIME_OF_DAY_LABEL,
  RENDERER_NAME,
  type TimeOfDay,
} from '../core/types.ts';
import { LIMIT_SUMMARY } from '../core/limits.ts';
import { judge, THRESHOLDS, type BenchResult } from '../bench/runner.ts';
import { RESULT_HEADERS, fmt, resultRow } from '../bench/format.ts';

export interface HudCallbacks {
  onTimeOfDay(tod: TimeOfDay): void;
  onDpr(dpr: number): void;
  onRunBench(): void;
  onExport(): void;
  onResetCamera(): void;
}

export interface LiveStats {
  fps: number;
  renderMs: number;
  drawCalls: number;
  items: number;
  heapMB: number;
}

const DPRS = [1, 1.5, 2, 3];

export class Hud {
  private readonly root: HTMLElement;
  private readonly cb: HudCallbacks;
  private readonly results: BenchResult[] = [];
  private readonly el: {
    fps: HTMLElement;
    render: HTMLElement;
    draw: HTMLElement;
    items: HTMLElement;
    heap: HTMLElement;
    segTod: HTMLElement;
    selDpr: HTMLSelectElement;
    btnBench: HTMLButtonElement;
    btnJson: HTMLButtonElement;
    btnReset: HTMLButtonElement;
    progress: HTMLElement;
    progressBar: HTMLElement;
    table: HTMLElement;
    note: HTMLElement;
    rendererInfo: HTMLElement;
  };
  private busy = false;

  constructor(root: HTMLElement, cb: HudCallbacks) {
    this.root = root;
    this.cb = cb;
    root.innerHTML = `
      <div class="hud-top">
        <div class="brand">
          <div class="brand-title">pkemmo V2 · 渲染基准</div>
          <div class="brand-sub">${LIMIT_SUMMARY}</div>
        </div>
        <div class="live">
          <div class="live-item"><b id="live-fps">--</b><span>fps</span></div>
          <div class="live-item"><b id="live-render">--</b><span>ms</span></div>
          <div class="live-item"><b id="live-draw">--</b><span>draw</span></div>
          <div class="live-item"><b id="live-items">--</b><span>items</span></div>
          <div class="live-item"><b id="live-heap">--</b><span>MB</span></div>
        </div>
      </div>
      <div class="hint" id="hud-hint">${RENDERER_NAME} · 拖拽平移 · 双指 / 滚轮缩放</div>
      <div class="hud-panel">
        <div class="row">
          <div class="seg" id="seg-tod"></div>
          <label class="field">DPR
            <select id="sel-dpr">
              ${DPRS.map((d) => `<option value="${d}">${d}</option>`).join('')}
            </select>
          </label>
        </div>
        <div class="row row-actions">
          <button id="btn-bench" class="primary">运行 60s 基准</button>
          <button id="btn-json">导出 JSON</button>
          <button id="btn-reset">复位相机</button>
        </div>
        <div class="progress" id="progress"><div class="progress-bar" id="progress-bar"></div></div>
        <div class="table-wrap" id="table"></div>
        <div class="note" id="note"></div>
      </div>
    `;

    this.el = {
      fps: this.q('#live-fps'),
      render: this.q('#live-render'),
      draw: this.q('#live-draw'),
      items: this.q('#live-items'),
      heap: this.q('#live-heap'),
      segTod: this.q('#seg-tod'),
      selDpr: this.q('#sel-dpr') as HTMLSelectElement,
      btnBench: this.q('#btn-bench') as HTMLButtonElement,
      btnJson: this.q('#btn-json') as HTMLButtonElement,
      btnReset: this.q('#btn-reset') as HTMLButtonElement,
      progress: this.q('#progress'),
      progressBar: this.q('#progress-bar'),
      table: this.q('#table'),
      note: this.q('#note'),
      rendererInfo: this.q('.brand-sub'),
    };

    this.buildTodSegment();
    this.el.selDpr.addEventListener('change', () => {
      this.cb.onDpr(Number(this.el.selDpr.value));
    });
    this.el.btnBench.addEventListener('click', () => this.cb.onRunBench());
    this.el.btnJson.addEventListener('click', () => this.cb.onExport());
    this.el.btnReset.addEventListener('click', () => this.cb.onResetCamera());

    this.renderTable();
    this.el.note.textContent = `判定线：draw call ≤ ${THRESHOLDS.structuralDrawCalls} · 峰值堆 < ${THRESHOLDS.heapPeakMB} MB · 首屏 < ${THRESHOLDS.firstInteractiveMs} ms；FPS 项作废（软件光栅封顶）`;
  }

  private q<T extends HTMLElement = HTMLElement>(sel: string): T {
    const el = this.root.querySelector(sel);
    if (!el) throw new Error(`HUD 缺少元素: ${sel}`);
    return el as T;
  }

  private buildTodSegment(): void {
    this.el.segTod.innerHTML = TIME_OF_DAY_ORDER.map(
      (t) => `<button data-tod="${t}">${TIME_OF_DAY_LABEL[t]}</button>`,
    ).join('');
    this.el.segTod.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onTimeOfDay(btn.dataset.tod as TimeOfDay);
      });
    });
  }

  setTimeOfDay(tod: TimeOfDay): void {
    this.el.segTod.querySelectorAll('button').forEach((btn) => {
      btn.classList.toggle('on', btn.dataset.tod === tod);
    });
  }

  setDpr(dpr: number): void {
    this.el.selDpr.value = String(dpr);
  }

  setRendererInfo(info: string): void {
    // 玩家模式保留目标提示，不把渲染器信息覆盖到首屏
    if (this.root.classList.contains('is-player')) return;
    this.el.rendererInfo.textContent = info;
  }

  /**
   * 玩家模式（QA v1.1 P1）：首屏不展示渲染基准面板 / 60 栋压力 / 实时统计，
   * 只保留品牌与目标提示；?debug=1 时保持原基准界面。
   */
  setPlayerMode(player: boolean): void {
    this.root.classList.toggle('is-player', player);
    if (!player) return;
    const title = this.root.querySelector('.brand-title');
    const sub = this.root.querySelector('.brand-sub');
    if (title) title.textContent = 'pkemmo · 客栈';
    if (sub) sub.textContent = '接待客人赚铜钱 · 攒够 60 建新客栈';
  }

  updateLive(stats: LiveStats): void {
    this.el.fps.textContent = fmt(stats.fps, 0);
    this.el.render.textContent = fmt(stats.renderMs, 1);
    this.el.draw.textContent = fmt(stats.drawCalls, 0);
    this.el.items.textContent = fmt(stats.items, 0);
    this.el.heap.textContent = stats.heapMB > 0 ? fmt(stats.heapMB, 0) : '--';
  }

  setBusy(busy: boolean): void {
    this.busy = busy;
    this.el.btnBench.disabled = busy;
    this.el.btnBench.textContent = busy ? '测量中…' : '运行 60s 基准';
    this.el.progress.classList.toggle('on', busy);
    if (!busy) this.el.progressBar.style.width = '0%';
  }

  setProgress(ratio: number): void {
    this.el.progressBar.style.width = `${Math.max(0, Math.min(1, ratio)) * 100}%`;
  }

  addResult(result: BenchResult): void {
    this.results.push(result);
    this.renderTable();
  }

  list(): readonly BenchResult[] {
    return this.results;
  }

  /** 启动能力检测失败：整屏替换为「当前设备不支持」提示，不进入渲染循环 */
  showUnsupported(reason: string): void {
    this.root.innerHTML = `
      <div class="unsupported">
        <div class="unsupported-card">
          <div class="unsupported-title">当前设备不支持</div>
          <div class="unsupported-body">
            本 Demo 使用 ${RENDERER_NAME} 渲染，需要可用的 WebGL2 上下文。<br />
            请使用较新的 Chrome / Safari / 微信内置浏览器，并确认未关闭硬件加速。
          </div>
          <div class="unsupported-reason">${reason}</div>
        </div>
      </div>
    `;
  }

  /** manifest 资产校验失败：启动即失败，并把缺失 key 原样展示出来 */
  showFatal(title: string, reason: string): void {
    this.root.innerHTML = `
      <div class="unsupported">
        <div class="unsupported-card">
          <div class="unsupported-title">${title}</div>
          <div class="unsupported-body">
            manifest 引用的资产必须存在，或在条目里显式标 <code>lazy: true</code>。<br />
            请补齐资产，或把未预出的变体标为懒加载后重试。
          </div>
          <div class="unsupported-reason">${reason}</div>
        </div>
      </div>
    `;
  }

  private renderTable(): void {
    if (this.results.length === 0) {
      this.el.table.innerHTML = '<div class="empty">尚无数据：点「运行 60s 基准」（D7 前后各跑一次，两次达标才允许上调规模）</div>';
      return;
    }
    const rows = this.results
      .map((r) => {
        const v = judge(r);
        const cells = resultRow(r)
          .map((c, i) => `<td${i === 7 ? ` class="${v.pass ? 'pass' : 'fail'}"` : ''}>${c}</td>`)
          .join('');
        return `<tr>${cells}</tr>`;
      })
      .join('');
    this.el.table.innerHTML = `
      <table class="results">
        <thead><tr>${RESULT_HEADERS.map((h) => `<th>${h}</th>`).join('')}</tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="conditions" id="conditions"></div>
    `;
    const cond = this.el.table.querySelector('#conditions');
    if (cond) {
      const last = this.results[this.results.length - 1];
      cond.textContent = `${last.rendererInfo} · DPR ${last.dpr} · 采样 ${fmt(
        last.durationMs / 1000,
        0,
      )}s · ${last.timestamp}`;
    }
    if (this.busy) this.el.btnBench.disabled = true;
  }
}
