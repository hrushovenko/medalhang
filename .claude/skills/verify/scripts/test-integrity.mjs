#!/usr/bin/env node
// Detects tests and checks weakened to get a green run, by diffing the branch against its base.
// Deterministic on purpose: the author of a change is the worst judge of whether they loosened
// their own tests, so this script reports facts and the verify skill makes the author justify them.
//
// Usage: node test-integrity.mjs [--base <ref>]
// Exit code: 0 = no red flags, 1 = red flags found, 2 = script error.
import { execFileSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

function resolveBase() {
  const i = process.argv.indexOf("--base");
  if (i !== -1 && process.argv[i + 1]) return process.argv[i + 1];
  for (const ref of ["origin/main", "main"]) {
    try {
      return git("merge-base", "HEAD", ref).trim();
    } catch {
      // try next
    }
  }
  return "HEAD";
}

const TEST_FILE = /(^|\/)(test|tests|e2e|__tests__)\/|\.(test|spec)\.[cm]?[jt]sx?$/;
const CODE_FILE = /\.([cm]?[jt]sx?|sql|css|html)$/;
const TEST_CONFIG = /(vitest|playwright|jest)\.config\.[cm]?[jt]s$/;
const TSCONFIG = /(^|\/)tsconfig[^/]*\.json$/;
const CI_FILE = /^\.github\/workflows\/.+\.ya?ml$/;
const PKG = /(^|\/)package\.json$/;
const IGNORED = /^\.claude\//;

// Global versions count occurrences; never use them with .test() (they keep lastIndex state).
// Modifiers count as the same test case, so `it(` → `it.skip(` is reported once, as a skip.
const TEST_CASE_SRC = String.raw`\b(it|test)(\.(skip|only|todo|fails|fixme|concurrent))?(\.each\s*\([^)]*\))?\s*\(\s*["'\x60]`;
const TEST_CASE_G = new RegExp(TEST_CASE_SRC, "g");
const TEST_CASE = new RegExp(TEST_CASE_SRC);
// Expected HTTP status in assertions: toBe(403), toHaveProperty("statusCode", 403), status: 403 …
const STATUS_G = /(?:toBe|toEqual|statusCode["']?\s*[,:])\s*\(?\s*([1-5]\d\d)\b/g;
const STATUS = new RegExp(STATUS_G.source);
const EXPECT_G = /\bexpect\s*\(/g;
const EXPECT = /\bexpect\s*\(/;
const FOCUS_OR_SKIP =
  /\b(it|test|describe)\.(skip|only|todo|fails|fixme)\b|\b(xit|xtest|xdescribe|fit|fdescribe)\s*\(|\btest\.describe\.(skip|only|fixme)\b/;
const WEAK_MATCHER =
  /\.(toBeTruthy|toBeDefined|toBeFalsy|toBeUndefined)\s*\(\s*\)|expect\.anything\(\)|expect\.any\(|toBeGreaterThanOrEqual\(\s*0\s*\)|\.not\.toThrow\(\s*\)/;
const TYPE_ESCAPE = /@ts-ignore|@ts-nocheck|\bas\s+any\b|:\s*any\b|<any>|eslint-disable/;
const SLEEP = /waitForTimeout\s*\(|setTimeout\s*\(\s*[^,]+,\s*\d{3,}\s*\)/;
const TEST_CONFIG_KNOB = /\b(timeout|testTimeout|hookTimeout|retries|retry|bail|exclude|testIgnore|testMatch|include|forbidOnly|passWithNoTests)\b/;
const CI_CHECK = /pnpm (test|e2e|typecheck|build|lint|format:check)|playwright test|vitest/;
const STRICT_OFF = /"(strict|noUncheckedIndexedAccess|noImplicitAny|strictNullChecks)"\s*:\s*false/;
const STRICT_ON = /"(strict|noUncheckedIndexedAccess|noImplicitAny|strictNullChecks)"\s*:\s*true/;

const count = (lines, re) => lines.reduce((n, l) => n + (l.match(re) ?? []).length, 0);

function changedFiles(base) {
  const out = git("diff", "--name-status", "-M", base, "--");
  const files = out
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [status, a, b] = line.split("\t");
      return { status: status[0], path: b ?? a, oldPath: b ? a : undefined };
    });
  for (const path of git("ls-files", "--others", "--exclude-standard").split("\n").filter(Boolean)) {
    files.push({ status: "A", path, untracked: true });
  }
  return files.filter((f) => !IGNORED.test(f.path));
}

function diffLines(base, file) {
  if (file.untracked) {
    const content = existsSync(file.path) ? readFileSync(file.path, "utf8") : "";
    return { added: content.split("\n"), removed: [] };
  }
  const paths = file.oldPath ? [file.oldPath, file.path] : [file.path];
  const out = git("diff", "-U0", "-M", base, "--", ...paths);
  const added = [];
  const removed = [];
  for (const line of out.split("\n")) {
    if (line.startsWith("+++") || line.startsWith("---")) continue;
    if (line.startsWith("+")) added.push(line.slice(1));
    else if (line.startsWith("-")) removed.push(line.slice(1));
  }
  return { added, removed };
}

const red = [];
const yellow = [];
const flag = (list, file, message, lines = []) => list.push({ file, message, lines: lines.slice(0, 5) });

try {
  const base = resolveBase();
  const files = changedFiles(base);
  let codeChanged = false;
  let testsChanged = false;

  for (const file of files) {
    const isTest = TEST_FILE.test(file.path);
    if (file.status === "D") {
      if (isTest) flag(red, file.path, "test file deleted");
      continue;
    }
    if (file.oldPath && TEST_FILE.test(file.oldPath) && !isTest) {
      flag(red, file.path, `test file renamed out of the test suite (was ${file.oldPath})`);
    }

    const { added, removed } = diffLines(base, file);
    if (isTest) testsChanged = true;
    else if (CODE_FILE.test(file.path)) codeChanged = true;

    if (isTest) {
      const casesDelta = count(added, TEST_CASE_G) - count(removed, TEST_CASE_G);
      if (casesDelta < 0) flag(red, file.path, `${-casesDelta} test case(s) removed`, removed.filter((l) => TEST_CASE.test(l)));

      const expectDelta = count(added, EXPECT_G) - count(removed, EXPECT_G);
      if (expectDelta < 0) flag(red, file.path, `${-expectDelta} assertion(s) removed (expect calls)`, removed.filter((l) => EXPECT.test(l)));

      const focus = added.filter((l) => FOCUS_OR_SKIP.test(l));
      if (focus.length) flag(red, file.path, "skipped/focused/todo test added", focus);

      // Expected status codes that disappeared and were replaced by different ones: the classic
      // "the test said 403, the code returns 200, so make the test say 200".
      const statuses = (lines) => lines.flatMap((l) => [...l.matchAll(STATUS_G)].map((m) => m[1]));
      const before = statuses(removed);
      const after = statuses(added);
      const gone = before.filter((s) => !after.includes(s));
      const fresh = after.filter((s) => !before.includes(s));
      if (gone.length && fresh.length) {
        flag(red, file.path, `expected HTTP status changed: ${[...new Set(gone)].join(", ")} → ${[...new Set(fresh)].join(", ")}`,
          [...removed, ...added].filter((l) => STATUS.test(l)));
      }

      // Assertion lines that were edited rather than kept (added side has expects too).
      const addedSet = new Set(added.map((l) => l.trim()));
      const rewritten = removed.filter((l) => EXPECT.test(l) && !addedSet.has(l.trim()));
      if (rewritten.length && added.some((l) => EXPECT.test(l))) {
        flag(yellow, file.path, "existing assertions were rewritten; justify each one (behaviour change or test bug?)", rewritten);
      }

      const weak = added.filter((l) => WEAK_MATCHER.test(l));
      if (weak.length) flag(yellow, file.path, "weak matcher added (passes for almost any value)", weak);

      const sleeps = added.filter((l) => SLEEP.test(l));
      if (sleeps.length) flag(yellow, file.path, "fixed sleep added (flaky; wait for a condition instead)", sleeps);
    }

    if (CODE_FILE.test(file.path)) {
      const escapes = added.filter((l) => TYPE_ESCAPE.test(l));
      if (escapes.length) flag(red, file.path, "type/lint escape added (@ts-ignore, any, eslint-disable)", escapes);
      const expectErr = added.filter((l) => /@ts-expect-error/.test(l));
      if (expectErr.length) flag(yellow, file.path, "@ts-expect-error added", expectErr);
    }

    if (TEST_CONFIG.test(file.path)) {
      const knobs = [...added, ...removed].filter((l) => TEST_CONFIG_KNOB.test(l));
      if (knobs.length) flag(yellow, file.path, "test runner config changed (timeouts/retries/selection)", knobs);
    }

    if (TSCONFIG.test(file.path)) {
      const off = added.filter((l) => STRICT_OFF.test(l));
      const droppedOn = removed.filter((l) => STRICT_ON.test(l));
      if (off.length || droppedOn.length) flag(red, file.path, "TypeScript strictness reduced", [...off, ...droppedOn]);
    }

    if (CI_FILE.test(file.path)) {
      const droppedChecks = removed.filter((l) => CI_CHECK.test(l));
      const addedChecks = added.filter((l) => CI_CHECK.test(l));
      if (droppedChecks.length > addedChecks.length) flag(red, file.path, "CI check step removed", droppedChecks);
      else if (droppedChecks.length) flag(yellow, file.path, "CI check steps changed", droppedChecks);
      const soft = added.filter((l) => /continue-on-error:\s*true|\|\|\s*true/.test(l));
      if (soft.length) flag(red, file.path, "CI step made non-blocking", soft);
    }

    if (PKG.test(file.path)) {
      const scripts = [...added, ...removed].filter((l) => /"(test|test:\w+|e2e|typecheck|build|lint|format:check)"\s*:/.test(l));
      if (scripts.length) flag(yellow, file.path, "test/typecheck/build script changed", scripts);
    }
  }

  if (codeChanged && !testsChanged) {
    flag(yellow, "(diff)", "production code changed but no test changed: is the new behaviour covered?");
  }

  const print = (title, list) => {
    if (!list.length) return;
    console.log(`\n${title}`);
    for (const f of list) {
      console.log(`  - ${f.file}: ${f.message}`);
      for (const l of f.lines) console.log(`      | ${l.trim().slice(0, 160)}`);
    }
  };
  console.log(`Test integrity vs ${base.slice(0, 12)} (${files.length} changed file(s))`);
  print("RED (must be reverted or explicitly justified):", red);
  print("YELLOW (review and justify):", yellow);
  if (!red.length && !yellow.length) console.log("\nNo signs of weakened tests.");
  console.log(`\nSummary: ${red.length} red, ${yellow.length} yellow`);
  process.exit(red.length ? 1 : 0);
} catch (err) {
  console.error(`test-integrity failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(2);
}
