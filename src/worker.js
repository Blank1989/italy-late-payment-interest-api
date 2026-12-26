// Italy/EU Invoice Due Date & Late Payment Interest API
// Statutory late-payment interest for commercial transactions under
// Italian Legislative Decree 231/2002 (implementing EU Directive 2011/7/EU):
// ECB main refinancing rate in force on 1 Jan / 1 Jul + 8 percentage points,
// simple daily interest (actual/365), plus the EUR 40 fixed recovery sum.
// Rates table: MEF communications in Gazzetta Ufficiale, per half-year.

const RATES = [
  // [from, ecbReferenceRate]  late rate = reference + 8 (agri-food +12)
  ["2016-07-01", 0.00],
  ["2023-01-01", 2.50],
  ["2023-07-01", 4.00],
  ["2024-01-01", 4.50],
  ["2024-07-01", 4.25],
  ["2025-01-01", 3.15],
  ["2025-07-01", 2.15],
  ["2026-01-01", 2.15],
  ["2026-07-01", 2.40],
];
const LAST_KNOWN_UNTIL = "2026-12-31";
const FIXED_RECOVERY_EUR = 40;

function parseDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || "")) return null;
  const d = new Date(s + "T00:00:00Z");
  // Reject rollover dates JS would silently shift (e.g. 2026-02-30, 2026-13-01).
  return isNaN(d) || d.toISOString().slice(0, 10) !== s ? null : d;
}
const fmt = (d) => d.toISOString().slice(0, 10);
const addDays = (d, n) => new Date(d.getTime() + n * 86400000);
const diffDays = (a, b) => Math.round((b - a) / 86400000);
const round2 = (x) => Math.round(x * 100) / 100;

function rateFor(dateStr, agriFood) {
  let ref = null;
  for (const [from, r] of RATES) if (dateStr >= from) ref = r;
  if (ref === null) return null;
  return { referenceRate: ref, lateRate: round2(ref + (agriFood ? 12 : 8)) };
}

function halfYearEnd(d) {
  const y = d.getUTCFullYear(), m = d.getUTCMonth();
  return m < 6 ? new Date(Date.UTC(y, 5, 30)) : new Date(Date.UTC(y, 11, 31));
}

export function calculate({ amount, dueDate, paidDate, agriFood = false }) {
  const due = parseDate(dueDate), paid = parseDate(paidDate);
  if (!Number.isFinite(amount) || amount <= 0)
    return { error: "amount must be a positive number (EUR, VAT included)",
      example: "/calculate?amount=10000&dueDate=2026-09-15&paidDate=2026-10-30" };
  if (!due) return { error: "dueDate must be a valid date YYYY-MM-DD",
    example: "/calculate?amount=10000&dueDate=2026-09-15&paidDate=2026-10-30" };
  if (!paid) return { error: "paidDate must be a valid date YYYY-MM-DD (use today's date if still unpaid)",
    example: "/calculate?amount=10000&dueDate=2026-09-15&paidDate=2026-10-30" };
  const daysLate = diffDays(due, paid);
  if (daysLate <= 0) {
    return { amount, dueDate, paidDate, daysLate: 0, interest: 0,
      fixedRecovery: 0, totalDue: round2(amount),
      note: "Paid on or before the due date: no late-payment interest." };
  }
  // Interest runs from the day after the due date to the payment date,
  // split at half-year boundaries, each stretch at its own semester rate.
  const periods = [];
  let cursor = addDays(due, 1), interest = 0, provisional = false;
  while (cursor <= paid) {
    const end = halfYearEnd(cursor) < paid ? halfYearEnd(cursor) : paid;
    const days = diffDays(cursor, end) + 1;
    const r = rateFor(fmt(cursor), agriFood);
    if (!r) return { error: "Rates table starts 2016-07-01; earlier delays are not supported." };
    if (fmt(cursor) > LAST_KNOWN_UNTIL) provisional = true;
    const periodInterest = amount * (r.lateRate / 100) * days / 365;
    interest += periodInterest;
    periods.push({ from: fmt(cursor), to: fmt(end), days,
      ecbReferenceRate: r.referenceRate, lateRate: r.lateRate,
      interest: round2(periodInterest) });
    cursor = addDays(end, 1);
  }
  interest = round2(interest);
  return {
    amount, dueDate, paidDate, daysLate,
    agriFood: !!agriFood,
    periods, interest,
    fixedRecovery: FIXED_RECOVERY_EUR,
    totalDue: round2(amount + interest + FIXED_RECOVERY_EUR),
    legalBasis: "D.Lgs. 231/2002 artt. 4-6 (EU Directive 2011/7/EU): ECB reference rate + " +
      (agriFood ? "12" : "8") + " points, simple interest actual/365, EUR 40 fixed recovery sum.",
    ...(provisional ? { provisional: true,
      note: "Part of the delay falls after " + LAST_KNOWN_UNTIL +
        ": computed at the last published semester rate until MEF publishes the new one." } : {}),
  };
}

