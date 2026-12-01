import { formatPoints, summarizeRating, type Subject } from '@/entities/tracker';

export function RatingSummary({ subject, rating, onEdit }: {
  subject: Subject;
  rating: ReturnType<typeof summarizeRating>;
  onEdit: () => void;
}) {
  const missing = rating.rated - rating.included;
  const withoutPoints = subject.tasks.length - rating.rated;
  return <section className="rating-panel" aria-label="Рейтинг по предмету">
    <div className="rating-heading">
      <strong>Рейтинг</strong>
      <button type="button" className="rating-scale-button" onClick={onEdit}>{subject.gradeScale ? 'Изменить шкалу' : 'Задать шкалу'}</button>
    </div>
    {rating.rated > 0 ? <>
      <dl className="rating-figures">
        <div><dt>Получено</dt><dd>{formatPoints(rating.actual)}</dd></div>
        <div><dt>Прогноз</dt><dd>{rating.included ? formatPoints(rating.projected) : '—'}</dd></div>
        <div><dt>Максимум</dt><dd>{formatPoints(rating.maximum)}</dd></div>
      </dl>
      {subject.gradeScale && rating.included > 0 && <p className="rating-estimate">
        {rating.grade ? <>Прогноз оценки · <strong>{rating.grade}</strong></> : 'Введённые баллы вне диапазонов шкалы'}
      </p>}
      {(missing > 0 || withoutPoints > 0) && <p className="rating-note">
        {missing > 0 && <>Без факта и прогноза: {missing}.</>}
        {missing > 0 && withoutPoints > 0 && ' '}
        {withoutPoints > 0 && <>Без максимума: {withoutPoints}.</>}
      </p>}
    </> : <p className="rating-note">Добавь баллы при создании или редактировании задачи.</p>}
  </section>;
}
