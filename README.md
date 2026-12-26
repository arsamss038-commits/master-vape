# MASTER VAPE — Industrial Production, Waste & Warehouse System

**MASTER VAPE** is an Arabic (**RTL**) manufacturing operations platform for daily liquid production tracking, waste variance analysis, warehouse-to-shift material transfers, and executive PDF reporting — backed bi-directionally by **Google Sheets** via **Google Apps Script**.

The entire frontend lives in a single self-contained file (`index.html`) using Tailwind CSS CDN, Chart.js, and Google Fonts (`Cairo`, `Inter`, and `IBM Plex Mono`). It runs identically when opened locally, served via Vite, or embedded inside **Google Sites** — with **zero** OAuth 2.0, **zero** Firebase, and **zero** external backend servers.

---

## How to Run — طريقة التشغيل

You can run **MASTER VAPE** in three ways — choose the option that fits your setup:

### Option 1: Direct in Browser (Recommended for quick local use)
No Node.js or installation is required because `index.html` is fully self-contained (internet access is only needed for CDN fonts, Tailwind CSS, Chart.js, and Google Sheets sync).
1. Double-click `index.html` (or open it in Chrome / Edge / Firefox).
2. On the login gate, sign in using an active account from your Google Sheet `USERS` tab — or use **Local Emergency Mode** (`وضع الطوارئ المحلي`) if the sheet is not connected yet (`admin`, `GDS`, or `shiftleader`; default PINs are configured in `Code.gs` and `index.html`).
3. On a fresh browser with no prior saved data, the application starts with the standard configuration and an empty operational archive unless data is restored or synchronized from Google Sheets.

### Option 2: Local Development Server (Node.js / Vite)
Requires **Node.js** installed locally.
```bash
npm install     # Install project tooling (first time only)
npm run dev     # Start local server on http://localhost:3000
```
Additional commands:
```bash
npm run build   # Create production build in dist/
npm run preview # Preview the production build locally
npm run lint    # Run TypeScript type check (tsc --noEmit)
```

### Option 3: Google Sites Embed
Embed the standalone `index.html` inside your Google Sites page (reference embed URL: `https://sites.google.com/view/master-vape/full-page-embed?authuser=0`), then configure the backend URL inside **الربط** (Connection Settings).

