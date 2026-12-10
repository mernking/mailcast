import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GMAIL_SMTP,
  resolveSenderSmtp,
  validateSenderSmtp,
} from "../../src/lib/sender-smtp.ts";

test("blank SMTP config resolves to the Gmail preset", () => {
  const config = resolveSenderSmtp({ email: "you@gmail.com" });
  assert.equal(config.host, GMAIL_SMTP.host);
  assert.equal(config.port, 465);
  assert.equal(config.secure, true);
  assert.equal(config.user, "you@gmail.com");
});

test("custom SMTP uses the supplied host, port, user, and STARTTLS", () => {
  const config = resolveSenderSmtp({
    email: "news@example.com",
    smtpHost: "mail.example.com",
    smtpPort: 587,
    smtpUser: "smtp-login",
    smtpSecure: false,
  });
  assert.deepEqual(config, {
    host: "mail.example.com",
    port: 587,
    secure: false,
    user: "smtp-login",
  });
});

test("custom SMTP defaults the login to the From address", () => {
  const config = resolveSenderSmtp({
    email: "news@example.com",
    smtpHost: "mail.example.com",
    smtpPort: 2525,
  });
  assert.equal(config.user, "news@example.com");
  assert.equal(config.secure, false);
});

test("port 465 implies implicit TLS when secure is unspecified", () => {
  const config = resolveSenderSmtp({
    email: "news@example.com",
    smtpHost: "mail.example.com",
    smtpPort: 465,
  });
  assert.equal(config.secure, true);
});

test("rejects mismatched encryption and port combinations", () => {
  assert.throws(
    () => resolveSenderSmtp({ email: "a@example.com", smtpHost: "mail.example.com", smtpPort: 587, smtpSecure: true }),
    /port 465/
  );
  assert.throws(
    () => resolveSenderSmtp({ email: "a@example.com", smtpHost: "mail.example.com", smtpPort: 465, smtpSecure: false }),
    /requires implicit TLS/
  );
});

test("rejects invalid ports", () => {
  for (const smtpPort of [0, -1, 65536, 587.5, Number.NaN]) {
    assert.throws(
      () => resolveSenderSmtp({ email: "a@example.com", smtpHost: "mail.example.com", smtpPort }),
      /Invalid SMTP port/
    );
  }
});

test("rejects unsafe or malformed hosts", () => {
  for (const smtpHost of ["localhost", "127.0.0.1", "10.0.0.5", "169.254.169.254", "service.local", "bad host!", "-leading.example.com"]) {
    assert.throws(
      () => resolveSenderSmtp({ email: "a@example.com", smtpHost }),
      /Invalid SMTP host/
    );
  }
});

test("validateSenderSmtp requires a password only when auth is enabled", () => {
  assert.throws(
    () => validateSenderSmtp({ email: "a@example.com", smtpHost: "mail.example.com", smtpPort: 587, smtpUser: "login", hasPassword: false, useAuth: true }),
    /password is required/
  );
  const noAuth = validateSenderSmtp({
    email: "a@example.com",
    smtpHost: "mail.example.com",
    smtpPort: 2525,
    hasPassword: false,
    useAuth: false,
  });
  assert.equal(noAuth.useAuth, false);
  assert.equal(noAuth.smtpUser, "a@example.com");
});

test("validateSenderSmtp normalizes host case and defaults secure from the port", () => {
  const result = validateSenderSmtp({
    email: "a@example.com",
    smtpHost: "MAIL.Example.COM",
    smtpPort: 465,
    hasPassword: true,
  });
  assert.equal(result.smtpHost, "mail.example.com");
  assert.equal(result.smtpSecure, true);
  assert.equal(result.useAuth, true);
});
