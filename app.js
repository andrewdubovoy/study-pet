'use strict';

const storageKey = 'hvostiki-v1';
const themeKey = 'hvostiki-theme';
const themeToggle = document.querySelector('#theme-toggle');
const systemTheme = matchMedia('(prefers-color-scheme: dark)');
const subjectList = document.querySelector('#subject-list');
const subjectForm = document.querySelector('#subject-form');
const addSubject = document.querySelector('#add-subject');
const storageError = document.querySelector('#storage-error');
const undoBar = document.querySelector('#undo-bar');
const undoButton = document.querySelector('#undo');
const undoMessage = document.querySelector('#undo-message');
const editDialog = document.querySelector('#edit-task-dialog');
const petStatus = document.querySelector('#pet-status');
const pet = document.querySelector('.pet');
const cat = document.querySelector('#cat').getContext('2d');
const subjectViews = new Map();
const dateFormat = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' });
let state = { subjects: [], undo: null };
let canSave = true;
let celebration = 0;
let milestoneRow;
let deadlineTimer;
let theme;

try {
  const savedTheme = localStorage.getItem(themeKey);
  if (savedTheme === 'light' || savedTheme === 'dark') theme = savedTheme;
} catch {
  // Follow the system theme if storage is unavailable.
}

function renderTheme() {
  const dark = theme ? theme === 'dark' : systemTheme.matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  themeToggle.setAttribute('aria-pressed', String(dark));
  document.querySelector('meta[name="theme-color"]').content = dark ? '#201721' : '#fbe8eb';
}

themeToggle.addEventListener('click', () => {
  theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  renderTheme();
  try {
    localStorage.setItem(themeKey, theme);
  } catch {
    // The theme still works for the current page.
  }
});
systemTheme.addEventListener('change', renderTheme);
renderTheme();

try {
  const saved = localStorage.getItem(storageKey);
  if (saved !== null) {
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed?.subjects)) throw new Error('Invalid saved data');
    state = parsed;
  }
} catch {
  canSave = false;
  storageError.hidden = false;
}

function save(change) {
  if (!canSave) return false;
  const next = structuredClone(state);
  change(next);
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    storageError.hidden = false;
    return false;
  }
  storageError.hidden = true;
  state = next;
  return true;
}

function showForm(form, button, visible) {
  form.hidden = !visible;
  button.setAttribute('aria-expanded', String(visible));
  (visible ? form.elements.name : button).focus();
}

function bindForm(form, button) {
  button.addEventListener('click', () => showForm(form, button, form.hidden));
  form.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') showForm(form, button, false);
  });
  form.elements.name.addEventListener('input', () => form.elements.name.setCustomValidity(''));
}

function readName(form) {
  const input = form.elements.name;
  const name = input.value.trim();
  if (!name) {
    input.setCustomValidity('Введите название.');
    input.reportValidity();
  }
  return name;
}

function subjectIn(data, id) {
  return data.subjects.find((subject) => subject.id === id);
}

function fragmentElement(template) {
  return document.querySelector(template).content.firstElementChild.cloneNode(true);
}

function taskIn(data, subjectId, taskId) {
  return subjectIn(data, subjectId).tasks.find((task) => task.id === taskId);
}

function readTask(form) {
  const name = readName(form);
  const deadline = form.elements.due.value;
  const due = deadline ? new Date(deadline).getTime() : null;
  const minutes = form.elements.minutes.valueAsNumber;
  if (!name || (due !== null && !Number.isFinite(due))) return null;
  if (!Number.isSafeInteger(minutes) || minutes < 1) return null;
  return { name, due, minutes };
}

function localDateTime(timestamp) {
  const date = new Date(timestamp);
  return new Date(timestamp - date.getTimezoneOffset() * 60000).toISOString().slice(0, -8);
}

