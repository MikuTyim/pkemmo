// 场景 UI 层：操作层（建筑名占位 / 提示）与总览层（只读遮罩）的容器。
// 两层透明度由 core/layers.ts 的 LayerFade 每帧驱动，保证跨 0.55 阈值是 150ms 交叉淡入，
// 而不是 display 硬切。真正的文字字形尚未接入，见 ui/textLayer.ts 的占位墨块。

import { InkTextLayer, type TextBlock } from './textLayer.ts';

export interface SceneUiCallbacks {
  /** 建造入口：总览态下由主循环平滑 zoom 回 0.80 后再进入 */
  onBuildEntry(): void;
  /** 手动进入总览（z → 0.40） */
  onOverview(): void;
  /** 手动时段兜底（§5.3.3）：切到晨，排队退房并结算 */
  onStayNight?(): void;
  /** 手动时段兜底：晨结算后开门回到昼 */
  onOpenDay?(): void;
}

export class SceneUi {
  readonly root: HTMLDivElement;
  private readonly normalLayer: HTMLDivElement;
  private readonly overviewLayer: HTMLDivElement;
  private readonly labels: InkTextLayer;
  private readonly overviewLabels: InkTextLayer;
  private readonly zoomChip: HTMLDivElement;
  private readonly hint: HTMLDivElement;
  private readonly buildBtn: HTMLButtonElement;
  private readonly todManual: HTMLDivElement;
  private readonly stayBtn: HTMLButtonElement;
  private period: 'dawn' | 'day' | 'night' = 'day';
  private player = false;

  constructor(root: HTMLElement, cb: SceneUiCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'scene-ui';
    this.root.innerHTML = `
      <div class="scene-layer scene-normal">
        <div class="zoom-chip">z 0.80</div>
        <div class="scene-hint"></div>
        <div class="tod-manual">
          <span class="tod-label">手动时段（测试）</span>
          <button id="btn-stay" type="button" class="primary">住一晚</button>
        </div>
        <div class="labels-host"></div>
      </div>
      <div class="scene-layer scene-overview">
        <div class="overview-veil"></div>
        <div class="overview-card">
          <div class="overview-badge">总览</div>
          <div class="overview-sub">只读 · 不可建造 / 摆放</div>
        </div>
        <div class="overview-labels"></div>
      </div>
      <div class="scene-dock">
        <button id="btn-overview" type="button">总览</button>
        <button id="btn-build" type="button" class="primary">建造</button>
      </div>
    `;
    root.appendChild(this.root);

    this.normalLayer = this.q('.scene-normal');
    this.overviewLayer = this.q('.scene-overview');
    this.zoomChip = this.q('.zoom-chip');
    this.hint = this.q('.scene-hint');
    this.buildBtn = this.q('#btn-build') as HTMLButtonElement;
    this.todManual = this.q('.tod-manual');
    this.stayBtn = this.q('#btn-stay') as HTMLButtonElement;
    const overviewBtn = this.q('#btn-overview') as HTMLButtonElement;

    this.labels = new InkTextLayer('ink-layer labels');
    this.q('.labels-host').appendChild(this.labels.el);
    this.overviewLabels = new InkTextLayer('ink-layer overview-labels');
    this.q('.overview-labels').appendChild(this.overviewLabels.el);
    this.overviewLabels.update([
      { id: 'ov-1', text: '总览·客栈', x: 105, y: 450, alpha: 0.8, tone: 'paper' },
      { id: 'ov-2', text: '总览·长摊', x: 285, y: 480, alpha: 0.62, tone: 'paper' },
      { id: 'ov-3', text: '只读·不可建造', x: 195, y: 530, alpha: 0.45, tone: 'paper' },
    ]);

    this.buildBtn.addEventListener('click', () => cb.onBuildEntry());
    overviewBtn.addEventListener('click', () => cb.onOverview());
    this.stayBtn.addEventListener('click', () => {
      if (this.period === 'dawn') {
        this.period = 'day';
        cb.onOpenDay?.();
      } else {
        this.period = 'dawn';
        cb.onStayNight?.();
      }
      this.syncStayButton();
    });
    this.setMix(1, 0);
    this.setCameraInfo(0.8, false);
    this.setManualPeriod('day');
  }

  private q<T extends HTMLElement = HTMLElement>(sel: string): T {
    const el = this.root.querySelector(sel);
    if (!el) throw new Error(`场景 UI 缺少元素: ${sel}`);
    return el as T;
  }

  /** 交叉淡入的透明度入口：两层都常驻 DOM，只改 opacity */
  setMix(normalOpacity: number, overviewOpacity: number): void {
    this.normalLayer.style.opacity = String(normalOpacity);
    this.overviewLayer.style.opacity = String(overviewOpacity);
    // 完全不可见的一层不接收指针事件，完全可见的一层也不拦截（场景手势优先）
    this.normalLayer.style.visibility = normalOpacity <= 0.001 ? 'hidden' : 'visible';
    this.overviewLayer.style.visibility = overviewOpacity <= 0.001 ? 'hidden' : 'visible';
  }

  setOverview(on: boolean): void {
    this.root.classList.toggle('is-overview', on);
    this.buildBtn.textContent = on ? '建造（返回）' : '建造';
  }

  setBuildMode(on: boolean): void {
    this.buildBtn.classList.toggle('on', on);
    // 建造面板会盖住右下角，「住一晚」在建造时收起，避免叠在面板下方
    if (this.player) this.todManual.style.visibility = on ? 'hidden' : 'visible';
  }

  setCameraInfo(zoom: number, overview: boolean): void {
    this.zoomChip.textContent = `z ${zoom.toFixed(2)}${overview ? ' · 总览只读' : ''}`;
  }

  /** 玩家模式：隐藏调试读数，只保留手动时段兜底入口（§5.3.3） */
  setPlayerMode(player: boolean): void {
    this.player = player;
    this.root.classList.toggle('is-player', player);
    this.todManual.classList.toggle('on', player);
    if (player) this.zoomChip.style.display = 'none';
  }

  /** 主循环切时段后同步按钮文案：晨 → 开门迎客，昼/夜 → 住一晚 */
  setManualPeriod(tod: 'dawn' | 'day' | 'night'): void {
    this.period = tod;
    this.syncStayButton();
  }

  private syncStayButton(): void {
    this.stayBtn.textContent = this.period === 'dawn' ? '开门迎客' : '住一晚';
  }

  showHint(text: string): void {
    if (this.hint.textContent !== text) this.hint.textContent = text;
  }

  setLabels(blocks: readonly TextBlock[]): void {
    this.labels.update(blocks);
  }

  setVisible(visible: boolean): void {
    this.root.style.display = visible ? 'block' : 'none';
  }
}
