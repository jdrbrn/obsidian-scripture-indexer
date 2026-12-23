# Scripture Indexer — agent guide

Obsidian community plugin that scans notes for Bible references (e.g. `Gen 3:16`,
`Jude 16`, `Gen 1:1,2,3-5; 2:1`) and maintains a generated index file mapping
chapters/verses to the notes that reference them. Standards follow the official
Obsidian plugin template (https://github.com/obsidianmd/obsidian-sample-plugin);
repo-specific facts are noted where they differ.

## Project overview

- Target: Obsidian Community Plugin (TypeScript → bundled JavaScript).
- Entry point: `src/main.ts` compiled to `main.js` at the repo root (gitignored)
  and loaded by Obsidian.
- Required release artifacts: `main.js`, `manifest.json` (no `styles.css`).

## Environment & tooling

- Node.js: **22+ required** (Vitest 5 needs ≥ 22.12; CI matrix is 22.x/24.x).
- **Package manager: npm.**
- **Bundler: esbuild** (`esbuild.config.mjs`); production builds minify.
- TypeScript 5.8, `"strict": true` plus `noUncheckedIndexedAccess`, target ES2021.
- Tabs for indentation (see `.editorconfig`), LF line endings, UTF-8.

### Commands

```bash
npm install        # install dependencies
npm run dev        # watch-mode build
npm run build      # type-check (tsc -noEmit) + production bundle
npm run lint       # eslint (flat config, eslint.config.mts)
npm test           # vitest run
```

`npm run build` must pass before committing; `npm test` and `npm run lint`
should be clean (zero errors, zero warnings).

## Repository layout

```
src/
  main.ts       # Plugin lifecycle, queues, commands — imports "obsidian"
  settings.ts   # Settings tab, reset modal, settings types/defaults — imports "obsidian"
  path-picker.ts # Browse-button path picker modal for settings — imports "obsidian"
  books.ts      # Bible book name/abbreviation table + canon order + canon maxima (pure)
  scraper.ts    # Reference matching + parsing (pure)
  index.ts      # ScriptureIndexMap operations: addRef / removeReferences / sanitizeIndexMap (pure)
  renderer.ts   # Renders the index map to markdown (pure)
tests/
  *.test.ts     # Vitest suites
```

- **Pure modules (`books`, `scraper`, `index`, `renderer`) must never import
  `obsidian`** — that is what lets them be tested in plain Node.
- Keep `main.ts` small and focused on lifecycle/queue/UI glue. Split any file
  that grows past ~200–300 lines.
- Do not commit build artifacts (`main.js`, `node_modules/` are gitignored).

## Testing

- Framework: **Vitest** (`npm test`, config in `vitest.config.ts`).
- **Synthetic fixtures only.** Never read or copy real notes from a vault —
  all test strings must be invented.
- Scraper behavior is pinned by unit tests in `tests/scraper.test.ts`. A
  former equivalence suite compared against a verbatim copy of the original
  lookbehind implementation; it was removed once its valuable cases were
  audited and ported to unit tests — the durable regression net is
  comprehensive unit tests pinning desired behavior, not matching the
  original bugs.
- Six intentional behavior changes exist vs. the original implementation and
  are pinned there:
  1. Book keys are regex-escaped (dotted keys like `Gen.` match literally,
     not as wildcards).
  2. A match tail that swallowed the book number of a following semicolon-
     separated numbered-book reference (e.g. the `; 2 ` of
     `Gen 3:16; 2 Samuel 4:2`) is truncated instead of being parsed as a
     chapter continuation of the first book (the original fabricated a bogus
     chapter ref there, and the swallow could hide the real second ref).
  3. The space after a separating semicolon is optional: `Gen 3:16;2:5`
     parses the continuation (the original required `"; "` and dropped it).
  4. A range dash is only absorbed when glued to a digit, and a space is never
     absorbed before a dash: prose like `Gen 3:16 - 20 kings` no longer
     fabricates a range endpoint (the original tail class `[-\d, ;ab]*`
     swallowed the spaced dash and digits and expanded them as a range).
  5. A verse suffix is a single alphabetic character (any case) glued straight
     after the verse digit; the original tail class absorbed `a`/`b` anywhere
     in the tail run. Any letter now works at range bounds and in verse lists
     (`Gen 3:25c-30` and `Gen 3:25c,27` parse as a range and a list).
  6. A chapter-only ref can carry a glued range (`Gen 4-6`), a comma list
     (`Gen 3,4`), or a semicolon continuation (`Gen 3; 4`): the absorption
     tail follows the chapter number too, not just verse numbers (the
     original chapter `\d+` had no tail, so these forms indexed only their
     first number). For chapter-less books (Jude, 2 John, 3 John, Philemon)
     these numbers are verses, indexed as chapters - `Jude 3-6` is
     essentially Jude 1:3-6. Pinned in `tests/scraper.test.ts`
     ("chapter-only ranges, lists, and continuations").
- Chapter/verse numbers are capped at the canon maxima (`MAX_CHAPTER` 150 /
  `MAX_VERSE` 176 in `books.ts`): numbers beyond the caps are dropped at parse
  time, and a range whose upper bound is over the cap (or garbage) keeps its
  lower bound when that bound is valid - chapter intervals behave the same.
  Pinned in `tests/scraper.test.ts` ("chapter and verse caps").
- The index layer guards its input: `addRef` drops refs with a NaN chapter or
  verse (a backstop - the cap check rejects NaN garbage at parse time now),
  pinned in `tests/index.test.ts`.
- `sanitizeIndexMap` (`src/index.ts`) drops persisted index entries the
  scraper could never produce (out-of-bounds or non-integer indices,
  non-array levels, non-string refs) and runs at settings load. It rebuilds
  dirty levels into fresh arrays rather than deleting entries, so no array
  keeps a garbage-spanned length - every consumer walks arrays by length -
  and returns the sanitized map, since a dirty root is replaced wholesale.
  Pinned in `tests/index.test.ts`.
- Known limitation (deliberately not fixed): when references are separated by
  a bare space or a comma, a numbered-book key can grab the digit of the
  previous reference's number (e.g. `Gen 2 John 3:16` emits both `Gen 2` and
  `2 John 3:16`). This matches the original implementation's behavior. It is
  documented in the README as non-standard input that can lead to unintended
  behavior - do not attempt to fix it without explicit direction.
