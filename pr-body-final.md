# feat(i18n): Persian (fa) locale + RTL core wiring

## Summary

- Stage 1 of 3 for #1329: adds Persian (`fa`) to the core app at exact key parity with English (2,686 keys), right to left from the locale's `dir`.
- Dates and numbers go through `intlLocale()` from #1357 as `fa-u-ca-gregory-nu-latn`: Gregorian calendar and Latin digits, as agreed in #1329. `i18n.config.ts` gets an `fa` datetime format so `d()`/`n()` follow the same rule, and Nuxt UI uses its `fa_ir` labels.
- The PDFs and the email base layout now read their text direction from one `RTL_LOCALES = ("ar", "fa")` list instead of checking for Arabic by name. Arabic output is unchanged.

## Terminology

The Persian strings follow the #1329 glossary, checked line by line against the words Iranian clinics and clinic software use. Five terms differ from that glossary on purpose:

| English | #1329 glossary | This PR | Why |
|---|---|---|---|
| Odontogram / dental chart | نمودار دندانی | چارت دندانی | what dentists and Iranian clinic software call it |
| Tooth names | نیش، آسیاب کوچک، آسیاب بزرگ | کانین، پرمولر، مولر (سانترال، لترال) | how dentists name teeth |
| Receptionist (role) | پذیرش | منشی | the role name in clinic software; the front-desk action stays پذیرش |
| Reminder | یادآور | یادآوری | یادآوری is the message; matches the glossary's own یادآوری مراجعه دوره‌ای |
| Patient documents | سند | مدرک / مدارک | سند reads as a legal deed |

Other choices: پزشک for "professional" (متخصص means specialist), حذف for every Remove and Delete, Latin digits everywhere, lengths as میلی‌متر, Ceph lateral as سفالومتری لترال (what orthodontists say), comparison signs written as words because they flip in right-to-left text.

## Modules touched

- core: `pdf_locales.py`, `i18n_names.py`, `email/service.py`, `templates/email/base.html`
- frontend host: `nuxt.config.ts`, `i18n.config.ts`, `app.vue`, `constants/languages.ts`, `i18n/locales/fa.json`
- agenda (frontend layer): `AppointmentModal.vue` duration label uses `intlLocale()` instead of `n()`
- online_booking (frontend layer): booking page `dir` comes from the locale's `dir`
- billing, budget, prescriptions, purchase_orders, documents: Persian PDF labels, right to left through `RTL_LOCALES`
- leads: Persian "Web form — submitted as" label, so the label set matches `PDF_LOCALES`
- docs: the documents screen page (en and es) now says Persian PDFs are right to left too

## Scope

In this PR (stage 1): core `fa.json`, fa wiring, `RTL_LOCALES`, PDF labels, tests.

Not in this PR:
- Stage 2: module layer translations, the online_booking `SUPPORTED` list, the README language count.
- Stage 3: Persian as a clinic communication language, in the same five places #508 changed for Arabic: the language patterns in `backend/app/core/auth/schemas.py` (clinic signup) and `backend/app/core/auth/router.py` (`/clinic/settings/communications`), `country_presets.py`, the notifications `communicationLanguages` picker and `COMM_LANGUAGES` in `setup.vue`; plus copilot task subjects and recall reason labels. #1329 listed "auth schema locales" under stage 1. They only hold the clinic's patient-facing language, not a user's own UI language (that lives in the `dentalpin_locale` cookie; `User` has no language field), so Persian works for staff without them. Allowing `fa` there before the fa email templates exist would send patients English emails in a right-to-left layout (`EmailService` falls back to `en` while `base.html` takes `dir` from the locale). Arabic did the same: #375 left these lists alone and #508 added `ar` to all five with its templates.
- Known gaps, unchanged: 26 call sites still format with the browser locale (`toLocale*()` with no locale, or `undefined`); list below, for a follow-up PR because changing them changes output for every language; `hi` is missing from `datetimeFormats` on main and is not touched here.

## Checklist

### Always

- [x] PR title follows Conventional Commits
- [x] `ruff check .` and `ruff format --check .` pass
- [x] `npm run lint` passes (0 errors; the same 8 warnings as main)
- [x] Tests added or updated when behaviour changed
- [x] No cross-module imports outside `manifest.depends`

### If a touched module already exists

- [x] Its `CHANGELOG.md` updated under `## Unreleased` (root CHANGELOG too)

## Test plan

Before opening, these ran on top of main at c84c3c08:

