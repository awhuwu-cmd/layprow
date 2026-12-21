// Shim mínimo de DOM para rodar apps do VANTA no Node (sem navegador).
// Suporta só o que o projeto usa: criar elementos, innerHTML com tags/atributos,
// querySelector(All) simples, classList, dataset, style, eventos e textContent.
'use strict';

const VOID_TAGS = new Set(['input', 'br', 'img', 'hr', 'meta', 'link', 'source', 'area', 'base', 'col', 'embed', 'param', 'track', 'wbr']);

function camel(s) {
  return s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
}

class ClassList {
  constructor(el) { this.el = el; this.set = new Set(); }
  add(...cs) { for (const c of cs) { for (const p of String(c).split(/\s+/)) if (p) this.set.add(p); } }
  remove(...cs) { for (const c of cs) this.set.delete(c); }
  contains(c) { return this.set.has(c); }
  toggle(c, force) {
    if (force === undefined) { if (this.set.has(c)) { this.set.delete(c); return false; } this.set.add(c); return true; }
    if (force) { this.set.add(c); return true; }
    this.set.delete(c); return false;
  }
  get value() { return Array.from(this.set).join(' '); }
  set value(v) { this.set = new Set(String(v || '').split(/\s+/).filter(Boolean)); }
}

function makeCtx2D(canvas) {
  const grad = { addColorStop() {} };
  const base = {
    canvas,
    measureText: (t) => ({ width: String(t).length * 8 }),
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    createPattern: () => null,
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h }),
    isPointInPath: () => false
  };
  return new Proxy(base, {
    get(t, p) {
      if (p in t) return t[p];
      return () => undefined;
    },
    set(t, p, v) { t[p] = v; return true; }
  });
}

class TextNode {
  constructor(text) { this.nodeType = 3; this.nodeValue = String(text); this.parentNode = null; }
  get textContent() { return this.nodeValue; }
  set textContent(v) { this.nodeValue = String(v); }
}

function parseAttrs(str, el) {
  const re = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  let m;
  while ((m = re.exec(str))) {
    const name = m[1];
    const val = m[2] != null ? m[2] : (m[3] != null ? m[3] : (m[4] != null ? m[4] : ''));
    if (name === 'class') { el.className = val; continue; }
    if (name === 'id') { el.id = val; continue; }
    if (name === 'disabled') { el.disabled = true; continue; }
    if (name === 'value') { el.value = val; continue; }
    if (name === 'type') { el.type = val; continue; }
    if (name === 'style') { el._styleAttr = val; continue; }
    el.setAttribute(name, val);
  }
}

function decodeEntities(s) {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
}

