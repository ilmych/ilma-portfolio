/**
 * Safe DOM & SVG construction utilities.
 * Uses createElement, createTextNode, and createElementNS exclusively.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

export function clear(node) {
  while (node.firstChild) {
    node.removeChild(node.firstChild);
  }
}

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'className') {
      node.className = value;
    } else if (key === 'dataset' && typeof value === 'object') {
      for (const [dk, dv] of Object.entries(value)) {
        node.dataset[dk] = String(dv);
      }
    } else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key in node && (key === 'value' || key === 'checked' || key === 'disabled' || key === 'hidden')) {
      node[key] = value;
    } else {
      node.setAttribute(key, value === true ? '' : String(value));
    }
  }
  appendChildren(node, children);
  return node;
}

export function svgEl(tag, attrs = {}, ...children) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === null || value === undefined || value === false) continue;
    node.setAttribute(key, String(value));
  }
  appendChildren(node, children);
  return node;
}

function appendChildren(parent, children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    if (typeof child === 'string' || typeof child === 'number') {
      parent.appendChild(document.createTextNode(String(child)));
    } else {
      parent.appendChild(child);
    }
  }
}

/**
 * Safely highlight a substring inside text by splitting into Text nodes + <mark>.
 */
export function buildHighlightedText(fullText, spanToMark) {
  const frag = document.createDocumentFragment();
  if (!spanToMark) {
    frag.appendChild(document.createTextNode(fullText));
    return frag;
  }
  const idx = fullText.toLowerCase().indexOf(spanToMark.toLowerCase());
  if (idx === -1) {
    frag.appendChild(document.createTextNode(fullText));
    return frag;
  }
  if (idx > 0) {
    frag.appendChild(document.createTextNode(fullText.slice(0, idx)));
  }
  frag.appendChild(
    el('mark', { className: 'span-mark' }, fullText.slice(idx, idx + spanToMark.length))
  );
  if (idx + spanToMark.length < fullText.length) {
    frag.appendChild(document.createTextNode(fullText.slice(idx + spanToMark.length)));
  }
  return frag;
}
