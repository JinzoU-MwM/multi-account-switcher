# Design Spec — Multi-Account Switcher (Browser Extension)

- **Date:** 2026-06-17
- **Status:** Approved (v1 design)
- **Source PRD:** "Ekstensi Chrome Password Manager (Multi-Account Switcher)"
- **Scope of this spec:** v1 only (local-first). Sync is v2, designed-for but not built.

---

## 1. Goal

A Manifest V3 browser extension that lets a power user (admin managing many
accounts across many sites) switch between saved logins for the current site in
one click — autofill **and** auto-submit — with credentials encrypted at rest.
v1 imports existing logins from a Chrome password-export CSV and auto-detects new
ones. The UI is in **Indonesian**.

This is a legitimate personal password manager (defensive security tool) for the
user's own accounts.

## 2. Decisions (locked during brainstorming)

| Topic | Decision | Rationale |
|-------|----------|-----------|
| Build stack | **Vite + `@crxjs/vite-plugin`** + React + TypeScript + Tailwind + **TanStack** libraries (Router, Query, Table, Store) | TanStack *Start* is a full-stack SSR framework and can't output a browser extension. The TanStack *libraries* fit an MV3 extension and give the requested DX inside the PRD's own recommended bundler. |
| Targets | **Chrome + Brave now** (one Chromium build); code written cross-browser (`webextension-polyfill`, `browser.*`) so a **Firefox build is a fast follow** | Brave is Chromium (shares the Chrome build). Firefox MV3 differences (storage.sync add-on id, SW quirks) shouldn't block v1. |
| v1 scope | **Local-first.** No cross-device sync in v1. | Sync (key wrapping, 8 KB/item + 100 KB total quota chunking, multi-device unlock, conflict handling) is the riskiest piece. Ship a working, testable, secure extension first. |
| Vault security | **PRD "instant" model.** Encrypted at rest with a device key; **no passphrase** for daily use. Master passphrase is a v2 concern (gates sync only). | Matches the PRD and the "super fast" persona. Tradeoff accepted: local data is decryptable on-device without a passphrase. Mitigated by the key design in §5. |

## 3. Architecture & components

Standard MV3 three-part extension plus a framework-free shared core.

```
┌─────────────┐   messages   ┌──────────────────────┐   messages   ┌──────────────┐
│   Popup     │ ───────────► │  Background SW       │ ◄─────────── │  Content     │
│ (React +    │ ◄─────────── │  (vault + crypto +   │ ───────────► │  Script      │
│  TanStack)  │              │   badge authority)   │              │ (detect/fill)│
└─────────────┘              └──────────┬───────────┘              └──────────────┘
┌─────────────┐                         │ owns
│  Options    │ ───────────────────────►│  chrome.storage.local  +  IndexedDB (key)
│ (Router +   │
│  Table)     │
└─────────────┘
```

- **Background service worker** — single source of truth. Owns the vault, performs
  **all** encrypt/decrypt, answers "which accounts for this domain?", and sets the
  per-tab **badge count**. Nothing else touches storage directly.
- **Content script** — detects login forms (username + password fields), reports
  domain + form-present to the SW (drives the badge), executes **fill + auto-submit**
  on command, and intercepts submits to catch **new credentials**.
- **Popup** — lists accounts for the current tab's domain, search, one-click →
  fill + submit.
- **Options page** — CSV import, manage-accounts table (edit / delete / bulk),
  settings (auto-submit toggle, theme).
- **`src/core/`** — framework-free modules (`crypto`, `vault`, `storage`,
  `messaging`, `csv`, `domain`, `types`). Unit-testable without a browser.

Each unit has one responsibility and communicates through typed message contracts.

## 4. Data model (`chrome.storage.local`, v1)

```ts
type EncryptedField = { iv: string; ciphertext: string }; // both base64

interface Account {
  id: string;            // uuid v4
  domain: string;        // registrable domain (eTLD+1), e.g. "facebook.com"
  username: string;      // stored in clear (needed for list + search)
  encryptedPassword: EncryptedField; // AES-GCM
  createdAt: number;     // epoch ms
  updatedAt: number;
}

interface Settings {
  autoSubmit: boolean;   // default true
  theme: 'system' | 'light' | 'dark'; // default 'system'
  syncEnabled: false;    // reserved; always false in v1
}

// storage.local keys: "accounts" -> Account[], "settings" -> Settings
```

Only passwords are encrypted; usernames are clear so the popup list and search
work without decrypting everything. The PRD's v2 tables (encrypted master key,
salt, sync metadata) are intentionally deferred.

**Domain matching (resolves a PRD ambiguity).** Accounts are keyed and matched by
**registrable domain (eTLD+1)**, computed in `domain.ts` via a compact
public-suffix library (e.g. `tldts`) so multi-part suffixes like `co.uk` and
`github.io` resolve correctly. This means `www.`, `login.`, and `m.` subdomains
of a site all share one account list (the common, expected behavior). The PRD's
`admin.example.com` example therefore collapses to `example.com`; subdomain-exact
matching is explicitly out of scope for v1.

## 5. Crypto design

No passphrase in v1. The key decision is *how the device key is stored*:

- **Chosen:** a **non-extractable AES-GCM `CryptoKey`** generated on first run and
  persisted in **IndexedDB** (which can store `CryptoKey` objects via structured
  clone). It survives service-worker restarts, encrypts/decrypts on demand with
  zero friction, and **cannot be exported as raw bytes — even by our own code**.
- **Rejected:** raw key as base64 in `storage.local` — simpler but readable by
  anything with disk access. Strictly weaker for no real gain.
- AES-GCM with a fresh 96-bit IV per encryption; `{ iv, ciphertext }` stored
  base64. Web Crypto API only — no external crypto libraries (per PRD).