class Element {
  constructor(tag) {
    this.nodeType = 1;
    this.tagName = String(tag).toUpperCase();
    this.tag = String(tag).toLowerCase();
    this.childNodes = [];
    this.parentNode = null;
    this.attributes = {};
    const el = this;
    this.dataset = new Proxy({}, {
      get(_, p) {
        if (typeof p !== 'string') return undefined;
        return el.attributes['data-' + p.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())];
      },
      set(_, p, v) {
        el.attributes['data-' + String(p).replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())] = String(v);
        return true;
      },
      deleteProperty(_, p) {
        delete el.attributes['data-' + String(p).replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())];
        return true;
      },
      has(_, p) {
        return ('data-' + String(p).replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())) in el.attributes;
      },
      ownKeys() {
        return Object.keys(el.attributes).filter(k => k.startsWith('data-'))
          .map(k => k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase()));
      },
      getOwnPropertyDescriptor(_, p) {
        const k = 'data-' + String(p).replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
        if (!(k in el.attributes)) return undefined;
        return { enumerable: true, configurable: true, value: el.attributes[k], writable: true };
      }
    });
    this._ctx2d = null;
    this.style = { setProperty(k, v) { this[k] = v; } };
    this.classList = new ClassList(this);
    this._listeners = {};
    this._text = '';
    this.value = '';
    this.disabled = false;
    this.scrollTop = 0;
    this.type = '';
    this.title = '';
  }
  get children() { return this.childNodes.filter(n => n.nodeType === 1); }
  get firstChild() { return this.childNodes[0] || null; }
  get lastChild() { return this.childNodes[this.childNodes.length - 1] || null; }
  get offsetWidth() { return 60; }
  get offsetHeight() { return 60; }
  get clientWidth() { return (global.window && global.window.innerWidth) || 800; }
  get clientHeight() { return ((global.window && global.window.innerHeight) || 600) - 70; }
  get className() { return this.classList.value; }
  set className(v) { this.classList.value = v; }
  get id() { return this.attributes.id || ''; }
  set id(v) { this.attributes.id = String(v); }
  get textContent() {
    if (!this.childNodes.length) return this._text || '';
    return this.childNodes.map(n => n.textContent).join('');
  }
  set textContent(v) {
    for (const c of this.childNodes) c.parentNode = null;
    this.childNodes = [];
    this._text = String(v == null ? '' : v);
  }
  get innerHTML() { return this._html || ''; }
  set innerHTML(html) {
    this._html = String(html == null ? '' : html);
    for (const c of this.childNodes) c.parentNode = null;
    this.childNodes = [];
    this._text = '';
    const stack = [this];
    const re = /<!--[\s\S]*?-->|<\/([a-zA-Z0-9-]+)\s*>|<([a-zA-Z0-9-]+)((?:\s+[^<>]*?)?)\s*(\/?)>|([^<]+)/g;
    let m;
    while ((m = re.exec(this._html))) {
      const top = stack[stack.length - 1];
      if (m[1]) {
        const name = m[1].toLowerCase();
        for (let i = stack.length - 1; i > 0; i--) {
          if (stack[i].tag === name) { stack.length = i; break; }
        }
      } else if (m[2]) {
        const tag = m[2].toLowerCase();
        const el = new Element(tag);
        parseAttrs(m[3] || '', el);
        top.appendChild(el);
        if (!VOID_TAGS.has(tag) && !m[4]) stack.push(el);
      } else if (m[5] != null) {
        const txt = decodeEntities(m[5]);
        if (txt) top.appendChild(new TextNode(txt));
      }
    }
    this._html = '';
  }
  setAttribute(k, v) {
    this.attributes[k] = String(v);
  }
  getContext(type) {
    if (String(type).toLowerCase() !== '2d') return null;
    if (!this._ctx2d) this._ctx2d = makeCtx2D(this);
    return this._ctx2d;
  }
  getAttribute(k) { return k in this.attributes ? this.attributes[k] : null; }
  hasAttribute(k) { return k in this.attributes; }
  appendChild(node) {
    if (node.parentNode && node.parentNode.removeChild) node.parentNode.removeChild(node);
    node.parentNode = this;
    this.childNodes.push(node);
    return node;
  }
  removeChild(node) {
    const i = this.childNodes.indexOf(node);
    if (i >= 0) { this.childNodes.splice(i, 1); node.parentNode = null; }
    return node;
  }
  insertBefore(node, ref) {
    if (!ref) return this.appendChild(node);
    const i = this.childNodes.indexOf(ref);
    if (i < 0) return this.appendChild(node);
    node.parentNode = this;
    this.childNodes.splice(i, 0, node);
    return node;
  }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  addEventListener(type, fn) { (this._listeners[type] = this._listeners[type] || []).push(fn); }
  removeEventListener(type, fn) {
    const a = this._listeners[type];
    if (!a) return;
    const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1);
  }
  dispatchEvent(ev) {
    ev.target = ev.target || this;
    ev.preventDefault = ev.preventDefault || (() => {});
    ev.stopPropagation = ev.stopPropagation || (() => { ev._stopped = true; });
    let cur = this;
    while (cur && cur.nodeType === 1) {
      ev.currentTarget = cur;
      const a = cur._listeners[ev.type];
      if (a) for (const fn of a.slice()) fn.call(cur, ev);
      if (typeof cur['on' + ev.type] === 'function') cur['on' + ev.type](ev);
      if (ev._stopped || ev.bubbles === false) break;
      cur = cur.parentNode;
    }
    return true;
  }
  click() { if (this.disabled) return; this.dispatchEvent({ type: 'click', bubbles: true }); }
  setPointerCapture() {}
  getBoundingClientRect() {
    const w = this.offsetWidth || 0, h = this.offsetHeight || 0;
    return { left: 0, top: 0, width: w, height: h, right: w, bottom: h };
  }
  focus() { global.document.activeElement = this; }
  blur() { if (global.document.activeElement === this) global.document.activeElement = null; }
  closest(sel) {
    let cur = this;
    while (cur && cur.nodeType === 1) {
      if (cur.matches(sel)) return cur;
      cur = cur.parentNode;
    }
    return null;
  }
  matches(sel) {
    return splitSel(sel).some(part => matchComplex(this, part));
  }
  querySelector(sel) {
    let found = null;
    walk(this, n => { if (!found && n !== this && n.nodeType === 1 && n.matches(sel)) found = n; });
    return found;
  }
  querySelectorAll(sel) {
    const out = [];
    walk(this, n => { if (n !== this && n.nodeType === 1 && n.matches(sel)) out.push(n); });
    return out;
  }
}