### Connect to Google Sheets (First Run)
1. Deploy `Code.gs` as a Google Apps Script **Web app** (see [Setup & Deployment](#setup--deployment) below) and copy the `/exec` URL.
2. Open **الربط** in the top navigation bar, paste the `/exec` URL, enter your `Sync Token` (default configured in `Code.gs`, or leave blank if disabled in Script Properties), and save.
3. Click sync to pull existing records — or use **رفع المحلي إلى الشيت** in **السجل اليومي** (Archive) to push local records (including the Thursday report) to Google Sheets.

### طريقة التشغيل السريعة (ملخص بالعربية)
1. **تشغيل مباشر بدون تثبيت:** افتح الملف `index.html` مباشرة في المتصفح (Chrome أو Edge أو Firefox).
2. **تشغيل محلي عبر خادم تطوير (اختياري):** نفّذ `npm install` ثم `npm run dev` وافتح الرابط `http://localhost:3000`.
3. **تسجيل الدخول:** أدخل اسم المستخدم (`admin` أو `GDS` أو `shiftleader`) والرقم السري من ورقة `USERS` (أو استخدم وضع الطوارئ المحلي قبل ربط الشيت؛ الأرقام الافتراضية موجودة في `Code.gs` و`index.html`).
4. **الربط مع Google Sheets:** افتح نافذة **الربط** من الشريط العلوي، أضف رابط نشر Apps Script المنتهي بـ `/exec` ورمز الحماية `Sync Token`، ثم استخدم زر **رفع المحلي إلى الشيت** لنقل البيانات المحلية عند الحاجة.
5. **ملاحظة:** لطباعة التقرير التحليلي (`محرك التقارير` — تبويب `7`) بنفس الألوان والخلفيات، فعّل خيار **Background graphics** في نافذة الطباعة.

---

## Highlights & Interface Architecture

- **Modern Animated Dark/Light UI**: Deep obsidian dark mode (`#0a0b0f` / `#121319`) and crisp light mode with cobalt-indigo-cyan-violet accents, glowing active sidebar rail, subtle entrance transitions, animated count-up KPIs, and full `prefers-reduced-motion` support.
- **Role-Based Access Gate**: Authenticates against the `USERS` sheet in Google Apps Script (with a clear local emergency fallback if the sheet is not initialized yet), persists sessions in `localStorage`, and supports show/hide PIN and logout.
- **Command Header & Control-Room Tools**: Breadcrumb header, live clock, sync indicator, queued-writes badge, connection settings modal, fullscreen toggle, theme switch, and quick **PDF Report** button.

---

## Application Modules (Tabs)

| Shortcut | Tab | Description |
| :---: | :--- | :--- |
| `1` | **لوحة المؤشرات** (Dashboard) | Animated 4-card KPI row (emerald/cyan/coral equalizer bars + circular gradient ring), telemetry sub-strip, glowing **semi-circular production integrity arc gauge**, interactive **6-material orbital pulse network** (filterable by status & low stock, click any node for a live drill-down modal), **6-level severity deviations panel**, 4-stage operational flow schematic, Chart.js visualizations (3-mode production trend, status donut, SPC waste control chart with mean & USL lines, 6-materials benchmark, confirmed warehouse flow, operator output), inventory coverage matrix, and a searchable/sortable batch register. |
| `2` | **التقرير اليومي** (Daily Report) | Production date, batch number, good cases, operator, and the 6-material waste table with live summary strip, duplicate date+batch detection (update or save as new), one-click autofill from confirmed warehouse transfers, and print-only 3-column signature block. |
| `3` | **المخزن والتسليم** (Warehouse & Transfers) | 4-KPI strip, `ISSUE` / `RETURN` transfer creation with dynamic unit hints, `PENDING` → `CONFIRMED` receipt tracking with receiver name, CSV export, opening/minimum stock editing, coverage gauge, and automatic low-stock alerts. |
| `4` | **السجل اليومي** (Archive) | KPI summary strip, search and status filtering, reopen/preview/delete reports, UTF-8 BOM CSV export, JSON backup export/restore, and one-click push of local records to Google Sheets. |
| `5` | **المعايير** (Standards) | Configures `liquidTargetG`, per-case quantities, and maximum allowed waste percentages (editable by `admin`, read-only for other roles), plus a live **batch scaling calculator** (`10 / 50 / 100 / 500` cases). |
| `6` | **سجل النشاط** (Audit Log — `admin` only) | KPI strip, action/user filtering, CSV export, and remote refresh from `AUDIT_LOG` in Google Sheets. |
| `7` | **محرك التقارير** (Executive Report Engine) | Live **2-page A4 Portrait** analytical PDF generator (see details below). |

### Keyboard Shortcuts
- **`1`–`7`**: Switch directly between modules (note: `6` is restricted to `admin`).
- **`/`**: Focus the active search input on Dashboard, Warehouse, Archive, or Audit Log.
- **`Escape`**: Close any open modal dialog.

---

## Executive Analytical Report Engine (`محرك التقارير`)

Generate publication-ready, **2-page A4 Portrait** analytical PDF reports directly from live records:

1. **Header & Metadata**: Editable report title, coordinator name/title, coverage period (auto-derived Arabic weekdays + date range or custom override), source label, and running footers (`Page 1 of 2` / `Page 2 of 2`).
2. **Page 1 — Summary, Comparison & Diagnostics**:
   - **Executive Summary (`1. الملخص التنفيذي`)**: Auto-generated narrative summarizing total cases/bottles, how many materials exceeded waste limits, and unexplained ground-waste status.
   - **Root-Cause Callout (`تنبيه جوهري — السبب الجذري الرئيسي`)**: Auto-diagnosed highlight (overridable by the coordinator).
   - **10-Column Variance Table (`2. جدول مقارنة الأداء والانحرافات عن المعيار`)**: Compares standard needed, issued, returned, consumed, actual waste, waste %, allowed limit, and excess over limit per material.
   - **Technical Root-Cause Analysis (`3. التحليل الفني والأسباب الجذرية للهدر`)**: Calculates liquid grams per bottle vs target, equivalent lost bottles, high-return ratio risk alerts (`>= 25%`), cap/sticker-to-bottle waste ratios, and missing-field documentation gaps.
3. **Page 2 — CAPA Plan (`4. خطة العمل التصحيحية والوقائية`)**:
   - Dynamic 3-column table (`المحور` / `الإجراء التصحيحي المطلوب` / `مؤشر التحقق والنتيجة`) with inline editing, add/delete rows, one-click reset to auto-generated actions, and a 3-column signature block.
4. **Export Options**: Direct **A4 Portrait PDF print** (`window.print()` with automatic portrait override and print-safe exact colors), standalone **HTML download**, or **plain-text summary copy**.

---

## Materials & Standard Formulas

| Code | Key | Name (Arabic) | Unit | Default Qty / Case | Default Max Waste % | Default Min Stock |
| :---: | :--- | :--- | :---: | ---: | ---: | ---: |
| `LIQ` | `liquid` | السائل | `kg` | `(10 × 1112.5) / 1000` = `11.125` | `2.0%` | `50` |
| `BTL` | `bottle` | العبوة | `pcs` | `10` | `1.5%` | `500` |
| `CAP` | `cap` | الغطاء | `pcs` | `10` | `1.5%` | `500` |
| `STK` | `sticker` | الملصق | `pcs` | `10` | `2.0%` | `500` |
| `DRP` | `dropper` | القطارة | `pcs` | `10` | `1.5%` | `500` |
| `CTN` | `carton` | كرتون رئيسي | `pcs` | `1` | `1.0%` | `50` |

**Core Formulas:**
- `NEEDED = goodCases × qtyPerCase`
- `CONSUMED = issued - returned`
- `WASTE = consumed - needed`
- `Waste % = (waste / needed) × 100`
- `Unexplained = waste - ground`
- `Status`: `OK`, `OVER LIMIT`, or `CHECK DATA`
- `currentStock = openingStock - totalIssued + totalReturned` *(calculated from `CONFIRMED` transfers only)*

---

## User Roles

Default accounts are automatically ensured in the `USERS` sheet by `ensureDefaultUsers_()` without overwriting existing rows or customized PINs. The `admin` account is intentionally excluded from the sheet and is available only through local emergency mode:

| Username | Role | Landing Tab | Access Summary |
| :--- | :--- | :--- | :--- |
| `admin` | `admin` (المدير) | Dashboard | Emergency/local full access only; PIN `2202`; no USERS-sheet record |
| `GDS` | `warehouse` (أمين المخزن) | Warehouse | Warehouse transfers, receipt confirmations, and stock balances |
| `shiftleader` | `shift_leader` (الشفت ليدر) | Daily Report | Daily production reports and shift-side workflows |
| `Planing` | `planning` (المخطط ومسؤول المخازن) | Warehouse | Material planning, warehouse transfers, confirmations, and stock balances |

Each signed-in account can change only its own PIN from the user footer. Default PIN values are `admin: 2202`, `GDS: 1101`, `shiftleader: 3303`, and `Planing: 4404`.

---

## Project Structure

```text
.
├── index.html       # Standalone Arabic RTL app (HTML + Tailwind CDN + Chart.js + JS + PDF Engine)
├── Code.gs          # Google Apps Script backend (JSONP doGet + LockService doPost)
├── metadata.json    # App name and description metadata
├── package.json     # Vite dev/build/lint tooling configuration
├── src/             # Template entry files (index.html is the standalone application)
└── vite.config.ts   # Vite build configuration
```

---

## Google Sheets Backend Schema

`Code.gs` connects to Google Sheet ID `1o4nMhpo6pgntmGttoz9Tvrn_8oU3vQFSLS_z6LiBaJc` and automatically creates/manages six sheets:

1. **`ARCHIVE`**: Daily production reports (`id`, `json`, `updatedAt`).
2. **`STANDARDS`**: JSON standards object stored in cell `A1`.
3. **`TRANSFERS`**: Warehouse `ISSUE` / `RETURN` movements (14 columns, `PENDING` or `CONFIRMED`).
4. **`INVENTORY`**: Auto-recalculated stock balances and minimum thresholds per material (9 columns).
5. **`USERS`**: Accounts, PINs, roles, and active status (`username`, `pin`, `role`, `active`, `updatedAt`).
6. **`AUDIT_LOG`**: Activity log (returns latest 500 entries on read: `id`, `timestamp`, `actor`, `action`, `targetId`, `details`).

---

## Setup & Deployment

### 1. Deploy Backend (`Code.gs`)
1. Open the Apps Script project (`1tA_zpPneWPWpSTkUOJq1d3flRMze3pI4uOCfJ5-uuRbk1WwOpD8UZP4q`) bound to the spreadsheet.
2. Paste `Code.gs` into the editor and save.
3. Run `testSetup()` once manually to authorize permissions, initialize all six sheets, ensure default users, and recalculate inventory.
4. *(Optional)* Set `SYNC_TOKEN` under **Project Settings → Script Properties**. Leave unset to use the default token configured in `Code.gs`, or set to an empty string to disable token checks.
5. Click **Deploy → Manage deployments → Edit deployment**. Set **Execute as** to **Me** and **Who has access** to **Anyone**, then create a new version and deploy. Copy the final `/exec` URL.
6. Verify the URL without opening an account page: it should return `testcb({...})` or JSON containing `"ok":true`, not a Google sign-in HTML page.

### 2. Connect Frontend (`index.html`)
- Open `index.html` directly, run it via `npm run dev` (`http://localhost:3000`), or embed it in Google Sites (reference URL: `https://sites.google.com/view/master-vape/full-page-embed?authuser=0`).
- Open **الربط** (Connection Settings) in the top bar, enter the `/exec` Web App URL and `Sync Token`, and save.
- See [How to Run — طريقة التشغيل](#how-to-run--طريقة-التشغيل) above for all local run and build commands.

---

## Sync, Reliability & Troubleshooting

- **Read Channel (`doGet`)**: Uses JSONP with sanitized callbacks and timeout protection for `action=all|reports|transfers|inventory|audit`.
- **Write Channel (`doPost`)**: Serialized via `LockService` and logged to `AUDIT_LOG`. Supported actions: `login`, `saveReport`, `deleteReport`, `saveStandards`, `addTransfer`, `confirmTransfer`, `deleteTransfer`, `updateOpeningStock`.
- **Offline Queue**: Failed writes are stored locally in `pending_sync_queue` and can be retried or cleared from Connection Settings. Merging from Google Sheets is non-destructive so local records remain intact if the sheet is empty.
- **Quick Troubleshooting**:
  - *Connection / JSONP timeout*: Verify the URL ends with `/exec` (not `/dev`), Web App access is set to **Anyone**, and `testSetup()` ran successfully.
  - *Token mismatch*: Ensure the `Sync Token` entered in **الربط** matches `SYNC_TOKEN` in Apps Script Properties (or the default in `Code.gs`).
  - *Colors missing in PDF*: Enable **Background graphics** in the browser print dialog when exporting the 2-page A4 Executive Report.
