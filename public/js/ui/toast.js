import { runtime } from "../runtime.js";

runtime.showStatus = function showStatus(message) {
  const node = runtime.byId('action-status');
  if (!node) return;
  node.textContent = message || '';
  node.hidden = !message;
}

