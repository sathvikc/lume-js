/**
 * ARIA attributes that hold text, a token, an id or a number. ariaAttr() and
 * htmlAttrs() write their value as it is instead of "true"/"false".
 */
export const ARIA_STRING_ATTRS = [
  'current', 'live', 'relevant', 'haspopup',
  'sort', 'autocomplete', 'orientation',
  'label', 'describedby', 'labelledby', 'controls', 'owns',
  'activedescendant', 'errormessage', 'details', 'flowto',
  'valuenow', 'valuemin', 'valuemax', 'valuetext',
  'colcount', 'colindex', 'colspan', 'rowcount', 'rowindex', 'rowspan',
  'level', 'setsize', 'posinset', 'placeholder', 'roledescription',
  'keyshortcuts', 'braillelabel', 'brailleroledescription',
];
