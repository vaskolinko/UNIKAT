// Pomožne funkcije za preverjanje želenega datuma naročila šopka.
// Datumi so nizi v obliki YYYY-MM-DD, "danes" pa je koledarski dan
// v časovnem pasu Europe/Ljubljana, ne glede na časovni pas strežnika.

const TIME_ZONE = "Europe/Ljubljana";
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const ljubljanaDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function formatDateParts(year: number, month: number, day: number): string {
  return `${year}-${pad(month)}-${pad(day)}`;
}

function parseDateParts(value: string): { year: number; month: number; day: number } | null {
  const match = DATE_PATTERN.exec(value);

  if (!match) {
    return null;
  }

  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

// Vrne današnji datum (YYYY-MM-DD) po času Europe/Ljubljana.
export function getTodayInLjubljana(now: Date = new Date()): string {
  const parts = ljubljanaDateFormatter.formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;

  return `${year}-${month}-${day}`;
}

// Vrne zadnji dovoljeni datum: isti dan naslednjega koledarskega meseca.
// Če tega dne ni (npr. 31. 1. -> februar), vrne zadnji dan naslednjega meseca.
export function getMaxRequestedDate(today: string): string {
  const parts = parseDateParts(today);

  if (!parts) {
    throw new Error(`Neveljaven datum: ${today}`);
  }

  const nextMonthYear = parts.month === 12 ? parts.year + 1 : parts.year;
  const nextMonth = parts.month === 12 ? 1 : parts.month + 1;
  // Dan 0 naslednjega meseca je zadnji dan meseca nextMonth.
  const lastDayOfNextMonth = new Date(Date.UTC(nextMonthYear, nextMonth, 0)).getUTCDate();

  return formatDateParts(nextMonthYear, nextMonth, Math.min(parts.day, lastDayOfNextMonth));
}

// Preveri, da je vrednost niz v obliki YYYY-MM-DD in veljaven koledarski datum.
export function isValidDateString(value: unknown): value is string {
  if (typeof value !== "string") {
    return false;
  }

  const parts = parseDateParts(value);

  if (!parts) {
    return false;
  }

  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));

  return (
    date.getUTCFullYear() === parts.year &&
    date.getUTCMonth() === parts.month - 1 &&
    date.getUTCDate() === parts.day
  );
}

// Preveri, da je datum med danes in istim dnem naslednjega meseca (obe meji vključeni).
// Nizi YYYY-MM-DD se leksikografsko razvrstijo enako kot datumi.
export function isRequestedDateInRange(value: string, now: Date = new Date()): boolean {
  const today = getTodayInLjubljana(now);
  const maxDate = getMaxRequestedDate(today);

  return value >= today && value <= maxDate;
}
