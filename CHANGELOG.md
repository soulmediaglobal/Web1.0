# Changelog

All notable changes to the Soul Media Global Website will be documented in this file.

This changelog starts from the current production baseline. Historical changes before this point are not reconstructed individually.

---

## [1.16.0] — 2026-12-16

### Status

Implementation Complete / Ray Approved

### Category

Added / Changed

### Summary

CMS dashboard (design D3) as the landing page after sign-in, opened again by clicking the logo.

### Changes

- New `CmsDashboard` page:
  - Greeting with the user's first name, today's date and a one-line summary (inquiries waiting, contracts ending, sign-ins today).
  - Inquiry pipeline (total, this month, New/Contacted/Closed bars).
  - Sign-ins over the last 7 days (bar chart, today in red).
  - Employees (active, contracts ending within 30 days, documents expiring).
  - Content (People published, Work published/draft).
  - Needs attention: new inquiries, contracts and probation ending within 30 days, documents expiring or expired, sorted by urgency; "Open employee" opens that employee's detail directly.
  - Recent activity (last 5 entries with who did it).
- Every block is shown only with access to the menu it comes from; a block that fails to load is left out instead of breaking the page.
- Navigation: the dashboard is the default view; the sidebar logo (and the mobile bar logo) opens it and is highlighted while on it; breadcrumbs start with a clickable "Dashboard"; menus can be opened from the dashboard straight to one employee.

### Files / Areas Affected

- `src/pages/cms/CmsDashboard.tsx`, `src/dashboard/api.ts`
- `src/pages/cms/CmsShell.tsx`, `src/pages/cms/EmployeePage.tsx`
- `src/cms/smg-shell-theme.css`

### Testing

- `tsc --noEmit` and ESLint pass.
- Ray checked the dashboard on `localhost:3000`.

### Known Issues

- Inquiry links open the Contact Inquiries list rather than the specific inquiry.

### Follow-ups

- Prospect monitoring module inside the CMS, with its own dashboard blocks.
- Code-split the CMS routes and the Three.js scene.

---

## [1.15.0] — 2026-12-16

### Status

Implementation Complete / Ray Approved

### Category

Security / Changed / Fixed / Infrastructure

### Summary

Technical maintenance: npm vulnerabilities fixed, website images converted to WebP (20.2 MB to 1.1 MB), a proper favicon, public content that survives a failed section, the unused browser-side login-location RPC removed, and template/Netlify leftovers deleted.

### Changes

- Dependencies: `npm audit fix` (no `--force`, no major upgrades) resolved all 17 reported vulnerabilities (vite, eslint/typescript-eslint tooling, minimatch, semver, cross-spawn, brace-expansion, source-map-js, zod, react-router). `npm audit` reports 0.
- Images: the 18 bundled PNGs (projects, services, team samples, founders, logo) converted to WebP at quality 82 with the same dimensions (logo scaled to 800px); total 20.2 MB to 1.13 MB, visually checked side by side. Imports updated; content keys stored in the database (e.g. `projects/minerba-one.png`) are unchanged.
- Favicon: `index.html` pointed at the 378 KB transparent `Logo.png`, which was invisible on light tabs. Now `public/favicon.png` (64px, 2 KB) and `public/apple-touch-icon.png` (180px), logo on the dark brand background.
- Public content: `content/api.ts` loads each section (case studies, solutions, leadership, pages, site content) independently with one retry; a failed section shows empty while the others still render, and only a failure of every section shows the error state. Failed loads are no longer cached, so the next visit retries.
- Database: dropped `public.cms_set_login_location` (unused since 1.12.0; it let a signed-in user write arbitrary city/country into their own sign-in row).
- Removed unused files: the original PNGs above, `public/_redirects` (Netlify), `public/favicon.svg`, `public/icons.svg`, `src/assets/hero.png`, `src/assets/react.svg`, `src/assets/vite.svg`.

### Files / Areas Affected

- `package-lock.json`
- `src/assets/` (WebP images; PNGs removed), `src/content/media.ts`, `src/App.tsx`, `src/cms/components/CmsAuthLayout.tsx`
- `index.html`, `public/favicon.png`, `public/apple-touch-icon.png`
- `src/content/api.ts`
- `supabase/migrations/20261216220000_drop_browser_login_location.sql`

### Testing

- `npm audit`: 0 vulnerabilities; `npm run build` and `npm run lint` pass after the update; `tsc --noEmit` and ESLint pass after the code changes.
- WebP output compared with the originals at full resolution (portrait and project visual crops).
- Migration applied to the linked Supabase project (`db push --remote`); no code references the dropped function.

### Known Issues

- The main JavaScript bundle is ~1.2 MB (Vite warns above 500 KB); code-splitting the CMS and the 3D scene would cut first-load time for public visitors.

### Follow-ups

- Code-split the CMS routes and the Three.js scene.
- CMS dashboard (options D1–D3).

---

## [1.14.0] — 2026-12-16

### Status

Implementation Complete / Ray Approved

### Category

Added / Changed / Security / Infrastructure

### Summary

Completed the Employee menu (sensitive numbers with masking and logged reveal, family & tax with PTKP, payroll & BPJS, documents, history, contract renewal, leaving, CSV export) and finished the CMS UX pass (type scale and contrast, ergonomics, search/filters on every list, mobile layout). Supabase CLI updated to v3.

### Changes

- Employee — sensitive data:
  - NIK, NPWP, bank account number, BPJS Kesehatan and BPJS Ketenagakerjaan can be written but not read directly: column-level SELECT excludes them. The app reads a masked value (last 4 digits) through `cms_employee_masked`; "Show" calls `cms_employee_reveal`, which returns one full number and logs a `reveal` ("Viewed") entry in the User Audit Log.
  - Digits only, checked in the database (NIK 16, NPWP 15–16, account 5–30, BPJS 8–20); the form strips spaces, dots and dashes.
  - Editing keeps a saved number when its field is left empty; "Clear saved number" removes it.
  - Profile tab: new Identity (NIK, NPWP) and Family & tax sections (marital status, dependents, PTKP computed as K/n or TK/n, max 3). New Payroll & BPJS tab (bank, account holder, account number, BPJS).
- Employee — documents: new table `employee_documents` (contract, KTP, NPWP, diploma, CV, other; label; valid-until date) with RLS, stored in the private `employees` bucket under `<employee id>/docs/`. Documents tab: upload (PDF/JPG/PNG/WebP, max 10 MB), view and download through 5-minute signed links, delete with confirmation, red warning when a document expires within 30 days. Uploads and deletions are logged under the employee's name.
- Employee — history and workflow:
  - History tab via `cms_employee_history` (readable with Employee access, shows who did what; field names only).
  - "Renew contract": new status and end date (cleared for permanent), optional signed contract saved to Documents with the same valid-until date.
  - "Record leaving": last working day and reason; the employee moves to the "Left" filter after that date.
  - "Export CSV" on the list: the rows currently shown, work data only (no personal or sensitive fields), UTF-8 with BOM for Excel.
