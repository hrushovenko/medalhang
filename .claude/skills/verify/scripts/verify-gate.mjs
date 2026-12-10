#!/usr/bin/env node
// Gate between "code was written" and "Claude may stop". Fingerprints the uncommitted code
// changes and compares them with the fingerprint stored by the last successful verification.
//
//   node verify-gate.mjs check   Stop hook: blocks the stop (asks Claude to run /verify)
//                                when code changed since the last verification.
//   node verify-gate.mjs mark    Run by the verify skill after a passing verification.
//   node verify-gate.mjs status  Prints whether the current changes are verified.
//
// State lives inside .git/, so it is per-clone and never committed.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

// Docs and the agent tooling itself don't need a code review gate.
const EXCLUDES = [":(exclude).claude", ":(exclude)*.md", ":(exclude)**/*.md"];

function fingerprint() {
  const diff = git("diff", "HEAD", "--binary", "--no-ext-diff", "--", ".", ...EXCLUDES);
  const untracked = git("ls-files", "--others", "--exclude-standard", "--", ".", ...EXCLUDES)
    .split("\n")
    .filter(Boolean)
    .sort();
  if (!diff && !untracked.length) return null; // nothing uncommitted: nothing to verify
  const hash = createHash("sha256").update(diff);
  for (const path of untracked) {
    hash.update(`\0${path}\0`);
    if (existsSync(path)) hash.update(readFileSync(path));
  }
  return hash.digest("hex");
}

const stateFile = () => join(git("rev-parse", "--git-dir").trim(), "claude-verify-state");
const stored = () => (existsSync(stateFile()) ? readFileSync(stateFile(), "utf8").trim() : null);

function readStdin() {
  try {
    return JSON.parse(readFileSync(0, "utf8") || "{}");
  } catch {
    return {};
  }
}

const mode = process.argv[2];
try {
  if (mode === "mark") {
    const fp = fingerprint();
    if (!fp) {
      console.log("Nothing uncommitted to mark.");
    } else {
      writeFileSync(stateFile(), `${fp}\n`);
      console.log(`Verified state recorded (${fp.slice(0, 12)}).`);
    }
  } else if (mode === "status") {
    const fp = fingerprint();
    console.log(!fp ? "clean: no uncommitted code changes" : fp === stored() ? "verified" : "UNVERIFIED code changes");
  } else if (mode === "check") {
    const input = readStdin();
    // Second stop in a row: Claude already got the reminder once. Never loop forever.
    if (input.stop_hook_active) process.exit(0);
    const fp = fingerprint();
    if (fp && fp !== stored()) {
      console.log(
        JSON.stringify({
          decision: "block",
          reason:
            "Code changed since the last verification. Run the `verify` skill now (review, test-integrity check, typecheck and tests) before finishing. If the change is not done yet, say so to the user instead.",
        }),
      );
    }
  } else {
    console.error("usage: verify-gate.mjs check|mark|status");
    process.exit(2);
  }
} catch (err) {
  // Never break the session because of the gate itself (e.g. not a git repo).
  if (mode !== "check") console.error(`verify-gate failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(mode === "check" ? 0 : 2);
}
