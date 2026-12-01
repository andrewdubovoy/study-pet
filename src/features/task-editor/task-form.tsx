import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { TaskFields } from '@/entities/tracker';
import { localDateTime } from '@/shared/lib/dates';

type Props = {
  initial?: TaskFields;
  onSave: (fields: TaskFields) => boolean;
  onCancel: () => void;
};

export function TaskForm({ initial, onSave, onCancel }: Props) {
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
        if (event.key === 'Escape' && !initial) onCancel();
      }}>
      <label className="task-name-field">Название задачи
        <input name="name" required maxLength={160} autoFocus defaultValue={initial?.name}
          placeholder="Что нужно сделать?" onInput={(event) => event.currentTarget.setCustomValidity('')} />
      </label>
      <label>Дата и время сдачи (необязательно)
        <input name="due" type="datetime-local" defaultValue={dueValue} />
      </label>
      <label>Оценка, мин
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
      {initial && <button type="button" onClick={onCancel}>Отмена</button>}
      {saveError && <p className="form-error" role="alert">Не удалось сохранить задачу.</p>}
    </form>
  );
}

export function EditTaskDialog(props: Props & { initial: TaskFields }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    if (element) (element.querySelector('input') as HTMLInputElement).focus();
    return () => { element?.close(); };
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby="edit-task-title"
      onCancel={(event) => { event.preventDefault(); props.onCancel(); }}>
      <h2 id="edit-task-title">Изменить задачу</h2>
      <TaskForm {...props} />
    </dialog>
  );
}
