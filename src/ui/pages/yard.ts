import { FULLNESS_MAX, NEEDS_FLOOR, TOUCH_DAILY_LIMIT } from '../../core/constants.ts';
import { expNeeded, isGoalReady } from '../../core/logic.ts';
import type { Store } from '../../core/store.ts';
import type { TouchKind } from '../../core/save.ts';
import { ADVENTURE, ALBUM, BEAST, DECOR, TOAST, TOUCH, VISITOR, YARD } from '../../core/strings.ts';
import { formatTimer, periodOf } from '../../core/time.ts';
import { onAtlasReady, paintGuestSign, humanEmblemFamily } from '../../render/guestSign.ts';
import { h } from '../dom.ts';
import { button as kitButton, icon, meter, panel } from '../kit.ts';
import { displayName } from '../look.ts';
import type { PageView } from './page.ts';

export interface YardCallbacks {
  onStatus(): void;
  onDaily(): void;
  onTouch(kind: TouchKind): void;
  onAdventure(): void;
  /** 进入独立布置页 */
  onDecorate(): void;
  /** 摸一下在场访客 */
  onVisitor(): void;
  /** 和院内兽客打招呼（首次互动结算） */
  onBeast(): void;
  /** 和在场客人合影（不结束停留、不改布置） */
  onPhoto(): void;
  /** 收下门口包裹 */
  onGift(): void;
  onToast(text: string): void;
  /** 契兽真实渲染包围盒（CSS 像素，相对画布），用于热区对齐 */
  getCreatureBounds(): { x: number; y: number; width: number; height: number };
}

type ZoneKind = 'head' | 'body' | 'tail' | 'mouth' | 'back';
type ChipKind = 'head' | 'tease' | 'brush' | 'feed';

export class YardPage implements PageView {
  readonly el: HTMLDivElement;
  private store: Store;
  private cb: YardCallbacks;
  private level: HTMLSpanElement;
  private name: HTMLSpanElement;
  private expMeter: HTMLDivElement;
  private expFill: HTMLDivElement;
  private expText: HTMLSpanElement;
  private hint: HTMLSpanElement;
  private hintIndex = 0;
  private hintTimer = 0;
  private needs: Record<'mood' | 'fullness' | 'neat', HTMLElement> = {
    mood: h('b', 'need-value', '0'),
    fullness: h('b', 'need-value', '0'),
    neat: h('b', 'need-value', '0'),
  };
  private reasons: Record<'mood' | 'fullness' | 'neat', HTMLElement> = {
    mood: h('span', 'need-reason', YARD.needLow.mood),
    fullness: h('span', 'need-reason', YARD.needLow.fullness),
    neat: h('span', 'need-reason', YARD.needLow.neat),
  };
  private pills: Record<'mood' | 'fullness' | 'neat', HTMLButtonElement> = {
    mood: h('button', 'kit-chip need-pill'),
    fullness: h('button', 'kit-chip need-pill'),
    neat: h('button', 'kit-chip need-pill'),
  };
  private chips: Record<ChipKind, HTMLButtonElement> = {
    head: h('button', 'kit-chip touch-chip'),
    tease: h('button', 'kit-chip touch-chip'),
    brush: h('button', 'kit-chip touch-chip'),
    feed: h('button', 'kit-chip touch-chip'),
  };
  private chipCounts: Record<ChipKind, HTMLElement> = {
    head: h('span', 'chip-count'),
    tease: h('span', 'chip-count'),
    brush: h('span', 'chip-count'),
    feed: h('span', 'chip-count'),
  };
  private travelBtn: HTMLButtonElement;
  private eventBar: HTMLButtonElement;
  private eventLabel: HTMLSpanElement;
  private photoBtn: HTMLButtonElement;
  private tapHint: HTMLSpanElement;
  private visitorNode: HTMLDivElement;
  private visitorCanvas: HTMLCanvasElement;
  private visitorName: HTMLSpanElement;
  private visitorPainted = '';
  private beastNode: HTMLDivElement;
  private beastCanvas: HTMLCanvasElement;
  private beastFamily: HTMLSpanElement;
  private beastName: HTMLSpanElement;
  private beastFeature: HTMLSpanElement;
  private beastReason: HTMLSpanElement;
  private beastPainted = '';
  private clockBanner: HTMLButtonElement;
  private hitLayer: HTMLDivElement;
  private pointerId: number | null = null;
  private startZone: ZoneKind | null = null;
  private hintGone = false;

