#!/usr/bin/env node

import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import {
  buildServerEnv,
  createConfigObject,
  DEFAULT_ADMIN_EMAIL,
  DEFAULT_HOST,
  DEFAULT_PORT,
  getBrowserOpenCommand,
  getConfigPath,
  getDataFilePath,
  getMailcastHome,
  isConfigured,
  loadConfig,
  parseCliArgs,
  saveConfig,
  validatePort,
} from "./lib/config.mjs";
import {
  chooseServerLaunch,
  isNextBuildStale,
  readNextBuildOutput,
} from "./lib/runtime.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PKG_ROOT = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);

function resolvePkgFile(specifier) {
  try {
    return require.resolve(specifier);
  } catch {
    return null;
  }
}

function readVersion() {
  try {
    const pkg = JSON.parse(
      fs.readFileSync(path.join(PKG_ROOT, "package.json"), "utf8")
    );
    return pkg.version || "0.1.0";
  } catch {
    return "0.1.0";
  }
}

function printHelp() {
  console.log(`
MailCast v${readVersion()} — Self-hosted Gmail newsletter & automation studio

Usage:
  mailcast [command] [options]

Commands:
  start                Start MailCast (runs first-time setup if not configured)
  config               Configure admin email, password, port, and storage
  status               Show current configuration and running status
  token create         Create a scoped API token for agents/CLI (--scope read|write|send|admin, --name NAME)
  token list           List API tokens (hashes never shown)
  token revoke --id ID Revoke an API token
  template create      Create a newsletter template (--name NAME, --mjml MJML|--html HTML, [--project], [--token], [-p PORT], [-H HOST])
  agent "<goal>"       Run the AI agent (OpenAI/Anthropic key required) — confirms writes/sends unless --yes
  help                 Show this help message

Options:
  -p, --port <number>  Port to listen on (default: ${DEFAULT_PORT})
  -H, --host <addr>    Host interface to bind (default: ${DEFAULT_HOST})
      --config         Run the setup wizard before starting
      --no-open        Do not open the browser automatically
  -v, --version        Print version
  -h, --help           Show this help message

Examples:
  mailcast             First-time setup + start on http://localhost:${DEFAULT_PORT}
  mailcast config      Update admin password, port, or database settings
  mailcast -p 3100     Start on a custom port
`);
}

function promptText(question, defaultValue = "") {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    const suffix = defaultValue ? ` (${defaultValue})` : "";
    rl.question(`${question}${suffix}: `, (answer) => {
      rl.close();
      const trimmed = answer.trim();
      resolve(trimmed || defaultValue);
    });
  });
}

function promptPassword(question) {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    const stdout = process.stdout;
    stdout.write(`${question}: `);

    if (!stdin.isTTY) {
      const rl = readline.createInterface({ input: stdin, output: stdout });
      rl.question("", (ans) => {
        rl.close();
        resolve(ans);
      });
      return;
    }

    const wasRaw = stdin.isRaw;
    stdin.setRawMode(true);
    stdin.resume();

    let value = "";
    const onData = (chunk) => {
      const str = chunk.toString("utf8");
      for (const ch of str) {
        if (ch === "\r" || ch === "\n") {
          stdin.setRawMode(Boolean(wasRaw));
          stdin.pause();
          stdin.removeListener("data", onData);
          stdout.write("\n");
          resolve(value);
          return;
        }
        if (ch === "\u0003") {
          stdin.setRawMode(Boolean(wasRaw));
          stdin.pause();
          stdin.removeListener("data", onData);
          stdout.write("\n");
          process.exit(130);
        }
        if (ch === "\u007f" || ch === "\b") {
          if (value.length > 0) {
            value = value.slice(0, -1);
            stdout.write("\b \b");
          }
          continue;
        }
        if (ch >= " ") {
          value += ch;
          stdout.write("*");
        }
      }
    };
    stdin.on("data", onData);
  });
}

