export type GradeBand = { min: number; max: number; label: string };
export type TaskPoints = { max: number; earned: number | null; forecast: number | null };
export type TaskFields = { name: string; due: number | null; minutes: number; points?: TaskPoints };
export type Task = TaskFields & { id: string; done: boolean; ready?: boolean; defendedAt?: number };
export type Subject = { id: string; name: string; tasks: Task[]; gradeScale?: GradeBand[] };
type Undo = { subjectId: string; expiresAt: number } & ({ ids: string[] } | { removed: Task; index: number });
export type TrackerState = { subjects: Subject[]; undo: Undo | null };

export const storageKey = 'hvostiki-v1';
export const emptyState: TrackerState = { subjects: [], undo: null };
export const backupFormat = 'hvostiki';
export const undoWindowMs = 10_000;

export function compareTaskOrder(a: Task, b: Task) {
  if (a.done !== b.done) return a.done ? 1 : -1;
  if (a.done || a.due === b.due) return 0;
  if (a.due === null) return 1;
  if (b.due === null) return -1;
  return a.due - b.due;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isText(value: unknown, limit: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= limit;
}

function isScore(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function validPoints(value: unknown) {
  if (!isRecord(value) || !isScore(value.max)) return false;
  const max = value.max;
  return [value.earned, value.forecast].every((score) => score === null || (isScore(score) && score <= max));
}

export function isGradeScale(value: unknown): value is GradeBand[] {
  if (!Array.isArray(value) || !value.length) return false;
  if (!value.every((band): band is GradeBand => isRecord(band) && isScore(band.min) && isScore(band.max)
    && band.min <= band.max && isText(band.label, 100))) return false;
  const ordered = [...value].sort((a, b) => a.min - b.min);
  return ordered.every((band, index) => !index || ordered[index - 1].max < band.min);
}

function isTask(value: unknown): value is Task {
  return isRecord(value) && isText(value.id, 128) && isText(value.name, 160)
    && typeof value.done === 'boolean' && (value.ready === undefined || typeof value.ready === 'boolean')
    && typeof value.minutes === 'number'
    && Number.isSafeInteger(value.minutes) && value.minutes > 0
    && (value.due === null || (typeof value.due === 'number' && Number.isFinite(new Date(value.due).getTime())))
    && (value.defendedAt === undefined || (value.done === true && value.ready === true
      && typeof value.defendedAt === 'number' && Number.isFinite(new Date(value.defendedAt).getTime())))
    && (value.points === undefined || validPoints(value.points));
}

function uniqueIds(items: { id: string }[]) {
  return new Set(items.map((item) => item.id)).size === items.length;
}

function isSubject(value: unknown): value is Subject {
  return isRecord(value) && isText(value.id, 128) && isText(value.name, 100)
    && Array.isArray(value.tasks) && value.tasks.every(isTask) && uniqueIds(value.tasks)
    && (value.gradeScale === undefined || isGradeScale(value.gradeScale));
}

function parseSubjects(value: unknown): Subject[] {
  if (!Array.isArray(value) || !value.every(isSubject) || !uniqueIds(value)) {
    throw new Error('Некорректный список предметов или задач.');
  }
  return value;
}

export function readTracker(raw: string, now = Date.now()): TrackerState {
  const value: unknown = JSON.parse(raw);
  if (!isRecord(value)) throw new Error('Некорректные данные трекера.');
  const subjects = parseSubjects(value.subjects);
  const undo = value.undo;
  if (isRecord(undo) && typeof undo.subjectId === 'string') {
    const expiresAt = undo.expiresAt === undefined ? now + undoWindowMs : undo.expiresAt;
    if (typeof expiresAt !== 'number' || !Number.isSafeInteger(expiresAt) || expiresAt <= now) {
      return { subjects, undo: null };
    }
    const subject = subjects.find((item) => item.id === undo.subjectId);
    if (subject) {
      if (Array.isArray(undo.ids)) {
        const savedIds: unknown[] = undo.ids;
        const ids = subject.tasks.filter((task) => task.done && savedIds.includes(task.id)).map(({ id }) => id);
        if (ids.length) return { subjects, undo: { subjectId: subject.id, ids, expiresAt } };
      }
      const { removed, index } = undo;
      if (isTask(removed) && typeof index === 'number' && Number.isSafeInteger(index) && index >= 0
        && !subject.tasks.some(({ id }) => id === removed.id)) {
        return { subjects, undo: { subjectId: subject.id, removed, index, expiresAt } };
      }
    }
  }
  return { subjects, undo: null };
}

export function exportBackup(subjects: Subject[]) {
  return JSON.stringify({ format: backupFormat, version: 1, subjects }, null, 2);
}

export function readBackup(raw: string): Subject[] {
  const file: unknown = JSON.parse(raw);
  if (!isRecord(file) || file.format !== backupFormat || file.version !== 1) {
    throw new Error('Нужна резервная копия «Хвостиков» в формате JSON.');
  }
  return parseSubjects(file.subjects);
}

export function mergeSubjects(current: Subject[], incoming: Subject[]) {
  const merged = new Map(current.map((subject) => [subject.id, subject]));
  for (const subject of incoming) {
    const existing = merged.get(subject.id);
    if (!existing) {
      merged.set(subject.id, subject);
      continue;
    }
    const known = new Set(existing.tasks.map(({ id }) => id));
    merged.set(subject.id, {
      ...existing,
      gradeScale: existing.gradeScale ?? subject.gradeScale,
      tasks: [...existing.tasks, ...subject.tasks.filter(({ id }) => !known.has(id))],
    });
  }
  return [...merged.values()];
}

export function addSubject(state: TrackerState, name: string): TrackerState {
  return { ...state, subjects: [...state.subjects, { id: crypto.randomUUID(), name, tasks: [] }] };
}

function updateSubject(state: TrackerState, id: string, update: (subject: Subject) => Subject): TrackerState {
  return { ...state, subjects: state.subjects.map((subject) => subject.id === id ? update(subject) : subject) };
}

export function renameSubject(state: TrackerState, subjectId: string, name: string) {
  return updateSubject(state, subjectId, (subject) => ({ ...subject, name }));
}

export function setGradeScale(state: TrackerState, subjectId: string, gradeScale?: GradeBand[]) {
  return updateSubject(state, subjectId, (subject) => ({ ...subject, gradeScale }));
}

export function addTask(state: TrackerState, subjectId: string, fields: TaskFields) {
  return updateSubject(state, subjectId, (subject) => ({
    ...subject, tasks: [...subject.tasks, { ...fields, id: crypto.randomUUID(), done: false }],
  }));
}

export function editTask(state: TrackerState, subjectId: string, taskId: string, fields: TaskFields) {
  return updateSubject(state, subjectId, (subject) => ({
    ...subject, tasks: subject.tasks.map((task) => task.id === taskId ? { ...task, ...fields } : task),
  }));
}

function changeCompletion(task: Task, done: boolean, now: number): Task {
  if (task.done === done) return task;
  const { defendedAt, ...fields } = task;
  return done && task.ready ? { ...fields, done, defendedAt: now } : { ...fields, done };
}

export function toggleTask(state: TrackerState, subjectId: string, taskId: string, done: boolean, now = Date.now()) {
  const next = updateSubject(state, subjectId, (subject) => ({
    ...subject, tasks: subject.tasks.map((task) => task.id === taskId ? changeCompletion(task, done, now) : task),
  }));
  if (next.undo?.subjectId === subjectId && 'ids' in next.undo) {
    const ids = next.undo.ids.filter((id) => id !== taskId);
    next.undo = ids.length ? { ...next.undo, ids } : null;
  }
  return next;
}

export function setTaskReady(state: TrackerState, subjectId: string, taskId: string, ready: boolean) {
  return updateSubject(state, subjectId, (subject) => ({
    ...subject,
    tasks: subject.tasks.map((task) => task.id === taskId && !task.done ? { ...task, ready } : task),
  }));
}

export function recordPastDefenses(state: TrackerState, selected: { subjectId: string; taskId: string }[]): TrackerState {
  const bySubject = new Map<string, Set<string>>();
  for (const { subjectId, taskId } of selected) {
    const ids = bySubject.get(subjectId) ?? new Set<string>();
    ids.add(taskId);
    bySubject.set(subjectId, ids);
  }
  return { ...state, subjects: state.subjects.map((subject) => {
    const ids = bySubject.get(subject.id);
    if (!ids) return subject;
    return { ...subject, tasks: subject.tasks.map((task) =>
      ids.has(task.id) && task.done && !task.ready ? { ...task, ready: true } : task) };
  }) };
}

export function completeTaskWithUndo(state: TrackerState, subjectId: string, taskId: string, now = Date.now()): TrackerState {
  const task = state.subjects.find(({ id }) => id === subjectId)?.tasks.find(({ id }) => id === taskId);
  if (!task || task.done) return state;
  const next = toggleTask(state, subjectId, taskId, true, now);
  return { ...next, undo: { subjectId, ids: [taskId], expiresAt: now + undoWindowMs } };
}

export function finishSubject(state: TrackerState, subject: Subject, ids: string[], now = Date.now()) {
  const next = updateSubject(state, subject.id, (item) => ({
    ...item, tasks: item.tasks.map((task) => changeCompletion(task, true, now)),
  }));
  return { ...next, undo: { subjectId: subject.id, ids, expiresAt: now + undoWindowMs } };
}

export function deleteSubject(state: TrackerState, subjectId: string): TrackerState {
  return {
    subjects: state.subjects.filter(({ id }) => id !== subjectId),
    undo: state.undo?.subjectId === subjectId ? null : state.undo,
  };
}

export function deleteTask(state: TrackerState, subject: Subject, taskId: string, now = Date.now()) {
  const index = subject.tasks.findIndex(({ id }) => id === taskId);
  const removed = subject.tasks[index];
  if (!removed) return state;
  const next = updateSubject(state, subject.id, (item) => ({
    ...item, tasks: item.tasks.filter(({ id }) => id !== taskId),
  }));
  return { ...next, undo: { subjectId: subject.id, removed, index, expiresAt: now + undoWindowMs } };
}

export function undoLatest(state: TrackerState, now = Date.now()): TrackerState {
  const undo = state.undo;
  if (!undo) return state;
  if (undo.expiresAt <= now) return { ...state, undo: null };
  const next = updateSubject(state, undo.subjectId, (subject) => {
    const tasks = [...subject.tasks];
    if ('removed' in undo) {
      if (!tasks.some(({ id }) => id === undo.removed.id)) tasks.splice(undo.index, 0, undo.removed);
      return { ...subject, tasks };
    }
    return { ...subject, tasks: tasks.map((task) => undo.ids.includes(task.id) ? changeCompletion(task, false, now) : task) };
  });
  return { ...next, undo: null };
}
