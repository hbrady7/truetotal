#!/usr/bin/env node
// Fails if anything that looks like a secret is in a tracked file or in the
// browser bundle. CI also runs gitleaks over the full git history.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const patterns = [
  ["Anthropic API key", /sk-ant-[A-Za-z0-9_-]{20,}/],
  ["Private key block", /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY( BLOCK)?-----/],
  ["GitHub token", /\b(?:gh[pousr]|github_pat)_[A-Za-z0-9_]{30,}/],
  ["AWS access key", /\bAKIA[0-9A-Z]{16}\b/],
  ["Google API key", /\bAIza[0-9A-Za-z_-]{35}\b/],
  ["Slack token", /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ["Stripe live key", /\b[sr]k_live_[A-Za-z0-9]{20,}/],
  ["Vercel token", /\bvercel_[A-Za-z0-9]{24,}\b/i],
];

// If a real key is present in this environment, its exact value must never appear.
const liveSecrets = ["ANTHROPIC_API_KEY"]
  .map((name) => process.env[name])
  .filter((value) => typeof value === "string" && value.length >= 12);

const problems = [];

function scanText(label, text) {
  for (const [name, re] of patterns) {
    if (re.test(text)) problems.push(`${label}: looks like a ${name}`);
  }
  for (const value of liveSecrets) {
    if (text.includes(value)) problems.push(`${label}: contains the live API key value`);
  }
}

const skipExtensions = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".woff", ".woff2", ".pdf", ".wasm", ".gz", ".br", ".traineddata"]);

const tracked = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
  .split("\0")
  .filter(Boolean)
  .filter((file) => file !== "scripts/check-secrets.mjs");

for (const file of tracked) {
  if (skipExtensions.has(path.extname(file).toLowerCase()) || !existsSync(file)) continue;
  if (statSync(file).size > 5_000_000) continue;
  scanText(file, readFileSync(file, "utf8"));
}

// The browser bundle must not contain secrets or any server-only key name.
function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const clientFiles = walk(".next/static").filter((f) => /\.(js|css|json|html|txt)$/.test(f));
for (const file of clientFiles) {
  const text = readFileSync(file, "utf8");
  scanText(file, text);
  if (text.includes("ANTHROPIC_API_KEY")) problems.push(`${file}: browser code mentions ANTHROPIC_API_KEY`);
}

if (problems.length > 0) {
  console.error("Secret check failed:\n" + problems.map((p) => `  - ${p}`).join("\n"));
  process.exit(1);
}
console.log(`Secret check passed (${tracked.length} tracked files, ${clientFiles.length} browser files).`);
