/** 极小的 DOM 工具。没有框架，也不打算有。 */

export type Child = Node | string | null | undefined | false;

export interface ElProps {
  class?: string;
  text?: string;
  title?: string;
  type?: string;
  disabled?: boolean;
  attrs?: Record<string, string | number | boolean | null | undefined>;
  dataset?: Record<string, string>;
  on?: Record<string, (ev: Event) => void>;
}

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: ElProps = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (props.class) node.className = props.class;
  if (props.text !== undefined) node.textContent = props.text;
  if (props.title !== undefined) node.title = props.title;
  if (props.type !== undefined) node.setAttribute('type', props.type);
  if (props.disabled) {
    node.setAttribute('disabled', '');
    node.setAttribute('aria-disabled', 'true');
  }
  if (props.attrs) {
    for (const [k, v] of Object.entries(props.attrs)) {
      if (v === null || v === undefined || v === false) continue;
      node.setAttribute(k, v === true ? '' : String(v));
    }
  }
  if (props.dataset) {
    for (const [k, v] of Object.entries(props.dataset)) node.dataset[k] = v;
  }
  if (props.on) {
    for (const [type, fn] of Object.entries(props.on)) {
      node.addEventListener(type, fn as EventListener);
    }
  }
  append(node, children);
  return node as HTMLElementTagNameMap[K];
}

export function append(parent: Node, children: Child[]): void {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    parent.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
}

export function clear(node: Element): void {
  while (node.firstChild) node.removeChild(node.firstChild);
}

const ICONS = {
  search:
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.4 15.4 5.1 5.1"/></svg>',
  board:
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3.5" y="4" width="17" height="16" rx="1"/><path d="M3.5 9.2h17M3.5 14.4h17M9.8 4v16"/></svg>',
  archive:
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 7.5h16V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/><path d="M3 4h18v3.5H3z"/><path d="M9.5 11.5h5"/></svg>',
  quill:
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20 4c-6.1 1-11 5-13.1 11.2L5 20l4.8-1.9C16 16 20 11 20 4z"/><path d="M5 20 12 12"/></svg>',
  sound:
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 9.5h3L11 6v12l-4-3.5H4z"/><path d="M15 9a4.2 4.2 0 0 1 0 6"/><path d="M17.6 6.4a7.6 7.6 0 0 1 0 11.2"/></svg>',
  mute:
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 9.5h3L11 6v12l-4-3.5H4z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/></svg>',
  close:
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m6 6 12 12M18 6 6 18"/></svg>',
  help:
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.2a2.5 2.5 0 1 1 3.5 2.3c-.8.4-1.1 1-1.1 1.9"/><circle cx="12" cy="16.8" r=".9" fill="currentColor" stroke="none"/></svg>',
  chevron:
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m9 5.5 6.5 6.5L9 18.5"/></svg>',
  clock:
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  pin:
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 21s6-5.4 6-10a6 6 0 1 0-12 0c0 4.6 6 10 6 10z"/><circle cx="12" cy="11" r="2.2"/></svg>',
  seal:
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M8 13h5"/><path d="m14.5 16 1.3 1.8L19 14"/></svg>',
} as const;

export type IconName = keyof typeof ICONS;

export function icon(name: IconName, cls = 'icon'): SVGSVGElement {
  const tpl = document.createElement('template');
  tpl.innerHTML = ICONS[name].trim();
  const svg = tpl.content.firstElementChild as SVGSVGElement;
  svg.setAttribute('class', cls);
  return svg;
}

export function button(
  label: string,
  opts: {
    kind?: 'plain' | 'ghost' | 'seal' | 'ink';
    size?: 'sm' | 'md' | 'lg';
    key?: string;
    icon?: IconName;
    disabled?: boolean;
    title?: string;
    ariaLabel?: string;
    on?: (ev: Event) => void;
  } = {},
): HTMLButtonElement {
  const cls = ['btn'];
  if (opts.kind) cls.push(`btn-${opts.kind}`);
  if (opts.size) cls.push(`btn-${opts.size}`);
  const b = h('button', {
    class: cls.join(' '),
    type: 'button',
    title: opts.title,
    disabled: opts.disabled,
    attrs: opts.ariaLabel ? { 'aria-label': opts.ariaLabel } : undefined,
    dataset: opts.key ? { key: opts.key } : undefined,
    on: opts.on ? { click: opts.on } : undefined,
  });
  if (opts.icon) b.appendChild(icon(opts.icon));
  if (label) b.appendChild(h('span', { text: label }));
  return b;
}
