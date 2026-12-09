import type { LiveBroadcast } from "@/store/studentHome/studentHomeApi";

/** Academy local time. Broadcast timestamps from the API have no offset. */
const ACADEMY_OFFSET = "+02:00";
const HIDE_AFTER_MS = 2 * 60 * 60 * 1000;

export function parseAcademyDateTime(value: string): number {
  const trimmed = value.trim();
  if (!trimmed) return Number.NaN;
  const normalized = trimmed.replace(" ", "T");
  const withOffset = /[zZ]|[+-]\d{2}:?\d{2}$/.test(normalized)
    ? normalized
    : `${normalized}${ACADEMY_OFFSET}`;
  return Date.parse(withOffset);
}

/** Hijri (Umm al-Qura) date as YYYY-MM-DD for a Gregorian YYYY-MM-DD. */
export function gregorianToHijri(gregorian: string): string {
  const date = new Date(`${gregorian}T12:00:00${ACADEMY_OFFSET}`);
  if (Number.isNaN(date.getTime())) return "";

  const parts = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Africa/Cairo",
  }).formatToParts(date);

  const year = parts.find((part) => part.type === "year")?.value.replace(/\D/g, "") ?? "";
  const month = parts.find((part) => part.type === "month")?.value ?? "";
  const day = parts.find((part) => part.type === "day")?.value ?? "";
  if (!year || !month || !day) return "";
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

/** `20:00` → `8:00 مساءً`, `09:15` → `9:15 صباحًا`. */
export function formatClockPeriod(startTime: string, lang: string): string {
  const match = startTime.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return startTime.trim();

  const hour = Number(match[1]);
  const minutes = match[2];
  if (!Number.isInteger(hour) || hour > 23) return startTime.trim();

  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  const period =
    lang === "en" ? (hour < 12 ? "AM" : "PM") : hour < 12 ? "صباحًا" : "مساءً";
  return `${hour12}:${minutes} ${period}`;
}

/** Weekday name for a Gregorian YYYY-MM-DD in the academy timezone. */
export function gregorianWeekday(gregorian: string, lang: string): string {
  const date = new Date(`${gregorian}T12:00:00${ACADEMY_OFFSET}`);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(lang === "en" ? "en" : "ar-EG", {
    weekday: "long",
    timeZone: "Africa/Cairo",
  }).format(date);
}

export function isBroadcastAnnouncementOpen(
  broadcast: LiveBroadcast,
  now = Date.now(),
): boolean {
  if (!broadcast.isVisible) return false;
  const start = parseAcademyDateTime(broadcast.startsAt);
  if (Number.isNaN(start)) return true;
  return now < start + HIDE_AFTER_MS;
}

export function youtubeEmbedSrc(broadcast: LiveBroadcast): string {
  const id = broadcast.youtubeVideoId.trim();
  if (/^[A-Za-z0-9_-]{6,}$/.test(id)) {
    return `https://www.youtube.com/embed/${id}`;
  }

  try {
    const url = new URL(broadcast.embedUrl);
    const host = url.hostname.replace(/^www\./, "");
    if (
      (host === "youtube.com" || host === "youtube-nocookie.com") &&
      url.pathname.startsWith("/embed/")
    ) {
      return url.toString();
    }
  } catch {
    return "";
  }

  return "";
}
