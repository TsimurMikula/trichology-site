// Когда напомнить о докупке (N26): день выкупа + дни курса − 7. День — по Минску (UTC+3).
const MINSK_OFFSET_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const LEAD_DAYS = 7;

export type Reminder = { kind: 'date'; date: string } | { kind: 'manual' };

/**
 * Курс считается по самой короткой позиции, у которой известны `daysPerUnit`:
 * докупать надо, когда кончается первое. Ни у одной нет — друг напомнит вручную.
 */
export const remindAt = (
  lines: readonly { productId: string; units: number }[],
  products: readonly { id: string; daysPerUnit: number | null }[],
  redeemedAt: Date,
): Reminder => {
  const courses = lines.flatMap((line) => {
    const perUnit = products.find((p) => p.id === line.productId)?.daysPerUnit ?? null;
    return perUnit !== null && line.units > 0 ? [perUnit * line.units] : [];
  });
  if (courses.length === 0) return { kind: 'manual' };
  const days = Math.max(0, Math.min(...courses) - LEAD_DAYS);
  const at = new Date(redeemedAt.getTime() + MINSK_OFFSET_MS + days * DAY_MS);
  return { kind: 'date', date: at.toISOString().slice(0, 10) };
};
