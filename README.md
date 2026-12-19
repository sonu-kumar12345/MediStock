# MediStock — Medicine Expiry & Stock Monitoring System

A full-stack pharmacy inventory & expiry monitoring application built with a **Liquid Glass Floating Bento UI (Emerald & Aqua, Light / Dark / System mode)**, **FastAPI (Python)** backend, and **Supabase (PostgreSQL + Auth + RLS)**.

## Highlights
- **Liquid Glass Floating Bento UI:** Ambient refractive emerald/aqua light orbs, multi-layer optical glass cards with specular bevel highlights & pointer-tracking sheen, floating spring-animated top pill navigation, `⌘K` / `Ctrl+K` command palette, and zero-flash Light / Dark / System mode.
- **Role-Based Access Control (RBAC):** `Admin` & `Pharmacy Staff` roles enforced in both Supabase RLS and FastAPI (`profiles.role` — never `user_metadata`).
- **Complete Modules (M1–M9):**
  - **M1:** Medicines catalog (CRUD, search, category pills, stock filters, FEFO batch drawer)
  - **M2:** Batch management & intake validation (Activity Diagram 3.5 — flags already-expired intake batches for Quarantine or Reject)
  - **M3:** Dynamic expiry monitoring (configurable `near_expiry_days`, default 90d, & `critical_expiry_days`, default 30d)
  - **M4:** Low-stock monitoring & automated simulated Email/SMS notification log
  - **M5:** FEFO (First Expiry, First Out) engine with live multi-batch split preview & expired/quarantined exclusion
  - **M6:** Stock-In / Stock-Out / Quarantine / Disposal ledger
  - **M7:** Interactive dashboard (Recharts gradient bar chart + expiry donut with center readout) & **PDF (ReportLab) / CSV** exports
  - **M8:** Supabase Auth (Email/Password, Google OAuth, Forgot Password)
  - **M9:** Automated `pytest` suite covering expiry math, FEFO allocation, intake validation, alerts, reports & RBAC
- **Barcode & QR Tools:** Live browser camera scanning (`html5-qrcode`), manual lookup, and printable QR labels (`qrcode.react`).
- **Relative-Date Demo Seed:** 61 medicines across 7 categories, 92 batches (64 Safe, 17 Near Expiry, 11 Expired), 4 Low-Stock medicines, 6 suppliers, and simulated alert logs.

## Project Structure

```text
MediStock/
├── frontend/          # React 19 + Vite + TypeScript + Tailwind + Recharts
├── backend/           # FastAPI + Pydantic v2 + ReportLab + pytest (M9)
└── supabase/
    ├── schema.sql     # Tables, indexes, RLS policies, triggers & dispense_fefo RPC
    └── seed.sql       # Relative-date demo dataset (61 meds / 92 batches)
```

## Quick Start (Frontend Preview Mode — Zero Setup)

When `frontend/.env` does not contain Supabase keys yet, MediStock offers an explicit **Preview Mode** button on the login page using the exact 61-medicine / 92-batch relative-date dataset:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` and click **Preview as Admin** (or **Preview as Staff**).

## Connecting Live Supabase + FastAPI

1. Run [supabase/schema.sql](supabase/schema.sql) in the Supabase SQL Editor.
2. Run [supabase/seed.sql](supabase/seed.sql) in the Supabase SQL Editor to preload demo data.
3. Sign up once in the app (all new users start as `staff`), then promote your account to `admin`:
   ```sql
   UPDATE public.profiles SET role = 'admin' WHERE email = 'your-email@example.com';
   ```
4. Copy `.env.example` to `.env` in both `backend/` and `frontend/` and fill in your Supabase keys. *(Never expose `SUPABASE_SERVICE_ROLE_KEY` in `frontend/.env`.)*
5. *(Optional)* Enable the **Google** provider under **Supabase Dashboard → Authentication → Providers** for *"Continue with Google"*.

## Running Backend & Automated Tests (Module M9)

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
pytest -v
uvicorn app.main:app --reload --port 8000
```

Interactive OpenAPI documentation is available at `http://127.0.0.1:8000/docs`.
