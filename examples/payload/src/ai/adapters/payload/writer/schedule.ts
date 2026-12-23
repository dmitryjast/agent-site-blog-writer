// When the article agent suggests topics. The server's cron only wakes it up every hour; the
// days and the hour come from Settings → AI, in Spanish time all year round.

export const WEEKDAYS = [
  { value: 'mon', label: 'Monday' },
  { value: 'tue', label: 'Tuesday' },
  { value: 'wed', label: 'Wednesday' },
  { value: 'thu', label: 'Thursday' },
  { value: 'fri', label: 'Friday' },
  { value: 'sat', label: 'Saturday' },
  { value: 'sun', label: 'Sunday' },
] as const

export type Weekday = (typeof WEEKDAYS)[number]['value']
export type Schedule = { days: Weekday[]; everyWeeks: number; hour: number }

const TIME_ZONE = 'Europe/Madrid'
const HOUR_MS = 3_600_000
const DAY_MS = 24 * HOUR_MS
const MONDAY = Date.UTC(1970, 0, 5) // weeks are counted from here
/** A run missed while the server was down is made up for within this time, then left out */
const LATE_HOURS = 6

/** The scheduled moment that has just come, or null. The same moment gives the same date */
export function dueSlot({ days, everyWeeks, hour }: Schedule, now: Date): Date | null {
  const thisHour = Math.floor(now.getTime() / HOUR_MS) * HOUR_MS
  for (let late = 0; late < LATE_HOURS; late++) {
    const slot = new Date(thisHour - late * HOUR_MS)
    const local = localTime(slot)
    const day = Math.floor((local.day - MONDAY) / DAY_MS)
    const week = Math.floor(day / 7)
    if (
      local.hour === hour &&
      days.includes(WEEKDAYS[day % 7].value) &&
      week % Math.max(1, everyWeeks) === 0
    ) {
      return slot
    }
  }
  return null
}

function localTime(date: Date): { day: number; hour: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: TIME_ZONE,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      hourCycle: 'h23',
    })
      .formatToParts(date)
      .map(({ type, value }) => [type, Number(value)]),
  )
  return { day: Date.UTC(parts.year, parts.month - 1, parts.day), hour: parts.hour }
}