- When changing scraper behavior: pin every edge case with an explicit
  expectation in `tests/scraper.test.ts` — new keys, delimiters, guards, and
  quirks each get their own case.

## Coding conventions (template standards)

- **Keep `main.ts` minimal**: plugin lifecycle, commands, debounce queues.
  Feature logic lives in the pure modules; settings UI (tab, modal, types,
  defaults) lives in `settings.ts`.
- **Use clear module boundaries**: each file has a single responsibility.
- Bundle everything into `main.js` (no unbundled runtime deps). Keep the plugin
  small; avoid large dependencies; prefer browser-compatible packages.
- Avoid Node/Electron APIs for mobile compatibility (`isDesktopOnly` is false).
- Prefer `async/await` over promise chains; handle errors gracefully.
- **No regex lookbehinds** (`(?<=...)` / `(?<!...)`): unsupported on
  iOS/Safari < 16.4 and flagged by Obsidian Scorecard *and*
  `eslint-plugin-obsidianmd` (`obsidianmd/regex-lookbehind`). The scraper uses
  a JS start guard + manual scan instead — keep it that way.
- Use `this.register*` helpers (`registerEvent`, `registerDomEvent`,
  `registerInterval`) so the plugin unloads safely; write idempotent code paths.
- Any user-facing commands via `this.addCommand(...)` with **stable IDs** —
  never rename a released command ID. The same applies to the plugin `id` in
  `manifest.json` (stable API after release).

## Settings & persistence

- Persist settings with `this.loadData()` / `this.saveData()`; provide sensible
  defaults (`DEFAULT_SETTINGS` in `src/settings.ts`).