  constructor(store: Store, cb: YardCallbacks) {
    this.store = store;
    this.cb = cb;
    this.el = h('div', 'page-yard');

    // 身份条：等级章 + 名字 + 经验（kit-avatar / kit-badge / kit-meter）
    const top = h('div', 'yard-top');
    const crest = h('div', 'kit-avatar yard-crest');
    crest.appendChild(h('span', 'kit-badge crest-lv', YARD.levelLabel));
    this.level = h('span', 'crest-num', '1');
    crest.appendChild(this.level);
    top.appendChild(crest);

    const id = h('div', 'yard-id');
    this.name = h('span', 'yard-name');
    id.appendChild(this.name);
    this.expMeter = meter({ label: '成长', value: 0, max: 1 });
    this.expMeter.classList.add('yard-exp');
    this.expFill = this.expMeter.querySelector('.kit-meter__fill') as HTMLDivElement;
    this.expText = this.expMeter.querySelector('.kit-meter__value') as HTMLSpanElement;
    id.appendChild(this.expMeter);
    this.hint = h('span', 'yard-hint', YARD.idleHint);
    id.appendChild(this.hint);
    top.appendChild(id);

    // 独立布置页入口：44×44 命中区，不压五个贴宠热区
    const decorate = kitButton({
      label: DECOR.entry,
      variant: 'ghost',
      icon: 'yard',
      ariaLabel: DECOR.title,
      onClick: () => this.cb.onDecorate(),
    });
    decorate.classList.add('yard-decor');
    top.appendChild(decorate);
    this.el.appendChild(top);

    // 状态条：三项需求统一单位，低值显示原因
    const needs = h('div', 'need-row');
    const needDefs: Array<['mood' | 'fullness' | 'neat', string]> = [
      ['fullness', YARD.needs.fullness],
      ['mood', YARD.needs.mood],
      ['neat', YARD.needs.neat],
    ];
    for (const [key, label] of needDefs) {
      const pill = this.pills[key];
      pill.type = 'button';
      pill.dataset.need = key;
      pill.appendChild(h('span', 'need-icon'));
      pill.appendChild(h('span', 'need-label', label));
      pill.appendChild(this.needs[key]);
      pill.appendChild(this.reasons[key]);
      this.reasons[key].classList.add('is-hidden');
      pill.addEventListener('click', () => this.cb.onStatus());
      needs.appendChild(pill);
    }
    this.el.appendChild(needs);

    // 角色舞台：透明占位，画布在下层
    const spacer = h('div', 'yard-tap');
    this.tapHint = h('span', 'kit-bubble yard-tap-hint', TOUCH.dragHint);
    spacer.appendChild(this.tapHint);

    // 门口 gate：人客门牌（底牌 + 族徽），贴舞台左下，不压契兽与点触热区
    this.visitorCanvas = document.createElement('canvas');
    this.visitorCanvas.className = 'yard-visitor-art';
    this.visitorCanvas.width = 256;
    this.visitorCanvas.height = 256;
    this.visitorName = h('span', 'yard-visitor-name', '');
    this.visitorNode = panel({
      variant: 'flat',
      tappable: true,
      children: [this.visitorCanvas, this.visitorName, h('span', 'yard-visitor-tip', VISITOR.tip)],
      onClick: () => this.cb.onVisitor(),
    });
    this.visitorNode.classList.add('yard-visitor', 'yard-slot-gate');
    this.visitorNode.setAttribute('aria-label', VISITOR.nameplate);
    spacer.appendChild(this.visitorNode);

    // 院内 yardBeast：兽客门牌 + 来院卡三段，贴舞台右下；两槽分开挂，同日同屏不遮挡
    this.beastCanvas = document.createElement('canvas');
    this.beastCanvas.className = 'yard-beast-art';
    this.beastCanvas.width = 256;
    this.beastCanvas.height = 256;
    const card = h('span', 'yard-beast-card');
    this.beastFamily = h('span', 'yard-beast-family', '');
    this.beastName = h('span', 'yard-beast-name', '');
    this.beastFeature = h('span', 'yard-beast-feature', '');
    card.appendChild(this.beastFamily);
    card.appendChild(this.beastName);
    card.appendChild(this.beastFeature);
    this.beastReason = h('span', 'yard-beast-reason', '');
    this.beastNode = panel({
      variant: 'flat',
      tappable: true,
      children: [this.beastCanvas, card, this.beastReason, h('span', 'yard-beast-tip', BEAST.tip)],
      onClick: () => this.cb.onBeast(),
    });
    this.beastNode.classList.add('yard-beast', 'yard-slot-beast');
    this.beastNode.setAttribute('aria-label', BEAST.nameplate);
    spacer.appendChild(this.beastNode);
    this.el.appendChild(spacer);

    // 图集异步就绪后补画两张牌；只重画一次
    onAtlasReady(() => {
      this.visitorPainted = '';
      this.beastPainted = '';
      this.syncVisitor();
      this.syncBeast();
    });

    // 事件条：同一时间只显示最高优先级一条
    this.eventBar = kitButton({ label: '', variant: 'ghost', size: 'sm' });
    this.eventBar.classList.add('yard-event');
    this.eventLabel = this.eventBar.querySelector('.kit-btn__label') as HTMLSpanElement;
    this.eventBar.classList.add('is-hidden');
    this.eventBar.addEventListener('click', () => {
      const kind = this.eventBar.dataset.kind;
      if (kind === 'goal') this.cb.onDaily();
      else if (kind === 'visitor') this.cb.onVisitor();
      else if (kind === 'beast') this.cb.onBeast();
      else if (kind === 'gift') this.cb.onGift();
      else this.cb.onAdventure();
    });
    this.el.appendChild(this.eventBar);

    // 合影：有客在院时才出现；与「打招呼」分开，不结束停留
    this.photoBtn = kitButton({ label: ALBUM.photo, variant: 'ghost', size: 'sm' });
    this.photoBtn.classList.add('yard-photo');
    this.photoBtn.setAttribute('aria-label', ALBUM.photo);
    this.photoBtn.classList.add('is-hidden');
    this.photoBtn.addEventListener('click', () => this.cb.onPhoto());
    this.el.appendChild(this.photoBtn);

    // 行动区：4 个点触 chip + 远行入口
    const action = h('div', 'yard-actions');
    const chipDefs: Array<[ChipKind, TouchKind]> = [
      ['head', 'head'],
      ['tease', 'tease'],
      ['brush', 'brush'],
      ['feed', 'feed'],
    ];
    for (const [key, kind] of chipDefs) {
      const chip = this.chips[key];
      chip.type = 'button';
      chip.dataset.touch = kind;
      chip.appendChild(h('span', 'chip-icon'));
      chip.appendChild(h('span', 'chip-label', TOUCH[key]));
      chip.appendChild(this.chipCounts[key]);
      chip.addEventListener('click', () => this.cb.onTouch(kind));
      action.appendChild(chip);
    }

    this.travelBtn = h('button', 'kit-chip yard-travel');
    this.travelBtn.type = 'button';
    this.travelBtn.addEventListener('click', () => this.cb.onAdventure());
    this.setTravel('');
    action.appendChild(this.travelBtn);
    this.el.appendChild(action);

    // 直接点触层：头部/身体/尾巴/嘴部/背部，多指只认第一根
    const layer = h('div', 'yard-touch');
    this.hitLayer = layer;
    layer.setAttribute('aria-label', TOUCH.title);
    for (const zone of ['head', 'body', 'tail', 'mouth', 'back'] as ZoneKind[]) {
      const node = h('span', `touch-zone zone-${zone}`);
      node.dataset.zone = zone;
      layer.appendChild(node);
    }
    layer.addEventListener('pointerdown', (event) => {
      if (this.pointerId !== null) return;
      const target = (event.target as HTMLElement).closest<HTMLElement>('.touch-zone');
      if (!target) return;
      this.pointerId = event.pointerId;
      this.startZone = (target.dataset.zone as ZoneKind) ?? null;
      layer.setPointerCapture(event.pointerId);
    });
    layer.addEventListener('pointerup', (event) => {
      if (event.pointerId !== this.pointerId) return;
      const zone = this.startZone;
      this.pointerId = null;
      this.startZone = null;
      if (!zone) return;
      // W1-05 背部/身体点击即完成梳毛，与提示文案一致；热区已补到 44×44
      if (zone === 'back' || zone === 'body') this.cb.onTouch('brush');
      else if (zone === 'tail') this.cb.onTouch('tease');
      else if (zone === 'mouth') this.cb.onTouch('feed');
      else this.cb.onTouch('head');
    });
    layer.addEventListener('pointercancel', () => {
      this.pointerId = null;
      this.startZone = null;
    });
    this.el.appendChild(layer);

    this.clockBanner = h('button', 'kit-toast clock-banner');
    this.clockBanner.type = 'button';
    this.clockBanner.appendChild(h('span', 'clock-banner-text', TOAST.clockLocked));
    this.clockBanner.appendChild(h('span', 'clock-banner-action', TOAST.clockRecover));
    this.clockBanner.addEventListener('click', () => {
      if (!this.store.recoverClock()) return;
      this.cb.onToast(TOAST.clockRecovered);
      this.update();
    });
    this.el.appendChild(this.clockBanner);

    this.scheduleHint();
    // W1-05 提示只出现一次，3 秒后自动消失，不再常驻压住舞台
    window.setTimeout(() => {
      this.hintGone = true;
      this.tapHint.classList.add('is-hidden');
    }, 3000);
    this.update();
  }

