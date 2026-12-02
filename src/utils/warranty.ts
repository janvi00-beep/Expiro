import type { CurrencyCode, Product, WarrantyDurationUnit, WarrantyStatus } from '../types';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDate(dateStr: string): boolean {
  if (!ISO_DATE_RE.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function daysInMonthUtc(year: number, monthIndex0: number): number {
  return new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
}

/**
 * Calculates warranty expiry date accurately across month lengths and leap years.
 * Example: 2026-12-01 + 2 years -> 2028-12-01
 */
export function calculateWarrantyExpiryDate(
  startDate: string,
  value: number,
  unit: WarrantyDurationUnit
): string {
  if (!isValidIsoDate(startDate) || unit === 'none' || unit === 'custom' || value <= 0) {
    return '';
  }

  const [y, m, d] = startDate.split('-').map(Number);
  const intVal = Math.max(0, Math.floor(value));
  if (intVal === 0) return '';

  if (unit === 'days') {
    const dt = new Date(Date.UTC(y, m - 1, d + intVal));
    return formatUtcDate(dt);
  }

  if (unit === 'months') {
    const totalMonths = (y * 12 + (m - 1)) + intVal;
    const targetYear = Math.floor(totalMonths / 12);
    const targetMonth = totalMonths % 12;
    const clampedDay = Math.min(d, daysInMonthUtc(targetYear, targetMonth));
    return formatUtcDate(new Date(Date.UTC(targetYear, targetMonth, clampedDay)));
  }

  if (unit === 'years') {
    const targetYear = y + intVal;
    const targetMonth = m - 1;
    const clampedDay = Math.min(d, daysInMonthUtc(targetYear, targetMonth));
    return formatUtcDate(new Date(Date.UTC(targetYear, targetMonth, clampedDay)));
  }

  return '';
}

function formatUtcDate(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDaysRemaining(expiryDate: string, referenceDate?: Date): number | null {
  if (!isValidIsoDate(expiryDate)) return null;
  const [ey, em, ed] = expiryDate.split('-').map(Number);
  const ref = referenceDate ?? new Date();
  const todayUtc = Date.UTC(ref.getFullYear(), ref.getMonth(), ref.getDate());
  const expiryUtc = Date.UTC(ey, em - 1, ed);
  return Math.round((expiryUtc - todayUtc) / 86400000);
}

export function computeWarrantyStatus(expiryDate: string, referenceDate?: Date): WarrantyStatus {
  const remaining = getDaysRemaining(expiryDate, referenceDate);
  if (remaining === null) return 'No Warranty';
  if (remaining < 0) return 'Expired';
  if (remaining <= 30) return 'Expiring Soon';
  return 'Active';
}

export function formatDurationLabel(
  value: number,
  unit: WarrantyDurationUnit,
  expiryDate?: string
): string {
  if (unit === 'none') return 'No warranty info';
  if (unit === 'custom') return expiryDate ? `Until ${formatDisplayDate(expiryDate)}` : 'Custom date';
  if (!value || value <= 0) return 'No warranty info';
  const singular = unit.slice(0, -1);
  return `${value} ${value === 1 ? singular : unit}`;
}

export function formatDisplayDate(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) return 'Not specified';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDaysRemainingLabel(daysRemaining: number | null): string {
  if (daysRemaining === null) return 'No expiry set';
  if (daysRemaining < 0) {
    const abs = Math.abs(daysRemaining);
    return `Expired ${abs} ${abs === 1 ? 'day' : 'days'} ago`;
  }
  if (daysRemaining === 0) return 'Expires today';
  if (daysRemaining === 1) return '1 day left';
  return `${daysRemaining} days left`;
}

export function formatCurrency(amount: number, currency: CurrencyCode | string = 'INR'): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const code = (currency || 'INR').toUpperCase();
  const locale = code === 'INR' ? 'en-IN' : 'en-US';
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: code,
      maximumFractionDigits: safeAmount % 1 === 0 ? 0 : 2,
    }).format(safeAmount);
  } catch {
    return `${code} ${safeAmount.toLocaleString()}`;
  }
}

export function generateIcsCalendarForProduct(product: Product): string {
  if (!isValidIsoDate(product.warrantyExpiryDate)) return '';
  const intervals = product.reminderIntervals?.length
    ? product.reminderIntervals
    : [30, 15, 7, 3, 1, 0];

  const [ey, em, ed] = product.warrantyExpiryDate.split('-').map(Number);
  const events: string[] = [];

  for (const offsetDays of intervals) {
    const reminderDt = new Date(Date.UTC(ey, em - 1, ed - offsetDays));
    const yyyymmdd = formatUtcDate(reminderDt).replace(/-/g, '');
    const nextDt = new Date(Date.UTC(reminderDt.getUTCFullYear(), reminderDt.getUTCMonth(), reminderDt.getUTCDate() + 1));
    const nextYyyymmdd = formatUtcDate(nextDt).replace(/-/g, '');
    const uid = `duewise-${product.id}-${offsetDays}@duewise.app`;
    const summary =
      offsetDays === 0
        ? `DueWise: ${product.productName} warranty expires today`
        : `DueWise: ${product.productName} warranty expires in ${offsetDays} ${offsetDays === 1 ? 'day' : 'days'}`;
    const desc = `Product: ${product.productName}${product.brand ? ` (${product.brand})` : ''}\\nExpiry Date: ${formatDisplayDate(product.warrantyExpiryDate)}\\nSeller: ${product.sellerName || 'N/A'}`;

    events.push(
      [
        'BEGIN:VEVENT',
        `UID:${uid}`,
        `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').split('.')[0]}Z`,
        `DTSTART;VALUE=DATE:${yyyymmdd}`,
        `DTEND;VALUE=DATE:${nextYyyymmdd}`,
        `SUMMARY:${summary}`,
        `DESCRIPTION:${desc}`,
        'BEGIN:VALARM',
        'TRIGGER:PT9H',
        'ACTION:DISPLAY',
        `DESCRIPTION:${summary}`,
        'END:VALARM',
        'END:VEVENT',
      ].join('\r\n')
    );
  }

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//DueWise//Smart Warranty Tracker//EN',
    'CALSCALE:GREGORIAN',
    ...events,
    'END:VCALENDAR',
  ].join('\r\n');
}
