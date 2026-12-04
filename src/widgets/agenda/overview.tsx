import { formatWorkload, type AgendaFilter, type Plan } from './plan';

export function AgendaOverview({ plan, selected, onSelect, defenseCelebration }: {
  plan: Plan;
  selected: AgendaFilter;
  onSelect: (filter: AgendaFilter) => void;
  defenseCelebration?: number;
}) {
  const cards = [
    { key: 'today', label: 'Сдать сегодня', note: plan.todayMinutes ? formatWorkload(plan.todayMinutes) : '' },
    { key: 'late', label: 'Просрочено', note: '' },
    { key: 'ready', label: 'Ждут защиты', note: '' },
    { key: 'defended', label: 'Защищено', note: plan.defendedToday ? `+${plan.defendedToday} сегодня` : '' },
  ] as const;

  return <section className="agenda-overview" aria-label="Сводка по задачам">
    {cards.map(({ key, label, note }) => (
      <button key={key} type="button" className={`overview-card overview-${key}`}
        aria-pressed={selected === key} aria-controls="agenda" onClick={() => onSelect(selected === key ? 'all' : key)}>
        <strong className={`overview-number${key === 'defended' && defenseCelebration ? ' number-celebrating' : ''}`}
          key={key === 'defended' ? defenseCelebration : key}>{plan.counts[key]}</strong>
        <span className="overview-label">{label}</span>
        {note && <small className="overview-note">{note}{key === 'today' ? ' работы' : ''}</small>}
      </button>
    ))}
  </section>;
}
