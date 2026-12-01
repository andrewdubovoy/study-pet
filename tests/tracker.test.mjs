import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compareTaskOrder, deleteTask, editTask, exportBackup, finishSubject, mergeSubjects,
  readBackup, readTracker, toggleTask, undoLatest,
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