- CMS UX phase 2 — type scale and contrast: one six-step type scale for all pages, 11px minimum (table headers, chips and labels were 9–10px), three text tones that pass WCAG AA; muted greys lifted.
- CMS UX phase 3 — ergonomics: chevron on clickable table rows; sticky table headers on wide screens; pages scroll to the top when a detail or form opens; one loading indicator and dashed empty states everywhere; specific loading text in the Audit Log.
- CMS UX phase 4 — search, filters and mobile: shared `ListToolbar` (search, filters, "Clear · N of M") on Contact Inquiries, People, Work, User Administration and Employee; user and area filters in the User Audit Log (server-side); below 720px tables become stacked cards, stats use two columns and tabs scroll.
- Supabase CLI updated to 3.6.0 as a dev dependency. Note: v3 targets the local stack by default, so remote commands need `--remote` (e.g. `npx supabase db push --remote`).

### Files / Areas Affected

- `supabase/migrations/20261216190000_employee_sensitive_data.sql`, `20261216200000_employee_documents.sql`, `20261216210000_employee_history.sql`
- `src/employees/` (types, api)
- `src/pages/cms/EmployeeDetail.tsx`, `EmployeeDocuments.tsx`, `EmployeeHistory.tsx`, `EmployeeLifecycle.tsx`, `EmployeePage.tsx`, `EmployeePhoto.tsx`
- `src/pages/cms/ContactInquiriesPage.tsx`, `PeoplePage.tsx`, `WorkPage.tsx`, `UserAdministrationPage.tsx`, `UserAuditLogPage.tsx`
- `src/cms/components/ListToolbar.tsx`, `src/cms/listFilter.ts`, `src/cms/useScrollToTop.ts`, `src/cms/smg-shell-theme.css`
- `src/users/api.ts`, `src/users/types.ts`
- `package.json`, `package-lock.json`

### Testing

- `tsc --noEmit` and ESLint pass.
- Migrations tested on the local PostgreSQL shim: direct reads of NIK are denied; masked values show the last 4 digits; a reveal returns the full number and is logged; malformed NIK is rejected; users without Employee access get nothing from the masked, reveal, history and document paths; document uploads/deletions are logged under the employee; a document path outside the employee's folder is rejected.
- Applied to the linked Supabase project (`db push --remote` for all three migrations); Ray checked the Employee tabs and the UX changes on `localhost:3000`.

### Known Issues

- npm reports 17 vulnerabilities in dev tooling; not addressed in this change (`npm audit fix --force` deliberately not run).
- Sticky table headers apply from 1280px wide; narrower screens keep horizontal table scrolling (cards below 720px).

### Follow-ups

- CMS dashboard opened from the logo (options D1–D3 prepared).
- Review npm vulnerabilities; compress 1–2 MB website images; make public content loading resilient; drop the unused `cms_set_login_location`.

---

## [1.13.0] — 2026-12-16

### Status

