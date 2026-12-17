export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls = '',
  text?: string
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}

export function button(cls: string, label: string): HTMLButtonElement {
  const b = h('button', cls, label);
  b.type = 'button';
  return b;
}

export function bar(cls: string): { root: HTMLDivElement; fill: HTMLDivElement } {
  const root = h('div', cls);
  const fill = h('div', 'bar-fill');
  root.appendChild(fill);
  return { root, fill };
}

export function clearChildren(el: Element): void {
  while (el.firstChild) el.removeChild(el.firstChild);
}
