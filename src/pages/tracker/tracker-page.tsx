import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  addSubject, addTask, completeTaskWithUndo, deleteSubject, deleteTask, editTask, finishSubject, mergeSubjects,
  recordPastDefenses, renameSubject, setGradeScale, setTaskReady, toggleTask, undoLatest, undoWindowMs, useTracker, type Subject, type Task, type TaskFields, type TrackerState,
} from '@/entities/tracker';
import { DataTransfer } from '@/features/data-transfer';
import { GradeScaleDialog } from '@/features/grade-scale';
import { EditTaskDialog, QuickTaskDialog } from '@/features/task-editor';
import { ThemeToggle } from '@/features/theme';
import { endOfDay } from '@/shared/lib/dates';
import { Agenda, AgendaOverview, buildPlan, type AgendaFilter } from '@/widgets/agenda';
import { Pet } from '@/widgets/pet';
import { SubjectBoard, subjectAnchor, taskAnchor } from '@/widgets/subject-board';

type Celebration = { kind: 'all' | 'task'; subjectId: string; taskId: string; cycle: number; defense: boolean };
type Focus = { subjectId: string; taskId?: string } | { target: 'undo' | 'add-subject' };
type Undo = NonNullable<TrackerState['undo']>;
const dayStamp = new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });

function UndoToast({ undo, onUndo }: { undo: Undo; onUndo: () => void }) {
  const [remaining] = useState(() => Math.max(0, Math.min(undoWindowMs, undo.expiresAt - Date.now())));
  const timing = {
    '--undo-window': `${undoWindowMs}ms`,
    '--undo-remaining': `${remaining}ms`,
  } as CSSProperties;

  return <div className="undo-bar" style={timing}>
    <span id="undo-message" role="status">{'removed' in undo
      ? `Удалена задача «${undo.removed.name}»` : `Закрыто задач: ${undo.ids.length}`}</span>
    <button id="undo" type="button" onClick={onUndo}>Отменить</button>
  </div>;
}

function useClock(subjects: Subject[]) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    let next = endOfDay(now);
    for (const { tasks } of subjects) {
      for (const { done, due } of tasks) {
        if (!done && due !== null && due > now) next = Math.min(next, due);
      }
    }
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, next - Date.now()));
    function onShow() {
      if (!document.hidden) setNow(Date.now());
    }
    document.addEventListener('visibilitychange', onShow);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onShow);
    };
  }, [now, subjects]);
  return { now, refresh: () => setNow(Date.now()) };
}

