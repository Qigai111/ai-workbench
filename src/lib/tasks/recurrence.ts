export function weekdayForDate(date: string): number {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  return day === 0 ? 7 : day;
}

export function addCalendarDays(date: string, amount: number): string {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + amount);
  return value.toISOString().slice(0, 10);
}

export function datesInRange(from: string, to: string): string[] {
  const dates: string[] = [];
  for (let current = from; current <= to; current = addCalendarDays(current, 1)) dates.push(current);
  return dates;
}

export function weeklyOccurrences(weekdays: number[], from: string, to: string): string[] {
  const selected = new Set(weekdays);
  return datesInRange(from, to).filter((date) => selected.has(weekdayForDate(date)));
}
