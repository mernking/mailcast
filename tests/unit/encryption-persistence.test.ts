import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { encrypt, decrypt, __resetKeyCacheForTests } from "../../src/lib/crypto.ts";

test("keys persist across restarts via the mailcast config file key", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mailcast-enc-"));
  const home = path.join(tmp, ".mailcast");
  fs.mkdirSync(home, { recursive: true });
  const cliKey = "a".repeat(64);
  fs.writeFileSync(path.join(home, "config.json"), JSON.stringify({ encryptionKey: cliKey }));
  const prevHome = process.env.MAILCAST_HOME;
  const prevKey = process.env.ENCRYPTION_KEY;
  try {
    delete process.env.ENCRYPTION_KEY;
    process.env.MAILCAST_HOME = home;
    __resetKeyCacheForTests();
    const cipher = encrypt("sk-secret-123");
    // Simulate a restart: drop the in-memory key, keep the files.
    __resetKeyCacheForTests();
    assert.equal(decrypt(cipher), "sk-secret-123");
  } finally {
    if (prevHome === undefined) delete process.env.MAILCAST_HOME; else process.env.MAILCAST_HOME = prevHome;
    if (prevKey === undefined) delete process.env.ENCRYPTION_KEY; else process.env.ENCRYPTION_KEY = prevKey;
    __resetKeyCacheForTests();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("ENCRYPTION_KEY env still wins over the config file", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mailcast-enc-"));
  const home = path.join(tmp, ".mailcast");
  fs.mkdirSync(home, { recursive: true });
  fs.writeFileSync(path.join(home, "config.json"), JSON.stringify({ encryptionKey: "b".repeat(64) }));
  const prevHome = process.env.MAILCAST_HOME;
  const prevKey = process.env.ENCRYPTION_KEY;
  try {
    process.env.MAILCAST_HOME = home;
    process.env.ENCRYPTION_KEY = "c".repeat(64);
    __resetKeyCacheForTests();
    const cipher = encrypt("payload");
    __resetKeyCacheForTests();
    assert.equal(decrypt(cipher), "payload");
  } finally {
    if (prevHome === undefined) delete process.env.MAILCAST_HOME; else process.env.MAILCAST_HOME = prevHome;
    if (prevKey === undefined) delete process.env.ENCRYPTION_KEY; else process.env.ENCRYPTION_KEY = prevKey;
    __resetKeyCacheForTests();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("missing config file still creates a writable persistent key file", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mailcast-enc-"));
  const home = path.join(tmp, ".mailcast");
  const prevHome = process.env.MAILCAST_HOME;
  const prevKey = process.env.ENCRYPTION_KEY;
  try {
    delete process.env.ENCRYPTION_KEY;
    process.env.MAILCAST_HOME = home;
    __resetKeyCacheForTests();
    const cipher = encrypt("first-run-secret");
    const cfgPath = path.join(home, "config.json");
    assert.ok(fs.existsSync(cfgPath), "expected a config.json with a generated encryptionKey");
    const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
    assert.equal(typeof cfg.encryptionKey, "string");
    assert.equal(cfg.encryptionKey.length, 64);
    __resetKeyCacheForTests();
    assert.equal(decrypt(cipher), "first-run-secret");
  } finally {
    if (prevHome === undefined) delete process.env.MAILCAST_HOME; else process.env.MAILCAST_HOME = prevHome;
    if (prevKey === undefined) delete process.env.ENCRYPTION_KEY; else process.env.ENCRYPTION_KEY = prevKey;
    __resetKeyCacheForTests();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