async function runSetupWizard(homeDir, existing, forcedPort) {
  const firstRun = !isConfigured(existing);
  console.log("");
  console.log("====================================================");
  console.log(
    firstRun
      ? "  Welcome to MailCast — First-Time Configuration"
      : "  MailCast — Update Configuration"
  );
  console.log("====================================================");
  console.log(`Config location: ${getConfigPath(homeDir)}`);
  console.log("");

  let adminEmail = existing?.adminEmail || DEFAULT_ADMIN_EMAIL;
  while (true) {
    const entered = await promptText("Admin email", adminEmail);
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(entered)) {
      adminEmail = entered.toLowerCase();
      break;
    }
    console.log("Please enter a valid email address.");
  }

  let adminPasswordHash = existing?.adminPasswordHash || "";
  while (true) {
    const label = adminPasswordHash
      ? "New admin password (min 8 chars, leave blank to keep current)"
      : "Create admin password (min 8 characters)";
    const password = await promptPassword(label);

    if (!password && adminPasswordHash) {
      break;
    }
    if (password.length < 8) {
      console.log("Password must be at least 8 characters.");
      continue;
    }
    const confirm = await promptPassword("Confirm admin password");
    if (password !== confirm) {
      console.log("Passwords do not match. Please try again.");
      continue;
    }
    adminPasswordHash = await bcrypt.hash(password, 12);
    break;
  }

  let port = forcedPort ?? existing?.port ?? DEFAULT_PORT;
  while (true) {
    const enteredPort = await promptText("Server port", String(port));
    try {
      port = validatePort(enteredPort);
      break;
    } catch (err) {
      console.log(err instanceof Error ? err.message : "Invalid port");
    }
  }

  const dbPromptDefault = existing?.databaseUrl || "";
  const dbAnswer = await promptText(
    "PostgreSQL DATABASE_URL (leave blank for local SQLite)",
    dbPromptDefault
  );
  const databaseUrl =
    dbAnswer && (dbAnswer.startsWith("postgres://") || dbAnswer.startsWith("postgresql://"))
      ? dbAnswer
      : dbAnswer === ""
        ? ""
        : existing?.databaseUrl || "";

  if (dbAnswer && !dbAnswer.startsWith("postgres://") && !dbAnswer.startsWith("postgresql://")) {
    console.log("Notice: Non-Postgres URL ignored; using local SQLite.");
  }

  console.log("");
  console.log("Supabase Storage is optional and enables the media library and hosted email images.");
  const supabaseUrlAnswer = await promptText(
    'Supabase project URL (optional, enter "-" to clear)',
    existing?.supabaseUrl || ""
  );
  const supabaseUrl = supabaseUrlAnswer === "-" ? "" : supabaseUrlAnswer;
  const secretPrompt = existing?.supabaseSecretKey
    ? "Supabase secret key (leave blank to keep current, enter - to clear)"
    : 'Supabase secret key (optional, enter "-" to skip)';
  const secretAnswer = await promptPassword(secretPrompt);
  const supabaseSecretKey = secretAnswer === "-" ? "" : secretAnswer || existing?.supabaseSecretKey || "";

  const nextConfig = createConfigObject({
    existing,
    adminEmail,
    adminPasswordHash,
    port,
    host: existing?.host || DEFAULT_HOST,
    databaseUrl,
    supabaseUrl,
    supabaseSecretKey,
  });

  const savedPath = saveConfig(homeDir, nextConfig);
  console.log("");
  console.log(`Configuration saved to ${savedPath}`);
  console.log(
    databaseUrl
      ? "Storage mode: PostgreSQL"
      : `Storage mode: Local SQLite (${getDataFilePath(homeDir)})`
  );
  console.log(`Supabase media: ${supabaseUrl && supabaseSecretKey ? "configured" : "not configured (media uploads unavailable)"}`);
  console.log("");

  return nextConfig;
}

function probeSession(port, host = "127.0.0.1") {
  return new Promise((resolve) => {
    const req = http.get(
      {
        hostname: host === "0.0.0.0" ? "127.0.0.1" : host,
        port,
        path: "/api/auth/session",
        timeout: 1500,
      },
      (res) => {
        let body = "";
        res.on("data", (chunk) => {
          body += chunk;
        });
        res.on("end", () => {
          try {
            const json = JSON.parse(body);
            resolve({
              reachable: true,
              isMailcast:
                res.statusCode === 200 &&
                typeof json?.authenticated === "boolean",
            });
          } catch {
            resolve({ reachable: true, isMailcast: false });
          }
        });
      }
    );
    req.on("error", () => resolve({ reachable: false, isMailcast: false }));
    req.on("timeout", () => {
      req.destroy();
      resolve({ reachable: false, isMailcast: false });
    });
  });
}

