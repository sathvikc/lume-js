/**
 * Tiny HTML templating for the site build.
 *
 * `html` is a tagged template: interpolated values are escaped unless they
 * were produced by `html` itself or wrapped in `raw()`. Arrays are joined.
 * null, undefined and false render as nothing, so `${cond && html`...`}` works.
 */

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escape(value) {
  return String(value).replace(/[&<>"']/g, ch => ESCAPES[ch]);
}

class SafeHtml {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}

/** Mark a string as trusted HTML (rendered markdown, inline SVG). */
export function raw(value) {
  return new SafeHtml(String(value));
}

function render(value) {
  if (value == null || value === false) return '';
  if (value instanceof SafeHtml) return value.value;
  if (Array.isArray(value)) return value.map(render).join('');
  return escape(value);
}

export function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i++) out += render(values[i]) + strings[i + 1];
  return new SafeHtml(out);
}

/** Strip tags and decode the few entities marked emits, for plain-text titles. */
export function textOf(fragment) {
  return String(fragment)
    .replace(/<[^>]*>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .trim();
}
