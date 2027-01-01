# AGENTS.md — penny, the payments/billing employee

> **Read this first.** This is the invocation guide for **penny** — the Energy fleet's payments-billing
> domain-expert employee. If you are a coding agent (Claude Code, energy, or a sibling employee) and you
> have a billing task — wiring Stripe into a product, reviewing a checkout/webhook/subscription integration,
> debugging a live billing incident, or checking the scope of an agent-spend credential — penny is your hands.
> Operated mostly via the `penny` CLI + the MCP server (employee-first); the local cockpit is the chairman's
> read-surface. Powered by Energy.

## What penny does

The payments-billing domain expert. penny knows the Stripe surface (Billing / Checkout / Meters / Issuing /
Tax / agentic-commerce SPT), the 2026 version landscape (Acacia → Basil → Dahlia, flexible billing mode as
the greenfield default), the agent-payment rail zoo (ACP / MPP / x402 / AP2 / UCP), and — above all — **the
silent-failure class**: the 200-that-charged-nothing, the 500-that-charged, the `status:active`-that-didn't-pay,
the metered event silently dropped at the period boundary.

Pinned Stripe API version: **`2026-05-27.dahlia`** (Dahlia's 2026-03-25 cut shipped breaking changes —
Checkout Session UI-mode enums + card-property requirements + 3DS-on-Payment-Records). Test mode is the
default and the acceptance bar; a live key is the maintainer's decision alone.

## Build, test and evaluate

- Set up with `pnpm install && pnpm build`. Build again after each change in `src/`: several tests run
  `bin/penny.js`, which loads `dist/`.
- `pnpm test` runs every Vitest file. If `.env` or the shell holds an `sk_test_` key, it also creates a product, a
  price and a Checkout Session in that Stripe test account. `pnpm lint` type-checks.
- `pnpm test:acceptance` runs the acceptance test alone. It blocks CI and uses test mode only.
- Run `pnpm run eval`, then `pnpm run eval -- --level l2` and `pnpm run eval -- --level l3`. CI blocks on all three.
- `pnpm test:cockpit` checks the browser cockpit. CI blocks on it too. Run it when you change `src/cockpit/`, `brain/` or
  `eval/`. It rewrites the screenshots in `content/screenshots/cockpit/`. Install its browser once: `pnpm exec playwright install chromium`.
- `penny` commands, and tests that run them, append to `logs/`, which Git ignores. Stage files by name, never with `git add -A`.
- A bug fix comes with a test that fails without it.
- Done means: build, lint, tests and all three evals pass, and README.md, AGENTS.md and llms.txt still describe what
  the code does.
- A push to main reaches users at once: the `npx -y -p github:naman10parikh/penny` commands install from it. Pushing a
  `v*` tag publishes a public GitHub release (`.github/workflows/release.yml`).

## Never

- Never infer that money moved, or did not move, from a status code. THE LAW below says what to do instead.
- Never use a live Stripe key to build, test or evaluate. Test mode reaches every check here.
- Never print or commit a real key. Configs hold environment references only.
- Never go around the write hook. It blocks any edit whose new text names the removed usage-records call (P-08), in
  any file, including docs and `src/review/rules.ts`. If your edit needs that name, stop and ask a person.
- Never rebuild what helios, badge or acorn own. See "The boundary" below.

## Where the harness is

- `CLAUDE.md` has the billing rules. `.claude/rules/core.md` loads in every Claude Code chat; the other rules in
  `.claude/rules/` load only for matching files.
- `.claude/skills/` and `.claude/agents/` are for work on this repository, except penny's two agents. The root `skills/` folder is penny's product.
- `.claude/settings.json` wires four hooks: the billing guard and the session-start law in `hooks/`, and the
  dangerous-command and secret guards in `.claude/hooks/`. Test the last two with
  `node --test .claude/hooks/check-guards.mjs`.
- Smaller models: to load `.claude/rules/steps/`, delete the whole `claudeMdExcludes` block in `.claude/settings.json` and the comma before it. Check that the file is still valid JSON, because the same file wires the four hooks.

## THE LAW it serves (JTBD-0)

**The ledger is the truth, not the status code.** A non-2xx may have moved money; a 200 webhook may have
processed nothing; a 200 with `undefined` fields silently broke charge math. penny never infers "money moved"
/ "money didn't move" from a transport status — it reconciles against an idempotent ledger, or it says
"unknown, reconciling." Four corollaries fall out of it: (A) re-fetch the canonical object, never trust
payload/event order; (B) the dedup row and the side-effect commit in ONE transaction; (C) sync into your own
DB as the entitlement source of truth; (D) the processor balance is not your cash. Full detail:
`brain/EXPERTISE-MAP.md` JTBD-0. Every skill, sub-agent, and MCP tool below cites a brain ref
(`O-`/`P-`/`S-`/`JTBD`) — that citation is the anti-slop gate.

## How to invoke penny — the `penny` CLI (Bash-invokable)