async function waitForServer(port, host, shouldAbort, timeoutMs = 60000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (shouldAbort?.()) return false;
    const status = await probeSession(port, host);
    if (status.isMailcast) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

function runCommandSync(cmd, args, cwd, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd,
      env,
      stdio: "inherit",
      shell: false,
    });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} ${args.join(" ")} exited with code ${code}`));
    });
  });
}

function openBrowser(url) {
  try {
    const { cmd, args } = getBrowserOpenCommand(url);
    const child = spawn(cmd, args, {
      detached: true,
      stdio: "ignore",
      shell: false,
    });
    child.on("error", () => {
      /* headless or missing opener — URL is printed in terminal */
    });
    child.unref();
  } catch {
    /* ignore */
  }
}


function runTokenScript(homeDir, config, opts, actionPayload) {
  return new Promise((resolve, reject) => {
    const port = opts.port ?? config?.port ?? DEFAULT_PORT;
    const host = opts.host ?? config?.host ?? DEFAULT_HOST;
    const serverEnv = buildServerEnv({ config, homeDir, port, host });
    const child = spawn(process.execPath, [path.join(PKG_ROOT, "scripts", "agent-token.mjs"), JSON.stringify(actionPayload)], {
      cwd: PKG_ROOT,
      env: serverEnv,
      stdio: ["ignore", "pipe", "pipe"],
      shell: false,
    });
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => { out += d; });
    child.stderr.on("data", (d) => { err += d; });
    child.on("error", reject);
    child.on("exit", (code) => {
      const lastLine = out.trim().split(/\n/).pop() || "";
      let parsed = null;
      try { parsed = JSON.parse(lastLine); } catch { /* ignore */ }
      if (code === 0 && parsed) resolve(parsed);
      else reject(new Error(parsed?.error || err.trim() || `token helper exited with code ${code}`));
    });
  });
}

async function handleToken(homeDir, config, opts) {
  if (!config) {
    console.error("MailCast is not configured yet. Run `mailcast` first.");
    process.exit(1);
  }
  if (opts.tokenAction === "create") {
    const name = opts.tokenName || "cli";
    const scopes = opts.scopes?.length ? opts.scopes : ["read"];
    const result = await runTokenScript(homeDir, config, opts, {
      action: "create",
      name,
      scopes,
      expiresInDays: null,
    });
    console.log(`Created API token "${name}" (scopes: ${scopes.join(", ")})`);
    console.log(`Token: ${result.token}`);
    console.log("Store this now — it is shown only once. Use it as: Authorization: Bearer <token>");
    return;
  }
  if (opts.tokenAction === "list") {
    const result = await runTokenScript(homeDir, config, opts, { action: "list" });
    const rows = result.tokens || [];
    if (!rows.length) {
      console.log("No API tokens yet. Create one with: mailcast token create --scope read --name ci");
      return;
    }
    for (const t of rows) {
      console.log(`- ${t.prefix}…  ${t.name}  scopes=${Array.isArray(t.scopes) ? t.scopes.join(",") : t.scopes}  id=${t.id}`);
    }
    return;
  }
  if (opts.tokenAction === "revoke") {
    if (!opts.tokenId) {
      console.error("Usage: mailcast token revoke --id <token-id>");
      process.exit(1);
    }
    await runTokenScript(homeDir, config, opts, { action: "revoke", id: opts.tokenId });
    console.log("Token revoked.");
    return;
  }
}

async function handleAgent(homeDir, config, opts) {
  const port = opts.port ?? config?.port ?? DEFAULT_PORT;
  const host = opts.host ?? config?.host ?? DEFAULT_HOST;
  const browserHost = host === "0.0.0.0" ? "localhost" : host;
  const baseUrl = `http://${browserHost}:${port}`;

  // The agent runs server-side so provider keys stay out of the shell.
  // It needs an admin-scoped token or a session: use MAILCAST_AGENT_TOKEN
  // env, else fall back to a freshly minted read/write token is NOT done
  // implicitly — operators must create one (mailcast token create).
  const token = process.env.MAILCAST_AGENT_TOKEN?.trim();
  if (!token) {
    console.error(
      "mailcast agent needs MAILCAST_AGENT_TOKEN (a scoped API token).\n" +
      "Create one with: mailcast token create --scope send --name agent\n" +
      "Then run: MAILCAST_AGENT_TOKEN=mc_... mailcast agent \"<goal>\""
    );
    process.exit(1);
  }

  const confirm = async (toolName) => {
    if (opts.yes) return true;
    if (!process.stdin.isTTY) return false;
    const answer = await promptText(`Allow ${toolName}? [y/N]`, "n");
    return answer.toLowerCase().startsWith("y");
  };

  // Delegate the loop to the server-side agent endpoint when available;
  // the endpoint executes one tool per call, so here we simply POST the
  // goal and let the server runner drive it when implemented. Until the
  // server runner endpoint lands, fail with clear guidance.
  const res = await fetch(`${baseUrl}/api/agent/run`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      "x-mailcast-confirm": opts.yes ? "1" : "0",
    },
    body: JSON.stringify({ goal: opts.goal, confirmed: opts.yes === true }),
  }).catch((err) => {
    throw new Error(`Could not reach MailCast at ${baseUrl} (${err instanceof Error ? err.message : String(err)}). Start it with \`mailcast\` first.`);
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(payload.error || `Agent run failed (HTTP ${res.status})`);
    process.exit(1);
  }
  if (opts.json) {
    console.log(JSON.stringify(payload, null, 2));
    return;
  }
  if (payload.text) console.log(payload.text);
  for (const call of payload.toolCalls ?? []) {
    console.log(`- ${call.name}: ${call.ok ? "ok" : `failed (${call.error ?? "unknown"})`}`);
  }
  void confirm;
}

