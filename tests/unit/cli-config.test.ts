import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  buildServerEnv,
  createConfigObject,
  DEFAULT_PORT,
  getBrowserOpenCommand,
  getConfigPath,
  getDataFilePath,
  isConfigured,
  loadConfig,
  parseCliArgs,
  saveConfig,
  validatePort,
} from "../../bin/lib/config.mjs";

test("DEFAULT_PORT is 26474 and parseCliArgs parses commands and flags", () => {
  assert.equal(DEFAULT_PORT, 26474);
  assert.deepEqual(parseCliArgs([]), {
    command: "start",
    port: undefined,
    host: undefined,
    open: undefined,
    reconfigure: false,
    help: false,
    version: false,
  });

  const cfgCmd = parseCliArgs(["config", "--port", "27000", "--no-open"]);
  assert.equal(cfgCmd.command, "config");
  assert.equal(cfgCmd.reconfigure, true);
  assert.equal(cfgCmd.port, 27000);
  assert.equal(cfgCmd.open, false);

  const customPort = parseCliArgs(["--port=26500", "--host=0.0.0.0"]);
  assert.equal(customPort.command, "start");
  assert.equal(customPort.port, 26500);
  assert.equal(customPort.host, "0.0.0.0");
});

test("validatePort rejects invalid ports", () => {
  assert.equal(validatePort("26474"), 26474);
  assert.throws(() => validatePort("0"));
  assert.throws(() => validatePort("70000"));
  assert.throws(() => validatePort("abc"));
});

test("saveConfig and loadConfig persist config safely without exposing plaintext passwords", () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "mailcast-cli-test-"));
  try {
    assert.equal(loadConfig(tmpHome), null);
    assert.equal(isConfigured(null), false);

    const cfg = createConfigObject({
      adminEmail: "Owner@Example.com",
      adminPasswordHash: "$2b$12$examplehashvalueexamplehashvalue123456",
      port: DEFAULT_PORT,
    });
    const saved = saveConfig(tmpHome, cfg);
    assert.equal(saved, getConfigPath(tmpHome));
    assert.equal(isConfigured(cfg), true);

    const reloaded = loadConfig(tmpHome);
    assert.equal(reloaded.adminEmail, "owner@example.com");
    assert.equal(reloaded.port, 26474);
    assert.equal(reloaded.authSecret.length >= 32, true);
    assert.equal(reloaded.encryptionKey.length, 64);

    const serverEnv = buildServerEnv({
      config: reloaded,
      homeDir: tmpHome,
      baseEnv: {},
    });
    assert.equal(serverEnv.PORT, "26474");
    assert.equal(serverEnv.APP_URL, "http://127.0.0.1:26474");
    assert.equal(serverEnv.MAILCAST_DATA_FILE, getDataFilePath(tmpHome));
    assert.equal(serverEnv.MAILCAST_ADMIN_EMAIL, "owner@example.com");
    assert.equal(serverEnv.DATABASE_URL, undefined);
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test("getBrowserOpenCommand validates URLs and maps platform launchers", () => {
  assert.deepEqual(getBrowserOpenCommand("http://localhost:26474/dashboard", "darwin"), {
    cmd: "open",
    args: ["http://localhost:26474/dashboard"],
  });
  assert.deepEqual(getBrowserOpenCommand("http://localhost:26474/dashboard", "linux"), {
    cmd: "xdg-open",
    args: ["http://localhost:26474/dashboard"],
  });
  assert.deepEqual(getBrowserOpenCommand("http://localhost:26474/dashboard", "win32"), {
    cmd: "rundll32",
    args: ["url.dll,FileProtocolHandler", "http://localhost:26474/dashboard"],
  });
  assert.throws(() => getBrowserOpenCommand("javascript:alert(1)", "linux"));
});
