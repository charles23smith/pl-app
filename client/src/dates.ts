// Calendar dates (#73) as "2026-12-15" strings, the same as the API. Read as UTC midnights, so the phone's
// time zone never shifts a day. Shown in a short, fixed form: "Wed 16 Dec".

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] // getUTCDay order
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const pad = (n: number) => String(n).padStart(2, '0')

// The date on this phone, in its own time zone: what "today" means to the person holding it.
export function localToday(now = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

function utc(date: string): Date {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

// "2026-12-16" → "Wed 16 Dec"
export function formatDate(date: string): string {
  const d = utc(date)
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
}