export function TrackerPage() {
  const { data, error, commit, expireUndo } = useTracker();
  const { subjects, undo } = data;
  const { now, refresh } = useClock(subjects);
  const [editing, setEditing] = useState<{ subject: Subject; task: Task }>();
  const [quickAdding, setQuickAdding] = useState(false);
  const [recentSubject, setRecentSubject] = useState<string>();
  const [addedTask, setAddedTask] = useState<string>();
  const [scaleSubjectId, setScaleSubjectId] = useState<string>();
  const [celebration, setCelebration] = useState<Celebration>();
  const [focus, setFocus] = useState<Focus>();
  const [agendaFilter, setAgendaFilter] = useState<AgendaFilter>('all');
  const [agendaQuery, setAgendaQuery] = useState('');
  const cycle = useRef(0);
  const plan = useMemo(() => buildPlan(subjects, now), [subjects, now]);
  const pending = plan.counts.all > 0;
  const completed = useMemo(() => subjects.reduce((total, { tasks }) => total + tasks.filter(({ done }) => done).length, 0), [subjects]);
  const scaleSubject = subjects.find(({ id }) => id === scaleSubjectId);
  const currentCelebration = celebration?.kind === 'all' && pending ? undefined : celebration;

  useEffect(() => {
    if (!currentCelebration) return;
    const timer = setTimeout(() => setCelebration(undefined), currentCelebration.kind === 'all' ? 1800 : 850);
    return () => clearTimeout(timer);
  }, [currentCelebration]);

  useEffect(() => {
    if (!addedTask) return;
    const timer = setTimeout(() => setAddedTask(undefined), 4500);
    return () => clearTimeout(timer);
  }, [addedTask]);

  useEffect(() => {
    if (!undo) return;
    function dismiss() {
      if (!undo || Date.now() < undo.expiresAt || !expireUndo(undo)) return;
      if (document.activeElement?.id === 'undo') {
        document.getElementById(subjectAnchor(undo.subjectId))?.querySelector('summary')?.focus();
      }
    }
    const timer = setTimeout(dismiss, Math.max(0, undo.expiresAt - Date.now()));
    document.addEventListener('visibilitychange', dismiss);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', dismiss);
    };
  }, [undo, expireUndo]);

  useEffect(() => {
    if (!focus) return;
    if ('target' in focus) {
      document.getElementById(focus.target)?.focus();
    } else {
      const card = document.getElementById(subjectAnchor(focus.subjectId)) as HTMLDetailsElement | null;
      if (card && focus.taskId) {
        card.open = true;
        const checkbox = document.getElementById(taskAnchor(focus.subjectId, focus.taskId));
        checkbox?.focus({ preventScroll: true });
        checkbox?.scrollIntoView({ block: 'center' });
      } else {
        card?.querySelector('summary')?.focus();
      }
    }
  }, [focus]);

  function save(change: (data: TrackerState) => TrackerState) {
    const next = commit(change);
    if (next) refresh();
    return next;
  }

  function createTask(subjectId: string, fields: TaskFields) {
    if (!save((current) => addTask(current, subjectId, fields))) return false;
    setCelebration(undefined);
    setRecentSubject(subjectId);
    return true;
  }

  function celebrate(next: TrackerState, subjectId: string, taskId: string, defense: boolean) {
    const allDone = next.subjects.every(({ tasks }) => tasks.every(({ done }) => done));
    setCelebration({ kind: allDone ? 'all' : 'task', subjectId, taskId, cycle: ++cycle.current, defense });
  }

  function setTaskDone(subject: Subject, task: Task, done: boolean) {
    const next = save((current) => toggleTask(current, subject.id, task.id, done));
    if (!next) return false;
    if (done) celebrate(next, subject.id, task.id, Boolean(task.ready));
    else setCelebration(undefined);
    return true;
  }

  function completeFromAgenda(subject: Subject, task: Task) {
    const next = save((current) => completeTaskWithUndo(current, subject.id, task.id));
    if (!next) return false;
    celebrate(next, subject.id, task.id, Boolean(task.ready));
    return true;
  }

  function closeSubject(subject: Subject) {
    const ids = subject.tasks.filter(({ done }) => !done).map(({ id }) => id);
    const taskId = ids.at(-1);
    if (!taskId) return;
    const next = save((current) => finishSubject(current, subject, ids));
    if (next) {
      celebrate(next, subject.id, taskId, subject.tasks.some(({ ready, done }) => ready && !done));
      setFocus({ target: 'undo' });
    }
  }

  function removeSubject(subject: Subject) {
    const message = subject.tasks.length ? `Удалить предмет «${subject.name}» и все его задачи?`
      : `Удалить предмет «${subject.name}»?`;
    if (!window.confirm(message)) return;
    if (!save((current) => deleteSubject(current, subject.id))) return;
    if (celebration?.subjectId === subject.id) setCelebration(undefined);
    const index = subjects.findIndex(({ id }) => id === subject.id);
    const neighbor = subjects[index + 1] ?? subjects[index - 1];
    setFocus(neighbor ? { subjectId: neighbor.id } : { target: 'add-subject' });
  }

  return <>
    <main className="notebook">
      <div className="toolbar">
        <nav className="page-nav" aria-label="Разделы трекера">
          <a href="#agenda-title">Задачи</a>
          <a href="#subjects-title">Предметы</a>
        </nav>
        <ThemeToggle />
      </div>
      <Pet date={dayStamp.format(now)} pending={pending} completed={completed}
        celebration={currentCelebration?.kind} cycle={currentCelebration?.cycle} />
      {error && <p className="storage-error" role="alert">{error}</p>}
      {subjects.length > 0 && <AgendaOverview plan={plan} selected={agendaFilter}
        defenseCelebration={currentCelebration?.defense ? currentCelebration.cycle : undefined} onSelect={(filter) => {
        setAgendaFilter(filter);
        setAgendaQuery('');
        const heading = document.getElementById('agenda-title');
        heading?.focus({ preventScroll: true });
        heading?.scrollIntoView({ block: 'start' });
      }} />}
      <div className="workspace">
      <Agenda hasSubjects={subjects.length > 0} plan={plan} filter={agendaFilter} onFilter={setAgendaFilter}
        query={agendaQuery} onSearch={setAgendaQuery} now={now} onReveal={(subjectId, taskId) => setFocus({ subjectId, taskId })}
        onRecordPastDefenses={(selected) => Boolean(save((current) => recordPastDefenses(current, selected)))}
        onComplete={completeFromAgenda} addedTask={addedTask} onAddTask={() => {
          setAddedTask(undefined);
          setQuickAdding(true);
        }} />
      <SubjectBoard subjects={subjects} now={now} finalTask={currentCelebration?.kind === 'all' ? currentCelebration : undefined}
        onAddSubject={(name) => {
          const next = save((current) => addSubject(current, name));
          const added = next?.subjects.at(-1);
          if (!added) return false;
          setFocus({ subjectId: added.id });
          return true;
        }}
        onRenameSubject={(subject, name) => Boolean(save((current) => renameSubject(current, subject.id, name)))}
        onAddTask={(subject, fields) => createTask(subject.id, fields)}
        onEditTask={(subject, task) => setEditing({ subject, task })}
        onToggleTask={setTaskDone}
        onSetReady={(subject, task, ready) => save((current) => setTaskReady(current, subject.id, task.id, ready))}
        onDeleteTask={(subject, task) => {
          if (!save((current) => deleteTask(current, subject, task.id))) return;
          if (celebration?.subjectId === subject.id && celebration.taskId === task.id) setCelebration(undefined);
          setFocus({ target: 'undo' });
        }}
        onFinish={closeSubject} onDeleteSubject={removeSubject} onEditScale={(subject) => setScaleSubjectId(subject.id)} />
      </div>
      <DataTransfer subjects={subjects} onImport={(incoming) => {
        const next = save((current) => ({ ...current, subjects: mergeSubjects(current.subjects, incoming) }));
        if (next) setCelebration(undefined);
        return Boolean(next);
      }} />
    </main>
    {undo && <UndoToast key={undo.expiresAt} undo={undo} onUndo={() => {
      const clickedAt = Date.now();
      if (clickedAt >= undo.expiresAt || !save((current) => undoLatest(current, clickedAt))) return;
      setCelebration(undefined);
      setFocus({ subjectId: undo.subjectId, taskId: 'removed' in undo ? undo.removed.id : undo.ids.length === 1 ? undo.ids[0] : undefined });
    }} />}
    {editing && <EditTaskDialog initial={editing.task} onCancel={() => setEditing(undefined)}
      onSave={(fields) => {
        if (!save((current) => editTask(current, editing.subject.id, editing.task.id, fields))) return false;
        setEditing(undefined);
        return true;
      }} />}
    {quickAdding && <QuickTaskDialog subjects={subjects} preferredSubject={recentSubject}
      onCancel={() => setQuickAdding(false)} onSave={(subjectId, fields) => {
        if (!createTask(subjectId, fields)) return false;
        setAddedTask(fields.name);
        setQuickAdding(false);
        return true;
      }} />}
    {scaleSubject && <GradeScaleDialog subject={scaleSubject.name} current={scaleSubject.gradeScale}
      onCancel={() => setScaleSubjectId(undefined)} onSave={(scale) => {
        if (!save((current) => setGradeScale(current, scaleSubject.id, scale))) return false;
        setScaleSubjectId(undefined);
        return true;
      }} />}
  </>;
}
