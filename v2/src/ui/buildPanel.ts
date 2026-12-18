// C-03 建造面板（DOM 覆盖层）：清单完全来自 buildManifest，不写死建筑/景致列表。

import {
  DECOR_MANIFEST,
  availableBuildings,
  type BuildDef,
} from '../core/buildManifest.ts';
import { ACTOR_LABELS } from '../core/buildScene.ts';
import type { BuildSnapshot } from '../core/buildState.ts';

export interface BuildPanelCallbacks {
  onSelectBuilding(id: string): void;
  onSelectDecor(id: string): void;
  onSelectActor(id: number): void;
  onRotate(): void;
  onMirror(): void;
  onMicroRotate(): void;
  onConfirm(force: boolean): void;
  onUndo(): void;
  onCancel(): void;
  onClose(): void;
  onTogglePack(): void;
  onStress(): void;
}

export class BuildPanel {
  private readonly root: HTMLDivElement;
  private readonly tabBuild: HTMLButtonElement;
  private readonly tabDecor: HTMLButtonElement;
  private readonly tabActor: HTMLButtonElement;
  private readonly catalog: HTMLDivElement;
  private readonly env: HTMLSpanElement;
  private readonly res: HTMLSpanElement;
  private readonly status: HTMLDivElement;
  private readonly feedback: HTMLDivElement;
  private readonly btnRotate: HTMLButtonElement;
  private readonly btnMirror: HTMLButtonElement;
  private readonly btnMicro: HTMLButtonElement;
  private readonly btnUndo: HTMLButtonElement;
  private readonly btnConfirm: HTMLButtonElement;
  private readonly dialog: HTMLDivElement;
  private readonly packBtn: HTMLButtonElement;
  private tab: 'build' | 'decor' | 'actor' = 'build';
  private lastPacks = '';
  private lastSelected = '';
  private actorPick: number | null = null;

