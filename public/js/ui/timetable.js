import { runtime } from "../runtime.js";

runtime.renderTask = function renderTask(task) {
  const item = runtime.el('li', runtime.isDone(task) ? 'is-done' : '');
  const label = runtime.el('label');
  const box = runtime.el('input');
  box.type = 'checkbox';
  box.setAttribute('data-id', task.id);
  if (runtime.isDone(task)) box.checked = true;
  const copy = runtime.el('span', 'task-copy');
  copy.appendChild(runtime.el('span', 'visually-hidden', runtime.taskPhrase(task)));
  const name = runtime.el('span', 'task-name', task.topic);
  name.setAttribute('aria-hidden', 'true');
  copy.appendChild(name);
  const side = runtime.el('span', 'task-side');
  side.setAttribute('aria-hidden', 'true');
  const kind = task.catchup ? 'overdue' : task.type === 'revision' ? 'revision' : task.type === 'mock' ? 'mock' : 'study';
  const badge = kind === 'overdue' ? 'Overdue' : kind === 'revision' ? 'Revise' : kind === 'mock' ? 'Mock test' : 'Study';
  side.appendChild(runtime.el('span', 'badge badge-' + kind, badge));
  side.appendChild(runtime.el('span', 'nums', task.minutes + ' min'));
  label.appendChild(box);
  label.appendChild(copy);
  label.appendChild(side);
  item.appendChild(label);
  return item;
}

runtime.taskPhrase = function taskPhrase(task) {
  return task.topic + ', ' + task.type + ', ' + task.minutes + ' minutes';
}

