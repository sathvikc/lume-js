import { stringAttr } from './stringAttr.js';
import { ARIA_STRING_ATTRS } from './ariaNames.js';

/**
 * Create a handler for an ARIA attribute.
 * True/false states (aria-pressed, aria-selected…) get "true"/"false" from the
 * value's truthiness. Attributes that hold text, an id or a number
 * (aria-label, aria-valuenow, aria-current…, the list in ariaNames.js) get the
 * value itself, and null/undefined removes them, as with stringAttr().
 *
 * @param {string} name - ARIA name, with or without "aria-" prefix
 * @returns {{ attr: string, apply: function }}
 */
export function ariaAttr(name) {
  const fullName = name.startsWith('aria-') ? name : `aria-${name}`;
  // ARIA attributes that hold text, an id or a number (aria-label,
  // aria-valuenow, aria-current…) keep the value as it is, like stringAttr().
  if (ARIA_STRING_ATTRS.includes(fullName.slice(5))) return stringAttr(fullName);
  return {
    attr: `data-${fullName}`,
    apply(el, val) { el.setAttribute(fullName, val ? 'true' : 'false'); }
  };
}
