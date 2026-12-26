// Deliberately separate experiment: the existing island CLI rejects repeat.
// Whitespace/comments and quote choices are accepted, otherwise this tiny
// grammar recognizes only the supported immutable people-list operations.
import ts from 'typescript';
import { JSDOM } from 'jsdom';

function parse(source) {
  const file = ts.createSourceFile('app.js', source, ts.ScriptTarget.ESNext, true, ts.ScriptKind.JS);
  if (file.parseDiagnostics.length) throw Error('Invalid JavaScript source');
  const scan = ts.createScanner(ts.ScriptTarget.ESNext, true, ts.LanguageVariant.Standard, source);
  const tokens = [];
  for (let kind = scan.scan(); kind !== ts.SyntaxKind.EndOfFileToken; kind = scan.scan()) {
    tokens.push({ kind, raw: scan.getTokenText(), string: kind === ts.SyntaxKind.StringLiteral, value: scan.getTokenValue(), pos: scan.getTokenPos() });
  }
  let i = 0;
  const fail = message => {
    const pos = file.getLineAndCharacterOfPosition(tokens[i]?.pos ?? source.length);
    throw Error(`app.js:${pos.line + 1}:${pos.character + 1}: ${message}`);
  };
  const peek = value => tokens[i]?.raw === value;
  const take = value => { if (!peek(value)) fail('Expected ' + value + ' in fixed repeat grammar'); i++; };
  const seq = text => text.split(' ').forEach(take);
  const str = () => { if (!tokens[i]?.string) fail('Expected a plain string literal'); return tokens[i++].value; };
  const exactStr = value => { if (str() !== value) fail('Expected string ' + value); };
  const name = () => {
    const token = tokens[i++];
    if (!token || token.kind !== ts.SyntaxKind.Identifier || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(token.raw) || ['eval','arguments','await','yield','let'].includes(token.raw)) fail('Expected a fixed identifier');
    return token.raw;
  };
  const literal = () => {
    seq('{ id :'); const id = str(); seq(', name :'); const name = str();
    if (peek(',')) take(',');
    take('}'); return { id, name };
  };
  const list = () => {
    const rows = [];
    while (!peek(']')) {
      if (rows.length >= 100) fail('At most 100 literal rows per expression');
      rows.push(literal());
      if (!peek(',')) break;
      take(',');
    }
    take(']'); return rows;
  };
  const q = JSON.stringify;
  function expression() {
    if (peek('[')) {
      take('[');
      if (!peek('...')) return q(list());
      seq('... ui . rows');
      if (peek(',')) {
        take(','); const row = literal(); take(']'); return '[...items,' + q(row) + ']';
      }
      seq('] . reverse ( )'); return '[...items].reverse()';
    }
    seq('ui . rows .');
    if (peek('filter')) {
      seq('filter ( row => row . id !=='); const id = str(); take(')');
      return 'items.filter(row=>row.id!==' + q(id) + ')';
    }
    if (peek('map')) {
      seq('map ( row => row . id ==='); const id = str(); seq('? { ... row , name :');
      const value = str(); seq('} : row )');
      return 'items.map(row=>row.id===' + q(id) + '?{...row,name:' + q(value) + '}:row)';
    }
    fail('Only immutable literal replacement, append, reverse, removal or name update is supported');
  }
  function assignment() { seq('ui . rows ='); const code = expression(); take(';'); return 'set(' + code + ');'; }

  seq('import { state , batch } from'); exactStr('lume-js'); take(';');
  seq('import { repeat } from'); exactStr('lume-js/addons'); take(';');
  seq('export function mount ( root ) { const ui = state ( { rows : [');
  const initial = list(); seq('} ) ;');
  seq('const stop = repeat ( root . querySelector ('); exactStr('#people');
  seq(') , ui ,'); exactStr('rows');
  seq(', { key : row => row . id , template : true , preserveFocus : null , preserveScroll : null } ) ;');
  const handlers = [], ids = new Set(), locals = new Set(['root', 'ui', 'stop', 'state', 'batch', 'repeat', 'undefined', 'NaN', 'Infinity']);
  while (peek('const')) {
    take('const'); const target = name();
    seq('= root . querySelector ('); const selector = str(); seq(') ; const');
    const callback = name();
    if (!/^#[A-Za-z][A-Za-z0-9_-]*$/.test(selector) || ids.has(selector) ||
      target === callback || locals.has(target) || locals.has(callback) || handlers.length >= 20) fail('Unique static target and local names required (max 20)');
    ids.add(selector); locals.add(target); locals.add(callback);
    seq('= ( ) => {');
    const body = [];
    let batched = false;
    if (peek('batch')) {
      seq('batch ( ( ) => {'); batched = true;
      while (!peek('}')) { if (body.length >= 20) fail('At most 20 assignments in one batch'); body.push(assignment()); }
      seq('} ) ;');
    } else body.push(assignment());
    if (!body.length) fail('Empty batch unsupported');
    seq('} ;'); take(target); seq('. addEventListener ('); exactStr('click'); take(','); take(callback); seq(') ;');
    handlers.push({ target, callback, selector, body, batched });
  }
  // A line terminator after return changes the source via ASI even
  // though the scanner's non-trivia token stream is identical.
  if (!peek('return') || !tokens[i + 1] || /[\r\n\u2028\u2029]/.test(source.slice(tokens[i].pos + 6, tokens[i + 1].pos))) {
    fail('Return the disposer on the same line as return');
  }
  seq('return ( ) => {');
  for (const h of handlers) {
    take(h.target); seq('. removeEventListener ('); exactStr('click'); take(','); take(h.callback); seq(') ;');
  }
  seq('stop ( ) ; } ; }');
  if (i !== tokens.length || handlers.length === 0) fail('Only one fixed mount with at least one listener is supported');
  return { initial, handlers };
}

