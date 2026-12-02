import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { Subject, TaskFields } from '@/entities/tracker';
import { localDateTime } from '@/shared/lib/dates';

type Props = {
  initial?: TaskFields;
  onSave: (fields: TaskFields) => boolean;
  onCancel: () => void;
  mode?: 'inline' | 'dialog';
  subjectField?: ReactNode;
};

export function TaskForm({ initial, onSave, onCancel, mode = 'inline', subjectField }: Props) {
  const [saveError, setSaveError] = useState(false);
  const [pointsError, setPointsError] = useState('');
  const pointsDisclosure = useRef<HTMLDetailsElement>(null);
  const dueValue = initial?.due != null ? localDateTime(initial.due) : '';

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const nameInput = form.elements.namedItem('name') as HTMLInputElement;
    const dueInput = form.elements.namedItem('due') as HTMLInputElement;
    const minutes = (form.elements.namedItem('minutes') as HTMLInputElement).valueAsNumber;
    const name = nameInput.value.trim();
    if (!name) {
      nameInput.setCustomValidity('Введите название.');
      nameInput.reportValidity();
      return;
    }
    const due = initial && dueInput.value === dueValue ? initial.due
      : dueInput.value ? new Date(dueInput.value).getTime() : null;
    if (due !== null && !Number.isFinite(due)) return;
    if (!Number.isSafeInteger(minutes) || minutes < 1) return;
    const max = form.querySelector<HTMLInputElement>('[name="points-max"]')!.valueAsNumber;
    const earned = form.querySelector<HTMLInputElement>('[name="points-earned"]')!.valueAsNumber;
    const forecast = form.querySelector<HTMLInputElement>('[name="points-forecast"]')!.valueAsNumber;
    const hasMaximum = Number.isFinite(max);
    let points: TaskFields['points'];
    if (hasMaximum) {
      points = { max, earned: Number.isFinite(earned) ? earned : null, forecast: Number.isFinite(forecast) ? forecast : null };
    }
    if ((!hasMaximum && (Number.isFinite(earned) || Number.isFinite(forecast))) || earned > max || forecast > max) {
      if (pointsDisclosure.current) pointsDisclosure.current.open = true;
      setPointsError(hasMaximum ? 'Полученный и ожидаемый баллы должны быть не выше максимума.' : 'Укажи максимальный балл.');
      return;
    }
    setPointsError('');
    setSaveError(!onSave({ name, due, minutes, points }));
  }

  return (
    <form className="editor task-form" onSubmit={submit}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && mode === 'inline') onCancel();
      }}>
      {subjectField}
      <label className="task-name-field">Название задачи
        <input name="name" required maxLength={160} autoFocus defaultValue={initial?.name}
          placeholder="Что нужно сделать?" onInput={(event) => event.currentTarget.setCustomValidity('')} />
      </label>
      <label>Когда сдать (если есть срок)
        <input name="due" type="datetime-local" defaultValue={dueValue} />
      </label>
      <label>Сколько времени нужно, мин
        <input name="minutes" type="number" inputMode="numeric" min={1} max={Number.MAX_SAFE_INTEGER}
          step={1} required defaultValue={initial?.minutes ?? 60} />
      </label>
      <details className="task-points-form" ref={pointsDisclosure} open={Boolean(initial?.points)}>
        <summary>Баллы за задачу</summary>
        <div className="points-fields" onInput={() => setPointsError('')}
          onInvalid={() => { if (pointsDisclosure.current) pointsDisclosure.current.open = true; }}>
          <label>Максимум<input name="points-max" type="number" min={0} step="any"
            defaultValue={initial?.points?.max} /></label>
          <label>Получено<input name="points-earned" type="number" min={0} step="any"
            defaultValue={initial?.points?.earned ?? undefined} /></label>
          <label>Ожидается<input name="points-forecast" type="number" min={0} step="any"
            defaultValue={initial?.points?.forecast ?? undefined} /></label>
          {pointsError && <p className="form-error" role="alert">{pointsError}</p>}
        </div>
      </details>
      <button className="primary" type="submit">{initial ? 'Сохранить' : 'Добавить задачу'}</button>
      {mode === 'dialog' && <button type="button" onClick={onCancel}>Отмена</button>}
      {saveError && <p className="form-error" role="alert">Не удалось сохранить задачу.</p>}
    </form>
  );
}

function TaskDialog({ title, children, onCancel }: { title: string; children: ReactNode; onCancel: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    element?.showModal();
    element?.querySelector<HTMLInputElement>('input[name="name"]')?.focus();
    return () => {
      element?.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby="task-dialog-title"
      onCancel={(event) => { event.preventDefault(); onCancel(); }}>
      <h2 id="task-dialog-title">{title}</h2>
      {children}
    </dialog>
  );
}

export function EditTaskDialog(props: Props & { initial: TaskFields }) {
  return <TaskDialog title="Изменить задачу" onCancel={props.onCancel}>
    <TaskForm {...props} mode="dialog" />
  </TaskDialog>;
}

export function QuickTaskDialog({ subjects, preferredSubject, onSave, onCancel }: {
  subjects: Subject[];
  preferredSubject?: string;
  onSave: (subjectId: string, fields: TaskFields) => boolean;
  onCancel: () => void;
}) {
  const [picked, setPicked] = useState(preferredSubject);
  const subjectId = subjects.find(({ id }) => id === picked)?.id ?? subjects[0]?.id ?? '';
  return <TaskDialog title="Новая задача" onCancel={onCancel}>
    <TaskForm mode="dialog" onCancel={onCancel} onSave={(fields) => Boolean(subjectId) && onSave(subjectId, fields)}
      subjectField={<label className="task-name-field">Предмет
        <select name="subject" required value={subjectId} onChange={(event) => setPicked(event.currentTarget.value)}>
          {subjects.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>} />
  </TaskDialog>;
}
