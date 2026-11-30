/**
 * Lightweight 5-field cron expression parser, validator, and next-run evaluator.
 * Supports standard syntax: minute hour day-of-month month day-of-week
 * with wildcards, step intervals, single values, ranges (1-5), and lists (1,15).
 */

export interface CronPreset {
  label: string;
  expression: string;
  description: string;
}

export const CRON_PRESETS: CronPreset[] = [
  {
    label: "Daily at 9:00 AM",
    expression: "0 9 * * *",
    description: "Every day at 09:00 UTC",
  },
  {
    label: "Weekdays at 9:00 AM",
    expression: "0 9 * * 1-5",
    description: "Monday to Friday at 09:00 UTC",
  },
  {
    label: "Weekly (Monday 9:00 AM)",
    expression: "0 9 * * 1",
    description: "Every Monday at 09:00 UTC",
  },
  {
    label: "Monthly (1st at 9:00 AM)",
    expression: "0 9 1 * *",
    description: "1st of every month at 09:00 UTC",
  },
  {
    label: "Hourly",
    expression: "0 * * * *",
    description: "At minute 0 of every hour",
  },
];

function parseField(field: string, min: number, max: number): Set<number> | null {
  const trimmed = field.trim();
  if (!trimmed) return null;
  const out = new Set<number>();

  for (const part of trimmed.split(",")) {
    const seg = part.trim();
    if (!seg) return null;

    const [rangePart, stepPart] = seg.split("/");
    if (seg.split("/").length > 2) return null;

    let step = 1;
    if (stepPart !== undefined) {
      if (!/^\d+$/.test(stepPart)) return null;
      step = parseInt(stepPart, 10);
      if (step < 1) return null;
    }

    let start = min;
    let end = max;

    if (rangePart === "*") {
      start = min;
      end = max;
    } else if (rangePart.includes("-")) {
      const [aStr, bStr] = rangePart.split("-");
      if (!/^\d+$/.test(aStr) || !/^\d+$/.test(bStr)) return null;
      start = parseInt(aStr, 10);
      end = parseInt(bStr, 10);
      if (start < min || end > max || start > end) return null;
    } else {
      if (!/^\d+$/.test(rangePart)) return null;
      const val = parseInt(rangePart, 10);
      if (val < min || val > max) return null;
      start = val;
      end = stepPart !== undefined ? max : val;
    }

    for (let v = start; v <= end; v += step) {
      out.add(v);
    }
  }

  return out.size > 0 ? out : null;
}

export interface ParsedCron {
  minutes: Set<number>;
  hours: Set<number>;
  daysOfMonth: Set<number>;
  months: Set<number>;
  daysOfWeek: Set<number>;
  domWildcard: boolean;
  dowWildcard: boolean;
}

export function parseCron(expr: string): ParsedCron | null {
  const parts = String(expr || "")
    .trim()
    .split(/\s+/);
  if (parts.length !== 5) return null;

  const [mStr, hStr, domStr, monStr, dowStr] = parts;
  const minutes = parseField(mStr, 0, 59);
  const hours = parseField(hStr, 0, 23);
  const daysOfMonth = parseField(domStr, 1, 31);
  const months = parseField(monStr, 1, 12);
  // Allow 7 as Sunday alias, normalize to 0
  const rawDow = parseField(dowStr.replace(/\b7\b/g, "0"), 0, 6);

  if (!minutes || !hours || !daysOfMonth || !months || !rawDow) return null;

  return {
    minutes,
    hours,
    daysOfMonth,
    months,
    daysOfWeek: rawDow,
    domWildcard: domStr.trim() === "*",
    dowWildcard: dowStr.trim() === "*",
  };
}

export function isValidCron(expr: string): boolean {
  return parseCron(expr) !== null;
}

function matchesDay(parsed: ParsedCron, dom: number, dow: number): boolean {
  if (parsed.domWildcard && parsed.dowWildcard) return true;
  if (parsed.domWildcard) return parsed.daysOfWeek.has(dow);
  if (parsed.dowWildcard) return parsed.daysOfMonth.has(dom);
  return parsed.daysOfMonth.has(dom) || parsed.daysOfWeek.has(dow);
}

/**
 * Returns true if the given UTC Date (at minute resolution) matches `expr`.
 */
export function cronMatchesDate(expr: string, date: Date): boolean {
  const parsed = parseCron(expr);
  if (!parsed) return false;
  return (
    parsed.months.has(date.getUTCMonth() + 1) &&
    matchesDay(parsed, date.getUTCDate(), date.getUTCDay()) &&
    parsed.hours.has(date.getUTCHours()) &&
    parsed.minutes.has(date.getUTCMinutes())
  );
}

/**
 * Compute the next UTC Date strictly after `from` matching `expr`.
 * Searches up to 366 days ahead; returns null if invalid or unmatchable (e.g. Feb 31).
 */
export function nextCronRun(expr: string, from: Date = new Date()): Date | null {
  const parsed = parseCron(expr);
  if (!parsed) return null;

  const candidate = new Date(from.getTime());
  candidate.setUTCSeconds(0, 0);
  candidate.setUTCMinutes(candidate.getUTCMinutes() + 1);

  const maxIterations = 366 * 24 * 60;
  for (let i = 0; i < maxIterations; i++) {
    const month = candidate.getUTCMonth() + 1;
    if (!parsed.months.has(month)) {
      candidate.setUTCMonth(candidate.getUTCMonth() + 1, 1);
      candidate.setUTCHours(0, 0, 0, 0);
      continue;
    }

    const dom = candidate.getUTCDate();
    const dow = candidate.getUTCDay();
    if (!matchesDay(parsed, dom, dow)) {
      candidate.setUTCDate(candidate.getUTCDate() + 1);
      candidate.setUTCHours(0, 0, 0, 0);
      continue;
    }

    const hour = candidate.getUTCHours();
    if (!parsed.hours.has(hour)) {
      candidate.setUTCHours(candidate.getUTCHours() + 1, 0, 0, 0);
      continue;
    }

    const minute = candidate.getUTCMinutes();
    if (!parsed.minutes.has(minute)) {
      candidate.setUTCMinutes(candidate.getUTCMinutes() + 1, 0, 0);
      continue;
    }

    return candidate;
  }

  return null;
}

export function describeCron(expr: string): string {
  const clean = String(expr || "").trim();
  const preset = CRON_PRESETS.find((p) => p.expression === clean);
  if (preset) return preset.label;
  if (!isValidCron(clean)) return "Invalid cron schedule";
  return `Cron (${clean})`;
}
