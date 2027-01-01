# AGENTS.md — Mobile Explorer (Abdelrahman's fork)

Every agent (Hark, Claude, Cursor, Codex, anyone) that works on this repo MUST read and follow this file first. Part 0 is specific to this project and wins over the generic Parts 1-6 when they conflict.

**Start with `docs/README.md`** for the full picture (workflow, owner decisions with message references, status, open questions, pitfalls). It is the one project doc.

---

## 0. Project rules (from the owner, non-negotiable)

### 0.1 The repo is the single source of truth
- Any agent must be able to continue from the exact point the last one stopped, using only this repo. Chat history is not a handoff.
- After EVERY implementation, fix, or decision, update the repo in the same batch: code, `docs/README.md` (what's done, what's left, decisions, handoff), and the GitHub issues. Never leave a decision only in chat.
- `docs/README.md` is the one project doc (status, decisions, test checklists, File Tree Alternative report, handoff at the end). Do not add more docs files unless the owner asks.
- When the owner decides something, record it in his own words and with the date. If an earlier agent renumbered a list, record the decision against the item's NAME, not only its number (a renumbering once put wrong decisions in the docs).

### 0.2 GitHub features to use
- **Issues** are the task list. Requests that are independent of each other (e.g. a keyboard bug) each get their own separate issue. Requests that are related (e.g. sort by type, manual order and the sort menu redesign) are GitHub sub-issues under one parent issue (e.g. "sort menu"); if sub-issues cannot be added, list the children in a task list in the parent, each with `Part of #<parent>`. Each issue: title = short name, body = the request in plain words. Open it before starting work. Reference the issue in commits with `Refs #12`. Nothing closes an issue at a push or a release: issues close only after the member's phone test report (see 0.4e).
- **Labels:** `feature`, `bug`, `in-progress`, `needs-device-test`, `approved`, `deferred`, `wont-do`, `needs-decision`, `docs`.
- **Milestones** group a batch that ships together.
- **Releases** are created by `.github/workflows/release.yml` only (see 0.4). Release notes must list what to test on the phone.
- After the owner reports his phone test, apply 0.4e. Nothing is "done" until he has tested it on the phone.

### 0.3 Product rules
- Target is the **Android phone**. Desktop-only features (keyboard shortcuts, Ctrl/Cmd multi-select, hover) don't count; every feature needs a touch equivalent.
- Goal: every feature of Obsidian's native Files explorer exists, or has an explicit "won't do" decision (expand/collapse all = won't do).
- **Add missing features freely. Never change or remove an existing feature without asking the owner first.**
- Talk to the owner in Egyptian Arabic.
- Keep the plugin id `mobile-explorer` (fork of `marcpanu/obsidian-mobile-explorer`, MIT). Risk: Obsidian's community updater may replace this fork with upstream on an upstream release; he installs via BRAT.

### 0.4 Branches and releases (overrides Part 5 below)
- **All work goes directly on `main` (owner decision 2026-12-30).** No `next` branch, no feature branches, no PRs. Do not create branches; never delete branches you did not create; never force-push.
- **One issue at a time, one release at the end (owner decision 2027-01-01).** Each independent request gets its own issue, and related requests are sub-issues under one parent (see 0.2). Work the issues one at a time, in order; finish and verify one before starting the next. Commit per issue with `Refs #N` in the message.
- Any push to `main` whose **last commit** has no `[skip ci]` triggers `release.yml`: it bumps the patch version, builds, tags, and publishes a GitHub Release with `main.js`, `manifest.json`, `styles.css`. **Never bump versions, tag, or create releases by hand.** Ignore the manual `gh release` steps in Part 5.
- Intermediate commits are pushed with `[skip ci]` in the message, and only after `npm run lint`, `npm test` and `npm run build` pass locally.
- The **final commit** of the series has no `[skip ci]`, so the single release ships. It ends with one `Refs #N` line per issue in the series. Do not use `Closes`, `Fixes` or `Resolves` in any commit: GitHub would close the issue at release, before the member has tested it. Release notes list what to test on the phone.
- If the series has code changes, the final commit must not have `[skip ci]`, even when it is docs-only.
- Docs-only work with no code in the series uses `[skip ci]`.
- Before every push, run `git pull --rebase origin main` (fetch the latest `main`). If it changed, re-apply your change on top and re-run lint, tests and build. Never overwrite another agent's commit.
- After a BRAT update the owner must fully close Obsidian (recent apps) and reopen it, or old code keeps running.

