---
name: verify
description: Verification gate for MedalHang code changes. It reviews the diff against the project conventions and best practices, catches tests weakened to get a green run (deleted or skipped tests, removed or loosened assertions, raised timeouts or retries, type escapes, CI checks removed), and runs typecheck, API tests and e2e. Use it every time you have written or changed code in this repo, before you say the work is done, before committing, and whenever the Stop hook says code changed since the last verification. Also use it when the user asks to verify, check, review or "make sure everything is OK" with recent changes, even if they don't say "verify".
---

# Verify

You just changed code. This skill is the step between "I think it works" and "it is done". It has three jobs:

1. **Prove it works:** typecheck and tests, run for real, with the output read.
2. **Prove the proof is honest:** the tests were not bent to fit the code.
3. **Review it like a strict senior reviewer:** correctness, conventions, security, design.

The second job matters most. When a test fails after a change, the tempting fix is to edit the test until it passes: loosen an assertion, change the expected status, skip it, raise a timeout. That makes CI green while the bug ships. Here a failing test is evidence about the code until proven otherwise, and changing a test needs a reason you can state in one sentence ("the requirement changed: X now returns 409 instead of 400 because…").

## Steps

### 1. Scope the change
```bash
git status --short
git diff --stat $(git merge-base HEAD origin/main)
```
Read the full diff (`git diff $(git merge-base HEAD origin/main)` plus untracked files), not just the files you remember editing. Note which areas changed: API, web, DB schema, tests, config, CI.

### 2. Test integrity check (deterministic)
```bash
node .claude/skills/verify/scripts/test-integrity.mjs
```
It compares the branch with its base and reports:
- **RED:** deleted or renamed-away tests, fewer test cases, fewer `expect` calls, `.skip`/`.only`/`.todo`, `@ts-ignore`/`any`/`eslint-disable`, strictness reduced in tsconfig, CI check steps removed or made non-blocking.
- **YELLOW:** rewritten assertions, weak matchers (`toBeTruthy`, `expect.anything()`…), fixed sleeps, test runner config changes (timeouts, retries, include/exclude), test script changes, code changed with no test changed.

For every RED finding, revert it unless it is clearly legitimate (e.g. a test deleted together with the feature it tested). In that case the report must say why. For every YELLOW finding, look at the lines and either justify them in one sentence or fix them. Rewritten assertions deserve the closest look: compare old and new, and ask whether the *requirement* changed or only the *test* did.

The script only sees patterns. Also skim the test diff yourself for things it can't see: an assertion that now checks a different (easier) field, a fixture changed so the hard case disappears, a `try/catch` swallowing the failure.

### 3. Run the checks
Run them from the repo root. Run them for real every time, even if they passed earlier in the session: the code changed since then.

| Check | Command | When |
|---|---|---|
| Format | `pnpm format:check` (fix with `pnpm format`) | always |
| Lint | `pnpm lint` | always |
| Types | `pnpm typecheck` | always |
| Web unit + API integration tests | `pnpm test` | always (needs Postgres: `pnpm db:up`) |
| e2e | `pnpm e2e` | when `apps/web`, API routes or responses, the seed or e2e config changed |
| Build | `pnpm build` | when build config, dependencies or imports across packages changed |

Read the output. "Exit 0" is not the bar: check the test counts (did the number of tests drop compared with before?) and that no tests were skipped. If a check fails, fix the **code** first. Change a test only when the test itself is wrong, and say so explicitly in the report.

If a check cannot run (Postgres down, browser missing), do not count it as passed. Report it as **not run** and say why.

### 4. Review the diff
You are the author, and authors read their diff through what they meant to write. So for non-trivial changes the review goes to the independent `reviewer` subagent (`.claude/agents/reviewer.md`), which starts with a fresh context and is read-only.

**Delegate to `reviewer` when the diff** touches API logic (`*.service.ts`, `*.controller.ts`, guards, pipes, filters, `app.module.ts`, `create-app.ts`), the DB (`schema.ts`, migrations, seed), auth or ownership, or has more than ~100 changed lines outside tests. **Review it yourself** for small, low-risk changes (CSS, copy, a one-line fix, docs-adjacent config). A cold subagent costs time and tokens, so spend it where a missed bug is expensive.

When delegating, call the Agent tool with `subagent_type: "reviewer"` and a prompt that contains:
- the base ref (`git merge-base HEAD origin/main`);
- the user's request, **in their words** (so it can check the diff against what was asked);
- which areas changed.

Do **not** pass your own explanation of the design, why something is fine, or which parts to skip. That is exactly the bias the reviewer exists to avoid.

Handle what comes back:
- `blocking` findings: fix them, or, if you are sure one is wrong, put it in the report with the reason you disagree. Never drop a finding silently.
- `note` findings: fix or list them as notes.
- `NOT CHECKED` items: either check them yourself or list them in the report.

Whether you delegate or not, the bar is the same: go through `references/review-checklist.md`, and report only real problems with `file:line` and a concrete failure scenario ("user B can PATCH user A's entry by changing the id → 200 instead of 403"). Style preferences without a consequence are not findings.

Fix what you find, then go back to step 2: a fix is a code change too. After the fixes, re-run the reviewer only if they were substantial (new logic, not a renamed variable).

### 5. Report and record
Report in the user's language (Ukrainian for this user). Keep it short and scannable:

```
## Verification: ✅ PASS | ⚠️ PASS WITH NOTES | ❌ FAIL

| Check | Result |
|---|---|
| Test integrity | 0 red, 1 yellow (justified below) |
| Typecheck | ✅ |
| API tests | ✅ 21/21 (was 21) |
| e2e | ✅ 5/5 · or ⏭ not run: <reason> |
| Review | 🔍 independent (reviewer): 2 findings, 2 fixed · or self-review: <why not delegated> |

**Test changes justified:** <one line per rewritten/removed assertion, or "none">
**Findings:** <file:line: problem → scenario → fixed / left as note>
```

- **PASS:** all checks ran and passed, no red flags, no open findings.
- **PASS WITH NOTES:** green, but there are non-blocking notes or a check was legitimately skipped.
- **FAIL:** anything red, failing or unjustified. Say what is blocking.

Only on PASS or PASS WITH NOTES, record the verified state so the Stop hook lets you finish:
```bash
node .claude/skills/verify/scripts/verify-gate.mjs mark
```
Never run `mark` on FAIL, or to silence the hook without verifying. The marker means "a human can trust this", and recording it falsely defeats the whole gate.

## How the automation fits together
- `.claude/settings.json` has a **Stop hook** that runs `verify-gate.mjs check`. When the uncommitted code differs from the last `mark`, it asks you to run this skill before stopping. Docs (`*.md`) and `.claude/` are excluded.
- If the work is deliberately unfinished (the user asked a question mid-way, you are waiting on them), don't fake a verification. Tell the user the change is not verified yet and why.
- `.claude/agents/reviewer.md` is the independent reviewer used in step 4. It reports findings and never edits files: fixing stays with the author.
- The hook fires once per stop attempt (`stop_hook_active` prevents loops). Treat its reminder as a requirement, not a suggestion.
