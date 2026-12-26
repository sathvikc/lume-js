import { transformSync } from 'esbuild';
import { parseModule } from './syntax.mjs';
import { planHtml } from './html.mjs';

const q = JSON.stringify;
const indent = (s, n = 2) => s.split('\n').map(line => ' '.repeat(n) + line).join('\n');

function update(binding, refs) {
  const node = refs.get(binding.id);
  const val = `values[${q(binding.key)}]`;
  switch (binding.kind) {
    case 'inputText': return `if (!Object.is(${node}.value, ${val})) ${node}.value = ${val} ?? '';`;
    case 'number': return `if (!Object.is(${node}.valueAsNumber, ${val})) ${node}.value = ${val} ?? '';`;
    case 'checkbox': return `${node}.checked = Boolean(${val});`;
    case 'textarea':
    case 'select': return `${node}.value = ${val} ?? '';`;
    case 'text': return `writeText(${node}, ${val});`;
    case 'bool': return `${node}[${q(binding.name)}] = Boolean(${val});`;
    case 'show': return `${node}.hidden = !Boolean(${val});`;
    case 'aria': return `${node}.setAttribute(${q(binding.name)}, ${val} ? 'true' : 'false');`;
    case 'class': return `${node}.classList.toggle(${q(binding.name)}, Boolean(${val}));`;
    case 'string': return `if (${val} == null) ${node}.removeAttribute(${q(binding.name)}); else ${node}.setAttribute(${q(binding.name)}, String(${val}));`;
    default: throw Error('Internal unsupported binding');
  }
}

function guard(plan, refs) {
  // One mount-time assertion of the relevant static binding plan. It is not
  // a sanitizer or a blanket assertion about externally modified DOM.
  const selector = plan.attrs.map(a => `[${a}]`).join(',');
  const expected = q(q(plan.nodes));
  const formRoot = plan.forms.find(form => form.root);
  const out = plan.forms.length ? [
    `const getAttr = (el, name) => Element.prototype.getAttribute.call(el, name);`,
    `const hasAttr = (el, name) => Element.prototype.hasAttribute.call(el, name);`,
    `const tagGetter = Object.getOwnPropertyDescriptor(Element.prototype, 'tagName').get;`,
    `const getTag = el => tagGetter.call(el);`,
    `const descendants = (el, selector) => Element.prototype.querySelectorAll.call(el, selector);`,
    `if (!(root instanceof HTMLElement) || getTag(root) !== ${q(plan.rootTag)} || hasAttr(root, 'contenteditable') || hasAttr(root, 'is') || Element.prototype.querySelector.call(root, '[data-bind-scope],[contenteditable],[is]')) throw Error('Static island root mismatch');`,
    ...(plan.forms.some(form => form.operations.length) ? [`function noNamedOps(form, names) {\n  for (const name of names) if (Object.prototype.hasOwnProperty.call(form, name)) throw Error('Static island form operation shadowed: ' + name);\n}`] : []),
    ...(formRoot ? [`noNamedOps(root, ${q(formRoot.operations)});`] : []),
    `const matched = Array.from(descendants(root, ${q(selector)}));`,
    `const signature = matched.map(el => [getAttr(el, 'id') ?? '', getTag(el), ...${q(plan.attrs)}.filter(attr => hasAttr(el, attr)).map(attr => [attr, getAttr(el, attr)])]);`,
    `if (JSON.stringify(signature) !== ${expected}) throw Error('Static island binding mismatch');`,
    `function target(id) {\n  const nodes = descendants(root, '#' + id);\n  if (nodes.length !== 1 || !(nodes[0] instanceof HTMLElement)) throw Error('Static island target mismatch: #' + id);\n  return nodes[0];\n}`
  ] : [
    `if (!(root instanceof HTMLElement) || root.tagName !== ${q(plan.rootTag)} || root.hasAttribute('contenteditable') || root.hasAttribute('is') || root.querySelector('[data-bind-scope],[contenteditable],[is]')) throw Error('Static island root mismatch');`,
    `const matched = Array.from(root.querySelectorAll(${q(selector)}));`,
    `const signature = matched.map(el => [el.id, el.tagName, ...${q(plan.attrs)}.filter(attr => el.hasAttribute(attr)).map(attr => [attr, el.getAttribute(attr)])]);`,
    `if (JSON.stringify(signature) !== ${expected}) throw Error('Static island binding mismatch');`,
    `function target(id) {\n  const nodes = root.querySelectorAll('#' + id);\n  if (nodes.length !== 1 || !(nodes[0] instanceof HTMLElement)) throw Error('Static island target mismatch: #' + id);\n  return nodes[0];\n}`
  ];
  if (plan.controls.length) out.push(`function control(el, type, formId) {\n  const form = el.form;\n  const wrongForm = formId === null ? form !== null : (!form || !Node.prototype.contains.call(root, form) || Element.prototype.getAttribute.call(form, 'id') !== formId);\n  if (el.type !== type || el.hasAttribute('form') || el.hasAttribute('list') || wrongForm) throw Error('Static island control mismatch: #' + el.id);\n}`);
  for (const id of refs.keys()) {
    const ref = refs.get(id);
    const isButton = plan.eventIds.includes(id);
    out.push(`const ${ref} = target(${q(id)});`);
    const form = plan.forms.find(f => !f.root && f.id === id);
    if (form?.operations.length) out.push(`noNamedOps(${ref}, ${q(form.operations)});`);
    if (isButton) out.push(`if (${ref}.tagName !== 'BUTTON' || ${ref}.getAttribute('type') !== 'button') throw Error('Static island event target mismatch');`);
    const control = plan.controls.find(c => c.id === id);
    if (control) {
      out.push(`control(${ref}, ${q(control.type)}, ${q(control.form)});`);
      if (control.options) {
        out.push(`if (JSON.stringify(Array.from(${ref}.querySelectorAll('*'), n => [n.tagName, n.getAttribute('value'), n.getAttribute('label'), n.hasAttribute('disabled'), n.hasAttribute('selected'), n.tagName === 'OPTION' ? n.textContent : null])) !== ${q(q(control.options))}) throw Error('Static island options mismatch: #' + ${q(id)});`);
      }
    }
    if (plan.bindings.some(b => b.id === id && b.kind === 'text')) {
      out.push(`if (${ref}.children.length || ${ref}.hasAttribute('contenteditable')) throw Error('Static island text target mismatch');`);
    }
  }
  return out.join('\n');
}