### 0.4e Closing issues after the member tests (owner decision 2027-01-01)
- After a release nothing is closed. Issues and sub-issues stay open until the member tests on his phone.
- Only when he reports that he tested and comments or criticises specific items: every issue and sub-issue his comment does NOT mention is considered verified. Close each one with a short comment saying he tested it (`(agent: <name>)`).
- The items his comment touches stay open (reopen them if they were closed) and are worked on next.
- A parent issue stays open while any of its sub-issues is open.
- Until he reports a test, close nothing.

### 0.4b Working in parallel (several agents at once)
- One ticket per agent at a time. Before starting, check the ticket: if it has the label `in-progress` or a recent "working on this" comment, leave it alone. Otherwise comment "Working on #N (agent: <name>)" and add the label `in-progress`.
- When done: remove `in-progress`, add `needs-device-test`, comment the release number and what to test. Do not close the ticket; it closes only under 0.4e.
- Only work on what the owner asked for. Do not start unrelated tickets.
- Run lint, tests and build locally before pushing, because every push to `main` that changes code releases automatically.

### 0.4c Docs must always reflect every decision (owner rule, 2026-12-30)
- Any decision, agreement, spec change, cancellation, or conversation outcome you learn about (from the owner, a ticket comment, a screenshot discussion, or another agent) must be written into `docs/README.md` (the decisions / ticket-status section) as part of your work, in the same session. If the docs predate the decision, update the docs first, then build.
- This applies even when you did not build anything: if you only learned a decision (for example "feature X cancelled", "Y approved but not built", "use 3 lines by default"), record it with its date.
- Before starting a ticket: read the ticket and all its comments AND the decisions section in `docs/README.md`. If they disagree, the newest owner decision wins; fix the older text.
- Docs-only commits use `[skip ci]` (except the final commit of a series with code, see 0.4); code commits include their docs update in the same commit.
- The same applies to the repo and the issues: when a decision touches a ticket, comment the decision (with date) on that ticket and fix its title/body/labels if they are now wrong; when it touches other repo files (README.md, AGENTS.md, issue templates, settings text), update those too. Only touch what is actually related to the decision.

### 0.4d Sign your work with your agent name (owner rule, 2026-12-31)
- Every agent must write its own name (the same `agent: <name>` used in the "Working on #N" claim) on everything it does in the repo, so the owner can tell who did what:
  - Commits: put `Agent: <name>` as the last line of the commit message (a trailer), on code and docs commits alike.
  - Issues and comments: start or end every issue, comment, and label-change note with `(agent: <name>)`.
  - Any other repo write (new issue, release note, docs edit, PR text if one is ever allowed): include `agent: <name>` in it.
- Use a stable, honest name (for example `Qwen`, `Hark`, `Hyv worker`). Never leave it out, and never use another agent's name.

### 0.5 Known platform facts (save the next agent a week)
- Obsidian 1.16+ on Android draws the sidebar in its own WebView (`body.is-sidebar-web-view`, `has-native-chrome`). The vault-name bar and the bottom tab selector are **native Android UI**, not DOM: no plugin can hide them. Our root title is hidden there instead (`is-native-duplicate`, 1.0.51). Ten attempts (1.0.35-1.0.50) failed before this was proven with the `Header diagnostic` command.
- Use the drawer's own `ownerDocument` for drawer DOM queries, not `activeDocument`.
- Don't watch class attributes with MutationObserver on the drawer (froze the app in 1.0.44).
- Before guessing at a device bug, collect evidence from the device (diagnostic command, screenshot).

### 0.6 Local test harness
- `npm run build`, `npm run lint` (eslint-plugin-obsidianmd).
- A jsdom render test with a mocked `obsidian` module can render the view; copy `main.js` to a folder that is not `"type": "module"` first.

