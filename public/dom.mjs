// Renders a view tree with text nodes only. Tag and attribute names come from these fixed lists, never from data.
const TAGS = new Set(['div', 'section', 'nav', 'button', 'h2', 'h3', 'p', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'ul', 'ol', 'li', 'strong', 'small', 'code', 'caption', 'details', 'summary', 'input', 'label', 'select', 'option', 'textarea', 'pre', 'fieldset', 'legend']);
const ATTRS = new Set(['class', 'role', 'scope', 'type', 'aria-label', 'aria-pressed', 'data-quote', 'data-field', 'data-line', 'data-scenario', 'disabled', 'id', 'for', 'name', 'value', 'readonly', 'autocomplete', 'spellcheck', 'data-action', 'aria-live', 'aria-describedby']);
function build(node) {
  if (node.text !== undefined) return document.createTextNode(node.text);
  if (!TAGS.has(node.tag)) throw new TypeError('tag not allowed');
  const e = document.createElement(node.tag);
  for (const [k, val] of Object.entries(node.attrs ?? {})) { if (!ATTRS.has(k)) throw new TypeError('attribute not allowed'); e.setAttribute(k, String(val)); }
  for (const c of node.children ?? []) e.append(build(c));
  return e;
}
// Build the whole tree first, then replace the old one, so no stale numbers stay next to new ones.
export function render(mount, tree) { mount.replaceChildren(build(tree)); }