- **The persisted key `chapVerseDelimter` is a historical typo on purpose.**
  Renaming it would break every user's saved settings. Keep the typo; only new
  keys need correct spelling.
- The settings tab uses the declarative settings API (`getSettingDefinitions()`
  plus `getControlValue`/`setControlValue` overrides and custom `render` rows);
  `minAppVersion` is 1.13.0. Do not re-add an imperative `display()` — Obsidian
  1.13+ bypasses it when `getSettingDefinitions()` returns definitions, and the
  `obsidianmd/settings-tab/no-deprecated-display` lint rule flags a leftover.
- Control keys bind to top-level `settings` properties by default; keys that
  need conversion (e.g. `autoIndexDelay` string↔number) or side effects (the
  delimiter-change modal) go through the `getControlValue`/`setControlValue`
  overrides. Path fields (index file path, exclusion-list rows) are custom
  `render` rows — a free-text input plus a Browse button opening
  `PathSuggestModal` (`src/path-picker.ts`) — because the built-in file/folder
  controls are comboboxes that only persist on suggestion select and cannot
  represent a not-yet-existing index file or a folder exclusion.
- Predicates keyed to `enableAutoIndex` need no explicit `update()`: each
  control's onChange runs `setControlValue` then `refreshDomState`, which
  re-evaluates every `visible` and `disabled` predicate in place. The
  automatic-indexing settings live on a declarative sub-page (`type:
  "page"`, entry "Automatic indexing settings") whose entry carries a
  `visible` predicate, so the link hides while the feature is off. Nothing
  inside the sub-page needs gating — the entry is the only way in — so the
  delay dropdown has no `disabled` predicate and the list no `visible` one.
  Page `items` accept lists (unlike group/list `items`, which only take rows
  and pages), so the exclusion list keeps its native `+`, delete, and
  empty-state affordances. Every exclusion row carries a unique `id`: the
  framework keys list items by `id ?? name`, and siblings sharing a name
  would collide — it logs a duplicate-key error and its keyed diff mis-pairs
  rows. `this.update()` from inside the sub-page cascades
  (tab update → refreshCurrentPage → page display), so the list's add and
  delete re-render correctly.
- The exclusion list belongs to automatic indexing: `IndexFile` honors it only
  while `enableAutoIndex` is on, so with the feature off the on-demand commands
  ("Index all files" / "Index this file") index everything, excluded paths
  included.

## Manifest rules (`manifest.json`)

- Must include (non-exhaustive): `id` (matches the folder name
  `scripture-indexer`), `name`, `version` (SemVer `x.y.z`), `minAppVersion`,
  `description`, `isDesktopOnly`, `author`.
- Never change `id` after release.
- Keep `minAppVersion` accurate when using newer APIs.
- Canonical requirements: https://github.com/obsidianmd/obsidian-releases/blob/master/.github/workflows/validate-plugin-entry.yml

## Versioning & releases

- Bump via `npm version <x.y.z>` — the `version` script runs `version-bump.mjs`
  to update `manifest.json` and `versions.json` (and stages them), then tags.
  `versions.json` maps plugin version → minimum app version.
- Pushing a tag runs `.github/workflows/release.yml`, which uses the official
  `obsidianmd/obsidian-workflows@v1` action in `release` mode: manifest and
  `versions.json` validation, build (auto-detects the `build` script), scanner
  lint, build-provenance attestation, and a **draft** GitHub release attaching
  `main.js` and `manifest.json`. Review and publish the draft manually.
  Scanner policy findings are enforced (`strict: true`) — any finding fails
  the release build, so keep the lint baseline clean.
- `versions.json` may look stale between releases; it self-corrects on the next
  `npm version` run.
- CI (`.github/workflows/ci.yml`) runs lint + build + test on Node 22.x/24.x
  for pushes and PRs to `master`. Keep it free: built-in `GITHUB_TOKEN`, npm
  cache, no paid actions or external services.

## Git conventions (repo-specific)