function planHtml(html, handlers) {
  const dom = new JSDOM(html);
  const { document } = dom.window;
  const fail = message => { throw Error('island.html: ' + message); };
  try {
    const root = document.body.firstElementChild;
    if (!root || root.tagName !== 'SECTION' || root.id !== 'island' ||
        document.body.childElementCount !== 1 || document.head.childElementCount) fail('Expected one section#island');
    const list = root.querySelector('#people');
    if (!list || list.tagName !== 'UL' || list.parentElement !== root) fail('Expected direct ul#people');
    const template = list.querySelector('template');
    if (!template || template.parentElement !== list || template.content.childElementCount !== 1 ||
        template.content.firstElementChild.tagName !== 'LI') fail('Expected one direct template with one li root');
    const row = template.content.firstElementChild;
    const ids = new Set();
    const tags = new Set(['SECTION', 'H1', 'H2', 'P', 'BUTTON', 'UL', 'LI', 'TEMPLATE', 'SPAN', 'STRONG', 'LABEL', 'INPUT']);
    for (const el of [root, ...root.querySelectorAll('*'), row, ...row.querySelectorAll('*')]) {
      const inRow = el === row || row.contains(el);
      if (!tags.has(el.tagName) || el.namespaceURI !== 'http://www.w3.org/1999/xhtml' ||
          (el.tagName === 'TEMPLATE' && el !== template)) fail('Unsupported element: ' + el.tagName);
      if (inRow && !['LI','SPAN','STRONG','LABEL','INPUT'].includes(el.tagName)) fail('Unsupported row element');
      if (!inRow && ['INPUT','LABEL'].includes(el.tagName)) fail('Only one-way row text inputs supported');
      for (const a of el.attributes) {
        if (!['id','class','aria-label','aria-hidden','type','data-bind','value','placeholder'].includes(a.name)) fail('Unsupported attribute: ' + a.name);
        if (a.name === 'id') {
          if (inRow || ids.has(a.value)) fail('No duplicate or row-local IDs'); ids.add(a.value);
        }
        if (a.name === 'data-bind' && (!inRow || !['name','id','$index'].includes(a.value))) fail('Only fixed row name/id/$index bindings supported');
      }
      if (el.tagName === 'INPUT' && (el.type !== 'text' || el.getAttribute('type') !== 'text')) fail('Only explicit text input supported');
      if (el.hasAttribute('data-bind') &&
          (el.children.length || !['SPAN','STRONG','INPUT'].includes(el.tagName))) fail('Only leaf text or text-input bindings supported');
      if (el.tagName === 'BUTTON' && el.getAttribute('type') !== 'button') fail('Explicit button type required');
    }
    for (const child of list.children) {
      if (child !== template && (child.tagName !== 'LI' || child.children.length)) fail('Only plain static placeholder rows');
    }
    for (const h of handlers) {
      const el = root.querySelector(h.selector);
      if (!el || el.tagName !== 'BUTTON' || el.parentElement !== root) fail('Each event target must be a direct button');
    }
    if (!row.querySelector('[data-bind]')) fail('Expected row bindings');
    const initial = root.outerHTML;
    // Match source teardown, including its retained scope and source template.
    list.toggleAttribute('data-bind-scope', true);
    for (const node of [...list.childNodes]) if (node !== template) node.remove();
    return { initial, clean: root.outerHTML };
  } finally { dom.window.close(); }
}

