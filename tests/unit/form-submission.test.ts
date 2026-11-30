import { test } from "node:test";
import assert from "node:assert/strict";
import {
  extractSubmissionValues,
  sanitizeRedirectUrl,
  validateSubmission,
  wantsJsonResponse,
} from "../../src/lib/form-submission.ts";

test("missing required fields are reported", () => {
  assert.deepEqual(
    validateSubmission({ email: "a@example.com" }, ["email", "company"]),
    { ok: false, missing: ["company"] }
  );
});

test("present required fields pass regardless of key case", () => {
  assert.deepEqual(
    validateSubmission({ EMAIL: "a@example.com", Company: "Acme" }, ["email", "company"]),
    { ok: true, missing: [] }
  );
});

test("extra keys are ignored and whitespace counts as missing", () => {
  assert.deepEqual(
    validateSubmission({ email: "a@example.com", company: "  ", junk: "x" }, ["email", "company"]),
    { ok: false, missing: ["company"] }
  );
});

test("extractSubmissionValues supports flat and wrapped payloads and boolean false fails required check", () => {
  const flat = extractSubmissionValues({
    email: "ada@example.com",
    role: "Founder",
    consent: true,
    opt_out: false,
  });
  assert.equal(flat.email, "ada@example.com");
  assert.equal(flat.role, "Founder");
  assert.equal(flat.consent, "yes");
  assert.equal(flat.opt_out, "");

  assert.deepEqual(validateSubmission(flat, ["email", "opt_out"]), {
    ok: false,
    missing: ["opt_out"],
  });

  const wrapped = extractSubmissionValues({
    fields: { email: "grace@example.com", plan: "Pro", seats: 5 },
  });
  assert.deepEqual(wrapped, {
    email: "grace@example.com",
    plan: "Pro",
    seats: "5",
  });
});

test("sanitizeRedirectUrl allows http/https and rejects unsafe protocols", () => {
  assert.equal(
    sanitizeRedirectUrl("https://example.com/thanks?ok=1"),
    "https://example.com/thanks?ok=1"
  );
  assert.equal(
    sanitizeRedirectUrl("http://localhost:3000/done"),
    "http://localhost:3000/done"
  );
  assert.equal(sanitizeRedirectUrl("javascript:alert(1)"), null);
  assert.equal(sanitizeRedirectUrl("data:text/html,<script>"), null);
  assert.equal(sanitizeRedirectUrl("/relative-path"), null);
  assert.equal(sanitizeRedirectUrl(""), null);
});

test("wantsJsonResponse negotiates JSON API calls vs browser HTML form posts", () => {
  assert.equal(
    wantsJsonResponse("application/json", "*/*"),
    true
  );
  assert.equal(
    wantsJsonResponse("application/x-www-form-urlencoded", "application/json"),
    true
  );
  assert.equal(
    wantsJsonResponse(
      "application/x-www-form-urlencoded",
      "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
    ),
    false
  );
  assert.equal(
    wantsJsonResponse("multipart/form-data; boundary=abc", "text/html"),
    false
  );
});