  /** 提示语按时段轮换，8 秒一次，不显示概率与数值 */
  private scheduleHint(): void {
    window.clearInterval(this.hintTimer);
    this.hintTimer = window.setInterval(() => {
      this.hintIndex += 1;
      this.syncHint();
    }, 8000);
  }

  private syncHint(): void {
    const away = !!this.store.data.adventure.active && !this.store.data.adventure.active.completed;
    if (away) {
      this.hint.textContent = ADVENTURE.awayYard;
      return;
    }
    const period = periodOf(Date.now());
    const pool = YARD.hintPool[period];
    this.hint.textContent = pool[this.hintIndex % pool.length];
  }

  /** 把点触层贴到契兽真实渲染位置，避免写死百分比导致热区上移 */
  private syncHitArea(): void {
    const bounds = this.cb.getCreatureBounds();
    const rect = this.el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    // 远行中 pivots 返回零尺寸：连点触层一起收起，避免左上角留下空热区
    const off = bounds.width <= 0 || bounds.height <= 0;
    this.hitLayer.style.display = off ? 'none' : '';
    if (off) return;
    const pad = 10;
    this.hitLayer.style.left = `${bounds.x - rect.left - pad}px`;
    this.hitLayer.style.top = `${bounds.y - rect.top - pad}px`;
    this.hitLayer.style.width = `${bounds.width + pad * 2}px`;
    this.hitLayer.style.height = `${bounds.height + pad * 2}px`;
  }