export function dueDateCalc({ invoiceDate, termsDays = 30, endOfMonth = false }) {
  const inv = parseDate(invoiceDate);
  if (!inv) return { error: "invoiceDate must be a valid date YYYY-MM-DD",
    example: "/due-date?invoiceDate=2026-01-10&termsDays=30&endOfMonth=true" };
  if (!Number.isInteger(termsDays) || termsDays < 0 || termsDays > 365)
    return { error: "termsDays must be an integer 0-365",
      example: "/due-date?invoiceDate=2026-01-10&termsDays=30&endOfMonth=true" };
  let due = addDays(inv, termsDays);
  if (endOfMonth) due = new Date(Date.UTC(due.getUTCFullYear(), due.getUTCMonth() + 1, 0));
  return { invoiceDate, termsDays, endOfMonth: !!endOfMonth, dueDate: fmt(due),
    note: "Statutory default term is 30 days (60 only if expressly agreed, D.Lgs. 231/2002 art. 4)." };
}

function json(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body, null, 1), {
    status, headers: { "content-type": "application/json", ...extraHeaders } });
}
// Rates change only twice a year; let clients/CDN cache the static endpoints.
const CACHE_1H = { "cache-control": "public, max-age=3600" };
const truthy = (v) => ["true", "1", "yes"].includes(String(v).toLowerCase());

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const q = Object.fromEntries(url.searchParams);
    if (url.pathname === "/health") return json({
      status: "ok", service: "Italy/EU Late Payment Interest API",
      endpoints: ["/calculate?amount=&dueDate=&paidDate=&agriFood=true",
        "/due-date?invoiceDate=&termsDays=30&endOfMonth=true", "/rates", "/health"],
      ratesThrough: LAST_KNOWN_UNTIL,
      source: "D.Lgs. 231/2002; MEF half-yearly communications (Gazzetta Ufficiale)" }, 200, CACHE_1H);
    if (url.pathname === "/rates") return json({
      fixedRecoveryEur: FIXED_RECOVERY_EUR,
      semesters: RATES.map(([from, ref]) => ({ from, ecbReferenceRate: ref,
        lateRate: round2(ref + 8), agriFoodLateRate: round2(ref + 12) })),
      ratesThrough: LAST_KNOWN_UNTIL }, 200, CACHE_1H);
    if (url.pathname === "/calculate") {
      const r = calculate({ amount: parseFloat(q.amount), dueDate: q.dueDate,
        paidDate: q.paidDate, agriFood: truthy(q.agriFood) });
      return json(r, r.error ? 400 : 200);
    }
    if (url.pathname === "/due-date") {
      const r = dueDateCalc({ invoiceDate: q.invoiceDate,
        termsDays: q.termsDays === undefined ? 30 : parseInt(q.termsDays, 10),
        endOfMonth: truthy(q.endOfMonth) });
      return json(r, r.error ? 400 : 200);
    }
    return json({ error: "Unknown endpoint. Use /calculate, /due-date, /rates, /health" }, 404);
  },
};