const editForm = fragmentElement('#task-form-template');
const editSave = editForm.querySelector('button');
const editCancel = document.createElement('button');
const editError = document.createElement('p');
let editing;
editSave.textContent = 'Сохранить';
editCancel.type = 'button';
editCancel.textContent = 'Отмена';
editError.className = 'form-error';
editError.setAttribute('role', 'alert');
editError.textContent = 'Не удалось сохранить задачу.';
editError.hidden = true;
editForm.append(editCancel, editError);
editDialog.append(editForm);
editCancel.addEventListener('click', () => editDialog.close());
editForm.elements.name.addEventListener('input', () => editForm.elements.name.setCustomValidity(''));
editForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const fields = readTask(editForm);
  if (!fields) return;
  const { subjectId, taskId, dueValue } = editing;
  if (!save((data) => {
    const task = taskIn(data, subjectId, taskId);
    if (editForm.elements.due.value === dueValue) fields.due = task.due;
    Object.assign(task, fields);
  })) {
    editError.hidden = false;
    return;
  }
  editDialog.close();
  render();
});

function editTask(subjectId, taskId) {
  const task = taskIn(state, subjectId, taskId);
  const { name, due, minutes } = editForm.elements;
  name.setCustomValidity('');
  name.value = task.name;
  due.value = Number.isFinite(task.due) ? localDateTime(task.due) : '';
  minutes.value = task.minutes;
  editing = { subjectId, taskId, dueValue: due.value };
  editError.hidden = true;
  editDialog.showModal();
  name.focus();
}

function createSubject(subject) {
  const card = fragmentElement('#subject-template');
  const summary = card.querySelector('summary');
  const taskList = card.querySelector('.task-list');
  const form = fragmentElement('#task-form-template');
  const addTask = card.querySelector('.add-task');
  const finish = card.querySelector('.finish');
  const deleteSubject = card.querySelector('.delete-subject');
  card.querySelector('.subject-name').textContent = subject.name;
  form.id = `tasks-${subject.id}`;
  form.classList.add('task-form');
  form.hidden = true;
  card.querySelector('.subject-body').append(form);
  addTask.setAttribute('aria-controls', form.id);
  bindForm(form, addTask);

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const fields = readTask(form);
    if (!fields) return;
    const task = { id: Date.now() + '-' + Math.random().toString(36).slice(2), ...fields, done: false };
    if (!save((data) => subjectIn(data, subject.id).tasks.push(task))) return;
    form.reset();
    showForm(form, addTask, false);
    render();
  });

  finish.addEventListener('click', () => {
    const ids = subjectIn(state, subject.id).tasks.filter((task) => !task.done).map((task) => task.id);
    if (!ids.length) return;
    if (!save((data) => {
      for (const task of subjectIn(data, subject.id).tasks) task.done = true;
      data.undo = { subjectId: subject.id, ids };
    })) return;
    celebrate(subject.id, ids[ids.length - 1]);
    render();
    undoButton.focus();
  });

  deleteSubject.addEventListener('click', () => {
    const current = subjectIn(state, subject.id);
    const message = current.tasks.length
      ? `Удалить предмет «${current.name}» и все его задачи?`
      : `Удалить предмет «${current.name}»?`;
    if (!window.confirm(message)) return;
    if (!save((data) => {
      data.subjects = data.subjects.filter((item) => item.id !== subject.id);
      if (data.undo?.subjectId === subject.id) data.undo = null;
    })) return;

    const neighbor = card.nextElementSibling || card.previousElementSibling;
    card.remove();
    subjectViews.delete(subject.id);
    render();
    (neighbor?.querySelector('summary') || addSubject).focus();
  });

  subjectList.append(card);
  const view = {
    card, summary, taskList, finish,
    deadline: card.querySelector('.deadline'),
    count: card.querySelector('.task-count'),
    empty: card.querySelector('.no-tasks'),
    tasks: new Map(),
  };
  subjectViews.set(subject.id, view);
  return view;
}