- [x] Red/green: `datetimeFormats.test.ts` (fa entry), `publicBooking.test.ts` (fa renders rtl), `test_email_text_direction.py` (fa rtl, Arabic still rtl, others ltr) fail on main and pass here
- [x] Full vitest: 121 files, 624 tests
- [x] `nuxt typecheck` the CI way (`node scripts/modules-json.mjs ./module_layers` first): 0 errors
- [x] `npm run lint`: 0 errors (the same 8 warnings as main); `ruff check` and `ruff format --check`: clean
- [x] Backend tests for every area this touches (PDFs, email, locales, i18n names, documents, consent, billing, budget, prescriptions, purchase orders, leads routing, online booking, agenda): 621 tests in 25 files, all pass (one agenda test errored once in the full run and passed on rerun)
- [x] Catalog checks: `generate_catalogs.py --check` and `check_docs_coverage.py --strict` pass
- [x] Arabic emails, as asked in #1329: every template under `backend/templates/email/{ar,en,es}` plus `base.html` (45 renders) is byte-identical on main and on this branch; all 13 Arabic HTML emails still have `dir="rtl"`
- [x] Persian PDF shaping with `fonts-noto-core` (as in the backend image): the quote and a medical certificate render with joined letters, ZWNJ kept, right to left and Latin digits (pictures below)
- [x] Production build memory (#322 gate, 6,800 MB), same method as the CI e2e job, one run each: main 6,381 MB, this branch 6,469 MB (+88 MB)
- [x] The full CI workflow ran green on the same commit in my fork (all 17 jobs: both backend test shards with the full suite, migrations round trip, east-of-UTC, e2e with the production build and #322 memory budget, typecheck, lint, catalog and docs checks)
- [x] Screenshots in Persian on the production build (below); labels from modules without a fa catalog yet (payments, recalls, clinical notes) still show in English until stage 2

## Screenshots

Production build, Persian locale, 1440 x 900. Every screen is right to left with `lang="fa"`, no Persian or Arabic digits and no horizontal overflow. Payments, recalls and clinical notes labels stay English until their module catalogs come in stage 2; the demo data is English and Spanish.

<details><summary>Dashboard</summary>

<img src="https://github.com/hirad121/dentalpin/raw/08eff47961595d28d20a798744df5cf3d11b843c/01-dashboard.png" alt="Dashboard in Persian" width="900">

</details>

<details><summary>Patients</summary>

<img src="https://github.com/hirad121/dentalpin/raw/08eff47961595d28d20a798744df5cf3d11b843c/02-patients.png" alt="Patients in Persian" width="900">

</details>

<details><summary>Patient record</summary>

<img src="https://github.com/hirad121/dentalpin/raw/08eff47961595d28d20a798744df5cf3d11b843c/03-patient-record.png" alt="Patient record in Persian" width="900">

</details>

<details><summary>Dental chart</summary>

<img src="https://github.com/hirad121/dentalpin/raw/08eff47961595d28d20a798744df5cf3d11b843c/03b-teeth-chart.png" alt="Dental chart in Persian" width="900">

</details>

<details><summary>Appointments</summary>

<img src="https://github.com/hirad121/dentalpin/raw/08eff47961595d28d20a798744df5cf3d11b843c/04-appointments.png" alt="Appointments in Persian" width="900">

</details>

<details><summary>Quote</summary>

<img src="https://github.com/hirad121/dentalpin/raw/08eff47961595d28d20a798744df5cf3d11b843c/05-budget.png" alt="Quote in Persian" width="900">

</details>

<details><summary>Invoices</summary>

<img src="https://github.com/hirad121/dentalpin/raw/08eff47961595d28d20a798744df5cf3d11b843c/06-invoices.png" alt="Invoices in Persian" width="900">

</details>

<details><summary>Language settings</summary>

<img src="https://github.com/hirad121/dentalpin/raw/08eff47961595d28d20a798744df5cf3d11b843c/07-language.png" alt="Language settings in Persian" width="900">

</details>

<details><summary>Sign in</summary>

<img src="https://github.com/hirad121/dentalpin/raw/08eff47961595d28d20a798744df5cf3d11b843c/08-login.png" alt="Sign in in Persian" width="900">

</details>

<details><summary>PDF shaping (Persian next to Arabic)</summary>

| | Persian | Arabic |
|---|---|---|
| Quote | <img src="https://github.com/hirad121/dentalpin/raw/08eff47961595d28d20a798744df5cf3d11b843c/pdf-check/budget_fa-1.png" width="400"> | <img src="https://github.com/hirad121/dentalpin/raw/08eff47961595d28d20a798744df5cf3d11b843c/pdf-check/budget_ar-1.png" width="400"> |
| Medical certificate | <img src="https://github.com/hirad121/dentalpin/raw/08eff47961595d28d20a798744df5cf3d11b843c/pdf-check/cert_fa-1.png" width="400"> | <img src="https://github.com/hirad121/dentalpin/raw/08eff47961595d28d20a798744df5cf3d11b843c/pdf-check/cert_ar-1.png" width="400"> |

The quote's validity box sits over the totals in Arabic too, so that layout is the same on main.

</details>


<details><summary>Browser-locale call sites (26)</summary>

```
backend/app/modules/telephony/frontend/pages/calls/index.vue:155:              {{ new Date(c.started_at || c.created_at).toLocaleString() }}
backend/app/modules/sdi_it/frontend/composables/useSdiIt.ts:63:  return iso ? new Date(iso).toLocaleString() : ''
backend/app/modules/razorpay/frontend/pages/settings/razorpay/index.vue:40:  return new Date(s).toLocaleString()
backend/app/modules/media/frontend/components/media/DocumentCard.vue:55:  return date.toLocaleDateString()
backend/app/modules/media/frontend/components/media/PhotoLightbox.vue:122:  return ts ? new Date(ts).toLocaleString() : ''
backend/app/modules/media/frontend/components/media/PhotoCard.vue:44:  return ts ? new Date(ts).toLocaleDateString() : ''
backend/app/modules/notifications/frontend/components/ConversationThread.vue:96:              · {{ new Date(m.created_at).toLocaleString() }}
backend/app/modules/staff_attendance/frontend/pages/attendance/index.vue:62:    return new Date(iso).toLocaleTimeString()
backend/app/modules/notifications/frontend/pages/settings/notifications.vue:703:              {{ new Date(smtpSettings.last_verified_at).toLocaleDateString() }}
backend/app/modules/inventory/frontend/pages/inventory/index.vue:38:  return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
backend/app/modules/inventory/frontend/pages/inventory/index.vue:667:              <span class="text-subtle tnum text-xs">{{ new Date(m.created_at).toLocaleStri
backend/app/modules/treatment_plan/frontend/components/treatment-plans/PlanItemSessionRow.vue:69:      {{ new Date(session.completed_at).toLocaleDateString() }}
backend/app/modules/sistema_ts/frontend/composables/useSistemaTs.ts:72:  return iso ? new Date(iso).toLocaleString() : ''
backend/app/modules/sistema_ts/frontend/composables/useSistemaTs.ts:77:  return iso ? new Date(`${iso}T00:00:00`).toLocaleDateString() : ''
backend/app/modules/odontogram/frontend/components/clinical/HistoryMode.vue:53:  return parseDateOnly(viewingDate.value).toLocaleDateString()
backend/app/modules/odontogram/frontend/components/odontogram/ToothTooltip.vue:71:  return parseDateOnly(dateString).toLocaleDateString()
backend/app/modules/odontogram/frontend/components/odontogram/TreatmentPanel.vue:57:  return parseDateOnly(dateString).toLocaleDateString()
backend/app/modules/treasury/frontend/pages/treasury/index.vue:81:    return new Date(iso).toLocaleString()
backend/app/modules/verifactu/frontend/components/verifactu/InvoiceVerifactuPanel.vue:57:        <span class="ms-2">{{ new Date(data.submitted_at).toLocaleStrin
backend/app/modules/verifactu/frontend/pages/settings/verifactu/certificate.vue:184:              <dd>{{ active.valid_from ? new Date(active.valid_from).toLocal
backend/app/modules/verifactu/frontend/pages/settings/verifactu/certificate.vue:190:              <dd>{{ active.valid_until ? new Date(active.valid_until).toLoc
backend/app/modules/verifactu/frontend/pages/settings/verifactu/certificate.vue:419:            {{ t('verifactu.certificate.validUntil') }}: {{ new Date(c.valid
backend/app/modules/verifactu/frontend/pages/settings/verifactu/records.vue:128:              {{ new Date(r.created_at).toLocaleString() }}
backend/app/modules/activity_journal/frontend/pages/journal/index.vue:100:  return new Date(iso).toLocaleString(undefined, {
backend/app/modules/verifactu/frontend/pages/settings/verifactu/index.vue:174:  return v ? new Date(v).toLocaleDateString() : null
backend/app/modules/documents/frontend/pages/documents/index.vue:237:  return parseDateOnly(date).toLocaleDateString()
```
</details>

---

@martinezsalmeron this is PR 1 from #1329. The locale helper you asked to see first is #1357, merged on Dec 2 after @ZoliQua's review.
