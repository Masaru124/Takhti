import type { IsoDate } from '../types.js';

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  if ([4, 6, 9, 11].includes(month)) return 30;
  return 31;
}

export function buildIsoDate(year: number, month: number, day: number): IsoDate | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (year < 1900 || year > 2199) return null;
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

const MONTHS: Readonly<Record<string, number>> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

/**
 * Converts Excel 1900-epoch serial number to ISO YYYY-MM-DD (handles Lotus 1-2-3 leap bug).
 */
export function excelSerialToIso(serial: number): IsoDate | null {
  if (!Number.isFinite(serial) || serial < 1 || serial > 100_000) return null;
  const whole = Math.floor(serial);
  // Excel erroneously treats 1900-02-29 as serial 60.
  const offsetDays = whole >= 60 ? whole - 2 : whole - 1;
  const ms = Date.UTC(1900, 0, 1) + offsetDays * 86_400_000;
  const d = new Date(ms);
  return buildIsoDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/**
 * Parses Indian calendar dates safely without JS Date() timezone shifts.
 * Formats: YYYY-MM-DD, DD-MM-YYYY, DD/MM/YYYY, DD.MM.YYYY, DD-MM-YY, DD-MMM-YYYY, Excel serial.
 */
export function parseIndianDate(input: string | number | null | undefined): IsoDate | null {
  if (input === null || input === undefined) return null;
  if (typeof input === 'number') {
    return excelSerialToIso(input);
  }

  const s = input.trim();
  if (!s) return null;

  // Numeric Excel serial passed as string (e.g. "45658")
  if (/^\d{4,5}(?:\.\d+)?$/.test(s)) {
    const serial = Number(s);
    if (serial >= 20_000 && serial <= 80_000) {
      return excelSerialToIso(serial);
    }
  }

  // ISO YYYY-MM-DD (or YYYY/MM/DD or ISO datetime prefix)
  const isoMatch = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/.exec(s);
  if (isoMatch?.[1] && isoMatch[2] && isoMatch[3]) {
    return buildIsoDate(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  }

  // Indian DD-MM-YYYY / DD/MM/YYYY / DD.MM.YYYY / DD-MM-YY
  const dmyMatch = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/.exec(s);
  if (dmyMatch?.[1] && dmyMatch[2] && dmyMatch[3]) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    let year = Number(dmyMatch[3]);
    if (dmyMatch[3].length === 2) {
      year += year >= 70 ? 1900 : 2000;
    }
    return buildIsoDate(year, month, day);
  }

  // DD-MMM-YYYY / DD MMM YYYY / DD-MMM-YY
  const textMatch = /^(\d{1,2})[-\s/.]+([A-Za-z]{3,9})[-\s/.]+(\d{2}|\d{4})$/.exec(s);
  if (textMatch?.[1] && textMatch[2] && textMatch[3]) {
    const day = Number(textMatch[1]);
    const month = MONTHS[textMatch[2].toLowerCase()];
    if (!month) return null;
    let year = Number(textMatch[3]);
    if (textMatch[3].length === 2) {
      year += year >= 70 ? 1900 : 2000;
    }
    return buildIsoDate(year, month, day);
  }

  return null;
}

/** Returns Indian FY start year (e.g. "2026-04-01" -> 2026, "2027-03-31" -> 2026). */
export function getFinancialYearStartYear(date: IsoDate): number {
  const parts = date.split('-').map(Number);
  const year = parts[0] ?? 0;
  const month = parts[1] ?? 1;
  return month >= 4 ? year : year - 1;
}

export function isDateInFinancialYear(date: IsoDate, fyStartYear: number): boolean {
  const start = `${fyStartYear}-04-01`;
  const end = `${fyStartYear + 1}-03-31`;
  return date >= start && date <= end;
}