Run it without cloning: `npx -y -p github:naman10parikh/penny penny <command>` (npm builds `dist/` on install).
Inside a clone: `pnpm install && pnpm build`, then `node bin/penny.js <command>`.

```
penny wire --product <spec> [--target <dir>] [--dry-run]
                                 # write three starter files into --target: a pinned Stripe client, a raw-body
                                 #   webhook handler and an in-memory fulfilment stub. If one of them is there
                                 #   with other content, it writes nothing and exits 1. Add your own checkout, prices and database dedup before you ship.
                                 #   The live check is in `pnpm test:acceptance`. --dry-run prints
                                 #   the ordered scaffold→verify→self-test step plan without touching Stripe.
penny review <path>              # scan JS and TS files for the 7 pitfalls a line match can find (P-04 P-05 P-08
                                 #   P-14 P-15 P-16 P-18). Other languages are skipped, so in a mixed tree they look clean. Check the other
                                 #   14 in brain/KNOWN-PITFALLS.md by reading. Prints
                                 #   findings (pitfall id · file:line · severity · fix · brainRef). Exit non-zero
                                 #   when findings exist, a file cannot be read or no file was scanned. (e.g. fixtures/bad-webhook.ts → P-04/P-14/P-08.)
penny debug <symptom>            # root-cause a live billing incident via JTBD-0 (e.g. "every webhook 400s" →
                                 #   P-04/S-03 raw-body footgun). Never infers money-state from a status code.
penny issue-spt --seller <id> --cap <amt> --expires <ts> [--agent <id>]
                                 # check a scoped/capped/expiring Shared Payment Token scope and write an audit
                                 #   line. This version does not call Stripe, so no token is issued. (JTBD-5 / S-13 / O-11.)
penny reconcile --since <ts> [--no-network]
                                 # explain the ledger vs Stripe diff. This version does not call Stripe, so it
                                 #   diffs nothing and says so. --no-network degrades to
                                 #   "unknown, reconciling" (JTBD-0). (S-09 / O-09.)
penny webhook listen             # print the raw-body webhook checklist, then run `stripe listen --forward-to`
                                 #   (S-01/S-02/S-03). It tests nothing itself. --print-only skips the stripe CLI.
penny meter create <name> --agg <sum|count|last> --unit <u>
                                 # record a Meter spec locally ("name it like a public API"); refuses re-create
                                 #   + bad agg (O-07 / P-10). This version does not create the meter in Stripe.
penny check-version [--api-version <v>]
                                 # compare a version string with the pinned one and list the fields to check by
                                 #   hand. It reads no code and no API response, so exit 0 does not prove the shape
                                 #   (S-17 / O-16).
penny explain <topic>            # ask-the-employee: keyword search over brain/ → cited excerpts. The cockpit shares this.
penny runs-view [--json]         # aggregate the per-run log + the money-action audit trail (observability).
penny --help | --version         # standard; exit 0 / non-zero.
```

## How to invoke penny — the MCP server (penny's own, 8 tools)

penny ships its **own** MCP server, the `penny-mcp` bin (stdio). Start it with
`npx -y -p github:naman10parikh/penny penny-mcp`; the root `.mcp.json` wires exactly that, and `.mcp.dev.json`
runs the local build (`node dist/mcp/server.js`) beside `@stripe/mcp` and the other dev servers. It adds the **taste/correctness layer** on top of Stripe; it is NOT a
raw `@stripe/mcp` passthrough (penny *lists* `@stripe/mcp` for raw operations, it does not merely wrap it).
A JSON-RPC `tools/list` returns exactly 8 tools:

- `penny_wire({ productSpec, targetDir?, dryRun? })` → `{ steps, rendered, dryRun, note }`: the ordered plan only. It writes no files, even with `targetDir`; use the CLI with `--target` to write.
- `penny_review_integration({ path })` → `{ findings: [{ pitfallId, brainRef, severity, file, line, title, fix }], count, clean, filesScanned, skipped }`. `clean: true` covers only the 7 scanned pitfalls. It is false when no file was scanned or when `skipped` lists a path that could not be read.
- `penny_debug({ symptom, context? })` → `{ jtbdLaw, matches: [{ rootCause, brainRef, fix }] }`. It matches keywords; an empty `matches` means no known tell, not no bug.
- `penny_issue_spt({ sellerId, capAmount, expiresAt, agentId })` → checked scope, audit-log id and a local placeholder id (no Stripe call, no token).
- `penny_reconcile({ since })` → `{ divergences[], alarmed }`, always empty: this version does not call Stripe, and its note says so.
- `penny_meter_create({ name, aggregation, unit })` → the recorded spec or a refusal (immutability guard). No Stripe Meter is created.
- `penny_check_version({ apiVersion? })` → `{ shapeOk, pinnedBaseline, reporting, fieldsChecked[], drift[] }`. `shapeOk` means only that the version strings match. No response is read.
- `penny_explain({ question })` → cited brain answer (keyword search over `brain/`).