function createTask(subjectId, task, view, index) {
  const row = fragmentElement('#task-template');
  const checkbox = row.querySelector('input');
  const time = row.querySelector('time');
  const noDeadline = document.createElement('span');
  noDeadline.textContent = 'Без дедлайна';
  time.after(noDeadline);
  const edit = row.querySelector('.edit-task');
  const remove = row.querySelector('.delete-task');
  edit.addEventListener('click', () => editTask(subjectId, task.id));
  remove.addEventListener('click', () => {
    if (!save((data) => {
      const tasks = subjectIn(data, subjectId).tasks;
      const index = tasks.findIndex((item) => item.id === task.id);
      const [removed] = tasks.splice(index, 1);
      data.undo = { subjectId, removed, index };
    })) return;
    if (milestoneRow === row) clearCelebration();
    row.remove();
    view.tasks.delete(task.id);
    render();
    undoButton.focus();
  });
  checkbox.addEventListener('change', () => {
    const done = checkbox.checked;
    const saved = save((data) => {
      taskIn(data, subjectId, task.id).done = done;
      if (data.undo?.subjectId === subjectId && data.undo.ids) {
        data.undo.ids = data.undo.ids.filter((id) => id !== task.id);
        if (!data.undo.ids.length) data.undo = null;
      }
    });
    if (saved && done) celebrate(subjectId, task.id);
    render();
  });
  view.taskList.insertBefore(row, view.taskList.children[index] || null);
  const taskView = {
    row, checkbox, time, noDeadline, edit, remove,
    name: row.querySelector('.task-name'),
    minutes: row.querySelector('.minutes'),
    late: row.querySelector('.late'),
  };
  view.tasks.set(task.id, taskView);
  return taskView;
}

function render() {
  clearTimeout(deadlineTimer);
  const now = Date.now();
  let nextDeadline = Infinity;
  document.querySelector('#empty').hidden = state.subjects.length > 0;
  for (const subject of state.subjects) {
    const view = subjectViews.get(subject.id) || createSubject(subject);
    let pending = 0;
    let nearest = Infinity;
    for (const [index, task] of subject.tasks.entries()) {
      const taskView = view.tasks.get(task.id) || createTask(subject.id, task, view, index);
      const hasDeadline = Number.isFinite(task.due);
      const late = !task.done && hasDeadline && task.due <= now;
      taskView.name.textContent = task.name;
      taskView.minutes.textContent = `${task.minutes} мин`;
      taskView.time.hidden = !hasDeadline;
      taskView.noDeadline.hidden = hasDeadline;
      if (hasDeadline) {
        taskView.time.dateTime = new Date(task.due).toISOString();
        taskView.time.textContent = dateFormat.format(task.due);
      }
      taskView.edit.setAttribute('aria-label', `Изменить задачу «${task.name}»`);
      taskView.remove.setAttribute('aria-label', `Удалить задачу «${task.name}»`);
      taskView.checkbox.checked = task.done;
      taskView.row.classList.toggle('is-done', task.done);
      taskView.late.hidden = !late;
      if (!task.done) pending++;
      if (!task.done && hasDeadline && !late) nearest = Math.min(nearest, task.due);
    }
    nextDeadline = Math.min(nextDeadline, nearest);
    view.deadline.textContent = Number.isFinite(nearest)
      ? `Ближайший дедлайн · ${dateFormat.format(nearest)}`
      : 'Предстоящих дедлайнов нет';
    view.count.textContent = `${pending}/${subject.tasks.length}`;
    view.count.classList.toggle('is-done', pending === 0 && subject.tasks.length > 0);
    view.finish.disabled = pending === 0;
    view.empty.hidden = subject.tasks.length > 0;
  }
  if (Number.isFinite(nextDeadline)) {
    deadlineTimer = setTimeout(render, Math.min(2147483647, Math.max(0, nextDeadline - Date.now())));
  }
  undoBar.hidden = !state.undo;
  let message = '';
  if (state.undo) {
    message = state.undo.removed
      ? `Удалена задача «${state.undo.removed.name}»`
      : `Закрыто задач: ${state.undo.ids.length}`;
  }
  if (undoMessage.textContent !== message) undoMessage.textContent = message;
  const pending = hasOpenTasks();
  if (pending && milestoneRow) clearCelebration();
  renderPet(pending);
}

