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

function createSubject(subject) {
  const card = fragmentElement('#subject-template');
  const summary = card.querySelector('summary');
  const taskList = card.querySelector('.task-list');
  const form = card.querySelector('.task-form');
  const addTask = card.querySelector('.add-task');
  const finish = card.querySelector('.finish');
  const deleteSubject = card.querySelector('.delete-subject');
  card.querySelector('.subject-name').textContent = subject.name;
  form.id = `tasks-${subject.id}`;
  addTask.setAttribute('aria-controls', form.id);
  bindForm(form, addTask);

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = readName(form);
    if (!name) return;
    const deadline = form.elements.due.value;
    const due = deadline ? new Date(deadline).getTime() : null;
    const minutes = form.elements.minutes.valueAsNumber;
    if (due !== null && !Number.isFinite(due)) return;
    if (!Number.isSafeInteger(minutes) || minutes < 1) return;
    const task = { id: Date.now() + '-' + Math.random().toString(36).slice(2), name, due, minutes, done: false };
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

function createTask(subjectId, task, view) {
  const row = fragmentElement('#task-template');
  const checkbox = row.querySelector('input');
  const time = row.querySelector('time');
  row.querySelector('.task-name').textContent = task.name;
  row.querySelector('.minutes').textContent = `${task.minutes} мин`;
  if (Number.isFinite(task.due)) {
    time.dateTime = new Date(task.due).toISOString();
    time.textContent = dateFormat.format(task.due);
  } else {
    time.replaceWith('Без дедлайна');
  }
  checkbox.addEventListener('change', () => {
    const done = checkbox.checked;
    const saved = save((data) => {
      subjectIn(data, subjectId).tasks.find((item) => item.id === task.id).done = done;
      if (data.undo?.subjectId === subjectId) {
        data.undo.ids = data.undo.ids.filter((id) => id !== task.id);
        if (!data.undo.ids.length) data.undo = null;
      }
    });
    if (saved && done) celebrate(subjectId, task.id);
    render();
  });
  view.taskList.append(row);
  const taskView = { row, checkbox, late: row.querySelector('.late') };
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
    for (const task of subject.tasks) {
      const taskView = view.tasks.get(task.id) || createTask(subject.id, task, view);
      const hasDeadline = Number.isFinite(task.due);
      const late = !task.done && hasDeadline && task.due <= now;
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
  const message = state.undo ? `Закрыто задач: ${state.undo.ids.length}` : '';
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
  const { subjectId, ids } = state.undo;
  if (!save((data) => {
    for (const task of subjectIn(data, subjectId).tasks) {
      if (ids.includes(task.id)) task.done = false;
    }
    data.undo = null;
  })) return;
  clearCelebration();
  render();
  subjectViews.get(subjectId).summary.focus();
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