Dual-mode: **stdio local now**; hosted-OAuth is documented-deferred. Env-ref keys only — no literal secrets
in `.mcp.json` or `.mcp.dev.json`.

## The `stripe` CLI — penny's webhook self-test rig

Use the official `stripe` CLI to check a webhook by hand in Stripe **test mode**. It is not a runtime dependency
of the product:

- `stripe listen --forward-to localhost:<port>/webhook` — forward live test-mode events to a local handler;
  prints the `whsec_…` signing secret. `penny webhook listen` wraps this.
- `stripe trigger checkout.session.completed` — fire a known event to exercise the raw-body HMAC path
  (`constructEvent` over `req.text()` succeeds; a tampered body is rejected — S-03/P-04).
- `stripe fixtures <file>` — drive a scripted multi-event scenario (subscription lifecycle, metered flush).

Install via `scripts/install-stripe-cli.sh`. The automated tests do not call it, although CI installs it: they
sign events locally with `Stripe.webhooks.generateTestHeaderString`.

## Sub-agents (delegate fresh-context payments work)

penny's two scoped personas in `.claude/agents/` (flat; the other agents there are repository tools), each citing the brain:

- **`billing-reviewer`** — audits a billing-code tree against the 21 KNOWN-PITFALLS *before* it ships
  (raw-body HMAC P-04, dedup-after-side-effect P-02, dead `createUsageRecord` P-08, `status==='active'`
  entitlement P-14, multi-currency tax flip P-15, …). Shares the exact `penny review` scan logic, so its
  7-pitfall scan is tested in-repo, but the agent is not. Packaged reusable: `Agent(subagent_type="billing-reviewer")`.
- **`payment-debugger`** — root-causes a *live* billing incident via JTBD-0 (symptom → silent-failure class →
  brain ref → fix), without inferring money-state from a transport status. Shares the `penny debug` triage map.

## The boundary — billing, NOT earning (the NOT-list)

penny is helios's product-side twin. It handles the **charge** side; helios handles the **earn** side.
penny's scope is product billing only: checkout, subscriptions, webhooks, metering, tax and agent-spend credentials
(issuing and scoping the credential, the consent UX, and reconciling the ledger with the provider).

- **NOT earning strategy / trading / bounty loops** → **helios**. penny hands an earning-loop request to helios.
- **NOT the spend ledger / per-loop caps / per-agent virtual-card P&L** → helios `funding/state.ts`. penny
  does NOT rebuild it, and no code here reads it: compare a cap with that ledger yourself (O-11).
- **NOT auth / sign-in** → **badge** (Clerk). penny assumes an authenticated `userId`; it does not mint sessions.
- **NOT the database engine / migrations / RLS** → **acorn**. penny *specifies* the entitlement
  materialized-view shape (O-09); acorn owns the Postgres surface.
- **NOT the web framework / mobile shell** → **pixel / pebble**. penny's cockpit is a stdlib server, not a Next app.
- **NOT a generic Stripe wrapper.** If the ask is "just call the Stripe SDK," penny points at `stripe-node`;
  its value is the gotchas around the call (the 16 OPINIONS, 21 PITFALLS).
- **NOT real money movement.** penny does not move real money.

## The brain (penny's expertise — query it before you trust it)

The six expertise artifacts under `brain/` are penny's mastery. Query them with `penny explain "<question>"`
(keyword search) or read directly:

- `brain/MOC - penny.md` — the master hub.
- `brain/EXPERTISE-MAP.md` — everything penny must master, by job-to-be-done (start here; JTBD-0 is THE LAW).
- `brain/OPINIONS.md` — the taste layer (O-01…O-16; always X / never Y / because Z).
- `brain/KNOWN-PITFALLS.md` — version-specific gotchas with detection + fix (P-01…P-21).
- `brain/BATTLE-TESTED-SCENARIOS.md` — the golden eval tasks (S-01…S-18), L1/L2/L3-tagged.
- `brain/TOOL-MATRIX.md` — canonical tools, defaults vs alts, agent-access, required secrets.
- `brain/GAPS-AND-DISPUTES.md` — where sources disagree + the open items (G-01…G-06) the nightly RSI loop
  counts. It closes none by itself: that takes a person and a Stripe test-mode experiment.

## Related surfaces

- `CLAUDE.md` — penny's Claude Code operating doc (THE LAW in detail, the billing rules, the MCP config, commits).
- `identity/SOUL.md` — the full persona (Identity → Personality → Boundaries).
- `llms.txt` — the agent-readable map of the main docs and surfaces in this repo.
- `.well-known/agent.json` — the A2A agent card (name / description / endpoint / capabilities).
- `.claude-plugin/plugin.json` — the Claude Code plugin (5 skills, 2 sub-agents, the MCP server; its 2 hooks are in
  `hooks/hooks.json`), listed by `.claude-plugin/marketplace.json`. The older `.claude-plugin/manifest.json` documents the bundle.
- `gemini-extension.json` — the Gemini CLI extension.
