import { runtime } from "./runtime.js";

/**
 * Build an element with createElement and textContent. attrs may include className and text.
 * @param {string} tag
 * @param {object} [attrs]
 * @param {...(Node|string)} children
 * @returns {HTMLElement}
 */
export function h(tag, attrs, ...children) {
  const node = document.createElement(tag);
  const fields = attrs || {};
  Object.keys(fields).forEach(function (key) {
    if (key === "className") node.className = fields[key];
    else if (key === "text") node.textContent = fields[key];
    else if (fields[key] !== undefined && fields[key] !== null) node.setAttribute(key, String(fields[key]));
  });
  children.forEach(function (child) {
    if (child === undefined || child === null) return;
    node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
  });
  return node;
}

runtime.byId = function byId(id) {
  return document.getElementById(id);
}

runtime.el = function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

runtime.clear = function clear(node) {
  while (node && node.firstChild) node.removeChild(node.firstChild);
}

runtime.setText = function setText(id, text) {
  const node = runtime.byId(id);
  if (node) node.textContent = text || '';
}

runtime.widthClass = function widthClass(percent) {
  const n = Math.max(0, Math.min(runtime.C.CONFIG.percent, Math.round(Number(percent) || 0)));
  return 'p-' + n;
}

runtime.locale = function locale() {
  return (navigator.language) || 'en-GB';
}

