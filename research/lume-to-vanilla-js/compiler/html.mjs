import { JSDOM } from 'jsdom';

const defaults = new Map([
  ['data-bind', { kind: 'text' }],
  ['data-hidden', { kind: 'bool', name: 'hidden' }],
  ['data-disabled', { kind: 'bool', name: 'disabled' }],
  ['data-checked', { kind: 'unsupported' }],
  ['data-required', { kind: 'unsupported' }],
  ['data-aria-expanded', { kind: 'aria', name: 'aria-expanded' }],
  ['data-aria-hidden', { kind: 'aria', name: 'aria-hidden' }]
]);
const stringNames = new Set(['title', 'aria-label', 'aria-current', 'aria-describedby', 'aria-controls']);
const ariaBooleans = new Set(['aria-expanded', 'aria-hidden', 'aria-pressed', 'aria-selected', 'aria-busy']);
const textTags = new Set(['P', 'SPAN', 'OUTPUT', 'STRONG', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'TD', 'DT', 'DD', 'BUTTON']);
const forbiddenTags = new Set(['SCRIPT', 'TEMPLATE', 'IFRAME', 'OBJECT', 'EMBED', 'FORM', 'INPUT', 'SELECT', 'TEXTAREA', 'STYLE', 'LINK', 'META', 'BASE']);

function addHandlers(parsed) {
  const map = new Map(defaults);
  for (const { kind, names, node } of parsed.handlers) {
    if (kind === 'show') map.set('data-show', { kind: 'show' });
    if (kind === 'classToggle') {
      for (const name of names) {
        if (!/^[a-z][a-z0-9_-]*$/.test(name)) parsed.fail(node, 'classToggle requires lowercase static class tokens.');
        map.set('data-class-' + name, { kind: 'class', name });
      }
    }
    if (kind === 'stringAttr') {
      const name = names[0];
      if (!stringNames.has(name)) parsed.fail(node, `stringAttr("${name}") is outside the approved text/ARIA set; URL, CSS and executable attributes are not compiled.`);
      map.set('data-' + name, { kind: 'string', name });
    }
    if (kind === 'ariaAttr') {
      const name = names[0].startsWith('aria-') ? names[0] : 'aria-' + names[0];
      if (stringNames.has(name)) map.set('data-' + name, { kind: 'string', name });
      else if (ariaBooleans.has(name)) map.set('data-' + name, { kind: 'aria', name });
      else parsed.fail(node, `ariaAttr("${name}") is outside the approved ARIA set.`);
    }
  }
  return map;
}

function validateElement(el, fail) {
  if (el.namespaceURI !== 'http://www.w3.org/1999/xhtml' || el.localName.includes('-') ||
      el.hasAttribute('is') || forbiddenTags.has(el.tagName)) fail(el, 'Dynamic, foreign, form or executable elements are unsupported.');
  if (el.hasAttribute('data-bind-scope') || el.hasAttribute('contenteditable')) fail(el, 'Nested binding scopes and editable elements are unsupported.');
  for (const attr of el.attributes) {
    if (/^on/i.test(attr.name) || /^data-on/i.test(attr.name)) fail(el, 'Use explicit native named listeners, not inline or declarative event attributes.');
  }
}

function binding(el, attr, descriptor, parsed, fail) {
  const key = el.getAttribute(attr);
  if (!parsed.keys.has(key)) fail(el, `${attr} must name a declared flat state key, not "${key}".`);
  if (descriptor.kind === 'unsupported') fail(el, `${attr} is not compiled (native form semantics require separate proof).`);
  if (descriptor.kind === 'text' && (!textTags.has(el.tagName) || el.children.length)) {
    fail(el, 'data-bind requires a leaf text element, not a control or nested subtree.');
  }
  if (descriptor.kind === 'bool' && descriptor.name === 'disabled' && el.tagName !== 'BUTTON') {
    fail(el, 'data-disabled is supported only on native buttons.');
  }
  return { id: el.id, key, ...descriptor };
}

export function planHtml(html, parsed, filename = 'island.html') {
  const dom = new JSDOM(html, { includeNodeLocations: true });
  const fail = (el, message) => {
    const loc = el && dom.nodeLocation(el);
    throw new Error(`${filename}${loc ? ':' + loc.startLine + ':' + loc.startCol : ''}: ${message}`);
  };
  try {
    const body = dom.window.document.body;
    const root = body.firstElementChild;
    if (dom.window.document.doctype || body.children.length !== 1 || !root || dom.window.document.head.children.length ||
        [...body.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) fail(null, 'Provide exactly one static island root, not a full HTML page.');
    const handlers = addHandlers(parsed);
    const attrs = [...handlers.keys()];
    const bindings = [];
    const nodes = [];
    const ids = new Set();
    const byId = new Map();
    for (const el of [root, ...root.querySelectorAll('*')]) {
      validateElement(el, fail);
      if (el.id) {
        if (ids.has(el.id)) fail(el, `Duplicate ID "${el.id}".`);
        ids.add(el.id);
        byId.set(el.id, el);
      }
      for (const attr of el.attributes) {
        if (/^data-(?:bind-|class-|aria-|show$)/.test(attr.name) && !handlers.has(attr.name)) {
          fail(el, `Unregistered binding attribute "${attr.name}".`);
        }
      }
      const active = attrs.filter(attr => el.hasAttribute(attr));
      if (!active.length) continue;
      if (el === root || !/^[A-Za-z][A-Za-z0-9_-]*$/.test(el.id)) fail(el, 'Each binding target needs a unique simple ID below the root.');
      nodes.push([el.id, el.tagName, ...active.map(attr => [attr, el.getAttribute(attr)])]);
      for (const attr of active) bindings.push(binding(el, attr, handlers.get(attr), parsed, fail));
    }
    if (!bindings.length) fail(root, 'At least one supported binding is required.');
    for (const key of parsed.keys) {
      if (bindings.filter(b => b.key === key).length > 1000) fail(root, 'A state key exceeds the Lume subscriber limit.');
    }
    for (const id of parsed.nodes.values()) {
      const el = byId.get(id);
      if (!el || el === root || el.tagName !== 'BUTTON' || el.getAttribute('type') !== 'button') {
        fail(el, `Event target "#${id}" must be a unique native <button type="button"> below the root.`);
      }
    }
    // The source's DOM mutations can never remove another binding/event target;
    // the only text operation is on a leaf.
    return { rootTag: root.tagName, attrs, nodes, bindings, eventIds: [...parsed.nodes.values()] };
  } finally {
    dom.window.close();
  }
}
