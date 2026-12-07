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
  getSqliteFilePath,
  isConfigured,
  loadConfig,
  parseCliArgs,
  saveConfig,
  toSqliteFileUrl,
  validatePort,
} from "../../bin/lib/config.mjs";
import { renderSqliteSchema } from "../../scripts/sqlite-schema.mjs";
import {
  chooseServerLaunch,
  prismaGenerateEnv,
  PRISMA_GENERATE_DATABASE_URL,
  readNextBuildOutput,
  standaloneServerCanBoot,
} from "../../bin/lib/runtime.mjs";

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
    assert.equal(
      serverEnv.MAILCAST_SQLITE_URL,
      toSqliteFileUrl(getSqliteFilePath(tmpHome))
    );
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

test("chooseServerLaunch ignores a standalone build whose runtime cannot resolve next", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mailcast-runtime-"));
  try {
    const nextDir = path.join(tmp, ".next");
    fs.mkdirSync(path.join(nextDir, "standalone"), { recursive: true });
    fs.writeFileSync(path.join(nextDir, "BUILD_ID"), "test\n");
    fs.writeFileSync(
      path.join(nextDir, "required-server-files.json"),
      JSON.stringify({ config: { output: "standalone" } })
    );
    fs.writeFileSync(
      path.join(nextDir, "standalone", "server.js"),
      "require('next')\n"
    );

    assert.equal(readNextBuildOutput(tmp), "standalone");
    assert.equal(standaloneServerCanBoot(tmp), false);
    assert.deepEqual(chooseServerLaunch(tmp), {
      action: "rebuild",
      output: "standalone",
    });

    const standardHome = fs.mkdtempSync(path.join(os.tmpdir(), "mailcast-runtime-std-"));
    fs.mkdirSync(path.join(standardHome, ".next"), { recursive: true });
    fs.writeFileSync(path.join(standardHome, ".next", "BUILD_ID"), "test\n");
    fs.writeFileSync(
      path.join(standardHome, ".next", "required-server-files.json"),
      JSON.stringify({ config: { output: undefined } })
    );
    assert.equal(chooseServerLaunch(standardHome).action, "next-start");
    fs.rmSync(standardHome, { recursive: true, force: true });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("renderSqliteSchema points Prisma at a local SQLite file", () => {
  const rendered = renderSqliteSchema(`
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model Note {
  id String @id
}
`);
  assert.match(rendered, /provider = "sqlite"/);
  assert.match(rendered, /env\("MAILCAST_SQLITE_URL"\)/);
  assert.match(rendered, /@mailcast\/sqlite-client/);
  assert.doesNotMatch(rendered, /provider = "postgresql"/);
});

test("prismaGenerateEnv supplies a placeholder only when DATABASE_URL is missing", () => {
  const withUrl = prismaGenerateEnv({ DATABASE_URL: "postgresql://keep" });
  assert.equal(withUrl.DATABASE_URL, "postgresql://keep");
  const without = prismaGenerateEnv({});
  assert.equal(without.DATABASE_URL, PRISMA_GENERATE_DATABASE_URL);
});
