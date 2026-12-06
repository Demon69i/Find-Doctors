# Find Doctor Bangladesh - ডাক্তার খুঁজুন

A bilingual (English & Bangla) healthcare directory and appointment platform for Bangladesh featuring specialist search, chamber schedules, OpenStreetMap directions, symptom guidance, and role-based dashboards.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Leaflet (OpenStreetMap), Motion, Lucide Icons
- **Backend:** Express (`server.ts` + `server/`), Node.js (`tsx`)
- **Database & Services:** Local JSON store (`data/db.json`) by default with PostgreSQL schema/migration support (`db/schema.sql`), optional Firebase / Firestore integration, optional Bangladesh SMS gateway integration, and Gemini API support (`@google/genai`)

## Project Structure

```text
├── src/                  # Frontend (React + TypeScript)
│   ├── assets/           # Images and static frontend assets
│   ├── components/       # Reusable UI components (Navbar, DoctorCard, LeafletMap, modals, etc.)
│   ├── context/          # AppContext state management
│   ├── i18n/             # Bilingual translations (English / Bangla)
│   ├── pages/            # Directory, Doctor Detail, Facilities, Symptom Guide, Patient/Doctor/Admin Dashboards
│   ├── types/            # TypeScript interfaces and types
│   ├── utils/            # Favorites and geolocation helpers
│   ├── App.tsx           # Main application component
│   └── main.tsx          # React entry point
├── public/               # Static public files
├── server/               # Backend modules
│   ├── auth.ts           # Authentication, sessions, rate limiting, CSRF & security headers
│   ├── db.ts             # Data access layer
│   ├── firebaseAdmin.ts  # Firebase Admin SDK integration
│   └── sms.ts            # Bangladesh SMS gateway & mock mode support
├── server.ts             # Main Express server entry point (serves API & frontend)
├── db/
│   └── schema.sql        # PostgreSQL schema
├── data/                 # Local JSON database (`db.json`), CSV datasets, and backups
├── scripts/              # Catalog generation, CSV import, and JSON-to-Postgres migration scripts
├── index.html            # Vite HTML entry point
├── vite.config.ts        # Vite configuration
└── .env.example          # Environment variable template
```

## Getting Started

### Prerequisites

- Node.js (v18+ recommended)
- npm (or bun)

### Installation

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create your environment file from `.env.example` (e.g., `.env` or `.env.local`) and configure the variables you need:
   - `GEMINI_API_KEY` — Gemini API key (if AI features are enabled)
   - `SESSION_SECRET` — Strong random secret for production sessions
   - `OSM_TILE_SERVER_URL` / `VITE_OSM_TILE_SERVER_URL` — OpenStreetMap tile URL (defaults to `https://tile.openstreetmap.org/{z}/{x}/{y}.png`)
   - Optional: `DATABASE_URL`, Bangladesh SMS gateway credentials (`BANGLADESH_SMS_GATEWAY_API_KEY`, `SMS_MOCK_MODE`), and Firebase configuration (`VITE_FIREBASE_*`, `FIREBASE_*`)

3. Run the development server:
   ```bash
   npm run dev
   ```
   By default, the server starts on port `3000` (configurable via `PORT` or `--port`).

## Available Scripts

| Script | Description |
| :--- | :--- |
| `npm run dev` | Start the Express + Vite development server (`tsx server.ts`) |
| `npm run build` | Generate the catalog (`scripts/generate-catalog.js`) and build the frontend with Vite |
| `npm run start` | Run `server.ts` with Node.js |
| `npm run preview` | Preview the production Vite build |
| `npm run lint` | Run TypeScript type-checking (`tsc --noEmit`) |
| `npm run clean` | Remove `dist` and `server.js` |