  update(): void {
    const data = this.store.data;
    this.syncHitArea();
    this.syncHint();
    const need = expNeeded(data.level);
    this.level.textContent = String(data.level);
    this.name.textContent = displayName(data.name, data.level);

    if (need === null) {
      this.expFill.style.width = '100%';
      this.expText.textContent = '成长已满';
      this.expMeter.setAttribute('aria-valuenow', '1');
      this.expMeter.setAttribute('aria-valuemax', '1');
    } else {
      const pct = Math.max(0, Math.min(1, data.exp / need));
      this.expFill.style.width = `${(pct * 100).toFixed(1)}%`;
      this.expText.textContent = `${data.exp} / ${need}`;
      this.expMeter.setAttribute('aria-valuenow', String(Math.min(data.exp, need)));
      this.expMeter.setAttribute('aria-valuemax', String(need));
    }

    const needs = data.creature.needs;
    this.needs.fullness.textContent = `${Math.round(needs.fullness)}/${FULLNESS_MAX}`;
    this.needs.mood.textContent = `${Math.round(needs.mood)}%`;
    this.needs.neat.textContent = `${Math.round(needs.neat)}%`;
    (['mood', 'fullness', 'neat'] as const).forEach((key) => {
      const low = needs[key] < NEEDS_FLOOR[key];
      this.pills[key].classList.toggle('is-low', low);
      this.reasons[key].classList.toggle('is-hidden', !low);
    });

    const counts = data.touch.counts;
    this.chipCounts.head.textContent = `${counts.head}/${TOUCH_DAILY_LIMIT.head}`;
    this.chipCounts.tease.textContent = `${counts.tease}/${TOUCH_DAILY_LIMIT.tease}`;
    this.chipCounts.brush.textContent = `${counts.brush}/${TOUCH_DAILY_LIMIT.brush}`;
    this.chipCounts.feed.textContent = `${data.feedCount}/3`;

    const away = !!data.adventure.active && !data.adventure.active.completed;
    for (const key of ['head', 'tease', 'brush', 'feed'] as ChipKind[]) {
      this.chips[key].classList.toggle('is-off', away);
      this.chips[key].setAttribute('aria-disabled', String(away));
    }

    this.travelBtn.classList.remove('is-ready');
    if (data.adventure.pendingResult) {
      this.setTravel(ADVENTURE.pending, true);
      this.travelBtn.classList.add('is-ready');
    } else if (away) {
      this.setTravel(`${ADVENTURE.away} ${formatTimer(this.store.adventureRemainingMs())}`);
    } else if (data.adventure.dailyCount >= 2) {
      this.setTravel(ADVENTURE.maxDaily);
    } else {
      this.setTravel(`${data.adventure.dailyCount}/2`);
    }

    this.syncVisitor();
    this.syncBeast();
    this.syncEvent();
    // 两张牌同时在场时收起拖拽提示，避免文案互相压住
    this.tapHint.classList.toggle(
      'is-hidden',
      this.hintGone || !!this.store.currentVisitor() || !!this.store.currentBeast()
    );
    this.clockBanner.classList.toggle('is-visible', this.store.locked);
    this.photoBtn.classList.toggle(
      'is-hidden',
      !this.store.currentVisitor() && !this.store.currentBeast()
    );
  }