function scheduler(parsed, plan, refs) {
  const cases = [...parsed.keys].map(key => {
    const body = plan.bindings.filter(b => b.key === key).map(b => update(b, refs));
    return body.length ? `case ${q(key)}:\n${indent(body.join('\n'))}\n  break;` : '';
  }).filter(Boolean).join('\n');
  const textHelper = plan.bindings.some(b => b.kind === 'text') ? `function writeText(el, value) {
  const text = value == null ? '' : value;
  const child = el.firstChild;
  if (text !== '' && child instanceof Text && !child.nextSibling) child.data = text;
  else el.textContent = text;
}
` : '';
  const batchVars = parsed.usesBatch ? 'let batching = false, touched = false;\n' : '';
  const batchCheck = parsed.usesBatch ? '  if (batching) { touched = true; return; }\n' : '';
  const batchFunction = parsed.usesBatch ? `
function runBatch(fn) {
  batching = true;
  touched = false;
  try { fn(); }
  finally {
    batching = false;
    if (touched) flush();
  }
}` : '';
  return `${textHelper}let active = true, queued = false;
${batchVars}const pending = new Set();
function flush() {
  if (!active) return;
  for (const key of pending) {
    switch (key) {
${indent(cases, 6)}
    }
  }
  pending.clear();
}
function set(key, value) {
  if (!active || Object.is(values[key], value)) return;
  values[key] = value;
  pending.add(key);
${batchCheck}  if (!queued) {
    queued = true;
    queueMicrotask(() => {
      try { flush(); }
      finally { queued = false; }
    });
  }
}${batchFunction}`;
}

function inputListener(plan, refs) {
  const readers = { inputText: 'value', number: 'valueAsNumber', checkbox: 'checked', textarea: 'value', select: 'value' };
  const inputs = plan.bindings.filter(b => Object.hasOwn(readers, b.kind));
  if (!inputs.length) return null;
  const cases = inputs.map(b => {
    const el = refs.get(b.id);
    return `if (event.target === ${el}) { set(${q(b.key)}, ${el}.${readers[b.kind]}); return; }`;
  });
  return `const onInput = event => {\n${indent(cases.join('\n'))}\n};\nroot.addEventListener('input', onInput);`;
}

/**
 * Compile one whitelisted island. There is no fallback to partial rewriting.
 * No source is evaluated; all emitted expressions are built from validated AST.
 */
export function compileIsland(source, html, { sourceName = 'app.js', htmlName = 'island.html' } = {}) {
  const parsed = parseModule(source, sourceName);
  // TS's recovery parser also constructs ASTs for non-JavaScript syntax.
  // Validate the original module as JavaScript without evaluating it.
  transformSync(source, { loader: 'js', format: 'esm', target: 'es2020', sourcefile: sourceName });
  const plan = planHtml(html, parsed, htmlName);
  const refs = new Map([...new Set([...plan.nodes.map(n => n[0]), ...plan.eventIds])].map((id, i) => [id, 'el' + i]));
  const listeners = new Map([...parsed.listeners.keys()].map((name, i) => [name, 'listener' + i]));
  const input = inputListener(plan, refs);
  const lines = [
    guard(plan, refs),
    `const values = { ${parsed.initial.map(([key, value]) => q(key) + ': ' + value).join(', ')} };`,
    scheduler(parsed, plan, refs),
    ...(input ? [input] : []),
    // Initial subscriptions run in DOM and registered-handler order.
    ...plan.bindings.map(b => update(b, refs)),
    ...[...parsed.listeners].map(([name, body]) => `const ${listeners.get(name)} = () => {\n${indent(body)}\n};`),
    ...parsed.events.map(e => `${refs.get(e.id)}.addEventListener('click', ${listeners.get(e.listener)});`),
    `return () => {
  if (!active) return;
  active = false;
  pending.clear();
${indent(parsed.events.map(e => `${refs.get(e.id)}.removeEventListener('click', ${listeners.get(e.listener)});`).join('\n'))}${input ? "\n  root.removeEventListener('input', onInput);" : ''}
};`
  ];
  return `// Generated static island — ordinary JavaScript, no Lume runtime import.\nexport function mount(root) {\n${indent(lines.join('\n\n'))}\n}\n`;
}