bindForm(subjectForm, addSubject);
subjectForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const name = readName(subjectForm);
  if (!name) return;
  const id = Date.now() + '-' + Math.random().toString(36).slice(2);
  if (!save((data) => data.subjects.push({ id, name, tasks: [] }))) return;
  subjectForm.reset();
  showForm(subjectForm, addSubject, false);
  render();
  subjectViews.get(id).summary.focus();
});

undoButton.addEventListener('click', () => {
  if (!state.undo) return;
  const { subjectId, ids, removed, index } = state.undo;
  if (!save((data) => {
    const { tasks } = subjectIn(data, subjectId);
    if (removed) {
      tasks.splice(index, 0, removed);
    } else {
      for (const task of tasks) {
        if (ids.includes(task.id)) task.done = false;
      }
    }
    data.undo = null;
  })) return;
  clearCelebration();
  render();
  const view = subjectViews.get(subjectId);
  if (removed) {
    view.card.open = true;
    view.tasks.get(removed.id).checkbox.focus();
  } else {
    view.summary.focus();
  }
});

function hasOpenTasks() {
  return state.subjects.some((subject) => subject.tasks.some((task) => !task.done));
}

function clearCelebration() {
  clearTimeout(celebration);
  celebration = 0;
  milestoneRow?.classList.remove('milestone');
  milestoneRow = undefined;
  delete pet.dataset.celebration;
}

function celebrate(subjectId, taskId) {
  clearCelebration();
  const allDone = !hasOpenTasks();
  if (allDone) {
    milestoneRow = subjectViews.get(subjectId).tasks.get(taskId).row;
    milestoneRow.classList.add('milestone');
  }
  pet.dataset.celebration = allDone ? 'all' : 'task';
  celebration = setTimeout(() => {
    clearCelebration();
    renderPet(hasOpenTasks());
  }, allDone ? 1800 : 850);
}

const sprite = [
  '..##.......##..',
  '..#p#.....#p#..',
  '..#pp#####pp#..',
  '..#ccccccccc#..',
  '.#ccccccccccc#.',
  '.#ccccccccccc#.',
  '.#pcccccccccp#.',
  '..#ccccccccc#..',
  '...#########...',
  '...#ccccccc#..#',
  '..#ccccccccc##c',
  '..#cc#ccc#cc#c#',
  '...###########.',
];

function renderPet(pending) {
  const status = milestoneRow ? 'Все задачи закрыты!' : celebration ? 'Котик радуется!' : pending ? 'Котик рядом' : 'Котик дремлет';
  if (petStatus.textContent !== status) petStatus.textContent = status;
  if (!cat) return;
  cat.clearRect(0, 0, 32, 22);
  const colors = { '#': '#6a3b56', p: '#dc8ba3', c: '#fff8e5' };
  const top = celebration ? 3 : 6;
  sprite.forEach((row, y) => [...row].forEach((pixel, x) => {
    if (pixel === '.') return;
    cat.fillStyle = colors[pixel];
    cat.fillRect(x + 8, y + top, 1, 1);
  }));
  cat.fillStyle = colors['#'];
  cat.fillRect(15, top + 6, 1, 1);
  for (const x of [12, 18]) {
    if (celebration) {
      cat.fillRect(x, top + 4, 1, 1);
      cat.fillRect(x - 1, top + 5, 1, 1);
      cat.fillRect(x + 1, top + 5, 1, 1);
    } else {
      cat.fillRect(x, top + 5, pending ? 1 : 2, pending ? 2 : 1);
    }
  }
  cat.font = 'bold 7px monospace';
  if (celebration) {
    cat.fillStyle = colors.p;
    cat.fillText('♥', 25, 7);
  } else if (!pending) {
    cat.fillText('z', 24, 8);
    cat.fillText('Z', 27, 5);
  }
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) render();
});
render();