  /** 门口人客：门牌按族徽装饰，只画一次；离场隐藏 */
  private syncVisitor(): void {
    const def = this.store.currentVisitor();
    this.visitorNode.classList.toggle('is-visible', !!def);
    if (!def) return;
    this.visitorName.textContent = def.name;
    if (this.visitorPainted === def.id) return;
    this.visitorPainted = def.id;
    paintGuestSign(this.visitorCanvas, 'human', humanEmblemFamily(def.id));
  }

  /** 院内兽客：门牌 + 来院卡三段 + 归因句；牌与徽都从图集裁切 */
  private syncBeast(): void {
    const card = this.store.currentBeastCard();
    this.beastNode.classList.toggle('is-visible', !!card);
    if (!card) return;
    this.beastFamily.textContent = card.familyLabel;
    this.beastName.textContent = card.name;
    this.beastFeature.textContent = card.feature;
    this.beastReason.textContent = card.reasonLine;
    const key = `${card.id}|${card.family}`;
    if (this.beastPainted === key) return;
    this.beastPainted = key;
    paintGuestSign(this.beastCanvas, 'beast', card.family);
  }

  private setTravel(text: string, ready = false): void {
    this.travelBtn.replaceChildren();
    this.travelBtn.appendChild(icon('shop', 16));
    this.travelBtn.appendChild(h('span', 'chip-label', YARD.travel));
    const count = h('span', `chip-count${ready ? ' is-ready' : ''}`, text);
    this.travelBtn.appendChild(count);
  }

  /** 事件条优先级：可领取目标 > 在场人客 > 院内兽客 > 门口包裹 > 远行归来 */
  private syncEvent(): void {
    const data = this.store.data;
    const visitor = this.store.currentVisitor();
    const beast = this.store.currentBeastCard();
    let kind = '';
    let text = '';
    if (isGoalReady(data) && !this.store.locked) {
      kind = 'goal';
      text = YARD.eventGoal;
    } else if (visitor) {
      kind = 'visitor';
      text = `${visitor.name}${VISITOR.event}`;
    } else if (beast) {
      kind = 'beast';
      text = `${beast.name}${BEAST.event}`;
    } else if (data.visitors.doorQueue.length > 0) {
      kind = 'gift';
      text = VISITOR.eventGift;
    } else if (data.adventure.pendingResult) {
      kind = 'package';
      text = YARD.eventAdventure;
    }
    this.eventBar.dataset.kind = kind;
    this.eventLabel.textContent = text;
    this.eventBar.classList.toggle('is-hidden', kind === '');
  }
}
