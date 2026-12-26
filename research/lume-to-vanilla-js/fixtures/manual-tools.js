// Handwritten vanilla controls for the two comparison pages. No framework.
export function text(node, value) {
  value = value == null ? '' : value;
  if (value !== '' && node.firstChild instanceof Text && !node.firstChild.nextSibling) node.firstChild.data = value;
  else node.textContent = value;
}
export function attribute(node, name, value) {
  if (value == null) node.removeAttribute(name);
  else node.setAttribute(name, String(value));
}

export function writes(values, effects) {
  let alive = true;
  let queue = false;
  let inBatch = false;
  let changed = 0;
  const dirty = [];
  function render() {
    if (!alive) return;
    for (const key of dirty.splice(0)) effects[key]?.();
  }
  function change(key, value) {
    if (!alive || Object.is(values[key], value)) return;
    changed++;
    values[key] = value;
    if (!dirty.includes(key)) dirty.push(key);
    if (!inBatch && !queue) {
      queue = true;
      queueMicrotask(() => {
        render();
        queue = false;
      });
    }
  }
  function together(action) {
    const before = changed;
    inBatch = true;
    try { action(); } finally {
      inBatch = false;
      if (before !== changed) render();
    }
  }
  return { change, together, stop() { alive = false; dirty.length = 0; } };
}
