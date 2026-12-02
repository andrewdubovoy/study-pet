import { useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { compareTaskOrder, formatPoints, summarizeRating, type Subject, type Task, type TaskFields } from '@/entities/tracker';
import { TaskForm } from '@/features/task-editor';
import { formatDeadline } from '@/shared/lib/dates';
import { RatingSummary } from './rating-summary';

export function subjectAnchor(subjectId: string) {
  return `subject-${subjectId}`;
}

export function taskAnchor(subjectId: string, taskId: string) {
  return `task-${JSON.stringify([subjectId, taskId])}`;
}

type Props = {
  subjects: Subject[];
  now: number;
  finalTask?: { subjectId: string; taskId: string };
  onAddSubject: (name: string) => boolean;
  onRenameSubject: (subject: Subject, name: string) => boolean;
  onAddTask: (subject: Subject, fields: TaskFields) => boolean;
  onEditTask: (subject: Subject, task: Task) => void;
  onToggleTask: (subject: Subject, task: Task, done: boolean) => void;
  onSetReady: (subject: Subject, task: Task, ready: boolean) => void;
  onDeleteTask: (subject: Subject, task: Task) => void;
  onFinish: (subject: Subject) => void;
  onDeleteSubject: (subject: Subject) => void;
  onEditScale: (subject: Subject) => void;
};

function SubjectNameForm({ initial, onSave, onCancel }: {
  initial?: string;
  onSave: (name: string) => boolean;
  onCancel: () => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const field = event.currentTarget.elements.namedItem('name') as HTMLInputElement;
    const name = field.value.trim();
    if (!name) {
      field.setCustomValidity('Введите название.');
      field.reportValidity();
      return;
    }
    if (onSave(name)) onCancel();
  }

  return <form className="editor" onSubmit={submit}
    onKeyDown={(event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancel();
      }
    }}>
    <label>Название предмета
      <input name="name" required maxLength={100} autoFocus defaultValue={initial} placeholder="Например, история"
        onInput={(event) => event.currentTarget.setCustomValidity('')} />
    </label>
    <button className="primary" type="submit">{initial ? 'Сохранить' : 'Добавить предмет'}</button>
    {initial && <button type="button" onClick={onCancel}>Отмена</button>}
  </form>;
}

