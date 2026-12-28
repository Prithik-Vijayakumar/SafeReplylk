# SafeReply LK

A Sri Lankan-focused scam message, URL, and APK permission analyzer built with FastAPI, PostgreSQL 17, React (TypeScript + Tailwind CSS), and Docker Compose.

## Features (v0.2.0)
- **Authentication, Consent & RBAC:** Email/password registration and login using Argon2id hashing and HS256 JWT tokens (`POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me`). Registration enforces explicit privacy notice consent (`privacy_notice_accepted`) and records `privacy_notice_accepted_at`, with admin-only moderation endpoints.
- **Versioned API & Rate Limiting:** All application endpoints are served under `/api/v1/*` (keeping `/health` at root), unknown `/api/*` paths return JSON `404`, and `slowapi` enforces rate limits with clear `429` handling.
- **Scam Risk Engine & Guest Mode:** Rule-based scoring (`backend/app/rules/scam_rules.json`) covering Sri Lankan bank spoofing, OTP requests, urgency phrases, suspicious URL TLDs/shorteners, and sensitive Android APK permissions (`POST /api/v1/analyze`, up to 4,000 characters). Guests can run scans without signing in (`scan_id: null`, not saved to history).
- **Privacy by Design & PII Masking:** Stores a peppered SHA-256 content hash and a PII-masked preview (`sanitized_preview`) rather than raw user message bodies.
- **Personal Scan History:** Authenticated users can list, inspect, and delete their own past scan results newest-first (`GET /api/v1/history`, `DELETE /api/v1/history/{scan_id}`) with pagination (`items`, `total`, `limit`, `offset`) and strict per-user isolation.
- **Community Flagging:** Authenticated users can flag saved scan results (`POST /api/v1/flags` using `scan_id`), and admins can review, verify, or dismiss them (`GET /api/v1/flags`, `PATCH /api/v1/flags/{flag_id}`).
- **Workspace UI & URL Routing:** Light security-trust React interface using React Router (`/analyze`, `/history`, `/moderation`, `/auth`) with a sidebar workspace, two-column analyzer, segmented input selectors (`Message`, `Link`, `Permissions`, `Screenshot text`), live API status indicator, quick-try sample checks, paginated scan history with delete, and an admin-only moderation queue.
- **Alembic Migrations, Hardening & CI:** Schema managed via Alembic (`b32b17540f03`), HTTP security headers middleware, GitHub Actions CI running Ruff lint, Pytest unit + API integration tests, and Vite production builds.

## Tech Stack
- **Backend:** Python 3.13, FastAPI, SQLModel, Alembic, PostgreSQL 17, Argon2 (`argon2-cffi`), PyJWT, `slowapi`
- **Frontend:** React, TypeScript, React Router, Vite, Tailwind CSS
- **Infrastructure:** Docker Compose (multi-stage build serving the compiled SPA from FastAPI), GitHub Actions

## Local Setup (Docker)
1. Copy your environment template to `.env` and set strong local values for your database credentials, `JWT_SECRET`, and `HASH_PEPPER` (at least 32 characters, no placeholders).
2. Build and start the stack:
   ```bat
   docker compose up --build -d
   docker compose ps