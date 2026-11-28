import { runtime } from "../runtime.js";

runtime.renderReview = function renderReview() {
  const box = runtime.byId('voice-review');
  const list = runtime.byId('voice-review-list');
  runtime.clear(list);
  if (!runtime.review.length) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  const noun = runtime.review.length === 1 ? ' topic:' : ' topics:';
  runtime.setText('voice-review-title', 'I heard ' + runtime.review.length + noun);
  runtime.review.forEach(function (line, index) {
    const item = runtime.el('li', 'review-row');
    const input = runtime.el('input', 'review-edit');
    input.type = 'text';
    input.value = line;
    input.setAttribute('data-index', String(index));
    input.setAttribute('aria-label', 'Edit heard topic ' + (index + 1));
    item.appendChild(input);
    const parsed = runtime.C.parseTopicLine(line);
    const remove = runtime.el('button', 'btn btn-ghost', '×');
    remove.type = 'button';
    remove.setAttribute('data-index', String(index));
    remove.setAttribute('aria-label', 'Remove ' + (parsed.ok ? parsed.name : 'topic'));
    item.appendChild(remove);
    list.appendChild(item);
  });
}

runtime.takeTopics = function takeTopics(text) {
  if (!runtime.rememberHeard('topic', text)) return;
  const parsed = runtime.C.parseSpokenTopics(text);
  if (!parsed) {
    runtime.review = [];
    runtime.renderReview();
    runtime.setVoiceStatus('voice-status', 'I couldn\'t find a topic in that. Try "algebra confidence two", or type your topics.', true);
    return;
  }
  runtime.review = parsed.split('\n').filter(Boolean);
  runtime.renderReview();
  runtime.setVoiceStatus('voice-status', '', false);
}

runtime.addReview = function addReview() {
  if (!runtime.review.length) return;
  const box = runtime.byId('topics');
  box.value = runtime.C.appendTopicLines(box.value, runtime.review.join('\n'));
  runtime.review = [];
  runtime.renderReview();
  runtime.update({ input: runtime.readForm() }, { debounce: true });
}

