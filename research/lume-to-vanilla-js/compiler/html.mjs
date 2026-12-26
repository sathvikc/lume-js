import { JSDOM } from 'jsdom';

const defaults = new Map([
  ['data-bind', { kind: 'text' }],
  ['data-hidden', { kind: 'bool', name: 'hidden' }],
  ['data-disabled', { kind: 'bool', name: 'disabled' }],
  ['data-checked', { kind: 'bool', name: 'checked' }],
  ['data-required', { kind: 'bool', name: 'required' }],
  ['data-aria-expanded', { kind: 'aria', name: 'aria-expanded' }],
  ['data-aria-hidden', { kind: 'aria', name: 'aria-hidden' }]
]);
const stringNames = new Set(['title', 'aria-label', 'aria-current', 'aria-describedby', 'aria-controls']);
const ariaBooleans = new Set(['aria-expanded', 'aria-hidden', 'aria-pressed', 'aria-selected', 'aria-busy']);
const textTags = new Set(['P', 'SPAN', 'OUTPUT', 'STRONG', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'TD', 'DT', 'DD', 'BUTTON']);
const inputTypes = new Set(['text', 'search', 'number', 'checkbox']);
const controlTags = new Set(['INPUT', 'SELECT', 'TEXTAREA']);
const forbiddenTags = new Set(['SCRIPT', 'TEMPLATE', 'IFRAME', 'OBJECT', 'EMBED', 'STYLE', 'LINK', 'META', 'BASE']);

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
      el.hasAttribute('is') || forbiddenTags.has(el.tagName)) fail(el, 'Dynamic, foreign or executable elements are unsupported.');
  if (controlTags.has(el.tagName) || el.tagName === 'BUTTON') {
    if (el.hasAttribute('form')) fail(el, 'External form association is unsupported.');
    if (el.tagName === 'INPUT' && !inputTypes.has((el.getAttribute('type') ?? 'text').toLowerCase())) {
      fail(el, 'Only text/search, number and checkbox input types are compiled; omit type for the text default.');
    }
    if (el.tagName === 'SELECT' && el.multiple) fail(el, 'Multiple select is unsupported.');
    if (el.hasAttribute('list')) fail(el, 'Dynamic datalist association is unsupported.');
  }
  if (el.tagName === 'OPTION' || el.tagName === 'OPTGROUP') {
    if (el.tagName === 'OPTION' && el.children.length) fail(el, 'Select options must be static text.');
    if ([...el.attributes].some(attr => /^data-(?:bind|hidden|disabled|checked|required|class-|aria-|show$)/.test(attr.name))) {
      fail(el, 'Select options and groups cannot have reactive bindings.');
    }
  }
  if (el.hasAttribute('data-bind-scope') || el.hasAttribute('contenteditable')) fail(el, 'Nested binding scopes and editable elements are unsupported.');
  for (const attr of el.attributes) {
    if (/^on/i.test(attr.name) || /^data-on/i.test(attr.name)) fail(el, 'Use explicit native named listeners, not inline or declarative event attributes.');
  }
}

function binding(el, attr, descriptor, parsed, fail) {
  const key = el.getAttribute(attr);
  if (!parsed.keys.has(key)) fail(el, `${attr} must name a declared flat state key, not "${key}".`);
  const control = controlTags.has(el.tagName);
  if (descriptor.kind === 'text' && control) {
    const kind = el.tagName === 'INPUT' ? (el.type === 'number' ? 'number' : el.type === 'checkbox' ? 'checkbox' : 'inputText')
      : el.tagName === 'TEXTAREA' ? 'textarea' : 'select';
    return { id: el.id, key, kind };
  }
  if (descriptor.kind === 'text' && (!textTags.has(el.tagName) || el.children.length)) {
    fail(el, 'data-bind requires a leaf text element or supported native control, not a nested subtree.');
  }
  if (descriptor.kind === 'bool' && descriptor.name === 'disabled' && el.tagName !== 'BUTTON' && !control) {
    fail(el, 'data-disabled is supported only on native buttons and supported controls.');
  }
  if (descriptor.kind === 'bool' && descriptor.name === 'required' && !control) {
    fail(el, 'data-required is supported only on native controls.');
  }
  if (descriptor.kind === 'bool' && descriptor.name === 'checked' && !(el.tagName === 'INPUT' && el.type === 'checkbox')) {
    fail(el, 'data-checked is supported only on checkbox inputs.');
  }
  return { id: el.id, key, ...descriptor };
}

// jsdom and current browsers can repair malformed/select-specific markup
// differently. Restrict the source, not just the parser's surviving nodes.
function staticSelect(node, dom, html, fail) {
  const loc = dom.nodeLocation(node);
  if (!loc?.startTag || !loc.endTag) fail(node, 'Use explicit closing tags in static selects.');
  let offset = loc.startTag.endOffset;
  for (const child of node.childNodes) {
    const childLoc = dom.nodeLocation(child);
    if (!childLoc || childLoc.startOffset < offset || html.slice(offset, childLoc.startOffset).trim()) {
      fail(node, 'Select markup must contain only static options and optgroups.');
    }
    if (child.nodeType === 1) {
      const okay = node.tagName === 'SELECT' ? ['OPTION', 'OPTGROUP'].includes(child.tagName)
        : node.tagName === 'OPTGROUP' && child.tagName === 'OPTION';
      if (!okay) fail(child, 'Select markup must contain only static options and optgroups.');
      staticSelect(child, dom, html, fail);
    } else if (child.nodeType !== 3 || html.slice(childLoc.startOffset, childLoc.endOffset).includes('<') ||
        (node.tagName !== 'OPTION' && child.textContent.trim())) {
      fail(node, 'Select options must contain plain static text (escape literal markup).');
    }
    offset = childLoc.endOffset;
  }
  if (html.slice(offset, loc.endTag.startOffset).trim()) fail(node, 'Select markup must contain only static options and optgroups.');
}

function controlPlan(el, root, fail) {
  const form = el.form;
  if (form && (!root.contains(form) || !/^[A-Za-z][A-Za-z0-9_-]*$/.test(form.id))) {
    fail(el, 'Give the containing native form a unique simple ID inside the island.');
  }
  const result = { id: el.id, type: el.type, form: form ? form.id : null };
  if (el.tagName === 'SELECT') {
    const descendants = [...el.querySelectorAll('*')];
    result.options = descendants.map(n => [n.tagName, n.getAttribute('value'), n.getAttribute('label'),
      n.hasAttribute('disabled'), n.hasAttribute('selected'), n.tagName === 'OPTION' ? n.textContent : null]);
  }
  return result;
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
    const controls = [];
    const ids = new Set();
    const byId = new Map();
    for (const el of [root, ...root.querySelectorAll('*')]) {
      validateElement(el, fail);
      if (el.tagName === 'SELECT') staticSelect(el, dom, html, fail);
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
      if (el.tagName === 'OPTION' || el.tagName === 'OPTGROUP') fail(el, 'Select options and groups cannot have reactive bindings.');
      if (el === root || !/^[A-Za-z][A-Za-z0-9_-]*$/.test(el.id)) fail(el, 'Each binding target needs a unique simple ID below the root.');
      nodes.push([el.id, el.tagName, ...active.map(attr => [attr, el.getAttribute(attr)])]);
      if (controlTags.has(el.tagName)) controls.push(controlPlan(el, root, fail));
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
    return { rootTag: root.tagName, attrs, nodes, bindings, controls, eventIds: [...parsed.nodes.values()] };
  } finally {
    dom.window.close();
  }
}