- Branch: `master`. The remote is named **`Remote`** (capital R), not `origin`.
- No pull requests / CONTRIBUTING.md — changes are committed directly.
- AI-assisted commits carry an `Assisted-by: <Harness> (<Model>)` trailer
  (e.g. `Assisted-by: OpenCode (Qwen4-35B-A3B)`). Do **not** use
  `Co-authored-by:` for AI.
- The README has an "AI Assistance" section; keep it accurate if AI involvement
  changes.

## Security, privacy, and compliance

Follow Obsidian's **Developer Policies** and **Plugin Guidelines**. In
particular:

- Default to local/offline operation — this plugin makes **no network
  requests** and must not add any without explicit user-facing reason and
  documentation.
- No telemetry. The plugin reads vault note contents to index them — that is
  the feature; never expand scope beyond what indexing needs, and never access
  files outside the vault.
- Never execute remote code, fetch and eval scripts, or auto-update plugin
  code outside normal releases.
- Respect user privacy: no vault contents, filenames, or personal information
  leave the device.
- Avoid deceptive patterns, ads, or spammy notifications.

## UX & copy guidelines (UI text, commands, settings)

- Prefer sentence case for headings, buttons, and titles.
- Use clear, action-oriented imperatives in step-by-step copy.
- Use **bold** for literal UI labels; prefer "select" for interactions.
- Use arrow notation for navigation: **Settings → Community plugins**.
- Keep in-app strings short, consistent, and free of jargon.

## Performance

- Keep startup light; defer heavy work until needed.
- Avoid long-running tasks during `onload`.
- Indexing and index-file writes are debounced (see `saveSettingsDebounce`,
  `WriteIndexDebounce`, and the index/deref queues in `src/main.ts`) — keep
  batching file-system-event-driven work rather than writing eagerly.
- `onunload` flushes pending debounced work (queued indexing/dereferencing and
  the settings/index writes) so no debouncer timer fires after unload; the
  `quit` handler flushes both queues and registers the final writes as tasks
  so Obsidian waits for them.

## Mobile

- Test on iOS and Android where feasible; `isDesktopOnly` is false.
- No lookbehind regexes (see above) — that is the main mobile constraint here.
- Avoid large in-memory structures; the index map is the main one — keep it
  lean.

## Agent do/don't

**Do**

- Add commands with stable IDs (don't rename once released).
- Provide defaults and validation in settings.
- Write idempotent code paths so reload/unload doesn't leak listeners or
  intervals; use `this.register*` helpers for everything that needs cleanup.
- Pin behavior changes with unit tests: every new edge case gets an explicit
  expectation in `tests/scraper.test.ts`.
- Use synthetic test data only.

**Don't**

- Introduce network calls without an obvious user-facing reason and
  documentation.
- Ship features that require cloud services without clear disclosure and
  explicit opt-in.
- Store or transmit vault contents unless essential and consented.
- Rename the `chapVerseDelimter` settings key or the plugin `id`.
- Re-introduce lookbehind regexes.

## Troubleshooting

- Plugin doesn't load after build: ensure `main.js` and `manifest.json` are at
  the top level of the plugin folder under `<Vault>/.obsidian/plugins/scripture-indexer/`.
- Build issues: run `npm run build`; `main.js` missing means the bundle step
  failed (type errors show up first via `tsc -noEmit`).
- Commands not appearing: verify `addCommand` runs after `onload` and IDs are unique.
- Settings not persisting: ensure `loadData`/`saveData` are awaited and the UI
  re-renders after changes.
- Scorecard/lint lookbehind error: any new `(?<=`/`(?<!` regex will be flagged;
  use a JS guard instead.

## References

- Obsidian sample plugin: https://github.com/obsidianmd/obsidian-sample-plugin
- API documentation: https://docs.obsidian.md
- Developer policies: https://docs.obsidian.md/Developer+policies
- Plugin guidelines: https://docs.obsidian.md/Plugins/Releasing/Plugin+guidelines
- Style guide: https://help.obsidian.md/style-guide