function SubjectCard({ subject, now, finalTask, onAddTask, onEditTask, onToggleTask, onSetReady, onDeleteTask, onFinish, onDeleteSubject, onEditScale, onRenameSubject }:
  Omit<Props, 'subjects' | 'onAddSubject'> & { subject: Subject }) {
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const renameButton = useRef<HTMLButtonElement>(null);
  const taskList = useRef<HTMLUListElement>(null);
  const taskPositions = useRef(new Map<HTMLElement, number>());
  const formId = useId();
  const renameFormId = useId();
  const orderedTasks = [...subject.tasks].sort(compareTaskOrder);
  const pending = subject.tasks.filter((task) => !task.done);
  const readyCount = pending.filter((task) => task.ready).length;
  const total = subject.tasks.length;
  const completed = total - pending.length;
  const rating = summarizeRating(subject.tasks, subject.gradeScale);
  const nearest = pending.reduce((best, task) => task.due !== null && task.due > now ? Math.min(best, task.due) : best, Infinity);

  function measureTaskPositions() {
    const list = taskList.current;
    return new Map(list?.offsetParent
      ? Array.from(list.children, (child) => {
        const row = child as HTMLElement;
        return [row, row.offsetTop] as const;
      }) : []);
  }

  useLayoutEffect(() => {
    const previous = taskPositions.current;
    const positions = measureTaskPositions();
    taskPositions.current = positions;
    if (!matchMedia('(prefers-reduced-motion: no-preference)').matches) return;
    for (const [row, top] of positions) {
      const offset = (previous.get(row) ?? top) - top;
      if (offset) row.animate([{ transform: `translateY(${offset}px)` }, { transform: 'none' }],
        { duration: 260, easing: 'cubic-bezier(.2, .75, .25, 1)' });
    }
  }, [subject.tasks]);

  function closeForm() {
    setAdding(false);
    addButton.current?.focus();
  }

  return <details className="subject" id={subjectAnchor(subject.id)}
    onToggle={() => { taskPositions.current = measureTaskPositions(); }}>
    <summary>
      <span className="subject-info">
        <strong className="subject-name">{subject.name}</strong>
        <span className="deadline">{Number.isFinite(nearest)
          ? `Ближайший срок · ${formatDeadline(nearest)}` : 'Нет предстоящих сроков'}</span>
        {readyCount > 0 && <span className="subject-ready">Ждут защиты: {readyCount}</span>}
        {rating.grade && <span className="subject-grade">Прогноз · {rating.grade}</span>}
      </span>
      {total ? <span className={`subject-progress${pending.length ? '' : ' is-done'}`}>
        <strong>{pending.length ? `${pending.length} открыто` : 'Все готово'}</strong>
        <span className="subject-progress-track" role="img"
          aria-label={`Закрыто: ${completed}. Ждут защиты: ${readyCount}. Всего: ${total}.`}>
          <span className="subject-progress-closed" style={{ flexGrow: completed }} />
          <span className="subject-progress-ready" style={{ flexGrow: readyCount }} />
          <span className="subject-progress-open" style={{ flexGrow: pending.length - readyCount }} />
        </span>
        <small>{completed} из {total} закрыто</small>
      </span> : <span className="task-count">Нет задач</span>}
      <span className="chevron" aria-hidden="true" />
    </summary>
    <div className="subject-body">
      {(subject.gradeScale || rating.rated > 0) &&
        <RatingSummary subject={subject} rating={rating} onEdit={() => onEditScale(subject)} />}
      {total ? <ul className="task-list" ref={taskList}>{orderedTasks.map((task) => {
        const late = !task.done && task.due !== null && task.due <= now;
        const milestone = task.done && finalTask?.subjectId === subject.id && finalTask.taskId === task.id;
        const effectivePoints = task.points?.earned ?? task.points?.forecast;
        return <li key={task.id} className={`task${task.done ? ' is-done' : task.ready ? ' is-ready' : ''}${milestone ? ' milestone' : ''}`}>
          <label className="task-check">
            <input id={taskAnchor(subject.id, task.id)} type="checkbox" checked={task.done}
              aria-label={task.ready ? `${task.done ? 'Снять отметку о защите' : 'Отметить защиту'} «${task.name}»` : undefined}
              onChange={(event) => onToggleTask(subject, task, event.currentTarget.checked)} />
            <span className="task-name">{task.name}</span>
          </label>
          <div className="task-meta">
            {task.ready && <span className={`task-stage-badge ${task.done ? 'stage-protected' : 'stage-ready'}`}>
              {task.done ? 'Защищено' : 'Сделано · ждёт защиты'}
            </span>}
            {task.due === null ? <span>Без дедлайна</span>
              : <time dateTime={new Date(task.due).toISOString()}>{formatDeadline(task.due)}</time>}
            <span className="minutes">{task.minutes} мин</span>
            {task.points && <span className="task-points">
              <span>{task.points.earned !== null ? 'Получено' : task.points.forecast !== null ? 'Ожидается' : 'Максимум'} </span>
              {effectivePoints != null
                ? `${formatPoints(effectivePoints)} / ${formatPoints(task.points.max)}`
                : formatPoints(task.points.max)} балл.
            </span>}
            {late && <span className="late">Просрочено</span>}
          </div>
          <div className="task-actions">
            {!task.done && <div className="task-stage-actions">
              <button type="button" className="mark-ready"
                onClick={() => onSetReady(subject, task, !task.ready)}>{task.ready ? 'В работу' : 'Сделано'}</button>
              {task.ready && <button type="button" className="mark-protected"
                onClick={(event) => {
                  event.currentTarget.closest('.task')?.querySelector('input')?.focus({ preventScroll: true });
                  onToggleTask(subject, task, true);
                }}>Защитить</button>}
            </div>}
            <button type="button" className="edit-task task-icon" title="Изменить задачу" aria-label={`Изменить задачу «${task.name}»`}
              onClick={() => onEditTask(subject, task)}><span aria-hidden="true">✎</span></button>
            <button type="button" className="delete-task task-icon" title="Удалить задачу" aria-label={`Удалить задачу «${task.name}»`}
              onClick={() => onDeleteTask(subject, task)}><span aria-hidden="true">×</span></button>
          </div>
        </li>;
      })}</ul> : <p className="no-tasks">Задач пока нет.</p>}
      <div className="actions">
        <button ref={addButton} type="button" aria-expanded={adding} aria-controls={formId}
          onClick={() => setAdding(!adding)}>+ Задача</button>
        <button type="button" disabled={!pending.length} onClick={() => onFinish(subject)}>Закрыть все</button>
      </div>
      <div id={formId}>{adding && <TaskForm onCancel={closeForm} onSave={(fields) => {
        if (!onAddTask(subject, fields)) return false;
        closeForm();
        return true;
      }} />}</div>
      {!subject.gradeScale && rating.rated === 0 &&
        <button type="button" className="rating-entry" onClick={() => onEditScale(subject)}>Настроить шкалу оценок</button>}
      <details className="subject-settings" onToggle={(event) => { if (!event.currentTarget.open) setRenaming(false); }}>
        <summary>Настройки предмета <span className="chevron" aria-hidden="true" /></summary>
        <div className="settings-actions">
          <button type="button" ref={renameButton} aria-expanded={renaming} aria-controls={renameFormId}
            onClick={() => setRenaming(!renaming)}>Переименовать</button>
          <button type="button" className="delete-subject" onClick={() => onDeleteSubject(subject)}>Удалить предмет</button>
        </div>
        <div id={renameFormId}>{renaming && <SubjectNameForm initial={subject.name}
          onSave={(name) => onRenameSubject(subject, name)} onCancel={() => {
            setRenaming(false);
            renameButton.current?.focus();
          }} />}</div>
      </details>
    </div>
  </details>;
}

export function SubjectBoard({ subjects, onAddSubject, ...cardProps }: Props) {
  const [adding, setAdding] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const formId = useId();

  return <section className="subjects" aria-labelledby="subjects-title">
    <div className="section-heading">
      <h2 id="subjects-title" tabIndex={-1}>Предметы</h2>
      <button ref={addButton} id="add-subject" className="primary" type="button" aria-expanded={adding}
        aria-controls={formId} onClick={() => setAdding(!adding)}>+ Предмет</button>
    </div>
    <div id={formId}>{adding && <SubjectNameForm onSave={onAddSubject} onCancel={() => {
      setAdding(false);
      addButton.current?.focus();
    }} />}</div>
    {subjects.length === 0 && <p className="empty">Добавь предмет, чтобы записать свои первые задачи.</p>}
    {subjects.map((subject) => <SubjectCard key={subject.id} subject={subject} {...cardProps} />)}
  </section>;
}