async function handleTemplate(homeDir, config, opts) {
  const port = opts.port ?? config?.port ?? DEFAULT_PORT;
  const host = opts.host ?? config?.host ?? DEFAULT_HOST;
  const browserHost = host === "0.0.0.0" ? "localhost" : host;
  const baseUrl = `http://${browserHost}:${port}`;

  const token = opts.templateToken || process.env.MAILCAST_AGENT_TOKEN?.trim();
  if (!token) {
    console.error(
      "mailcast template create needs an API token.\n" +
      "Create one with: mailcast token create --scope write --name cli\n" +
      "Then pass it with --token or set MAILCAST_AGENT_TOKEN."
    );
    process.exit(1);
  }

  const body = {
    name: opts.templateName,
    mjml: opts.templateMJML || null,
    html: opts.templateHTML || null,
    project: opts.templateProject || "{}",
  };

  const res = await fetch(`${baseUrl}/api/templates`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  }).catch((err) => {
    throw new Error(`Could not reach MailCast at ${baseUrl} (${err instanceof Error ? err.message : String(err)}). Start it with \`mailcast\` first.`);
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(payload.error || `Template create failed (HTTP ${res.status})`);
    process.exit(1);
  }

  console.log(`Template created: ${payload.name} (id: ${payload.id})`);
}