Implementation Complete / Ray Approved (photo from People pending Ray's check)

### Category

Added / Security

### Summary

New Operations › Employee menu: employee records (HR data) kept separate from CMS sign-in accounts, with a list page, a detail page (Profile and Employment tabs), add/edit, and a private employee photo.

### Changes

- New CMS permission `employees` (label "Employee", Operations group). Users who had every menu were given it so "Full access" still means all menus; `cms-user-admin` accepts it.
- New table `public.employees` (identity, contact, addresses, emergency contact, NIK/NPWP, family, bank, BPJS, division/position, reporting line, employment status, join/contract-end/exit dates). Employees are not CMS users and cannot sign in. RLS: only users with Employee access can read or change records; no anonymous access.
- Changes to employees are written to the User Audit Log (field names only, never values).
- Employee list: stats (active, permanent, contract/probation, intern/freelance, contracts ending within 30 days), search, division/status/active-left filters, contract-ending warnings. The list loads no sensitive columns.
- Employee detail: header with photo, position, status and contract warning; Profile tab (personal, contact & address with "Same as KTP address", emergency contact) and Employment tab (position, reporting line, work email, contract, leaving); edit per tab with validation (required full name, unique employee no., email format, dates not before join date). NIK/NPWP/payroll/BPJS fields exist in the table but have no UI yet.
- Employee photo: upload (JPG/PNG/WebP, max 5 MB) or copy a photo from People; stored in the new private bucket `employees` (only Employee access, signed URLs valid 1 hour); shown in the detail header and the list.

### Files / Areas Affected

- `supabase/migrations/20261216170000_employees.sql`, `supabase/migrations/20261216180000_employee_storage.sql`
- `supabase/functions/cms-user-admin/index.ts`
- `src/employees/` (types, api, dates)
- `src/pages/cms/EmployeePage.tsx`, `src/pages/cms/EmployeeDetail.tsx`, `src/pages/cms/EmployeePhoto.tsx`, `src/pages/cms/CmsShell.tsx`
- `src/cms/permissions.ts`, `src/users/types.ts`, `src/cms/smg-shell-theme.css`

### Testing

- `tsc --noEmit` and ESLint pass.
- Migrations tested on the local PostgreSQL shim: full-access user backfilled with Employee access; a user with Employee access can create/update and the changes are logged; a People-only user sees no employees and cannot insert; anonymous access is denied; employee storage files are invisible without Employee access.
- Applied to the linked Supabase project (`db push` for both migrations, `functions deploy cms-user-admin`); Ray added an employee on `localhost:3000`.

### Known Issues

- Copying a photo from People needs People access too; without it the picker shows an explanation.

### Follow-ups

- Employee detail parts 2–6: identity numbers/payroll/BPJS with masking and logged reveal, documents, history tab, contract renewal/exit flow and CSV export.

---

## [1.12.0] — 2026-12-16

### Status

Implementation Complete / Ray Approved

### Category

Added / Changed / Fixed / Security

### Summary

Reworked the CMS sidebar and page hierarchy (Phase 1 of the CMS UX pass), made access tags and the access picker consistent with select/deselect all, let user admins sign any CMS user out of every device with immediate effect, and made sign-in locations accurate.

### Changes

- Sidebar (design option B2): top header removed; collapsible menu groups (Operations, Content, Configuration) shown as dark bands with a red marker, larger than their sub-menu items; open/closed state remembered per browser; a red dot marks a closed group that holds the current page; "new inquiries" count badge on Contact Inquiries; user block (initial, full name, @username, sign-out) at the bottom; mobile top bar and breadcrumb (menu › page).
- Logo: added a tightly cropped `src/assets/Logo-mark.png` (the original has large transparent margins, so it rendered tiny); the sidebar logo is now 56px tall and centered.
- Page headings: smaller page titles, a divider under each heading, page-level eyebrows removed; Contact Inquiries shows Total/New/Contacted/Closed in the heading.
- Access tags: one fixed size for every chip; a single "Full access" chip when a user has all menus.
- Access picker: one row per menu in a fixed grid, grouped by area, with "Select all" and per-group check/uncheck (including the partly-selected state); locked access (e.g. your own User Administration) cannot be removed.
- Sign out from all devices: available on every user's detail page for users with User Administration access (previously only for your own account). New RPC `cms_sign_out_user_everywhere` ends all of that user's sessions; `cms_has_permission` now also requires the caller's session to still exist, so the signed-out user loses CMS data access at once instead of when their access token expires (up to 1 hour). The account stays active; Inactive still blocks sign-in.
- Sign-in sessions have no time limit (unchanged, confirmed): users stay signed in until they sign out, are signed out by an admin, or are deactivated.
- Sign-in location:
  - New Edge Function `cms-login-location` looks locations up server-side, so browser blockers (Brave Shields blocked the previous BigDataCloud call, leaving locations empty) no longer stop it.
  - Right after sign-in the browser asks for the device location; if allowed, the rounded coordinates are turned into a city with OpenStreetMap Nominatim (coordinates are not stored) and marked as source `device`.
  - Otherwise the city is estimated from the recorded IP address (ipapi.co, fallback ipwho.is), marked `ip` and shown with an "approx." tag. Opening the User Audit Log also fills in older sign-ins without a location.
  - New column `login_history.location_source`.
  - Location is shown as city on top and the country smaller below.

### Files / Areas Affected

- `src/pages/cms/CmsShell.tsx`, `src/pages/cms/CmsLoginPage.tsx`, `src/pages/cms/ContactInquiriesPage.tsx`, `src/pages/cms/PeoplePage.tsx`, `src/pages/cms/WorkPage.tsx`, `src/pages/cms/UserAdministrationPage.tsx`, `src/pages/cms/UserAuditLogPage.tsx`
- `src/cms/smg-shell-theme.css`, `src/cms/components/PermissionPicker.tsx`, `src/cms/components/SessionHistory.tsx`, `src/cms/components/LocationCell.tsx`
- `src/auth/loginLocation.ts`, `src/users/api.ts`, `src/users/types.ts`, `src/users/format.ts`
- `src/assets/Logo-mark.png`
- `supabase/migrations/20261216150000_cms_sign_out_user_everywhere.sql`, `supabase/migrations/20261216160000_login_history_location_source.sql`
- `supabase/functions/cms-login-location/`

### Testing

- `tsc --noEmit` and ESLint pass; `cms-login-location` type-checked with Deno.
- Migrations tested on the local PostgreSQL shim on top of all existing migrations: an editor cannot sign out another user; a user admin ends both of an editor's sessions; the editor's old access token then sees no CMS data while the admin keeps access.
- Applied to the linked Supabase project (`db push` for both migrations, `functions deploy cms-login-location`); Ray verified the new sidebar, logo and IP-based locations on `localhost:3000`.

### Known Issues

- IP-based location is often wrong in Indonesia (ISP or VPN relay city); it is labelled "approx." and replaced by the device location only when the user allows it at sign-in. Sign-ins recorded before this change keep their IP estimate.
- `cms_set_login_location` (browser-side location from 1.11.0) is no longer called; left in place, can be dropped later.
- Device-location sign-in test on localhost still pending.

### Follow-ups

- CMS dashboard page opened from the logo (3 design options D1–D3 prepared, awaiting Ray's choice).
- CMS UX Phases 2–4.

---

## [1.11.0] — 2026-12-16

### Status

Implementation Complete / Ray Approved

### Category

Added / Changed / Fixed / Security / Infrastructure

### Summary

Moved hosting to Firebase, restyled the signed-in CMS to the Soul Media Global identity, fixed the CMS resetting itself on tab/window focus, and added a Configuration area with User Administration (users, per-menu access, deactivation) and a User Audit Log (sign-ins and content activity).

### Changes

- Hosting: added `firebase.json` (serves `dist/`, SPA rewrite replacing Netlify `_redirects`, long-cache hashed assets, no-cache `index.html`) and `.firebaserc` for project `soul-media-global-website`. `soulmedia.id` DNS moved to Rumahweb Managed DNS pointing at Firebase Hosting.
- CMS look & feel: new `src/cms/smg-shell-theme.css` re-themes the dashboard to match the login page and soulmedia.id (near-black, single red accent, sharp corners, Bebas Neue headings, JetBrains Mono labels, Inter body); the sidebar shows the SMG logo only.
- Fix: the CMS no longer unmounts and resets (losing the open page and unsaved form input) when switching tab or window. Supabase re-emits auth events on refocus/token refresh; `AuthProvider` now re-verifies only when the signed-in user changes and defers Supabase calls out of the auth callback.
- Configuration menu with two new pages:
  - User Administration: list users (name, username, email, access, last sign-in, status); add users with username, full name, email, password and menu access; edit name, username and access; activate/deactivate; per-user Sessions card (total sign-ins, last sign-in, last content activity, 5 most recent sign-ins); "Sign out all" for the signed-in user's own account only.
  - User Audit Log: sign-in statistics (total, today, last 7 days, desktop, mobile), paginated sign-in history and paginated content activity.
- Per-menu access (`inquiries`, `people`, `work`, `user_admin`, `audit_log`) is enforced in the database with restrictive RLS policies, not only by hiding menus. Existing CMS users were backfilled with full access.
- Sign-in with email or username.
- Sign-ins are recorded server-side by a trigger on `auth.sessions` (IP and user agent); the browser only attaches approximate city/country to its own session row. No "online / active now" state is shown because a sign-in record is not a live session.
- Content activity (create/update/delete in People, Work, Contact Inquiries) is logged by the database with the changed field names; a Work save is logged once with a before/after diff, and saves without changes are not logged.
- `save_work_case_study` now checks Work access explicitly (security definer) and logs activity.
- New Edge Function `cms-user-admin` (service role, caller must be an active user with User Administration access); guards against self-deactivation, removing one's own User Administration access, and leaving no active user admin.
- `submit-contact-inquiry` now accepts the Firebase hosting origins and `www.soulmedia.id`.

### Files / Areas Affected

- `firebase.json`, `.firebaserc`, `.gitignore`
- `src/auth/AuthProvider.tsx`, `src/auth/authContext.ts`, `src/auth/loginLocation.ts`
- `src/pages/cms/CmsShell.tsx`, `src/pages/cms/CmsLoginPage.tsx`, `src/pages/cms/UserAdministrationPage.tsx`, `src/pages/cms/UserAuditLogPage.tsx`
- `src/cms/smg-shell-theme.css`, `src/cms/permissions.ts`, `src/cms/userAgent.ts`, `src/cms/components/PermissionPicker.tsx`, `src/cms/components/SessionHistory.tsx`, `src/cms/components/Pagination.tsx`
- `src/users/`
- `supabase/migrations/20261216120000_cms_user_admin_and_audit.sql`
- `supabase/functions/cms-user-admin/`, `supabase/functions/submit-contact-inquiry/index.ts`

### Testing

- `tsc --noEmit` and ESLint pass.
- Migration applied to a local PostgreSQL with a Supabase-like `auth`/`storage` shim on top of all existing migrations; verified sign-in recording, location attachment by session, per-menu RLS for full-access, People-only and Audit-only users, public anon reads, storage restrictions, and activity logging (including no-op saves not logged).
- Edge Function type-checked with Deno.
- Applied to the linked Supabase project (`supabase db push`, `functions deploy`); Ray verified sign-in by username, the Configuration menus and the audit log on `localhost:3000`.

### Known Issues

- Username sign-in resolves a username to its email through a public RPC, so someone who guesses a valid username can learn its email.
- IP-based city/country is approximate (often only the ISP region in Indonesia) and relies on BigDataCloud.
- Admin-set passwords are used as-is (no forced change on first sign-in), by decision.

### Follow-up

- Run `npm run build && firebase deploy --only hosting` after merge so production gets this version.
- Remove the Netlify site once `soulmedia.id` is confirmed on Firebase with a valid SSL certificate.
- Add the Firebase and `soulmedia.id` URLs to Supabase Auth URL configuration.
- Make public content loading resilient so one failing Supabase query no longer blanks every section.

---

## [1.10.0] — 2026-09-01

### Status

Implementation Complete / Ray Approved

### Category

Added / Changed / Security

### Summary

Added Work CMS Phase 1 so active administrators can manage the existing Supabase-backed case-study content without changing the approved public Work experience.

### Changes

- Added Work navigation, a responsive case-study list, and create/edit forms to the existing protected CMS shell.
- Added editing for every case-study field currently consumed by Home Selected Work, `/work`, and `/work/:slug`, including filter tags, ordered system points, and an optional complete testimonial.
- Added draft, published, and archived workflow with archive as the non-destructive removal path, controlled `published_at` transitions, manual project numbering, independent sort ordering, featured state, and editable unique slugs.
- Added publish validation requiring complete public fields, an image with alt text, and at least one complete system point; incomplete drafts remain allowed.
- Added lowercase kebab-case tag normalization, staged image validation, preview, replacement, removal, and managed-media cleanup behavior.
- Added active-admin RLS policies for case-study reads and parent writes plus relation management, without adding a hard-delete policy for parent case studies.
- Added an RLS-protected security-invoker database function that saves the case-study parent and all relations atomically.
- Added a public `work` Storage bucket scoped to `case-studies/` with active-admin object read/write/delete policies and JPG, PNG, WebP, and AVIF support up to 5 MB.
- Extended the public media resolver for `storage://work/` references while preserving every existing bundled project image mapping.
- Added the canonical Issue #31 PRD and Work CMS/media architecture documentation.
- Applied the Work RLS/Storage and atomic-save migrations to the linked remote Supabase project.

### Files / Areas Affected

- `src/pages/cms/CmsShell.tsx`
- `src/pages/cms/WorkPage.tsx`
- `src/work/`
- `src/content/media.ts`
- `src/cms/tailadmin.css`
- `supabase/migrations/20260901090000_add_work_cms_and_storage.sql`
- `supabase/migrations/20260901100000_add_atomic_work_case_study_save.sql`
- `docs/prd/31-work-cms-phase-1.md`
- `docs/architecture/work-cms-and-storage.md`
- `CHANGELOG.md`

### Reason

Allow authorized administrators to maintain published portfolio and case-study content through the existing CMS and Supabase foundation instead of requiring code or direct database changes.

### Testing / Verification

- `git diff --check` passed.
- `npm run lint` passed.
- `npm run build` passed with the existing non-blocking bundle-size warning.
- Supabase migration dry-run identified only the Issue #31 migration; remote push completed successfully and local/remote migration state matches.
- Authenticated CMS verification loaded all seven existing published case studies with correct order, featured state, status, and identifying metadata.
- Existing MinerbaOne editor verification confirmed parent fields, bundled image preview, tag, four ordered system points, status, and featured state loaded correctly.
- Empty published-form verification showed required-field, image, alt-text, and system-point validation without writing test data.
- CMS Work list verification at 390 px confirmed the responsive navigation and no horizontal page overflow.
- Public `/work` regression verification retained seven case studies, existing filters, Cinematic Reveal content, and no browser console errors or warnings.
- Ray reviewed the authenticated CMS implementation and approved continuation.

### Known Issues

- End-to-end media upload/replacement/removal was not performed against published content during verification to avoid changing approved production content. The implementation follows the established staged People media lifecycle and is covered by the applied Storage policies.

### Next Action

Ray commits and pushes the Issue #31 branch, verifies CI and the deploy preview, then proceeds through Pull Request and merge-ready verification.

---

## [1.9.0] — 2026-09-01

### Status

Implementation Complete / Ray Approved

### Category

Changed

### Summary

Redesigned the public `/work` index with the approved Cinematic Reveal direction and deterministic, gap-free editorial rows.

### Changes

- Replaced the featured/standard row-span grid with curated deterministic 12-column recipes: `7+5`, `3+5+4`, and `5+7`.
- Kept project positions stable across refreshes and made a final unpaired project occupy a full-width row.
- Standardized card height within desktop rows and removed masonry or row-span behavior that could create holes.
- Added darkened, slightly enlarged, and desaturated default imagery that clarifies and settles toward natural scale on desktop hover or keyboard focus.
- Kept client/category, project number, title, case-study action, red accent, and directional arrow available without depending on hover.
- Added an upward concise-preview reveal for wider desktop cards and reduced copy density for narrow cards.
- Added stable gap-free tablet rows and uniform full-width single-column mobile cards with previews shown directly.
- Added subtle interaction timing and explicit reduced-motion treatment without adding a dependency.
- Preserved the existing filters, published Supabase content, case-study navigation, SMG colors, typography, trusted-client presentation, and unrelated routes.
- Added the canonical Issue #29 PRD.

### Files / Areas Affected

- `src/pages/WorkPage.tsx`
- `src/index.css`
- `docs/prd/29-redesign-work-index-cinematic-reveal.md`
- `CHANGELOG.md`

### Reason

Give prospective clients and decision-makers a more curated, image-led portfolio experience while keeping the existing content and visual system stable.

### Testing / Verification

- `git diff --check` passed.
- `npm run lint` passed.
- `npm run build` passed with the existing non-blocking bundle-size warning.
- Browser verification passed at 1440 px desktop, 900 px tablet, and 390 px mobile widths.
- Desktop rows rendered as `7+5`, `3+5+4`, and `5+7`, with equal 464 px card heights and full container coverage.
- Tablet rows filled their available width without holes; mobile rendered seven uniform 342 × 464 px cards with visible previews.
- Filter verification confirmed a single result occupies a 12-column full-width row.
- No horizontal page overflow, browser console errors, or warnings were observed.
- Ray manually reviewed the local `/work` implementation and approved it.

### Known Issues

- A future high-volume portfolio enhancement may add Load More behavior after product decisions define the initial card count, increment size, filter reset behavior, and CMS/API pagination boundary.

### Next Action

Ray commits and pushes the Issue #29 branch, verifies CI and the deploy preview, then proceeds through Pull Request and merge-ready verification.

---

## [1.8.1] — 2026-08-31

### Status

Implementation Complete / Ray Approved

### Category

Changed

### Summary

Redesigned the CMS authentication experience with the approved Soul Media Global Focused Monolith layout and editorial red atmospheric background.

### Changes

- Replaced the generic split TailAdmin authentication presentation with a centered Focused Monolith composition.
- Added the approved editorial red glow and oversized CMS watermark treatment on the existing dark foundation.
- Reused the current Soul Media Global logo asset instead of maintaining a separate CMS mark.
- Added a shared CMS authentication layout for login, password setup, loading, invalid-link, expired-link, and access-denied states.
- Restyled authentication inputs, labels, buttons, typography, and security metadata to match the public website visual language.
- Preserved all existing Supabase authentication, active-admin authorization, invitation, and password-setup behavior.
- Added responsive mobile treatment without changing the authenticated CMS dashboard shell.

### Files / Areas Affected

- `src/cms/components/CmsAuthLayout.tsx`
- `src/pages/cms/CmsLoginPage.tsx`
- `src/pages/cms/CmsSetupPasswordPage.tsx`
- `src/cms/tailadmin.css`
- `CHANGELOG.md`

### Reason

Make the protected CMS entry experience feel like part of the Soul Media Global brand system while retaining the established secure authentication architecture.

### Testing / Verification

- `git diff --check` passed.
- `npm run lint` passed.
- `npm run build` passed with the existing non-blocking bundle-size warning.
- Ray manually verified the login page, mobile behavior, invalid-link state, and return-to-login navigation on the Issue #24 branch preview.

### Known Issues

None.

### Next Action

Ray commits and pushes the Issue #24 branch, verifies CI and the Netlify deploy preview, then proceeds through PR and production smoke checks.

---

## [1.8.0] — 2026-08-31

### Status

Implementation Complete / Ray Approved

### Category

Added / Changed / Security

### Summary

Added a secure CMS invitation password-setup flow so invited active administrators can choose their own credentials without administrator-generated passwords.

### Changes

- Added the `/cms/setup-password` route for Supabase invitation and recovery callbacks.
- Enabled Supabase Auth callback-session detection while retaining the isolated persistent CMS session.
- Restricted the password-setup screen to invite or recovery callbacks received on the approved setup route.
- Reused the existing active-admin `public.cms_users` authorization check before allowing password setup.
- Added new-password and confirmation fields with a 12-character minimum and mismatch validation.
- Used the authenticated Supabase `updateUser` flow so the invited user sets their own password directly.
- Added invalid, expired, unauthorized, loading, and update-failure states without introducing public signup or a parallel profile/role system.
- Extended the existing CMS input primitive with native `minLength` support.

### Files / Areas Affected

- `src/App.tsx`
- `src/auth/`
- `src/lib/supabaseCms.ts`
- `src/pages/cms/CmsLoginPage.tsx`
- `src/pages/cms/CmsSetupPasswordPage.tsx`
- `src/cms/components/InputField.tsx`
- `CHANGELOG.md`

### Reason

Complete the canonical Supabase invitation lifecycle securely after production Auth redirects were corrected, without exposing or inventing administrator-managed credentials.

### Testing / Verification

- `git diff --check` passed.
- `npm run lint` passed.
- `npm run build` passed with the existing non-blocking bundle-size warning.
- Local `/cms/setup-password` smoke check confirmed a request without an invitation callback is rejected as an invalid link.
- The local smoke check produced no browser console errors or warnings.

### Known Issues

- End-to-end invitation callback and password creation require this branch to be deployed and the Supabase Site URL to target `https://soulmedia.id/cms/setup-password`.
- The existing invitation for `dimasdoc.id@gmail.com` was generated with the previous redirect and must be resent only after deployment and URL configuration are complete.

### Next Action

Ray commits and pushes the Issue #22 branch, verifies CI and the Netlify deploy preview, updates the production Supabase Site URL to the setup route, then resends and tests the CMS invitation before merge approval.

---

## [1.7.1] — 2026-08-31

### Status

Documentation Complete / Awaiting Review

### Category

Changed

### Summary

Synchronized repository documentation with the completed and deployed Issue #19 state without changing application behavior.

### Changes

- Recorded PR #20, implementation commit `68d37a7`, and merge commit `4b5046a` as complete.
- Corrected the stale post-implementation state from the append-only `1.7.0` entry: remote migrations, authenticated CMS checks, responsive checks, CI, Netlify preview, merge, production deployment, and TLS verification are complete.
- Updated Development Rules from Document v1.1.9 / Web v1.3.0 to Document v1.1.10 / Web v1.7.1.
- Replaced the starter README with project, setup, CMS, migration, documentation, and deployment guidance.
- Documented People CMS authorization, group isolation, Storage paths, staged photo behavior, managed-object cleanup, legacy-asset protection, and public rendering.
- Marked the Issue #19 PRD complete and recorded its final verification boundary.

### Files / Areas Affected

- `Development-Rules.md`
- `CHANGELOG.md`
- `README.md`
- `docs/prd/19-expand-people-cms-photo-uploads.md`
- `docs/architecture/supabase-content-runtime.md`
- `docs/architecture/people-cms-and-storage.md`

### Reason

Ensure canonical repository documentation reflects the already merged and production-verified People CMS release.

### Testing / Verification

- Documentation links and references reviewed against the repository structure.
- `git diff --check` passed.
- No application source, database migration, production content, or remote state changed.

### Known Issues

- The four fictional Team profiles still require approved replacement content.
- Persisted production photo mutation was intentionally excluded from Issue #19 smoke testing to protect live profile data.

### Next Action

Ray reviews the documentation-only diff, then performs the normal commit, push, PR, CI, and merge workflow.

---

## [1.7.0] — 2026-08-31

### Status

Implementation Complete / Awaiting Ray Approval

### Category

Added / Changed / Security

### Summary

Expanded Team CMS into protected People management for Founder and Team profiles and introduced secure Supabase Storage photo upload, replacement, and removal.

### Changes

- Replaced the Team-only navigation with a People area containing separate Founder and Team tabs.
- Added Founder list, create, edit, publish, archive, ordering, description, email, LinkedIn, and image-alt management.
- Preserved Team list, create, edit, publish, archive, ordering, LinkedIn, and image-alt management.
- Removed manual photo URL entry and added staged photo preview with Upload/Edit photo and Remove actions.
- Added JPG, PNG, WebP, and AVIF validation with a 5 MB maximum.
- Added a public `people` Storage bucket with active-admin-only insert, update, and delete policies scoped to Founder and Team folders.
- Added Founder leadership RLS without weakening existing public published-content access or Team policies.
- Added managed-photo references and database-first replacement cleanup while preserving bundled legacy assets.
- Added safe public missing-photo states on Home and About.

### Files / Areas Affected

- `src/pages/cms/CmsShell.tsx`
- `src/pages/cms/PeoplePage.tsx`
- `src/people/`
- `src/content/media.ts`
- `src/components/Leadership.tsx`
- `src/pages/AboutPage.tsx`
- `src/cms/tailadmin.css`
- `supabase/migrations/20260831200000_add_people_cms_and_storage.sql`
- `supabase/migrations/20260831201000_add_people_storage_admin_read.sql`
- `docs/prd/19-expand-people-cms-photo-uploads.md`
- Removed the superseded `src/pages/cms/TeamPage.tsx` and `src/team/` module.

### Reason

Allow authorized administrators to manage both public People groups and their photos without manually hosting or pasting image URLs.

### Testing / Verification

- `git diff --check` passed.
- `npm run lint` passed.
- `npm run build` passed with the existing non-blocking bundle-size warning.
- Authenticated CMS, Storage, responsive, and public smoke checks remain pending until the local migration is applied.

### Known Issues

- General media browsing, cropping, and image editing remain outside scope.
- Bundled legacy photos remain repository assets until each profile is replaced through CMS.

### Next Action

Apply and verify the People/Storage migration, complete authenticated CMS and public smoke checks, then proceed through Ray-owned commit, push, PR, CI, and merge.

---

## [1.6.0] — 2026-08-31

### Status

Implementation Complete / Awaiting Ray Supabase Application

### Category

Added / Changed / Security

### Summary

Added protected Team-only CMS management on the existing leadership content model so authorized administrators can replace the public About sample roster with controlled Team records.

### Changes

- Added a responsive Team CMS list with loading, empty, error, retry, and save-success states.
- Added create and edit forms for name, role, photo URL/media path, image alt text, optional LinkedIn URL, numeric sort order, and canonical draft/published/archived status.
- Fixed `member_type` to `team` in the write layer and excluded Founder rows from Team queries and UI.
- Added active-admin RLS policies for selecting, inserting, and updating Team rows only; no Team delete policy or Founder write policy was introduced.
- Used archived status as the non-destructive deactivation path and synchronized `published_at` when content enters or leaves published state.
- Kept media entry URL/path-based because no Supabase Storage upload pipeline exists in the current repository.
- Seeded the four existing sample Team profiles into `leadership` as published Team records so they are immediately editable through CMS.
- Removed the hardcoded public Team fallback and registered the bundled sample portraits in the existing presentation media map, ensuring archive/unpublish actions are respected publicly.

### Files / Areas Affected

- `src/pages/cms/CmsShell.tsx`
- `src/pages/cms/TeamPage.tsx`
- `src/team/api.ts`
- `src/team/types.ts`
- `src/content/media.ts`
- `src/pages/AboutPage.tsx`
- `src/cms/tailadmin.css`
- `supabase/migrations/20260831180000_add_team_cms_policies.sql`
- `supabase/migrations/20260831190000_seed_sample_team_members.sql`
- `CHANGELOG.md`

### Reason

Allow Ray and authorized CMS administrators to manage real Team content feeding the existing public About People hierarchy without expanding Founder CMS scope or introducing an unapproved media subsystem.

### Testing / Verification

- `git diff --check` passed.
- `npm run lint` passed.
- `npm run build` passed with the existing non-blocking bundle-size warning.
- Static security review confirmed Team-only filters in list/update queries, fixed Team inserts, Team-only RLS `using`/`with check` predicates, and no delete policy.

### Known Issues

- The RLS migration must be applied to the intended Supabase project before Team CMS reads or writes will succeed.
- Supabase Storage and media upload/replace/delete are not implemented; the form accepts an approved HTTP(S) URL or existing presentation media path.
- End-to-end authenticated CMS and live public visibility checks require the migration and configured Supabase environment.
- The four seeded Team profiles remain fictional sample content and must eventually be replaced or archived through CMS when approved real Team data is ready.

### Next Action

Ray reviews and applies the local migration to the intended Supabase project, verifies Team create/edit/archive/publish with an authorized admin, and then performs the repository commit/push workflow.

---

## [1.5.0] — 2026-08-31

### Status

Implementation Complete / Ray Approved

### Category

Added / Changed / Content

### Summary

Introduced a scalable Founder and Team hierarchy within the About page People section while preserving the existing Soul Media Global editorial identity.

### Changes

- Extended the existing leadership content model with additive `founder` and `team` classification plus optional email and LinkedIn fields.
- Preserved Rayhan and Tomy as the editorial Founder layer and limited the Home leadership section to Founder records.
- Redesigned Founder profiles around dominant photography, a full-width compact information panel, Montserrat names, descriptions, and explicit Email and LinkedIn actions.
- Added a compact responsive Team roster with photo, name, functional role, and explicit LinkedIn link.
- Added four clearly labeled fictional sample portraits and roster entries to demonstrate the populated Team state until approved team data is available.
- Scoped People loading, empty, and error handling to the About section so unavailable leadership content no longer replaces the entire page.

### Files / Areas Affected

- `src/pages/AboutPage.tsx`
- `src/components/Leadership.tsx`
- `src/content/api.ts`
- `src/content/types.ts`
- `src/index.css`
- `src/assets/team-samples/`
- `supabase/migrations/20260831090000_add_people_group_to_leadership.sql`

### Reason

Differentiate the people shaping Soul Media Global from the broader team building the work, without introducing an org chart or equal-weight generic cards, while keeping the structure ready for future published team members.

### Testing / Verification

- `git diff --check` passed.
- `npm run lint` passed.
- `npm run build` passed with the existing non-blocking bundle-size warning.
- Desktop and mobile About checks confirmed two Founder profiles, four populated sample Team profiles, explicit LinkedIn labels, no horizontal overflow, and no browser console errors or warnings.

### Known Issues

- The four Team names, roles, portraits, and LinkedIn root URLs are fictional preview content and must be replaced with approved team data before they are treated as official company profiles.
- Founder actions currently fall back to the company email and LinkedIn root until approved individual contact URLs are stored.
- The additive Supabase migration must be applied before published Team records can use the new classification and contact fields.

### Next Action

Apply and verify the additive Supabase migration, then commit and push the approved Issue #16 branch and confirm CI. Replace fictional preview roster data when official team content is approved.

---

## [1.4.4] — 2026-08-31

### Status

Implementation Complete

### Category

Fixed / Infrastructure

### Summary

Added Netlify SPA fallback routing so direct navigation and refresh requests resolve through the React application instead of returning Netlify's static 404 page.

### Changes

- Added the Netlify rewrite `/*  /index.html  200` as a Vite public asset so it is included in every production build.
- Preserved the original browser URL and delegated route handling to the existing React Router configuration.
- Left public routes, CMS authentication and authorization, Supabase integrations, Contact Inquiries, and Contact Us behavior unchanged.

### Files / Areas Affected

- `public/_redirects`

### Reason

Netlify previously treated direct `/cms` and nested CMS requests as static file paths, causing its Page Not Found response before React Router could load.

### Testing / Verification

- `npm run lint` passed.
- `npm run build` passed with the existing non-blocking bundle-size warning, and the generated `dist/_redirects` contains the intended rewrite.
- `git diff --check` passed.
- Production-like local preview returned the React CMS login route on direct `/cms/login` navigation and refresh; direct `/cms` navigation reached the existing protected-route redirect to `/cms/login`.
- Public homepage navigation and initially loaded assets rendered successfully; browser checks reported no routing errors, warnings, or console errors.
- Live production inspection confirmed that `/cms` and `/cms/login` currently return Netlify `404` responses until this branch is deployed.
- TLS inspection confirmed that `soulmedia.id` currently serves Netlify's `*.netlify.app` certificate, which does not cover the custom domain.
- DNS inspection found no blocking `AAAA` or `CAA` records, but the apex and `www` resolve to `52.74.6.109` and `13.215.239.219` instead of Netlify's current standard load-balancer target.

### Known Issues

- Netlify certificate provisioning could not be triggered safely because the available Netlify browser session is not authenticated.
- The authoritative NS1/Netlify-managed DNS and custom-domain assignment must be reviewed in the owning Netlify account before replacing records or provisioning the certificate.

### Next Action

Push the Issue #14 branch, verify CI and its deploy preview, then have the Netlify account owner correct the production-domain DNS target and provision the managed certificate before merge approval.

---

## [1.4.3] — 2026-08-30

### Status

Implementation Complete

### Category

Changed

### Summary

Refined the Contact Us country calling-code control to keep the selected state compact and clarify local-number entry.

### Changes

- Displayed only the selected country flag and calling code beside the phone field while retaining country names in the option list.
- Added concise helper text telling users not to enter the selected country code again.
- Preserved the existing digits-only behavior, validation, submission payload, and responsive form structure.

### Files / Areas Affected

- `src/pages/ContactPage.tsx`
- `src/contact/countryCallingCodes.ts`

### Reason

Prevent long country names from truncating the phone input layout and reduce duplicate country-code entry.

### Testing / Verification

- `npm run lint` passed.
- `npm run build` passed with the existing non-blocking bundle-size warning.
- `git diff --check` passed.
- Responsive Contact checks passed at 390px and 1440px with no horizontal overflow; the selector remained compact and the adjacent phone input retained usable width.

### Known Issues

None.

### Next Action

Complete verification, commit, push, and confirm CI on the Issue #12 branch. Do not merge to `main`.

---

## [1.4.2] — 2026-08-30

### Status

Implementation Complete / Ray Approved

### Category

Changed / Security / Infrastructure

### Summary

Improved Contact Us phone and email validation with a separate country calling-code field, normalized CMS dialing values, and backward-compatible inquiry storage.

### Changes

- Added a dependency-free comprehensive country and territory calling-code selector before the local phone field.
- Restricted the local phone field to digits and aligned browser/server phone length constraints.
- Added matching client/server domain-bearing email validation.
- Persisted `phone_country_code` separately from `phone_number` through an additive nullable column.
- Extended the immutable-inquiry trigger to protect the new country-code field.
- Rendered new CMS inquiry phones as `+<country-code><digits>` while retaining stored legacy phone rendering.
- Preserved the existing CORS, RLS, service-role write boundary, Contact layout, and CMS status workflow.

### Files / Areas Affected

- `src/pages/ContactPage.tsx`
- `src/contact/`
- `src/pages/cms/ContactInquiriesPage.tsx`
- `supabase/functions/submit-contact-inquiry/`
- `supabase/migrations/20260830190000_add_contact_inquiry_country_code.sql`
- `docs/architecture/contact-inquiry-flow.md`

### Reason

Capture an explicit international calling code and a clean local phone value without rewriting legacy inquiry data or weakening the existing inquiry security boundary.

### Testing / Verification

- `npm run lint` passed.
- `npm run build` passed with the existing non-blocking bundle-size warning.
- `git diff --check` passed.
- Client sanitization removed letters and formatting characters from phone input; malformed domain-less email input failed browser validation.
- Deployed Edge Function returned HTTP 422 for non-digit phone input, an invalid country calling code, and malformed email, and HTTP 201 for a valid payload.
- Responsive Contact checks passed at 390px and 1440px with no horizontal overflow or browser console warnings/errors.
- Applied the additive migration and deployed the updated Edge Function to the linked Supabase project.

### Known Issues

- The successful deployment validation created one inquiry labeled `Issue 12 Validation Test` for authorized CMS review.

### Next Action

Commit and push the approved task branch, then confirm GitHub CI status. Do not merge to `main`.

---

## [1.4.1] — 2026-08-30

### Status

Implementation Complete / Merge-Ready Candidate

### Category

Changed / Content

### Summary

Simplified the public Contact Us form into clearer user-data, service, and briefing sections while preserving the Issue #10 security and CMS workflow.

### Changes

- Replaced identity/title and budget inputs with dedicated name and phone-number fields.
- Kept the five existing service choices unchanged and added a conditional required project-definition field for `Another Challenging Project`.
- Added matching server validation and safe data mapping for all new submission fields.
- Added backward-compatible database columns while retaining legacy identity/title and budget values for existing inquiries.
- Updated CMS inquiry display to show the new contact details and project definition with legacy-name fallback.

### Files / Areas Affected

- `src/pages/ContactPage.tsx`
- `src/contact/`
- `src/pages/cms/ContactInquiriesPage.tsx`
- `supabase/functions/submit-contact-inquiry/`
- `supabase/migrations/`
- Contact inquiry PRD and architecture documentation

### Reason

Make the inquiry form easier to understand and complete, particularly for Indonesian users, without expanding the approved Phase 1 workflow.

### Testing / Verification

- `npm run lint` passed.
- `npm run build` passed with the existing non-blocking bundle-size warning.
- `git diff --check` passed.
- Responsive Contact checks passed at 390px and 1440px without horizontal overflow or browser console warnings/errors.
- Verified all five unchanged service choices, conditional required behavior, and clearing the challenging-project value when deselected.
- Deployed the compatible migration and updated Edge Function to the linked Supabase project.
- Deployed server validation returned HTTP 422 for missing name, invalid phone, missing required challenging-project detail, and orphaned detail without its matching service.

### Known Issues

The final production submission and authorized CMS smoke checks still require live access and approved test data.

### Next Action

Confirm task-branch CI, then complete one successful production submission and the authorized CMS list/detail/status smoke test before merge approval.

---

## [1.4.0] — 2026-08-30

### Status

Merge Ready

### Category

Added / Changed / Security

### Summary

Connected the existing public Contact Us form to a secured Supabase inquiry workflow and added the first operational CMS area for reviewing inquiries and updating their status.

### Changes

- Added the `contact_inquiries` schema with constrained preserved form fields, timestamps, and `new` / `contacted` / `closed` statuses.
- Added RLS policies that deny anonymous table access and reuse the active-admin `cms_users` allowlist for CMS reads and updates.
- Restricted CMS database updates to the status field with a database trigger.
- Added a Supabase Edge Function as the public write boundary with independent normalization, validation, allowlists, and a honeypot check; no privileged secret is exposed to browser code.
- Replaced simulated Contact Us submission with real loading, success, and error behavior while preserving the existing fields and responsive composition.
- Added responsive CMS inquiry list, full detail, empty/error/loading states, and status updates.
- Revised unverified NDA, encryption, and 24-hour SLA claims into accurate operational copy.
- Documented the inquiry data flow, security boundary, and deployment requirements.

### Files / Areas Affected

- `src/pages/ContactPage.tsx`
- `src/contact/`
- `src/pages/cms/`
- `src/cms/tailadmin.css`
- `supabase/migrations/`
- `supabase/functions/submit-contact-inquiry/`
- `docs/architecture/contact-inquiry-flow.md`

### Reason

Deliver the approved Issue #10 Phase 1 flow from public inquiry submission through authorized CMS follow-up without introducing email, assignment, integrations, analytics, automation, or other deferred workflow features.

### Testing / Verification

- `npm run lint` passed.
- `npm run build` passed with the existing non-blocking bundle-size warning.
- `git diff --check` passed.
- Schema constraints, grants, RLS policies, immutable inquiry fields, and Edge Function validation were reviewed against the approved public/CMS security boundary.
- Applied the migration to the linked Supabase project and deployed the Edge Function with production-origin CORS configuration.
- Confirmed the deployed function returns HTTP 422 for invalid input and anonymous table reads return HTTP 401 permission denied.
- Verified Contact at 390px and 1440px without horizontal overflow, confirmed responsive navigation/form behavior and required fields, and observed no browser console errors or warnings.
- Verified unauthenticated `/cms` access still redirects to the responsive CMS login route without console errors or warnings.

### Known Issues

- An authorized CMS session and a real approved inquiry are still required for final manual list/detail/status and successful-submission production smoke checks.
- Rate limiting and CAPTCHA are not included in the approved Phase 1 scope.

### Next Action

Complete the authorized-CMS and successful-submission smoke checks, then obtain Ray's merge approval after branch CI passes.

---

## [1.0.0] — 2026-08-28

### Status

Initial Production Baseline

### Summary

Established the current Soul Media Global Website as the official baseline for future development tracking.

### Existing Public Structure

- Home
- Solutions
- Work
- Work Detail / Case Study
- About
- Contact

### Existing Core Stack

- React
- TypeScript
- Vite
- React Router
- Tailwind CSS
- Supabase client dependency
- Three.js
- Lucide React

### CMS

- Not built yet
- No official CMS architecture established at this baseline

### Notes

- This release represents the current production state at the moment formal changelog tracking begins.
- Development history before v1.0.0 is not reconstructed individually and remains available through Git commit history.
- All future notable changes must be documented here before being pushed to GitHub.

---

## [1.1.0] — 2026-08-29

### Status

Completed

### Category

Infrastructure / Database / Security

### Summary

Established and verified the Supabase CMS database foundation for future CMS-backed content.

### Changes

- Created and verified nine CMS tables in the linked Supabase project.
- Enabled Row Level Security on the CMS tables.
- Added and verified public read policies on the appropriate content tables.
- Added and verified required indexes and `updated_at` triggers.
- Added repository safeguards so local Supabase environment files are ignored while `.env.example` may remain tracked.

### Files / Areas Affected

- Linked Supabase project and remote database schema.
- `.gitignore`
- `CHANGELOG.md`

### Reason

Provide a secure, structured data foundation before authentication, write access, media storage, CMS administration, or frontend content migration are implemented.

### Testing / Verification

- Confirmed the repository is linked to the intended Supabase project.
- Verified all nine CMS tables on the remote database.
- Verified Row Level Security, public read policies, required indexes, and `updated_at` triggers.
- Confirmed no `.env` file is tracked or staged.

### Known Issues

- CMS authentication, write policies, media storage, admin UI, and frontend integration are not included in this task.
- The public website continues to use its existing static and hardcoded content sources.

### Next Action

Close the CMS Database Foundation task in Chapter 6, then create separate tasks for the remaining CMS and frontend integration work.

---

## [1.3.0] — 2026-08-30

### Status

Implementation Complete / Ray Approved

### Category

Added / Changed / Security

### Summary

Established the authenticated CMS foundation with explicit Supabase authorization and a TailAdmin-based administrative UI shell while keeping the public website isolated and unchanged.

### Changes

- Added CMS email/password authentication using Supabase Auth.
- Added explicit CMS authorization through the `public.cms_users` allowlist, separate from authentication.
- Added active-admin membership verification for protected CMS access.
- Added protected `/cms` and `/cms/login` routes.
- Added persistent CMS sessions with isolated Supabase auth storage.
- Added logout handling and authenticated unauthorized-user handling.
- Added an Access Denied state for authenticated users without active CMS access.
- Integrated TailAdmin React form primitives into the CMS login experience.
- Added a responsive TailAdmin-style authenticated CMS shell with header and sidebar foundation.
- Scoped TailAdmin styling to the CMS so public website styles and routes remain unaffected.
- Kept dashboard widgets, CMS content CRUD, public signup, OAuth, password-reset UI, notifications, charts, calendars, maps, and other CMS features outside this release scope.

### Files / Areas Affected

- `src/auth/`
- `src/cms/`
- `src/pages/cms/`
- `src/lib/supabaseCms.ts`
- CMS routing in `src/App.tsx`
- `supabase/migrations/`
- `CHANGELOG.md`

### Reason

Provide the minimum secure authentication, authorization, and administrative interface foundation required before future CMS write-access and content-management capabilities are introduced.

### Testing / Verification

- Authorized CMS login and protected-route access passed.
- Active-admin allowlist authorization passed.
- Authenticated unauthorized-user access boundary passed.
- Logout and session persistence passed.
- CMS login smoke check passed without console errors or warnings.
- Public homepage smoke check passed without console errors or warnings.
- `git diff --check` passed.
- `npm run lint` passed.
- `npm run build` passed.
- Build reports only a non-blocking bundle-size warning.

### Next Action

Synchronize project-state documentation, then proceed with Ray-owned commit and push followed by the GitHub CI quality gate.

---

## [1.2.0] — 2026-08-29

### Status

Merge Ready

### Category

Added / Changed / Content / Infrastructure

### Summary

Connected the public website to the existing Supabase CMS foundation as its canonical runtime content source while preserving the approved public experience.

### Changes

- Added a typed, read-only content layer and one shared runtime snapshot for published case studies and relations, solutions and capabilities, leadership, pages metadata, and namespaced site copy.
- Seeded the approved published website baseline into Supabase with deterministic ordering and existing Phase 1 media references.
- Reused canonical case-study data for Home Selected Work and Work routes, canonical solutions for Home and Solutions, and canonical leadership for Home and About.
- Added controlled loading, empty, configuration-error, query-error, and explicit unpublished/invalid work not-found states.
- Removed the duplicate static case-study dataset and retained only presentation/media mappings in code.
- Added environment documentation, runtime architecture/key registry documentation, and branch CI checks.

### Files / Areas Affected

- `src/content/`
- `src/lib/supabase.ts`
- `src/components/ContentState.tsx`
- Home, Solutions, Work, Work Detail, About, and shared footer consumers
- `supabase/migrations/20260829160000_seed_published_website_content.sql`
- `.env.example`
- `.github/workflows/ci.yml`
- `docs/architecture/supabase-content-runtime.md`
- Removed `src/data/caseStudies.ts`

### Reason

Make Supabase the single public runtime content source so approved editorial changes appear on reload without a frontend rebuild or duplicated datasets.

### Testing / Verification

- Verified the intended remote project, nine-table schema foundation, anonymous RLS reads, published content parity, relations, featured flags, and deterministic ordering.
- Verified all six public routes, invalid work slug handling, tag filtering, desktop/tablet/mobile layout widths, and a clean browser console.
- Passed `npm ci`, `npm run lint`, and `npm run build` locally.
- GitHub Actions CI result is recorded on the task branch after push.

### Known Issues

- Existing bundled media remains mapped in frontend code for Phase 1; Supabase Storage is intentionally out of scope.
- Production and preview hosts must provide the two public Vite environment values documented in `.env.example`.
- No attributable testimonial is currently published, so Client Feedback remains hidden as designed.

### Next Action

Ray performs the final manual merge after branch CI passes and environment configuration is confirmed on the deployment host.

---

## [1.2.0] — 2026-08-30

### Status

Post-Merge Completion / Synchronization

### Category

Documentation / Release Synchronization

### Summary

Completed the post-merge documentation sync for Web v1.2.0 after the public website Supabase content integration task was completed and merged.

### Completion Record

- PR #6 was merged into `main`.
- Issue #5 was closed and completed.
- CI passed on the task branch before merge.
- The public website Supabase content integration is now part of canonical `main`.
- No Web Version bump is required because this entry records post-merge completion rather than new implementation work.

### Next Action

This task is complete. Continue with the authentication/write-access foundation or the next pending milestone according to the current project state.