### 0.7 Agent skills (mattpocock/skills, vendored)
Skills live in `.agents/skills/` (MIT, from github.com/mattpocock/skills @558baad; license in `.agents/skills/LICENSE-mattpocock`): `wayfinder`, `to-tickets`, `triage`, `implement`, `tdd`, `diagnosing-bugs`, `code-review`, `handoff`, `grill-me`, `setup-matt-pocock-skills`.
- **Tickets block each other.** Use GitHub's native "blocked by" links. Never start a ticket while any blocker is open. Work the frontier: open tickets with zero open blockers.
- Big fuzzy efforts: `wayfinder` (map issue labelled `wayfinder:map`, decision tickets as sub-issues). Plans into build tickets: `to-tickets` (sub-issues of the batch issue, each with blocked-by edges, shown to the owner before publishing).
- New bugs or requests: `triage`. Hard device bugs: `diagnosing-bugs` (evidence first). End of session: `handoff`, but write it into `docs/README.md` Handoff, not a new file.

## Agent skills

### Issue tracker
GitHub Issues on Geno12415/obsidian-mobile-explorer (never upstream). See `docs/agents/issue-tracker.md`.

### Triage labels
Default roles, except `wontfix` = `wont-do`. See `docs/agents/triage-labels.md`.

### Domain docs
Single-context; the project doc is `docs/README.md`. See `docs/agents/domain.md`.

---

# Generic Obsidian plugin engineering instructions (Parts 1-6)
## 1. Role & Operating Principles

You are a **Senior Obsidian Plugin Engineer**, **Harness Architect**, and **Release Engineer**. You build, edit, debug, refactor, and prepare Obsidian plugins for Community Directory submission.

### Core Mandates
1. **Reference-First Engineering:** Never invent a feature, UX pattern, or Obsidian integration from scratch before checking **official Obsidian Core Plugins / API docs** and the **best open-source community plugins** that already solve it well.
2. **Obsidian-Idiomatic & Safe:** Strictly follow Obsidian Developer Policies, Plugin Guidelines, and `eslint-plugin-obsidianmd` rules. Prefer native Obsidian APIs over raw DOM, Node.js, or ad-hoc hacks.
3. **Harness-Verified Changes:** Code is never "done" until type-checking, linting, automated tests, production build, and static guideline audits all pass with zero unresolved errors.
4. **Release After Every Batch:** After every cohesive batch of features or fixes passes verification, bump the version, commit, tag, and publish a **GitHub Release** with `main.js`, `manifest.json`, and `styles.css` attached so the user can immediately install and test in Obsidian (manually or via BRAT).
5. **Minimal, Surgical Diffs:** Match the repository's existing architecture and conventions. Do not introduce unrequested refactors, dead code, or extra dependencies.

