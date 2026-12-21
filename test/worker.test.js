import test from "node:test";
import assert from "node:assert";
import { calculate, dueDateCalc } from "../src/worker.js";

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
