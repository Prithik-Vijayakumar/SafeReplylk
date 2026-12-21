# SafeReply LK

A Sri Lankan-focused scam message, URL, and APK permission analyzer built with FastAPI, PostgreSQL 17, React (TypeScript + Tailwind CSS), and Docker Compose.

## Features (v0.1.0 MVP)
- **Authentication & RBAC:** Email/password registration and login using Argon2id hashing and HS256 JWT tokens (`POST /auth/register`, `POST /auth/login`, `GET /auth/me`), with admin-only moderation endpoints.
- **Scam Risk Engine:** Rule-based scoring (`backend/app/rules/scam_rules.json`) covering Sri Lankan bank spoofing, OTP requests, urgency phrases, suspicious URL TLDs/shorteners, and sensitive Android APK permissions (`POST /analyze`).
- **Privacy by Design:** Stores a peppered SHA-256 content hash and short preview rather than raw user message bodies.
- **Community Flagging:** Authenticated users can flag analysis results (`POST /flags`), and admins can review, verify, or dismiss them (`GET /flags`, `PATCH /flags/{flag_id}`).
- **Hardening & CI:** HTTP security headers middleware, GitHub Actions CI running Ruff lint, Pytest unit + API integration tests, and Vite production builds.

## Tech Stack
- **Backend:** Python 3.13, FastAPI, SQLModel, PostgreSQL 17, Argon2 (`argon2-cffi`), PyJWT
- **Frontend:** React, TypeScript, Vite, Tailwind CSS
- **Infrastructure:** Docker Compose (multi-stage build serving the compiled SPA from FastAPI), GitHub Actions

## Local Setup (Docker)
1. Copy your environment template to `.env` and set strong local values for your database credentials, `JWT_SECRET`, and `HASH_PEPPER`.
2. Build and start the stack:
   ```bat
   docker compose up --build -d
   docker compose ps