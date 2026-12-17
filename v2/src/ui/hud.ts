// HUD：DOM 覆盖层（不参与 canvas 渲染，避免污染两条渲染路径的绘制统计）。

import {
  RENDERER_KINDS,
  RENDERER_LABEL,
  TIME_OF_DAY_ORDER,
  TIME_OF_DAY_LABEL,
  type RendererKind,
  type TimeOfDay,
} from '../core/types.ts';
import { judge, THRESHOLDS, type BenchResult } from '../bench/runner.ts';
import { RESULT_HEADERS, fmt, resultRow } from '../bench/format.ts';

export interface HudCallbacks {
  onRenderer(kind: RendererKind): void;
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
    segRenderer: HTMLElement;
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
    hint: HTMLElement;
  };
  private busy = false;

  constructor(root: HTMLElement, cb: HudCallbacks) {
    this.root = root;
    this.cb = cb;
    root.innerHTML = `
      <div class="hud-top">
        <div class="brand">
          <div class="brand-title">pkemmo V2 · 渲染基准</div>
          <div class="brand-sub">30×30 地块 · 60 建筑 · 3×19 层角色</div>
        </div>
        <div class="live">
          <div class="live-item"><b id="live-fps">--</b><span>fps</span></div>
          <div class="live-item"><b id="live-render">--</b><span>ms</span></div>
          <div class="live-item"><b id="live-draw">--</b><span>draw</span></div>
          <div class="live-item"><b id="live-items">--</b><span>items</span></div>
          <div class="live-item"><b id="live-heap">--</b><span>MB</span></div>
        </div>
      </div>
      <div class="hint" id="hud-hint">拖拽平移 · 双指 / 滚轮缩放 · 运行时切换渲染器</div>
      <div class="hud-panel">
        <div class="row">
          <div class="seg" id="seg-renderer"></div>
          <div class="seg" id="seg-tod"></div>
        </div>
        <div class="row row-actions">
          <label class="field">DPR
            <select id="sel-dpr">
              ${DPRS.map((d) => `<option value="${d}">${d}</option>`).join('')}
            </select>
          </label>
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
      segRenderer: this.q('#seg-renderer'),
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
      hint: this.q('#hud-hint'),
    };

    this.buildSegments();
    this.el.selDpr.addEventListener('change', () => {
      this.cb.onDpr(Number(this.el.selDpr.value));
    });
    this.el.btnBench.addEventListener('click', () => this.cb.onRunBench());
    this.el.btnJson.addEventListener('click', () => this.cb.onExport());
    this.el.btnReset.addEventListener('click', () => this.cb.onResetCamera());

    this.renderTable();
    this.el.note.textContent = `判定线：最低 1s ≥ ${THRESHOLDS.fpsMin1s} fps · 峰值堆 < ${THRESHOLDS.heapPeakMB} MB · 首屏 < ${THRESHOLDS.firstInteractiveMs} ms`;
  }

  private q<T extends HTMLElement = HTMLElement>(sel: string): T {
    const el = this.root.querySelector(sel);
    if (!el) throw new Error(`HUD 缺少元素: ${sel}`);
    return el as T;
  }

  private buildSegments(): void {
    this.el.segRenderer.innerHTML = RENDERER_KINDS.map(
      (k) => `<button data-kind="${k}">${RENDERER_LABEL[k]}</button>`,
    ).join('');
    this.el.segRenderer.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onRenderer(btn.dataset.kind as RendererKind);
      });
    });

    this.el.segTod.innerHTML = TIME_OF_DAY_ORDER.map(
      (t) => `<button data-tod="${t}">${TIME_OF_DAY_LABEL[t]}</button>`,
    ).join('');
    this.el.segTod.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onTimeOfDay(btn.dataset.tod as TimeOfDay);
      });
    });
  }

  setRendererKind(kind: RendererKind): void {
    this.el.segRenderer.querySelectorAll('button').forEach((btn) => {
      btn.classList.toggle('on', btn.dataset.kind === kind);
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
    this.el.rendererInfo.textContent = info;
  }

  setNotice(text: string): void {
    this.el.hint.textContent = text || '拖拽平移 · 双指 / 滚轮缩放 · 运行时切换渲染器';
    this.el.hint.classList.toggle('warn', text.length > 0);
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
    if (!busy) {
      this.el.progressBar.style.width = '0%';
    }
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

  private renderTable(): void {
    if (this.results.length === 0) {
      this.el.table.innerHTML = '<div class="empty">尚无数据：选择渲染器后点「运行 60s 基准」</div>';
      return;
    }
    const rows = this.results
      .map((r) => {
        const v = judge(r);
        const cells = resultRow(r)
          .map((c, i) => `<td${i === 8 ? ` class="${v.pass ? 'pass' : 'fail'}"` : ''}>${c}</td>`)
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
      )}s · 首屏 ${fmt(last.firstInteractiveMs, 0)}ms · ${last.timestamp}`;
    }
    if (this.busy) this.el.btnBench.disabled = true;
  }
}
