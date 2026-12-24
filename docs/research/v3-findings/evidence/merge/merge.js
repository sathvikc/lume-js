// PROTOTYPE: three-way field merge on top of bindLive. base = default*, local = live value, incoming = new default*.
import { bindLive } from 'lume-js/addons';

const FIELDS = 'input[name],textarea[name],select[name]';
const isToggle = el => el.type === 'checkbox' || el.type === 'radio';
const id = el => [el.form?.id, el.name, isToggle(el) ? el.value : ''].join('|');
const live = el => isToggle(el) ? el.checked : el.value;
const base = el => isToggle(el) ? el.defaultChecked
  : el.options ? ([...el.options].find(o => o.defaultSelected) || el.options[0])?.value
  : el.defaultValue;
let own = false; // our own synthetic input events must not be recorded as user edits
const write = (el, v) => {
  if (live(el) !== v) el[isToggle(el) ? 'checked' : 'value'] = v;
  if (el.type === 'radio' && !v) return; // the checked sibling reports the group
  own = true;
  el.dispatchEvent(new Event('input', { bubbles: true })); // store follows via bindLive's listener
  own = false;
};
const refocus = (el, [, start, end]) => {
  if (document.activeElement === document.body) el.focus({ preventScroll: true });
  if (document.activeElement === el && start != null) el.setSelectionRange(start, end);
};

export function mergeLive(root, store, options) {
  const seen = new Map();   // field id -> server value last merged
  const drafts = new Map(); // field id -> user's value
  let focus = null;         // [id, start, end]
  const each = fn => root.querySelectorAll(FIELDS).forEach(fn);
  const record = el => {
    // a radio pick also changes its siblings, so re-read the whole group
    const group = el.type === 'radio' ? root.querySelectorAll(`input[name="${CSS.escape(el.name)}"]`) : [el];
    for (const f of group) live(f) === seen.get(id(f)) ? drafts.delete(id(f)) : drafts.set(id(f), live(f));
  };
  const caret = () => {
    const el = document.activeElement;
    if (el?.name && root.contains(el)) focus = [id(el), el.selectionStart, el.selectionEnd];
    else if (el !== document.body) focus = null;
  };
  const merge = () => {
    const held = focus;
    each(el => {
      const k = id(el), theirs = base(el), was = seen.get(k), mine = drafts.get(k);
      seen.set(k, theirs);
      if (!drafts.has(k)) { if (theirs !== was) write(el, theirs); }
      else if (mine === theirs) { drafts.delete(k); write(el, theirs); }
      else {
        write(el, mine);
        if (theirs !== was) el.dispatchEvent(new CustomEvent('lume:conflict', { bubbles: true, detail: { base: was, mine, theirs } }));
      }
      if (held && held[0] === k) refocus(el, held);
    });
  };
  const onInput = e => { if (!own && e.target.matches(FIELDS)) { record(e.target); caret(); } };

  each(el => { seen.set(id(el), base(el)); record(el); }); // adopt edits made before startup
  caret();
  const held = focus;
  const stop = store ? bindLive(root, store, { ...options, immediate: true }) : () => {};
  root.addEventListener('input', onInput);
  document.addEventListener('selectionchange', caret);
  document.addEventListener('focusin', caret);
  each(el => {
    if (drafts.has(id(el))) write(el, drafts.get(id(el)));
    if (held && held[0] === id(el)) refocus(el, held);
  });
  const mo = new MutationObserver(merge); // created after bindLive's, so it runs after rebinding
  mo.observe(root, { subtree: true, childList: true, characterData: true, attributeFilter: ['value', 'checked', 'selected'] });
  return () => {
    mo.disconnect(); stop();
    root.removeEventListener('input', onInput);
    document.removeEventListener('selectionchange', caret);
    document.removeEventListener('focusin', caret);
  };
}