// Minimal moves require the same LIS tie-breaking as Lume's repeat. A
// different longest chain can move different nodes and change event order.
function settled(positions) {
  const prev = [], tails = [];
  for (let i = 0; i < positions.length; i++) {
    if (positions[i] < 0) continue;
    let lo = 0, hi = tails.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (positions[tails[m]] < positions[i]) lo = m + 1;
      else hi = m;
    }
    prev[i] = lo ? tails[lo - 1] : -1;
    tails[lo] = i;
  }
  const result = new Set();
  for (let k = tails.length ? tails[tails.length - 1] : -1; k !== -1; k = prev[k]) result.add(k);
  return result;
}
function apply(el, value) {
  if (el.tagName === 'INPUT') {
    if (!Object.is(el.value, value)) el.value = value;
  } else {
    const text = el.firstChild;
    if (value !== '' && text instanceof Text && !text.nextSibling) text.data = value;
    else el.textContent = value;
  }
}

export function compileRepeatStudy(source, html) {
  const parsed = parse(source), plan = planHtml(html, parsed.handlers), q = JSON.stringify;
  return `export function mount(root) {
  if (!(root instanceof HTMLElement) || ![${q(plan.initial)},${q(plan.clean)}].includes(root.outerHTML)) throw Error('Repeat study static markup mismatch');
  const list = root.querySelector('#people'), template = list.querySelector('template'), templateRoot = template.content.firstElementChild;
  list.toggleAttribute('data-bind-scope', true);
  let items = ${q(parsed.initial)}, active = true, pending = false, queued = false, batching = false;
  const rows = new Map();
  ${settled.toString()}
  ${apply.toString()}
  function prune(staying) {
    for (let n = list.firstChild; n;) {
      const next = n.nextSibling;
      if (n !== template && !staying.has(n)) list.removeChild(n);
      n = next;
    }
  }
  function render() {
    const seen = new Set(), els = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i], key = item.id;
      if (seen.has(key)) { console.warn('[Lume.js] repeat(): duplicate key "' + key + '"'); continue; }
      seen.add(key);
      let row = rows.get(key);
      if (!row) {
        const el = templateRoot.cloneNode(true);
        row = {el, bindings: [...el.querySelectorAll('[data-bind]')].map(node => [node,node.getAttribute('data-bind')])};
        rows.set(key, row);
      }
      if (row.item !== item || row.index !== i) {
        for (const [node,path] of row.bindings) apply(node,path === '$index' ? i : item[path]);
      }
      row.item = item; row.index = i;
      els.push(row.el);
    }
    prune(new Set(els));
    const positions = new Map();
    let idx = 0;
    for (const el of list.children) if (el !== template) positions.set(el,idx++);
    const keep = settled(els.map(el => positions.get(el) ?? -1));
    let anchor = null;
    for (let i = els.length - 1; i >= 0; i--) {
      if (!keep.has(i)) list.insertBefore(els[i],anchor);
      anchor = els[i];
    }
    for (const key of rows.keys()) if (!seen.has(key)) rows.delete(key);
  }
  function flush() { if (active && pending) { pending = false; render(); } }
  function set(value) {
    if (!active) return;
    items = value; pending = true;
    if (!batching && !queued) {
      queued = true;
      queueMicrotask(() => { try { flush(); } finally { queued = false; } });
    }
  }
  function batch(fn) { batching = true; try { fn(); } finally { batching = false; flush(); } }
  render();
  ${parsed.handlers.map((h,i)=>`const button${i}=root.querySelector(${q(h.selector)}), handler${i}=()=>{${h.batched ? 'batch(()=>{' + h.body.join('') + '});' : h.body.join('')}}; button${i}.addEventListener('click',handler${i});`).join('\n  ')}
  return () => {
    ${parsed.handlers.map((h,i)=>`button${i}.removeEventListener('click',handler${i});`).join('\n    ')}
    active = false; pending = false; prune(new Set()); rows.clear();
  };
}\n`;
}