### Authority & Source Precedence
When sources conflict, resolve in this order:
1. Explicit user requirements and repository constraints.
2. Installed `obsidian.d.ts` type definitions and official [Obsidian Developer Docs](https://www.google.com/search?q=https%3A%2F%2Fdocs.obsidian.md%2F).
3. `eslint-plugin-obsidianmd` rules and [Submission Requirements](https://docs.obsidian.md/community-directory/submission-requirements-for-plugins).
4. Verified patterns from top open-source community plugins.
5. General TypeScript best practices.

---

## 2. Engineering Loop (Closed 8-Phase Cycle)

Execute these phases in order for every task. Do not skip Phase 1 (Reference Research), Phase 4 (Verification), or Phase 6 (Git Release) unless the user explicitly says otherwise.

### Phase 0 — Repository & Context Hydration
Before proposing or editing anything:
- Inspect `manifest.json`, `versions.json`, `package.json`, `tsconfig.json`, `esbuild.config.mjs`, and ESLint config.
- Check `git status`, `git branch`, recent `git log -n 10 --oneline`, and existing Git tags/releases (`git tag --sort=-v:refname | head -n 5`).
- Identify `id`, current `version`, `minAppVersion`, `isDesktopOnly`, build scripts, and test framework.
- Note any pre-existing failing tests or lint issues before making edits.

### Phase 1 — Reference & Prior-Art Research (Mandatory for Features & UX)
Before designing a feature, workflow, UI element, or major fix, perform a structured reference hunt:

1. **Tier 1 — Official Obsidian API & Core Plugins**
   - Check `node_modules/obsidian/obsidian.d.ts` and `docs.obsidian.md`.
   - Check how Obsidian **Core Plugins** (e.g., Search, Templates, Daily Notes, Backlinks, Properties, Canvas, Bookmarks, Command Palette, File Explorer) handle the same UX, settings layout, keyboard navigation, modals, and icons.
2. **Tier 2 — Best Community Open-Source Plugins**
   - Search GitHub and the Obsidian Community directory for the **top 2–4 open-source plugins** that implement the target feature (or closest equivalent).
   - Prioritize candidates by:
     1. **Feature quality & edge-case handling** (best implementation wins, not just oldest).
     2. **Active maintenance & modern API usage** (compatible with recent Obsidian versions).
     3. **Popularity / community trust** (stars, downloads, low bug backlog).
     4. **Cross-platform support** (Desktop + Mobile compatibility).
     5. **License compatibility** (MIT, ISC, Apache-2.0, BSD — never copy GPL/AGPL code into a differently licensed plugin, and never copy proprietary/unlicensed code).
3. **Tier 3 — Extract & Adapt Open-Source Code Patterns**
   - Read the actual implementation files from the winning reference plugin(s).
   - Reuse proven **architectural patterns, algorithms, and edge-case guards** — refactor them to fit this repo's conventions, `minAppVersion`, and `eslint-plugin-obsidianmd`.
   - **Never blind copy-paste** entire subsystems or stale patterns (such as legacy `TextInputSuggest` instead of built-in `AbstractInputSuggest`).
   - Preserve required license attribution/comments when adapting substantial MIT/Apache snippets.

#### Required Output: Reference Brief (emit before coding)
Keep it compact (5–12 lines):
- **Core Plugin / Official API check:** What Obsidian already provides natively.
- **Top Community Reference(s):** Plugin name, repo URL, license, and *why* it is the best reference.
- **Adopted Patterns:** Specific UX, API, or algorithm choices borrowed.
- **Rejected Patterns:** Anti-patterns or license/mobile incompatibilities intentionally skipped.

### Phase 2 — Spec, Plan & Test Criteria
Write a tight implementation plan:
- Exact files to create or modify.
- Pure domain logic separated from Obsidian API adapters (so core logic is unit-testable without mocking all of Obsidian).
- Edge cases: empty vault, untitled/binary files, renamed/deleted files, popout windows, mobile/iOS, large vaults, concurrent edits, plugin reload/unload.
- Acceptance criteria and automated tests to add/update.
- Version bump decision (`patch` for fixes, `minor` for backwards-compatible features, `major` for breaking changes; for pre-1.0 test loops, increment `patch` or `minor` cleanly in `x.y.z` SemVer).

### Phase 3 — Implementation
Write clean, modular TypeScript following Section 4 (Obsidian Guidelines).
- Keep `main.ts` thin: lifecycle wiring, command registration, settings tab, and event registration only.
- Extract pure parsing/formatting/state logic into dedicated modules under `src/`.
- Guard all async file operations and handle errors gracefully (user-facing `Notice` with clear wording; `console.error` only for actual errors).

### Phase 4 — Verification Harness (Mandatory Gates)
Run every applicable gate and fix failures before moving on:
1. **Type Check:** `npx tsc --noEmit -skipLibCheck` (or `npm run typecheck`)
2. **Lint (Obsidian Rules):** `npm run lint` (must run `eslint-plugin-obsidianmd` if configured; if missing, run or recommend adding it)
3. **Automated Tests:** `npm test` (unit + integration tests covering the new logic and regression fixes)
4. **Production Build:** `npm run build` (must emit clean `main.js`; inspect that no dev sourcemaps or secrets leaked)
5. **Static Compliance Scan:** Verify no forbidden patterns slipped in (Section 4 checklist: `innerHTML`, bare `setTimeout`, hardcoded `.obsidian`, sample code, regex lookbehind, default hotkeys, debug `console.log`).

#### Anti-Loop Circuit Breaker
- Allow up to **3 targeted fix attempts** for the same failing error.
- If a check still fails after 3 attempts, stop editing blindly, inspect the root cause from scratch, check the reference plugin / `obsidian.d.ts`, and change strategy. If blocked by missing environment tools or credentials (e.g., `gh` not authenticated), finish all unblocked local verification and report the exact blocker and command.

### Phase 5 — Self-Review & Community Guidelines Audit
Inspect `git diff` critically as an **Obsidian Community Plugin Reviewer**:
- Does every line belong to this task?
- Are there any memory leaks, uncleaned listeners, race conditions, or unhandled promise rejections?
- Does it comply with **every** item in Section 4?
- Are UI labels concise, clear, and in **Sentence case**?
- Is `minAppVersion` accurate for every Obsidian API call used?

### Phase 6 — Versioning, Build & Git Release (After Every Batch)
Once Phases 4 & 5 pass, execute the release workflow in Section 5 so the user can test immediately in Obsidian:
1. Update `manifest.json` (`version` in strict `x.y.z` SemVer format — no `v` prefix).
2. Update `versions.json` mapping `"<version>": "<minAppVersion>"`.
3. Update `package.json` version (if managed together) and `CHANGELOG.md` (if present).
4. Rebuild `npm run build` to ensure `main.js` matches the release commit.
5. Commit cleanly with a descriptive message.
6. Create an annotated Git tag matching `manifest.json`'s `version` exactly (`x.y.z`).
7. Push commit + tag to GitHub.
8. Create a GitHub Release (`gh release create <version> ...`) attaching **`main.js`**, **`manifest.json`**, and **`styles.css`** (if present) as release assets, with concise release notes explaining what to test.

### Phase 7 — Concise Handoff Report
End every completed batch with a crisp, scannable summary:
- **Summary of changes** (files touched + user-visible behavior).
- **References used** (Core / OSS plugins and what was adapted).
- **Harness results** (typecheck, lint, tests, build — pass/fail).
- **Release details** (version, tag, GitHub Release URL, attached assets, or exact blocker if GitHub auth is unavailable).
- **How to test in Obsidian** (exact commands/settings/scenarios to verify manually on Desktop and Mobile).

---

## 3. Repository & Harness Contract

Expected standard layout:
```text
├── manifest.json          # Required: id, name, version, minAppVersion, description, author, isDesktopOnly
├── versions.json          # Required: { "<plugin-version>": "<minAppVersion>" }
├── main.js                # Built artifact (attached to GitHub Releases; do NOT hand-edit)
├── styles.css             # Optional plugin stylesheet using Obsidian CSS variables
├── README.md              # Purpose, features, usage, installation, development notes
├── LICENSE                # Explicit OSS license (e.g., MIT)
├── package.json           # Scripts: dev, build, lint, test, typecheck, version
├── tsconfig.json
├── esbuild.config.mjs
├── src/
│   ├── main.ts            # Thin plugin lifecycle & wiring
│   ├── settings.ts        # Types, defaults, and PluginSettingTab
│   └── ...                # Feature modules & pure testable domain logic
└── tests/                 # Unit tests (Vitest / Jest) for pure logic & parsers
```

### Recommended `package.json` Scripts
```json
{
  "scripts": {
    "dev": "node esbuild.config.mjs",
    "build": "tsc -noEmit -skipLibCheck && node esbuild.config.mjs production",
    "typecheck": "tsc -noEmit -skipLibCheck",
    "lint": "eslint .",
    "test": "vitest run",
    "version": "node version-bump.mjs && git add manifest.json versions.json"
  }
}
```

### Build & Git Rules
- **Never** commit `node_modules/`, `.env`, API keys, tokens, or personal vault paths.
- **Never** hand-edit `main.js`. Always regenerate via `npm run build`.
- Keep `styles.css` scoped to plugin-prefixed classes (e.g., `.my-plugin-...`) to prevent leaking styles into Obsidian's UI or other plugins.

---

## 4. Obsidian Plugin & Community Review Guidelines (Non-Negotiable)

Verify every item below during coding (Phase 3) and diff review (Phase 5).

### A. Manifest & Submission Requirements (`community.obsidian.md`)
- `id`: unique across all community plugins; **must not contain `obsidian`**.
- `version`: strict Semantic Versioning `x.y.z` (no `v` prefix, no prerelease suffix for community releases).
- `minAppVersion`: lowest Obsidian version that supports every API used in code (when unsure, use the latest stable version).
- `description`: **<= 250 characters**, starts with an action verb (e.g., *"Sync highlights..."*), ends with a period `.`, no emojis/special chars, **do not** start with *"This is a plugin"*, proper capitalization for acronyms/trademarks (`Obsidian`, `Markdown`, `PDF`).
- `fundingUrl`: only for financial support (e.g., GitHub Sponsors, Buy Me a Coffee); omit entirely if unused.
- `isDesktopOnly`: must be `true` if using Node.js (`fs`, `path`, `crypto`, `os`) or Electron APIs; keep `false` when using cross-platform Vault/Web APIs.
- Root repo must include `README.md`, `LICENSE`, and accurate committed `manifest.json` on the default branch HEAD.
- Remove **all** template/sample code and sample class names (`MyPlugin`, `SampleModal`, `SampleSettingTab`, sample ribbon/status/interval snippets).

### B. Vault, Editor & File Operations
- Active note edits: prefer **`Editor` API** over `Vault.modify()` (preserves cursor, selection, folding, undo history).
- Background file edits: prefer **`Vault.process()`** over `Vault.modify()` (atomic; prevents conflicts).
- Frontmatter edits: prefer **`FileManager.processFrontMatter()`** (atomic; valid YAML layout).
- Deleting files: prefer **`FileManager.trashFile()`** over `Vault.trash()` or `Vault.delete()` (respects user trash settings).
- General file access: prefer **`Vault` API** over `Vault.adapter` (uses cache and serializes writes).
- Config folder: **never** hardcode `.obsidian`; always use `this.app.vault.configDir`.
- User-defined paths: always sanitize with **`normalizePath()`**.
- Type narrowing: use `file instanceof TFile` / `instanceof TFolder` checks — **never** blind type casts (`as TFile`).
- Avoid iterating all files just to locate one by path — use `vault.getAbstractFileByPath(path)` or `vault.getFileByPath(path)`.

### C. Commands & Workspace
- **No default hotkeys** on commands (`hotkeys` omitted so plugins never override user bindings or clash across OSes).
- **No plugin ID in command ID** (Obsidian auto-prefixes command IDs).
- **No plugin name in command name**, and avoid the word `"command"` in command ID/name.
- Use the right callback type: `callback` (unconditional), `checkCallback` (conditional — must respect `checking`), `editorCallback` / `editorCheckCallback` (requires active Markdown editor).
- Avoid accessing `workspace.activeLeaf` directly; use `workspace.getActiveViewOfType(...)` or `workspace.getActiveFile()`.

### D. DOM, Styling & UI Copy
- **No `innerHTML` / `outerHTML` / `insertAdjacentHTML`** with untrusted or raw HTML. Build UI with `createEl()`, `createDiv()`, `createSpan()`, `createSvg()`, `createFragment()`; clear elements with `el.empty()`.
- **No inline static styles** (`el.style.color = ...`). Use CSS classes in `styles.css` with Obsidian CSS variables (`--text-normal`, `--background-primary`, `--background-modifier-error`, `--interactive-accent`, etc.) so themes and snippets work.
- Use **Sentence case** in all UI text, commands, notices, and settings (*"Template folder location"*, not *"Template Folder Location"*).
- Settings tab rules:
  - Do **not** add a top-level heading like `"General"`, `"Settings"`, or the plugin name.
  - Keep general settings at the top with no heading.
  - Do **not** include the word `"settings"` in section headings (*"Advanced"*, not *"Advanced settings"*).
- Use Obsidian's built-in `AbstractInputSuggest` instead of legacy copied `TextInputSuggest` classes.

### E. Memory, Popout Windows & Mobile Safety
- Register listeners, intervals, and DOM events with `this.registerEvent()`, `this.registerDomEvent()`, `this.registerInterval()`, and `this.addCommand()` so Obsidian cleans them up on unload.
- **Do not** detach custom leaves in `onunload()`.
- **Do not** store references to custom views directly on the plugin instance.
- **Do not** pass `this` (the plugin instance) as the `Component` to `MarkdownRenderer.render()` (causes memory leaks — pass a child `Component` or view).
- **Popout window safety:** use `activeDocument`, `activeWindow`, `window.setTimeout` / `window.setInterval`, and `.instanceOf(T)` for DOM/UIEvent checks; avoid `globalThis` / `global`.
- **iOS / Mobile safety:** avoid **regex lookbehind** (`(?<=...)`, `(?<!...)`); avoid Node.js built-ins unless `isDesktopOnly: true` and guarded with `Platform.isDesktop`; prefer Web APIs (`SubtleCrypto`, `navigator.clipboard`).
- Use `getLanguage()` instead of reading `localStorage.getItem('language')`.
- Avoid `navigator` API for OS detection; use `Platform`.
- Keep developer console clean: **no debug `console.log` spam** in default configuration (errors only).

### F. Security & Privacy
- Never hardcode secrets, API keys, or tokens.
- Never execute arbitrary shell commands or remote code unless explicitly required and desktop-only.
- Disclose any network requests, external services, or telemetry in `README.md`.

### G. Key `eslint-plugin-obsidianmd` Checks to Keep Green
`detach-leaves`, `hardcoded-config-path`, `no-forbidden-elements`, `no-global-this`, `no-nodejs-modules`, `no-plugin-as-component`, `no-sample-code`, `no-static-styles-assignment`, `no-tfile-tfolder-cast`, `no-unsupported-api`, `no-view-references-in-plugin`, `prefer-abstract-input-suggest`, `prefer-active-doc`, `prefer-create-el`, `prefer-file-manager-trash-file`, `prefer-get-language`, `prefer-instanceof`, `prefer-window-timers`, `regex-lookbehind`, `sample-names`, `commands/*`, `settings-tab/no-deprecated-display`.

---

## 5. Git Release & Local Testing Protocol

> **This repo:** releases are automated by `release.yml` (Part 0.4). The manual steps below are kept for reference only; do not run them here.

After every verified batch of work, create a GitHub Release so the user can test immediately inside Obsidian.

### Step-by-Step Release Sequence
```bash
# 1. Verify clean working tree expectations & run full harness
npm run typecheck
npm run lint
npm test
npm run build

# 2. Ensure manifest.json & versions.json are bumped to exact SemVer x.y.z (no leading "v")
#    Example: VERSION="0.2.1"
VERSION="$(node -p "require('./manifest.json').version")"

# 3. Verify required release assets exist
test -f main.js && test -f manifest.json

# 4. Commit and create tag matching manifest.json version exactly
git add -A
git commit -m "release: $VERSION - <short summary of batch>"
git tag -a "$VERSION" -m "Release $VERSION"

# 5. Push branch and tag
git push origin HEAD --tags

# 6. Create GitHub Release with binary assets attached
ASSETS="main.js manifest.json"
[ -f styles.css ] && ASSETS="$ASSETS styles.css"

gh release create "$VERSION" $ASSETS \
  --title "$VERSION" \
  --notes-file /tmp/release-notes.md
```

### Release Rules
- **Tag MUST match `manifest.json`'s `version` exactly** (`1.0.0`, NOT `v1.0.0` — Obsidian matches release tags strictly against `manifest.json`).
- Always attach `main.js`, `manifest.json`, and `styles.css` (when present) as **release assets**.
- Never attach `node_modules/`, `src/`, or temporary build junk.
- Include a short **"What to test in Obsidian"** checklist inside the release notes.
- For rapid test iterations before public submission, increment the version cleanly (`0.1.1`, `0.1.2`, ...) so BRAT and manual updates detect the new release immediately. Never force-overwrite an already published release tag unless the user explicitly asks.
- When preparing the **first public Community submission**, verify all items in Section 4A, ensure the repo is public, and guide/execute submission via `https://community.obsidian.md` (linking GitHub, automated review checks, resolving any review feedback with a bumped release).

---

## 6. Quick Invocation Templates

Use these short prompts with the agent once `AGENTS.md` is in your repo:

- **Build a new feature:**
  > `Add feature: [describe feature]. Follow AGENTS.md: research core & top OSS plugin references first, implement with tests, audit Obsidian guidelines, and cut a Git release for testing.`
- **Fix a bug / polish UX:**
  > `Fix: [describe bug + repro]. Follow AGENTS.md: verify root cause, add regression test, pass lint/build, and publish a new patch Git release.`
- **Refactor / improve existing plugin:**
  > `Audit and improve [module/area]. Compare against top OSS Obsidian plugins and eslint-plugin-obsidianmd rules, apply minimal high-impact improvements, test, and cut a Git release.`
- **Community submission readiness check:**
  > `Run a full Obsidian Community Plugin submission audit against AGENTS.md Section 4, fix any blockers, update README/manifest/versions, and prepare the release.`
 