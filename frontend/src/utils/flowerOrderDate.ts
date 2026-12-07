// Pomožne funkcije za datum naročila šopka.
// Pravila so enaka kot v backend/src/utils/flowerOrderDate.ts (frontend
// backend kode ne more uvoziti). Odločilno je preverjanje na strežniku.

const TIME_ZONE = "Europe/Ljubljana";
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})/;

const ljubljanaDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

// Vrne današnji datum (YYYY-MM-DD) po času Europe/Ljubljana.
export function getToday(now: Date = new Date()): string {
  const parts = ljubljanaDateFormatter.formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;

  return `${year}-${month}-${day}`;
}

// Vrne isti dan naslednjega meseca oziroma zadnji dan naslednjega meseca,
// če tega dne ni (npr. 31. 1. -> 28. 2.).
export function getMaxRequestedDate(today: string): string {
  const match = DATE_PATTERN.exec(today);

  if (!match) {
    throw new Error(`Neveljaven datum: ${today}`);
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const nextMonthYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const lastDayOfNextMonth = new Date(Date.UTC(nextMonthYear, nextMonth, 0)).getUTCDate();

  return `${nextMonthYear}-${pad(nextMonth)}-${pad(Math.min(day, lastDayOfNextMonth))}`;
}

// Iz "YYYY-MM-DD" ali ISO niza ("2026-12-24T00:00:00.000Z") vrne "24. 12. 2026".
// Bere samo prvih 10 znakov, zato časovni pas brskalnika datuma ne zamakne.
export function formatDate(value: string): string {
  const match = DATE_PATTERN.exec(value);

  if (!match) {
    return value;
  }

  return `${Number(match[3])}. ${Number(match[2])}. ${match[1]}`;
}