function walk(node, fn) {
  for (const c of node.childNodes) {
    if (c.nodeType === 1) { fn(c); walk(c, fn); }
  }
}

function splitSel(sel) {
  // divide por vírgulas fora de colchetes
  const out = []; let cur = '', depth = 0;
  for (const ch of String(sel)) {
    if (ch === '[') depth++;
    else if (ch === ']') depth--;
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out.filter(Boolean);
}

function matchSimple(el, tok) {
  let rest = tok;
  // tag
  const tagM = rest.match(/^[a-zA-Z][a-zA-Z0-9-]*/);
  if (tagM) {
    if (el.tag !== tagM[0].toLowerCase()) return false;
    rest = rest.slice(tagM[0].length);
  }
  while (rest.length) {
    if (rest[0] === '#') {
      const m = rest.match(/^#([a-zA-Z0-9_-]+)/); if (!m) return false;
      if (el.id !== m[1]) return false; rest = rest.slice(m[0].length);
    } else if (rest[0] === '.') {
      const m = rest.match(/^\.([a-zA-Z0-9_-]+)/); if (!m) return false;
      if (!el.classList.contains(m[1])) return false; rest = rest.slice(m[0].length);
    } else if (rest[0] === '[') {
      const end = rest.indexOf(']'); if (end < 0) return false;
      const body = rest.slice(1, end);
      const eq = body.indexOf('=');
      if (eq < 0) {
        if (!(body in el.attributes)) return false;
      } else {
        const k = body.slice(0, eq).trim();
        const v = body.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
        if (String(el.attributes[k]) !== v) return false;
      }
      rest = rest.slice(end + 1);
    } else if (rest.startsWith(':not(')) {
      const end = rest.indexOf(')'); if (end < 0) return false;
      const inner = rest.slice(5, end);
      if (matchComplex(el, inner)) return false;
      rest = rest.slice(end + 1);
    } else return false;
  }
  return true;
}

function matchComplex(el, part) {
  const tokens = part.trim().replace(/\s*>\s*/g, ' ').split(/\s+/).filter(Boolean);
  if (!tokens.length) return false;
  if (!matchSimple(el, tokens[tokens.length - 1])) return false;
  let cur = el.parentNode, i = tokens.length - 2;
  while (i >= 0 && cur && cur.nodeType === 1) {
    if (matchSimple(cur, tokens[i])) i--;
    cur = cur.parentNode;
  }
  return i < 0;
}

function installDOM() {
  const body = new Element('body');
  const doc = {
    body,
    documentElement: new Element('html'),
    activeElement: null,
    hidden: false,
    _listeners: {},
    createElement: (tag) => new Element(tag),
    createTextNode: (t) => new TextNode(t),
    addEventListener(type, fn) { (this._listeners[type] = this._listeners[type] || []).push(fn); },
    removeEventListener(type, fn) {
      const a = this._listeners[type]; if (!a) return;
      const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1);
    },
    querySelector(sel) { return body.querySelector(sel); },
    querySelectorAll(sel) { return body.querySelectorAll(sel); },
    dispatchEvent(ev) {
      const a = this._listeners[ev.type]; if (a) for (const fn of a.slice()) fn(ev);
      return true;
    }
  };
  global.document = doc;
  return doc;
}

module.exports = { installDOM, Element, TextNode };
