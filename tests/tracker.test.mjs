import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compareTaskOrder, completeTaskWithUndo, deleteTask, editTask, exportBackup, finishSubject, mergeSubjects,
  readBackup, readTracker, recordPastDefenses, renameSubject, setTaskReady, toggleTask, undoLatest, undoWindowMs,
} from '../src/entities/tracker/model.ts';

const pending = { id: 'one', name: 'Лабораторная', due: null, minutes: 60, done: false };
const finished = { id: 'two', name: 'Конспект', due: 1796156100000, minutes: 25, done: true };
const subject = { id: 'statistics', name: 'Статистика', tasks: [pending, finished] };
const state = { subjects: [subject], undo: null };

test('orders open tasks by deadline with undated tasks and completed tasks last', () => {
  const soon = { ...pending, id: 'soon', due: finished.due + 2000 };
  const earlier = { ...soon, id: 'earlier', due: soon.due - 1000 };
  const sameDeadline = { ...earlier, id: 'same-deadline' };
  const tasks = [pending, finished, soon, earlier, sameDeadline];

  assert.deepEqual([...tasks].sort(compareTaskOrder), [earlier, sameDeadline, soon, pending, finished]);
});

test('reads existing storage and restores only tasks affected by bulk completion', () => {
  const saved = readTracker(JSON.stringify({ subjects: [{ ...subject, tasks: [{ ...pending, done: true }, finished] }],
    undo: { subjectId: subject.id, ids: [pending.id] } }));
  assert.deepEqual(undoLatest(saved), state);

  const closed = finishSubject(state, subject, [pending.id]);
  assert.equal(toggleTask(closed, subject.id, pending.id, false).undo, null);
});

test('edit and deletion undo preserve time, deadline, completion and task order', () => {
  const edited = editTask(state, subject.id, finished.id, { name: 'Отчёт', due: null, minutes: 90 });
  assert.equal(edited.subjects[0].tasks[1].done, true);
  const removed = deleteTask(edited, edited.subjects[0], finished.id);
  assert.deepEqual(undoLatest(readTracker(JSON.stringify(removed))), edited);
});

test('undo expires ten seconds after deletion or bulk completion, including after reload', () => {
  const now = 1000;
  const expiresAt = now + 10_000;
  assert.equal(undoWindowMs, 10_000);

  for (const changed of [deleteTask(state, subject, pending.id, now), finishSubject(state, subject, [pending.id], now)]) {
    const stored = JSON.stringify(changed);
    assert.equal(changed.undo.expiresAt, expiresAt);
    assert.deepEqual(undoLatest(readTracker(stored, expiresAt - 1), expiresAt - 1), state);
    assert.deepEqual(readTracker(stored, expiresAt), { ...changed, undo: null });
    assert.deepEqual(undoLatest(changed, expiresAt), { ...changed, undo: null });
  }
});

test('quick completion can be undone without affecting other tasks', () => {
  const completed = completeTaskWithUndo(state, subject.id, pending.id, 1000);
  assert.equal(completed.subjects[0].tasks[0].done, true);
  assert.equal(completeTaskWithUndo(completed, subject.id, pending.id, 2000), completed);
  assert.deepEqual(undoLatest(completed, 3000), state);
});

test('a task awaiting defense stays open and can be restored by reopening or undo', () => {
  const ready = setTaskReady(state, subject.id, pending.id, true);
  assert.deepEqual(ready.subjects[0].tasks[0], { ...pending, ready: true });
  assert.deepEqual(readBackup(exportBackup(ready.subjects)), ready.subjects);
  assert.deepEqual(readTracker(JSON.stringify(ready)), ready);

  const defended = completeTaskWithUndo(ready, subject.id, pending.id, 1000);
  assert.equal(defended.subjects[0].tasks[0].done, true);
  assert.equal(defended.subjects[0].tasks[0].defendedAt, 1000);
  assert.deepEqual(readBackup(exportBackup(defended.subjects)), defended.subjects);
  assert.deepEqual(undoLatest(defended, 2000), ready);
  assert.deepEqual(toggleTask(defended, subject.id, pending.id, false), ready);
  assert.equal(setTaskReady(ready, subject.id, pending.id, false).subjects[0].tasks[0].ready, false);
  assert.deepEqual(ready.subjects[0].tasks[1], finished);
});

test('batch marking past defenses affects only selected closed tasks and adds no date', () => {
  const second = { ...finished, id: 'three' };
  const original = { ...state, subjects: [{ ...subject, tasks: [pending, finished, second] }] };
  const changed = recordPastDefenses(original, [pending.id, finished.id].map((taskId) => ({ subjectId: subject.id, taskId })));
  assert.deepEqual(changed.subjects[0].tasks, [pending, { ...finished, ready: true }, second]);
  assert.deepEqual(readTracker(JSON.stringify(changed)), changed);
});

test('renaming a subject preserves its identity, tasks, scale and pending undo', () => {
  const rated = { ...subject, gradeScale: [{ min: 0, max: 100, label: 'Зачёт' }] };
  const before = completeTaskWithUndo({ ...state, subjects: [rated] }, rated.id, pending.id, 1000);
  const renamed = renameSubject(before, rated.id, 'Прикладная статистика');
  assert.deepEqual(renamed.subjects[0], { ...before.subjects[0], name: 'Прикладная статистика' });
  assert.deepEqual(readTracker(JSON.stringify(renamed), 1000), renamed);
});

test('backups preserve optional ratings and merge without overwriting local edits', () => {
  const rated = {
    ...subject,
    gradeScale: [{ min: 0, max: 59, label: 'Неудовлетворительно' }, { min: 60, max: 100, label: 'Зачтено' }],
    tasks: [{ ...pending, points: { max: 25, earned: null, forecast: 20 } }, finished],
  };
  assert.deepEqual(readBackup(exportBackup([rated])), [rated]);

  const local = { ...rated, tasks: [{ ...rated.tasks[0], name: 'Моя правка' }] };
  const merged = mergeSubjects([local], readBackup(exportBackup([rated])));
  assert.equal(merged[0].tasks[0].name, 'Моя правка');
  assert.equal(merged[0].tasks.length, 2);
  assert.deepEqual(mergeSubjects(merged, [rated]), merged);
});

test('rejects invalid dates, duplicate IDs and overlapping rating bands', () => {
  const invalid = [
    { ...subject, tasks: [{ ...pending, due: Number.MAX_SAFE_INTEGER }] },
    { ...subject, tasks: [pending, pending] },
    { ...subject, gradeScale: [{ min: 0, max: 80, label: 'A' }, { min: 60, max: 100, label: 'B' }] },
  ];
  assert.throws(() => readBackup(JSON.stringify({ format: 'hvostiki', version: 2, subjects: [] })));
  for (const entry of invalid) assert.throws(() => readBackup(exportBackup([entry])));
});
