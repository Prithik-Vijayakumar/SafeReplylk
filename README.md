# SafeReply LK

A Sri Lankan-focused scam message, URL, and APK permission analyzer built with FastAPI, PostgreSQL 17, React (TypeScript + Tailwind CSS), and Docker Compose.

## Features (v0.1.0 MVP)
- **Authentication & RBAC:** Email/password registration and login using Argon2id hashing and HS256 JWT tokens (`POST /auth/register`, `POST /auth/login`, `GET /auth/me`), with admin-only moderation endpoints.
- **Scam Risk Engine:** Rule-based scoring (`backend/app/rules/scam_rules.json`) covering Sri Lankan bank spoofing, OTP requests, urgency phrases, suspicious URL TLDs/shorteners, and sensitive Android APK permissions (`POST /analyze`).
- **Privacy by Design:** Stores a peppered SHA-256 content hash and short preview rather than raw user message bodies.
- **Personal Scan History:** Authenticated users can retrieve their own past scan results newest-first (`GET /submissions`) with strict per-user isolation.
- **Community Flagging:** Authenticated users can flag analysis results (`POST /flags`), and admins can review, verify, or dismiss them (`GET /flags`, `PATCH /flags/{flag_id}`).
- **Workspace UI:** Light security-trust React interface split into modular components with a sidebar workspace, two-column analyzer, segmented input selectors (`Message`, `Link`, `Permissions`, `Screenshot text`), live API status indicator, quick-try sample checks, scan history, and an admin-only moderation queue.
- **Hardening & CI:** HTTP security headers middleware, GitHub Actions CI running Ruff lint, Pytest unit + API integration tests, and Vite production builds.

## Tech Stack
- **Backend:** Python 3.13, FastAPI, SQLModel, PostgreSQL 17, Argon2 (`argon2-cffi`), PyJWT
- **Frontend:** React, TypeScript, Vite, Tailwind CSS
- **Infrastructure:** Docker Compose (multi-stage build serving the compiled SPA from FastAPI), GitHub Actions

## Local Setup (Docker)
1. Copy your environment template to `.env` and set strong local values for your database credentials, `JWT_SECRET`, and `HASH_PEPPER` (at least 32 characters, no placeholders).
2. Build and start the stack:
   ```bat
   docker compose up --build -d
   docker compose ps
   ```
3. Open:
   - App UI: `http://localhost:8000`
   - API Docs (if `ENABLE_DOCS=true`): `http://localhost:8000/docs`
   - Health Check: `http://localhost:8000/health`

### Promote a Local Admin User (Optional)
```bat
docker compose exec db psql -U <db_user> -d <db_name> -c "UPDATE users SET role='admin' WHERE email='you@example.com';"
```

## API Overview
| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | DB connectivity probe (`200` / `503`) |
| `POST` | `/auth/register` | Public | Create a standard user account |
| `POST` | `/auth/login` | Public | Issue a Bearer JWT access token |
| `GET` | `/auth/me` | Auth | Fetch current user profile & role |
| `POST` | `/analyze` | Auth | Score text, URL, APK permissions, or pasted screenshot text |
| `GET` | `/submissions` | Auth | List the current user's past scans (newest first, `limit` 1–100) |
| `POST` | `/flags` | Auth | Flag a submission for review |
| `GET` | `/flags` | Admin | List community flags |
| `PATCH` | `/flags/{flag_id}` | Admin | Mark flag `verified` or `dismissed` |

## Current Limitations & Roadmap
- Image OCR currently uses `MockOCRAdapter` (expects pasted text rather than uploaded images).
- APK analysis inspects pasted permission strings rather than parsing uploaded `.apk` archives.
- Planned next: safe in-memory APK/OCR uploads, rate limiting, and trilingual UI (English / සිංහල / தமிழ்).

## Git Workflow
Branches follow `feat/*` -> `develop` -> `main`, with PR checks enforced via GitHub Actions.