- **v2 seam:** the passphrase-derived KEK (PBKDF2) will *wrap* this key before it
  is mirrored to `storage.sync`. The v1 architecture leaves this seam clean.

## 6. Key flows

1. **Import.** Options → pick Chrome CSV (`name,url,username,password,note`) →
   parse → derive domain from `url` → encrypt each password → dedupe on
   `(domain, username)` → save → toast "X akun diimpor."
2. **Switch / auto-login.** Page loads → content script finds a login form →
   SW counts accounts for that domain → **badge shows the number** → user clicks
   the icon → popup lists usernames → click one → SW decrypts → content script
   fills (native value setter + dispatched `input`/`change` events so React/Vue
   controlled inputs register) → **auto-submits** if `autoSubmit` is on.
3. **New credential.** Content script intercepts a manual login submit → asks SW
   "exists?" → if new, shows a small in-page prompt *"Simpan login ini untuk
   [domain]?"* (Simpan / Tidak) → on accept, SW encrypts + saves → badge updates.
4. **Manage.** Options TanStack Table → search / edit / delete / bulk-delete →
   vault updates → badge refreshes.

## 7. Form detection & fill heuristics (content script)

- **Password field:** `input[type="password"]` (visible, not disabled).
- **Username field:** prefer `input[autocomplete*="username"]`, then
  `input[type="email"]`, then the nearest preceding visible text input in the
  same form, then common `name`/`id` patterns (`user`, `email`, `login`).
- **Fill:** set value via the native `HTMLInputElement` value setter, then dispatch
  `input` and `change` events so framework-controlled inputs register the change.
- **Submit:** prefer clicking the form's submit button; fallback to
  `form.requestSubmit()` then `form.submit()`.
- **SPA support:** a debounced `MutationObserver` re-scans when the DOM changes.
- **Known-hard, best-effort in v1:** multi-step logins (username then password on
  a second screen), cross-origin iframes, shadow-DOM forms. v1 solidly handles the
  **standard single-form** case and does best-effort on multi-step. These limits
  are documented rather than hidden.

## 8. UI

- **Language:** Indonesian strings throughout.
- **Styling:** Tailwind, minimal. Theme: light / dark / system.
- **Popup** (~360 px): search box → scrollable account list (username + a generated
  monogram/initial avatar — no external favicon fetch, to avoid leaking the visited
  domain over the network) → footer link to settings. Clear empty state when no
  accounts for the domain.
- **Options:** left-nav routes — `Akun` (TanStack Table: search/edit/delete/bulk),
  `Impor` (CSV upload + preview), `Pengaturan` (auto-submit toggle, theme,
  disabled "Sinkronisasi (segera hadir)" placeholder for v2).
- **State:** TanStack Query wraps reads from the SW/storage so popup and options
  stay in sync; TanStack Store for transient popup UI state.

## 9. Cross-browser strategy

- Use `webextension-polyfill` and the promise-based `browser.*` API everywhere.
- Keep browser-specific manifest fields isolated in the manifest config so a
  Firefox build (adds `browser_specific_settings.gecko.id`, adjusts background)
  is a config addition, not a rewrite.
- v1 ships and is tested on Chromium (Chrome + Brave).

## 10. Project structure

```
multi-account-switcher/
├─ public/icons/                 # 16/32/48/128 px action icons
├─ src/
│  ├─ manifest.config.ts         # CRXJS defineManifest()
│  ├─ background/
│  │  └─ index.ts                # message hub, badge, vault orchestration
│  ├─ content/
│  │  ├─ index.ts
│  │  ├─ formDetector.ts
│  │  ├─ filler.ts
│  │  └─ savePrompt.ts           # in-page "save credential?" UI
│  ├─ popup/
│  │  ├─ index.html main.tsx App.tsx components/
│  ├─ options/
│  │  ├─ index.html main.tsx router.tsx routes/ components/
│  ├─ core/
│  │  ├─ crypto.ts vault.ts storage.ts messaging.ts csv.ts domain.ts types.ts
│  └─ ui/                        # shared Tailwind components, theme
├─ tests/                        # vitest
├─ vite.config.ts tailwind.config.ts tsconfig.json package.json
└─ docs/superpowers/specs/…      # this spec
```

## 11. Testing strategy

- **Vitest + TDD** for the pure core: crypto encrypt/decrypt round-trip, Chrome
  CSV parsing (incl. malformed rows), domain/registrable-host matching, vault
  dedupe and CRUD.
- **jsdom** unit tests for the form detector/filler against sample login DOMs.
- **Manual smoke test:** load-unpacked in Chrome, verify import → badge → one-click
  auto-login → new-credential prompt on a real login page.

## 12. v1 non-goals (explicitly deferred)

- `chrome.storage.sync` / cross-device sync → **v2**
- Master passphrase + PBKDF2 key wrapping → **v2** (seam left in §5)
- Multi-step / iframe / shadow-DOM login mastery → best-effort only
- Password generator, breach checking, TOTP/2FA → out of scope

## 13. Risks & mitigations

| Risk | Mitigation |
|------|------------|
| Auto-submit on a spoofed/phishing form | Match accounts strictly by registrable domain; auto-submit is a user-toggleable setting; only fill when a real password field is present. |
| Decrypted password crosses SW→content via messaging | Unavoidable to fill a field; stays within the extension's own message channel; never sent to any network endpoint. |
| Device key on disk (instant model) | Non-extractable CryptoKey in IndexedDB so the raw key can't be read out; v2 adds passphrase wrapping for the synced copy. |
| Site form variety breaks autofill | Heuristic detector + MutationObserver; documented best-effort limits; core logic unit-tested. |
```