  constructor(root: HTMLElement, cb: BuildPanelCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'build-panel';
    this.root.innerHTML = `
      <div class="bp-head">
        <div class="bp-title">建造工坊 <span class="bp-env">环境 +0.00</span></div>
        <div class="bp-res">木 220 · 石 140 · 稀有 2</div>
        <button class="bp-close" type="button">收起</button>
      </div>
      <div class="bp-tabs">
        <button type="button" data-tab="build" class="on">建筑</button>
        <button type="button" data-tab="decor">景致</button>
        <button type="button" data-tab="actor">角色</button>
        <button class="bp-pack bp-dev" type="button">启用 A-04a</button>
        <button class="bp-stress bp-dev" type="button">60 栋压力</button>
      </div>
      <div class="bp-catalog"></div>
      <div class="bp-actions">
        <button type="button" class="bp-rotate">旋转</button>
        <button type="button" class="bp-mirror">镜像</button>
        <button type="button" class="bp-micro">微旋 ±15°</button>
        <button type="button" class="bp-undo">撤销</button>
        <button type="button" class="bp-confirm primary">放置</button>
      </div>
      <div class="bp-feedback"></div>
      <div class="bp-status"></div>
      <div class="bp-dialog">
        <div class="bp-dialog-card">
          <div class="bp-dialog-title">稀有材料不足</div>
          <div class="bp-dialog-body">继续建造会占用稀有材料额度，是否确认？</div>
          <div class="bp-dialog-row">
            <button type="button" class="bp-force primary">仍然建造</button>
            <button type="button" class="bp-abort">取消</button>
          </div>
        </div>
      </div>
    `;
    root.appendChild(this.root);
    this.tabBuild = this.q('[data-tab="build"]') as HTMLButtonElement;
    this.tabDecor = this.q('[data-tab="decor"]') as HTMLButtonElement;
    this.tabActor = this.q('[data-tab="actor"]') as HTMLButtonElement;
    this.catalog = this.q('.bp-catalog');
    this.env = this.q('.bp-env');
    this.res = this.q('.bp-res');
    this.status = this.q('.bp-status');
    this.feedback = this.q('.bp-feedback');
    this.btnRotate = this.q('.bp-rotate') as HTMLButtonElement;
    this.btnMirror = this.q('.bp-mirror') as HTMLButtonElement;
    this.btnMicro = this.q('.bp-micro') as HTMLButtonElement;
    this.btnUndo = this.q('.bp-undo') as HTMLButtonElement;
    this.btnConfirm = this.q('.bp-confirm') as HTMLButtonElement;
    this.dialog = this.q('.bp-dialog');
    this.packBtn = this.q('.bp-pack') as HTMLButtonElement;

    this.tabBuild.addEventListener('click', () => this.setTab('build'));
    this.tabDecor.addEventListener('click', () => this.setTab('decor'));
    this.tabActor.addEventListener('click', () => this.setTab('actor'));
    (this.q('.bp-close') as HTMLButtonElement).addEventListener('click', () => cb.onClose());
    this.btnRotate.addEventListener('click', () => cb.onRotate());
    this.btnMirror.addEventListener('click', () => cb.onMirror());
    this.btnMicro.addEventListener('click', () => cb.onMicroRotate());
    this.btnUndo.addEventListener('click', () => cb.onUndo());
    this.btnConfirm.addEventListener('click', () => cb.onConfirm(false));
    this.packBtn.addEventListener('click', () => cb.onTogglePack());
    (this.q('.bp-stress') as HTMLButtonElement).addEventListener('click', () => cb.onStress());
    (this.q('.bp-force') as HTMLButtonElement).addEventListener('click', () => cb.onConfirm(true));
    (this.q('.bp-abort') as HTMLButtonElement).addEventListener('click', () => {
      this.showConfirm(false);
      cb.onCancel();
    });
    this.catalog.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const actorEl = target.closest('[data-actor-id]') as HTMLElement | null;
      if (actorEl) {
        cb.onSelectActor(Number(actorEl.dataset.actorId));
        return;
      }
      const el = target.closest('[data-build-id]') as HTMLElement | null;
      if (!el) return;
      const id = el.dataset.buildId!;
      if (this.tab === 'build') cb.onSelectBuilding(id);
      else if (this.tab === 'decor') cb.onSelectDecor(id);
    });
  }

  private q<T extends HTMLElement = HTMLElement>(sel: string): T {
    const el = this.root.querySelector(sel);
    if (!el) throw new Error(`建造面板缺少元素: ${sel}`);
    return el as T;
  }

  open(): void {
    this.root.classList.add('on');
    this.dialog.classList.remove('on');
  }

  close(): void {
    this.root.classList.remove('on');
    this.dialog.classList.remove('on');
  }

  get isOpen(): boolean {
    return this.root.classList.contains('on');
  }

  /** 玩家模式：隐藏 60 栋压力 / 资产包等调试入口（QA v1.1 P1） */
  setPlayerMode(player: boolean): void {
    this.root.classList.toggle('is-player', player);
  }

  setTab(tab: 'build' | 'decor' | 'actor'): void {
    this.tab = tab;
    this.tabBuild.classList.toggle('on', tab === 'build');
    this.tabDecor.classList.toggle('on', tab === 'decor');
    this.tabActor.classList.toggle('on', tab === 'actor');
    this.renderCatalog();
  }

  /** 角色选择：面板只负责高亮与提示，自由站位的坐标计算在场景层 */
  setActorPick(id: number | null): void {
    this.actorPick = id;
    this.catalog.querySelectorAll('[data-actor-id]').forEach((el) => {
      el.classList.toggle('on', Number((el as HTMLElement).dataset.actorId) === id);
    });
    if (id !== null) this.setStatus('角色自由站位：点/拖地面移动，不吸附格', 'ok');
  }

  showConfirm(show: boolean): void {
    this.dialog.classList.toggle('on', show);
  }

  setStatus(text: string, tone: 'ok' | 'warn' | 'bad' = 'ok'): void {
    this.status.textContent = text;
    this.status.dataset.tone = tone;
  }

  refresh(snap: BuildSnapshot): void {
    this.env.textContent = `环境 +${snap.environment.e.toFixed(2)}`;
    this.res.textContent = `铜钱 ${snap.economy.coin} · 木 ${snap.resources.wood} · 石 ${snap.resources.stone} · 稀有 ${snap.resources.rare}`;
    this.btnUndo.textContent = `撤销 (${snap.undoSteps})`;
    this.btnUndo.disabled = snap.undoSteps === 0;
    this.btnRotate.disabled = !snap.ghost || snap.ghost.kind === 'decor';
    this.btnMirror.disabled = !snap.ghost || snap.ghost.kind === 'decor';
    this.btnMicro.disabled = !snap.ghost || snap.ghost.kind !== 'decor';
    // 材料/铜钱不足时直接禁用，避免玩家点出失败；原因在状态行显示
    this.btnConfirm.disabled = !snap.ghost || !snap.ghost.validation.ok;
    this.btnConfirm.textContent = snap.ghost ? '放置' : '先选一项';
    this.feedback.textContent = snap.lastPlaceMs > 0 ? `放置判定 ${snap.lastPlaceMs.toFixed(2)}ms` : '';
    const packKey = snap.packs.join('|');
    if (packKey !== this.lastPacks) {
      this.lastPacks = packKey;
      this.packBtn.textContent = snap.packs.includes('A-04a') ? 'A-04a 已启用' : '启用 A-04a';
      this.renderCatalog();
    }
    const selected = snap.ghost?.defId ?? '';
    if (selected !== this.lastSelected) {
      this.lastSelected = selected;
      this.catalog.querySelectorAll('[data-build-id]').forEach((el) => {
        el.classList.toggle('on', (el as HTMLElement).dataset.buildId === selected);
      });
    }
    const constructing = snap.placements
      .filter((p) => p.state === 'constructing')
      .sort((a, b) => a.endsAt - b.endsAt)[0];
    if (constructing) {
      const left = Math.max(0, constructing.endsAt - Date.now());
      this.setStatus(`施工中 · ${constructing.defId} · ${(left / 1000).toFixed(1)}s`, 'warn');
    } else if (snap.ghost) {
      const v = snap.ghost.validation;
      if (!v.ok) this.setStatus(v.reason, 'bad');
      else if (v.warning) this.setStatus(v.warning, 'warn');
      else this.setStatus('可放置 · 点击地面移动幽灵', 'ok');
    } else if (this.actorPick !== null) {
      this.setStatus('角色自由站位：点/拖地面移动，不吸附格', 'ok');
    } else if (snap.lastMessage) {
      this.setStatus(snap.lastMessage, 'ok');
    } else {
      this.setStatus('选择上方建筑或景致，点地面放置', 'ok');
    }
  }

  private renderCatalog(): void {
    const snapPacks: Array<'A-02' | 'A-04a'> = this.lastPacks
      ? (this.lastPacks.split('|') as Array<'A-02' | 'A-04a'>)
      : ['A-02'];
    if (this.tab === 'build') {
      const list = availableBuildings(snapPacks);
      this.catalog.innerHTML = list
        .map((d) => this.card(d.id, d.label, `${d.fw}×${d.fh} · ${costText(d)}`))
        .join('');
    } else if (this.tab === 'decor') {
      this.catalog.innerHTML = DECOR_MANIFEST.map((d) =>
        this.card(
          d.id,
          d.label,
          `${d.fw}×${d.fh} · ${costText(d)} · ±15° · ${d.pack}`,
        ),
      ).join('');
    } else {
      this.catalog.innerHTML = ACTOR_LABELS.map(
        (label, i) => `<button type="button" class="bp-card" data-actor-id="${i}">
          <b>${label}</b><span>自由站位 · 不吸附格</span>
        </button>`,
      ).join('');
      const picked = this.actorPick;
      this.catalog.querySelectorAll('[data-actor-id]').forEach((el) => {
        el.classList.toggle('on', Number((el as HTMLElement).dataset.actorId) === picked);
      });
    }
    // 桥是基础设施，始终在建筑页末尾
    if (this.tab === 'build') {
      this.catalog.insertAdjacentHTML(
        'beforeend',
        this.card('bridge', '木桥', '1×3 / 3×1 · 木8 石2'),
      );
    }
  }

  private card(id: string, label: string, sub: string): string {
    return `<button type="button" class="bp-card" data-build-id="${id}">
      <b>${label}</b><span>${sub}</span>
    </button>`;
  }
}

function costText(d: BuildDef | { cost: { wood: number; stone: number; rare: number; coin?: number } }): string {
  const c = d.cost;
  const rare = c.rare > 0 ? ` 稀有${c.rare}` : '';
  const coin = (c.coin ?? 0) > 0 ? ` 铜钱${c.coin}` : '';
  return `木${c.wood} 石${c.stone}${rare}${coin}`;
}
