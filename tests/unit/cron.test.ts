import assert from "node:assert/strict";
import test from "node:test";
import {
  CRON_PRESETS,
  describeCron,
  isValidCron,
  nextCronRun,
  parseCron,
} from "../../src/lib/cron.ts";

test("parseCron validates 5-field cron expressions and rejects malformed input", () => {
  assert.ok(parseCron("0 9 * * *"));
  assert.ok(parseCron("*/15 8-18 * * 1-5"));
  assert.ok(parseCron("0 0 1,15 * 0,7"));

  assert.equal(parseCron(""), null);
  assert.equal(parseCron("0 9 * *"), null);
  assert.equal(parseCron("60 9 * * *"), null);
  assert.equal(parseCron("0 25 * * *"), null);
  assert.equal(parseCron("0 9 * * 9"), null);
  assert.equal(isValidCron("0 9 * * 1"), true);
  assert.equal(isValidCron("bad cron"), false);
});

test("nextCronRun computes next matching UTC date strictly after from", () => {
  const from = new Date("2026-11-30T08:30:00Z"); // Monday
  const nextDaily = nextCronRun("0 9 * * *", from);
  assert.ok(nextDaily);
  assert.equal(nextDaily.toISOString(), "2026-11-30T09:00:00.000Z");

  const nextWeekly = nextCronRun("0 9 * * 1", new Date("2026-11-30T09:00:00Z"));
  assert.ok(nextWeekly);
  assert.equal(nextWeekly.toISOString(), "2026-12-07T09:00:00.000Z");

  assert.equal(nextCronRun("invalid", from), null);
});

test("CRON_PRESETS are valid and describeCron returns human labels", () => {
  for (const preset of CRON_PRESETS) {
    assert.equal(isValidCron(preset.expression), true, preset.expression);
    assert.equal(describeCron(preset.expression), preset.label);
  }
  assert.equal(describeCron("15 14 * * 1-5"), "Cron (15 14 * * 1-5)");
  assert.equal(describeCron("oops"), "Invalid cron schedule");
});
