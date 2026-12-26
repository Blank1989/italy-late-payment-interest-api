import test from "node:test";
import assert from "node:assert";
import worker, { calculate, dueDateCalc } from "../src/worker.js";

test("45 days late in H2 2026 at 10.40%", () => {
  const r = calculate({ amount: 10000, dueDate: "2026-09-15", paidDate: "2026-10-30" });
  assert.equal(r.daysLate, 45);
  assert.equal(r.interest, 128.22); // 10000*10.40%*45/365
  assert.equal(r.totalDue, 10168.22);
});
test("split across half-years", () => {
  const r = calculate({ amount: 10000, dueDate: "2026-06-15", paidDate: "2026-07-15" });
  assert.equal(r.periods.length, 2);
  assert.equal(r.periods[0].lateRate, 10.15);
  assert.equal(r.periods[1].lateRate, 10.40);
});
test("agri-food +12", () => {
  const r = calculate({ amount: 10000, dueDate: "2026-09-15", paidDate: "2026-10-15", agriFood: true });
  assert.equal(r.periods[0].lateRate, 14.40);
});
test("on time", () => {
  const r = calculate({ amount: 500, dueDate: "2026-09-15", paidDate: "2026-09-15" });
  assert.equal(r.interest, 0); assert.equal(r.totalDue, 500);
});
test("due date end of month", () => {
  assert.equal(dueDateCalc({ invoiceDate: "2026-01-10", termsDays: 30, endOfMonth: true }).dueDate, "2026-02-28");
  assert.equal(dueDateCalc({ invoiceDate: "2026-01-10" }).dueDate, "2026-02-09");
});
test("provisional beyond published rates (crossing into 2027)", () => {
  const r = calculate({ amount: 10000, dueDate: "2026-12-15", paidDate: "2027-01-15" });
  assert.equal(r.daysLate, 31);
  assert.equal(r.periods.length, 2);
  assert.deepEqual(r.periods.map(p => p.days), [16, 15]);
  assert.equal(r.interest, 88.33); // both stretches at last known 10.40%
  assert.equal(r.provisional, true);
});
test("invalid inputs rejected with example", () => {
  for (const bad of [
    { amount: 0, dueDate: "2026-09-15", paidDate: "2026-10-30" },
    { amount: -5, dueDate: "2026-09-15", paidDate: "2026-10-30" },
    { amount: Infinity, dueDate: "2026-09-15", paidDate: "2026-10-30" },
    { amount: NaN, dueDate: "2026-09-15", paidDate: "2026-10-30" },
    { amount: 100, dueDate: "2026-02-30", paidDate: "2026-10-30" }, // rollover date
    { amount: 100, dueDate: "2026-09-15", paidDate: "2026-13-01" }, // rollover date
    { amount: 100, dueDate: "15/09/2026", paidDate: "2026-10-30" },
  ]) {
    const r = calculate(bad);
    assert.ok(r.error, JSON.stringify(bad));
    assert.match(r.example, /^\/calculate\?/);
  }
  assert.ok(dueDateCalc({ invoiceDate: "2026-02-30" }).error);
  assert.ok(dueDateCalc({ invoiceDate: "2026-01-10", termsDays: 30.5 }).error);
  assert.ok(dueDateCalc({ invoiceDate: "2026-01-10", termsDays: NaN }).error);
});
test("fetch: cache headers on /rates and /health, agriFood=1 accepted", async () => {
  for (const p of ["/rates", "/health"]) {
    const res = await worker.fetch(new Request("https://x" + p));
    assert.equal(res.status, 200);
    assert.match(res.headers.get("cache-control") || "", /max-age=3600/);
  }
  const res = await worker.fetch(new Request(
    "https://x/calculate?amount=10000&dueDate=2026-09-15&paidDate=2026-10-15&agriFood=1"));
  assert.equal((await res.json()).periods[0].lateRate, 14.40);
  const bad = await worker.fetch(new Request("https://x/calculate?amount=abc"));
  assert.equal(bad.status, 400);
});
