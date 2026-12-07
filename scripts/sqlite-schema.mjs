import fs from "node:fs";
import path from "node:path";

const SQLITE_HEADER = `// Generated from prisma/schema.prisma by scripts/sqlite-schema.mjs.
// Local MailCast installs use this schema when DATABASE_URL is not set.
// Do not edit by hand.

`;

const SQLITE_GENERATOR = `generator client {
  provider = "prisma-client-js"
  output   = "../node_modules/@mailcast/sqlite-client"
}`;

const SQLITE_DATASOURCE = `datasource db {
  provider = "sqlite"
  url      = env("MAILCAST_SQLITE_URL")
}`;

export function renderSqliteSchema(source) {
  const withoutHeader = source.replace(/^\/\/[\s\S]*?(?=generator )/m, "");
  let next = withoutHeader.replace(/generator client \{[\s\S]*?\n\}/, SQLITE_GENERATOR);
  next = next.replace(/datasource db \{[\s\S]*?\n\}/, SQLITE_DATASOURCE);
  if (!next.includes('provider = "sqlite"') || !next.includes("@mailcast/sqlite-client")) {
    throw new Error("Failed to derive the SQLite schema from prisma/schema.prisma");
  }
  return SQLITE_HEADER + next.trimStart();
}

export function writeSqliteSchemaFile(root) {
  const srcPath = path.join(root, "prisma", "schema.prisma");
  const destPath = path.join(root, "prisma", "schema.sqlite.prisma");
  const rendered = renderSqliteSchema(fs.readFileSync(srcPath, "utf8"));
  fs.writeFileSync(destPath, rendered);
  return destPath;
}
