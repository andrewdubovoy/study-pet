import { formatWorkload, type AgendaFilter, type Plan } from './plan';

export function AgendaOverview({ plan, selected, onSelect }: {
  plan: Plan;
  selected: AgendaFilter;
  onSelect: (filter: AgendaFilter) => void;
}) {
  const cards = [
    { key: 'today', label: 'Сдать сегодня', note: plan.todayMinutes ? formatWorkload(plan.todayMinutes) : '' },
    { key: 'late', label: 'Просрочено', note: '' },
    { key: 'ready', label: 'Ждут защиты', note: '' },
  ] as const;

  return <section className="agenda-overview" aria-label="Сводка по задачам">
    {cards.map(({ key, label, note }) => (
      <button key={key} type="button" className={`overview-card overview-${key}`}
        aria-pressed={selected === key} aria-controls="agenda" onClick={() => onSelect(selected === key ? 'all' : key)}>
        <strong className="overview-number">{plan.counts[key]}</strong>
        <span className="overview-label">{label}</span>
        {note && <small className="overview-note">{note} работы</small>}
      </button>
    ))}
  </section>;
}