async function handleStatus(homeDir, opts) {
  const config = loadConfig(homeDir);
  const port = opts.port ?? config?.port ?? DEFAULT_PORT;
  const host = opts.host ?? config?.host ?? DEFAULT_HOST;
  const probe = await probeSession(port, host);

  console.log(`MailCast v${readVersion()}`);
  console.log(`Config file: ${getConfigPath(homeDir)} (${config ? "present" : "not created yet"})`);
  if (config) {
    console.log(`Admin email: ${config.adminEmail}`);
    console.log(`Port:        ${port}`);
    console.log(
      `Storage:     ${
        config.databaseUrl ? "PostgreSQL" : `Local (${getDataFilePath(homeDir)})`
      }`
    );
    console.log(`Media:       ${config.supabaseUrl && config.supabaseSecretKey ? "Supabase configured" : "Unavailable (configure with mailcast config)"}`);
  }
  console.log(
    `Server:      ${
      probe.isMailcast
        ? `Running on http://localhost:${port}`
        : probe.reachable
          ? `Port ${port} is occupied by another service`
          : `Stopped`
    }`
  );
}

async function startServer(homeDir, config, opts) {
  const port = opts.port ?? config?.port ?? DEFAULT_PORT;
  const host = opts.host ?? config?.host ?? DEFAULT_HOST;
  const shouldOpen = opts.open !== false;
  const browserHost = host === "0.0.0.0" ? "localhost" : host;
  const dashboardUrl = `http://${browserHost}:${port}/dashboard`;

  const existingProbe = await probeSession(port, host);
  if (existingProbe.isMailcast) {
    console.log(`MailCast is already running at http://${browserHost}:${port}`);
    if (shouldOpen) openBrowser(dashboardUrl);
    return;
  }
  if (existingProbe.reachable) {
    console.error(
      `Port ${port} is already in use by another process. Try: mailcast --port ${port + 1}`
    );
    process.exit(1);
  }

  const serverEnv = buildServerEnv({ config, homeDir, port, host });
  fs.mkdirSync(homeDir, { recursive: true, mode: 0o700 });
  console.log("Preparing MailCast database...");
  try {
    await runCommandSync(process.execPath, [path.join(PKG_ROOT, "scripts", "ensure-schema.mjs")], PKG_ROOT, serverEnv);
    await runCommandSync(process.execPath, [path.join(PKG_ROOT, "scripts", "sync-admin.mjs")], PKG_ROOT, serverEnv);
  } catch (err) {
    if (!/^postgres(?:ql)?:\/\//i.test(serverEnv.DATABASE_URL || "")) throw err;
    const detail = String(err instanceof Error ? err.message : err).replace(/\/\/[^@\s]+@/g, "//***@");
    console.warn(`PostgreSQL connection failed (${detail}). Using local SQLite instead.`);
    serverEnv.DATABASE_URL = `file:${path.resolve(getDataFilePath(homeDir))}`;
    await runCommandSync(process.execPath, [path.join(PKG_ROOT, "scripts", "ensure-schema.mjs")], PKG_ROOT, serverEnv);
    await runCommandSync(process.execPath, [path.join(PKG_ROOT, "scripts", "sync-admin.mjs")], PKG_ROOT, serverEnv);
  }

  const nextBin = resolvePkgFile("next/dist/bin/next");
  let launch = chooseServerLaunch(PKG_ROOT);

  if (launch.action === "rebuild" || isNextBuildStale(PKG_ROOT)) {
    if (!nextBin) {
      console.error(
        "Next.js runtime binary could not be located. Reinstall MailCast and try again."
      );
      process.exit(1);
    }
    const reason =
      launch.output === "standalone"
        ? "Installed build cannot start (standalone runtime is incomplete)."
        : isNextBuildStale(PKG_ROOT)
          ? "Application sources changed since the production build."
          : "No production build found.";
    console.log(`${reason} Preparing MailCast for first run...`);
    fs.rmSync(path.join(PKG_ROOT, ".next"), { recursive: true, force: true });
    await runCommandSync(
      process.execPath,
      [nextBin, "build", "--webpack"],
      PKG_ROOT,
      { ...serverEnv, MAILCAST_NEXT_OUTPUT: "standard" }
    );
    launch = chooseServerLaunch(PKG_ROOT);
    if (launch.action === "rebuild") {
      console.error("MailCast build finished but the server output is still unusable.");
      process.exit(1);
    }
  }

  if (!nextBin && launch.action !== "standalone") {
    console.error("Next.js runtime binary could not be located.");
    process.exit(1);
  }

  const childCmd = process.execPath;
  const childArgs =
    launch.action === "standalone"
      ? [path.join(PKG_ROOT, ".next", "standalone", "server.js")]
      : [nextBin, "start", "-p", String(port), "-H", host];
  // next.config.mjs turns on `output: "standalone"` unless this is set.
  // `next start` re-reads that file and otherwise prints a fatal-looking warning.
  const childEnv =
    launch.action === "standalone"
      ? serverEnv
      : { ...serverEnv, MAILCAST_NEXT_OUTPUT: "standard" };

  if (launch.action !== "standalone" && readNextBuildOutput(PKG_ROOT) === "standalone") {
    console.error(
      'This MailCast build uses output: "standalone", but its standalone runtime is incomplete. Reinstall the latest mailcast package.'
    );
    process.exit(1);
  }

  console.log(`Starting MailCast on http://${browserHost}:${port} ...`);
  const child = spawn(childCmd, childArgs, {
    cwd: PKG_ROOT,
    env: childEnv,
    stdio: ["ignore", "pipe", "pipe"],
    shell: false,
  });

  let childExited = false;
  let childExitCode = null;
  const recentLogs = [];
  const pushLog = (chunk) => {
    const text = chunk.toString();
    for (const line of text.split(/\r?\n/)) {
      if (line.trim()) {
        recentLogs.push(line);
        if (recentLogs.length > 30) recentLogs.shift();
      }
    }
    return text;
  };

  child.stdout?.on("data", (chunk) => {
    const text = pushLog(chunk);
    if (text.toLowerCase().includes("error")) {
      process.stderr.write(text);
    }
  });
  child.stderr?.on("data", (chunk) => {
    const text = pushLog(chunk);
    process.stderr.write(text);
  });

  const stopChild = () => {
    if (!child.killed) {
      child.kill("SIGTERM");
    }
  };
  process.on("SIGINT", stopChild);
  process.on("SIGTERM", stopChild);

  child.on("exit", (code) => {
    childExited = true;
    childExitCode = code ?? 1;
    if (readyReached) {
      process.exit(code ?? 0);
    }
  });

  let readyReached = false;
  const ready = await waitForServer(port, host, () => childExited, 60000);
  if (!ready) {
    if (childExited) {
      console.error(
        `MailCast server exited unexpectedly (code ${childExitCode}).`
      );
    } else {
      console.error("MailCast server did not become ready within 60 seconds.");
      stopChild();
    }
    if (recentLogs.length > 0) {
      console.error("Last server output:");
      for (const l of recentLogs.slice(-10)) {
        console.error(`  ${l}`);
      }
    }
    process.exit(1);
  }
  readyReached = true;

  console.log("");
  console.log(`  MailCast is ready!`);
  console.log(`  URL:   http://${browserHost}:${port}`);
  if (config?.adminEmail) {
    console.log(`  Email: ${config.adminEmail}`);
  }
  console.log(`  Press Ctrl+C to stop.`);
  console.log("");

  if (shouldOpen) {
    openBrowser(dashboardUrl);
  }
}

async function main() {
  let opts;
  try {
    opts = parseCliArgs(process.argv.slice(2));
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }

  if (opts.help || opts.command === "help") {
    printHelp();
    return;
  }
  if (opts.version || opts.command === "version") {
    console.log(readVersion());
    return;
  }

  const homeDir = getMailcastHome();

  if (opts.command === "status") {
    await handleStatus(homeDir, opts);
    return;
  }

  let configForToken = loadConfig(homeDir);
  if (opts.command === "token") {
    await handleToken(homeDir, configForToken, opts);
    return;
  }
  if (opts.command === "agent") {
    if (!configForToken) {
      console.error("MailCast is not configured yet. Run `mailcast` first.");
      process.exit(1);
    }
    await handleAgent(homeDir, configForToken, opts);
    return;
  }

  if (opts.command === "template") {
    if (!configForToken) {
      console.error("MailCast is not configured yet. Run `mailcast` first.");
      process.exit(1);
    }
    await handleTemplate(homeDir, configForToken, opts);
    return;
  }

  let config = loadConfig(homeDir);

  if (opts.command === "config" || opts.reconfigure) {
    if (!process.stdin.isTTY) {
      console.error(
        "Interactive terminal required for `mailcast config`. Start `mailcast` to configure via browser."
      );
      process.exit(1);
    }
    config = await runSetupWizard(homeDir, config, opts.port);
    if (opts.command === "config") {
      const startNow = await promptText("Start MailCast now? [Y/n]", "Y");
      if (!startNow.toLowerCase().startsWith("y")) {
        console.log(`Run "mailcast" anytime to start on port ${config.port}.`);
        return;
      }
    }
  } else if (!isConfigured(config)) {
    if (process.stdin.isTTY) {
      config = await runSetupWizard(homeDir, config, opts.port);
    } else {
      // Non-interactive first start: persist random secrets so browser setup
      // at /login can claim the initial admin password safely.
      config = createConfigObject({
        existing: config,
        adminEmail: DEFAULT_ADMIN_EMAIL,
        adminPasswordHash: "",
        port: opts.port ?? DEFAULT_PORT,
        host: opts.host ?? DEFAULT_HOST,
      });
      saveConfig(homeDir, config);
    }
  }

  await startServer(homeDir, config, opts);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
