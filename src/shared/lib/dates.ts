const format = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' });

export function formatDeadline(timestamp: number) {
  return format.format(timestamp);
}

export function localDateTime(timestamp: number) {
  const date = new Date(timestamp);
  return new Date(timestamp - date.getTimezoneOffset() * 60000).toISOString().slice(0, -8);
}

export function endOfDay(now: number) {
  return new Date(now).setHours(24, 0, 0, 0);
}

const clockTime = new Intl.DateTimeFormat('ru-RU', { timeStyle: 'short' });

export function formatAgendaDeadline(timestamp: number, now: number) {
  const today = new Date(now).setHours(0, 0, 0, 0);
  const tomorrow = endOfDay(now);
  if (timestamp >= today && timestamp < tomorrow) return `Сегодня, ${clockTime.format(timestamp)}`;
  if (timestamp >= tomorrow && timestamp < endOfDay(tomorrow)) return `Завтра, ${clockTime.format(timestamp)}`;
  return formatDeadline(timestamp);
}
