const istDateTimePartsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function toIstDateTimeLocal(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const parts = istDateTimePartsFormatter.formatToParts(date);
  const lookup = new Map<string, string>();
  for (const part of parts) {
    if (part.type !== 'literal') {
      lookup.set(part.type, part.value);
    }
  }

  const year = lookup.get('year');
  const month = lookup.get('month');
  const day = lookup.get('day');
  const hour = lookup.get('hour');
  const minute = lookup.get('minute');

  if (!year || !month || !day || !hour || !minute) {
    return '';
  }

  return `${year}-${month}-${day}T${hour}:${minute}`;
}

export function fromIstDateTimeLocal(value: string): string | null {
  const trimmed = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(trimmed);
  if (!match) {
    return null;
  }

  const [, yearStr, monthStr, dayStr, hourStr, minuteStr] = match;
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const hour = Number(hourStr);
  const minute = Number(minuteStr);

  if (month < 1 || month > 12 || hour > 23 || minute > 59) {
    return null;
  }

  const checkDate = new Date(Date.UTC(year, month - 1, day, hour, minute));
  if (
    checkDate.getUTCFullYear() !== year ||
    checkDate.getUTCMonth() !== month - 1 ||
    checkDate.getUTCDate() !== day ||
    checkDate.getUTCHours() !== hour ||
    checkDate.getUTCMinutes() !== minute
  ) {
    return null;
  }

  return `${yearStr}-${monthStr}-${dayStr}T${hourStr}:${minuteStr}:00.000+05:30`;
}
