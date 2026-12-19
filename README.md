<div align="center">

# MediStock

### Medicine Expiry & Stock Monitoring System

A modern, full-stack pharmacy inventory platform featuring a **Liquid Glass Floating Bento UI**, automated **FEFO (First Expiry, First Out)** batch dispensing, real-time expiry monitoring, QR/barcode intake validation, and **Supabase PostgreSQL + Auth + Row Level Security**.

[![Live Demo](https://img.shields.io/badge/Live_Demo-medistock--two--lake.vercel.app-059669?style=for-the-badge&logo=vercel&logoColor=white)](https://medistock-two-lake.vercel.app)
[![GitHub Repo](https://img.shields.io/badge/GitHub-MediStock-064E3B?style=for-the-badge&logo=github&logoColor=white)](https://github.com/sonu-kumar12345/MediStock)
[![Tests](https://img.shields.io/badge/pytest-18%20passed-10B981?style=for-the-badge&logo=pytest&logoColor=white)](#testing--validation-module-m9)

![React](https://img.shields.io/badge/React-19-0D9488?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-059669?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-0D9488?style=flat-square&logo=tailwindcss&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-Python_3.14-059669?style=flat-square&logo=fastapi&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL_%2B_RLS-064E3B?style=flat-square&logo=supabase&logoColor=white)
![Vercel](https://img.shields.io/badge/Deployed_on-Vercel-0F172A?style=flat-square&logo=vercel&logoColor=white)

</div>

---

## Overview

**MediStock** helps pharmacies, clinics, and medical stores eliminate expired medicine losses and stockouts. Instead of spreadsheets or manual shelf audits, MediStock tracks every medicine down to the batch level, continuously evaluates remaining shelf life against configurable thresholds, automatically excludes expired or quarantined stock during dispensing, and surfaces actionable alerts inside a fluid, responsive web workspace.

- **Live Production App:** [https://medistock-two-lake.vercel.app](https://medistock-two-lake.vercel.app)
- **Interactive Landing Page:** Included at `/` for signed-out visitors (and `/landing` anytime)
- **Security Posture:** Strict PostgreSQL Row Level Security (RLS), role-escalation protection trigger, `SECURITY INVOKER` atomic FEFO RPC, and **0 Supabase Security Advisor issues**

---

## Key Features

- **Liquid Glass Floating Bento UI (Emerald & Aqua)**
  - Layered optical glass cards (`backdrop-filter` blur, specular bevels, pointer-tracking sheen) over ambient refractive emerald & aqua orbs
  - Unified floating **Liquid Glass** top pill navigation bar with spring-animated active pill
  - Zero-flash **Light / Dark / System** mode toggle synced cleanly across views
  - **`⌘K` / `Ctrl+K` Command Palette** to jump to any page, medicine, barcode, or appearance action instantly
- **Automated FEFO Dispensing Engine**
  - Live **multi-batch split preview** before confirming stock-out
  - Automatically prioritizes earliest-expiring active batches and skips expired or quarantined stock
  - Atomic database execution via Supabase RPC `public.dispense_fefo` with row-level `FOR UPDATE` locking
- **Dynamic Expiry & Low-Stock Radar**
  - Remaining days and status (`Safe`, `Near Expiry`, `Expired`) calculated live against admin-configurable thresholds (default `90d` near expiry / `30d` critical)
  - Active Alerts center with one-click resolution and **Simulated Email / SMS Dispatch Log**
- **Barcode & QR Code Workflows**
  - Live browser camera scanning (`html5-qrcode`) plus manual batch/barcode lookup
  - Printable **QR batch label stickers** (`qrcode.react`)
  - Intake validation (per project Activity Diagram 3.5): rejects invalid dates/quantities and flags already-expired arrivals for **Quarantine** or **Rejection**
- **Interactive Analytics & Branded Exports**
  - Clickable **Stock by Category** gradient bar chart (click any bar to drill into filtered Medicines)
  - **Expiry Status** donut chart with live batch count center readout and segmented **Inventory Health** bar
  - One-click **PDF** (ReportLab on FastAPI / print layout on web) and **CSV** exports with report audit history
- **Role-Based Access Control (RBAC)**
  - **Pharmacy Staff:** Dashboard, medicines add/edit, batch intake/scan, FEFO stock-out, alerts, reports, supplier viewing
  - **Administrator:** Everything above plus permanent medicine/batch deletion, full Supplier CRUD, configurable expiry thresholds, and user role management
  - New signups always default to `staff` — authorization reads exclusively from `public.profiles.role` (never `user_metadata`)

---

## System Architecture

```mermaid
flowchart LR
    U["Pharmacy Staff / Admin\n(React 19 + Vite + TS)"] -->|Auth: Email / Google / Reset| AUTH["Supabase Auth"]
    U -->|RLS + RPC queries| SB["Supabase PostgreSQL\n(Tables, Indexes, dispense_fefo)"]
    U -.->|Optional Local API Mode| API["FastAPI Backend\n(Swagger /docs + ReportLab PDF)"]
    API -->|JWT Verified Queries| SB
    U -->|Camera / Manual Scan| SCAN["Barcode & QR Scanner"]
    SB --> AL["Alerts & Simulated\nEmail / SMS Log"]
```

MediStock supports **three clean runtime modes** out of the box:
1. **Direct Supabase Mode (Production on Vercel):** Zero CORS, zero cold starts, uses only the public publishable key with PostgreSQL RLS + atomic `dispense_fefo` RPC.
2. **FastAPI Backend Mode (Optional Local/API):** Set `VITE_API_BASE_URL=http://127.0.0.1:8000/api` to route requests through Python FastAPI with OpenAPI `/docs` and server-side ReportLab PDF generation.
3. **Interactive Preview Mode (Zero Setup):** Automatically enabled when Supabase env vars are absent, letting anyone explore all 61 medicines & 92 batches locally.

---

## Modules Mapping (M1–M9)

| Module | Name | Implementation |
| :---: | :--- | :--- |
| **M1** | Medicine Management | CRUD catalog, search, category pills, low-stock/expiry filters, FEFO batch drawer |
| **M2** | Batch Management | Batch numbers, suppliers, mfg/expiry dates, QR labels, quarantine & disposal |
| **M3** | Expiry Monitoring | Live day-remaining calculations, configurable `near_expiry_days` / `critical_expiry_days` |
| **M4** | Stock Monitoring | Valid vs. total stock tracking, low-stock threshold alerts, simulated Email/SMS log |
| **M5** | FEFO Management | Earliest-expiry-first sorting, split allocation preview, atomic `dispense_fefo` RPC |
| **M6** | Stock Transactions | Immutable audit ledger (`stock_in`, `stock_out`, `quarantine`, `disposal`, `adjustment`) |
| **M7** | Dashboard & Reports | Interactive Recharts visuals, FEFO watchlist, PDF & CSV exports with history log |
| **M8** | Authentication & RBAC | Supabase Auth (Email, Google OAuth, Password Reset) + Admin/Staff RLS policies |
| **M9** | Testing & Validation | Automated `pytest` suite (`18 passed`) + strict TypeScript & Vite production build |

---

## Preloaded Demo Dataset

All dates in [`supabase/seed.sql`](supabase/seed.sql) are generated **relative to `CURRENT_DATE`**, so dashboard metrics remain accurate whenever you launch the app:

| Metric | Count | Details |
| :--- | :---: | :--- |
| **Medicines** | `61` | Across `Cardiovascular`, `Antibiotic`, `Analgesic`, `Respiratory`, `Vitamin`, `Antidiabetic`, `Gastro` |
| **Tracked Batches** | `92` | `64` Safe · `17` Near Expiry (≤ 90 days) · `11` Expired |
| **Low-Stock Items** | `4` | At or below minimum stock threshold |
| **Suppliers** | `6` | Regional pharmaceutical distributors linked to batches |
| **Sample Alerts** | `22` | Expired, near-expiry, and low-stock notifications (Email/SMS simulated) |

---

## Project Structure

```text
MediStock/
├── frontend/                  # React 19 + Vite + TypeScript + Tailwind + Recharts
│   ├── src/
│   │   ├── components/        # AppShell, LiquidCard, CommandPalette, ModeToggle,
│   │   │                      # BarcodeScannerModal, QrLabelModal, Modal, StatusBadge
│   │   ├── contexts/          # AuthContext (Supabase Auth), ThemeContext (Light/Dark/System)
│   │   ├── lib/               # supabase.ts, supabaseApi.ts, api.ts, demoData.ts
│   │   ├── pages/             # Landing, Auth, Dashboard, Medicines, Batches,
│   │   │                      # Transactions, Alerts, Reports, Suppliers, Settings
│   │   └── types/             # Shared TypeScript interfaces
│   ├── vercel.json            # SPA rewrite rules for Vercel
│   └── .env.example
├── backend/                   # FastAPI (Python 3.14) + ReportLab PDF + pytest (M9)
│   ├── app/
│   │   ├── core/              # config.py, auth.py (JWT + RBAC), database.py
│   │   ├── routers/           # dashboard, medicines, batches, transactions, alerts,
│   │   │                      # suppliers, reports, admin, scanner
│   │   ├── schemas/           # Pydantic v2 models
│   │   └── services/          # expiry.py, fefo.py, alerts.py, reports.py
│   ├── tests/                 # Automated unit & RBAC tests
│   └── .env.example
└── supabase/
    ├── schema.sql             # Tables, indexes, triggers, RLS policies & dispense_fefo RPC
    └── seed.sql               # Relative-date demo seed dataset
```

---

## Quick Start

### 1. Clone & Run Frontend

```bash
git clone https://github.com/sonu-kumar12345/MediStock.git
cd MediStock/frontend
npm install
cp .env.example .env    # Add your Supabase URL & publishable key (or leave blank for Preview Mode)
npm run dev
```

Open `http://localhost:5173`.

> **Tip:** To use **Direct Supabase Mode** (recommended, same as production), set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `frontend/.env` and leave `VITE_API_BASE_URL` blank. Never put `SUPABASE_SERVICE_ROLE_KEY` in `frontend/.env`.

### 2. Optional: Run FastAPI Backend (Swagger `/docs` & ReportLab PDFs)

```bash
cd MediStock/backend
python -m venv .venv
.venv\Scripts\activate    # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

Interactive OpenAPI documentation is available at `http://127.0.0.1:8000/docs`.

---

## Testing & Validation (Module M9)

```bash
# Backend unit, domain & RBAC tests
cd backend
.venv\Scripts\python.exe -m pytest -v

# Frontend strict TypeScript & production bundle check
cd frontend
npm run build
```

Verified results:
- **`pytest -v`:** `18 passed, 0 failed` — expiry boundaries, batch intake quarantine/reject validation, FEFO multi-batch allocation & insufficient-stock rejection, simulated Email/SMS alert generation, PDF (`%PDF`) & CSV byte validation, `/health`, `401` unauthorized, and `403` staff RBAC enforcement.
- **`tsc --noEmit && vite build`:** Passed with `0` errors.

---

## Deployment & Supabase Post-Setup

1. **Database:** Run [`supabase/schema.sql`](supabase/schema.sql) and [`supabase/seed.sql`](supabase/seed.sql) in your Supabase SQL Editor.
2. **Promote Admin Account:** New signups default to `staff`. Promote your primary account in SQL Editor:
   ```sql
   UPDATE public.profiles SET role = 'admin' WHERE email = 'your-email@example.com';
   ```
3. **Auth Redirect URLs:** In **Supabase Dashboard → Authentication → URL Configuration**, set **Site URL** to your production domain (`https://medistock-two-lake.vercel.app`) and add `https://medistock-two-lake.vercel.app/**` to **Redirect URLs**.
4. **Google OAuth *(optional)*:** Enable Google under **Authentication → Providers** using your Google Cloud OAuth 2.0 credentials with callback URI `https://<project-ref>.supabase.co/auth/v1/callback`.
5. **Vercel Hosting:** Set **Root Directory** to `frontend`, framework to `Vite`, and configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

---

## Academic Project Info

**Institution:** Chaitanya Deemed to be University, Hyderabad — Department of Computer Science and Engineering  
**Program:** VI Semester (2026–2027)  
**Faculty Guide:** Taskeen Nasim

| Team Member | Roll Number |
| :--- | :--- |
| Allenki Hasini | `24CSE2012` |
| Katamoni Nandhu Kumar Goud | `24CSE2032` |
| Seervi Bhavana | `24CSE2043` |
| Sonu Kumar Yadav | `24CSE2053` |
| Posham Sathish | `24CSE2070` |
| Rapani Karthik | `24CSE2086` |
