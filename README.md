# Auto Advant

## Monorepo Setup

This repository is now structured as a monorepo foundation:

- Existing frontend app remains at repository root (Vite + React)
- New Node.js API lives in `apps/api` (Express + Mongoose)
- Shared package lives in `packages/shared`

## Localhost Ports

- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:4000`

## Install

Run install from repository root with your preferred package manager.

```bash
npm install
```

## Run Apps

Run each app in separate terminals:

```bash
npm run dev:api
npm run dev:web
```

## Environment Setup

1. Copy `.env.example` to `.env`
2. Fill Firebase web config values for frontend login
3. Optional for analytics: set `VITE_GA_MEASUREMENT_ID=G-XXXXXXXXXX` in `.env`
4. Copy `apps/api/.env.example` to `apps/api/.env`
5. Set `MONGODB_URI`
6. Add Firebase Admin credentials (`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`) in `apps/api/.env`

## Test Drive Completion Emails

Rescheduled test drives remain active bookings: they appear in upcoming/expected lists and retain the normal role-based confirmation, arrival, key assignment, and drive workflow. License verification and existing Security dashboard date restrictions still apply.

Assigning keys saves **Key Assigned** (awaiting Security inspection/start), not **In Progress**. Security's start action moves the booking to **In Progress**; return/handover and completion follow afterwards. Cards, details, calendars, filters, and active booking counts include this stage. Older pre-start bookings with a key-handover timestamp display as Key Assigned without rewriting historical records.

Test-drive cards and details expose role-specific actions. Details show Available Actions at the top and a Documents section for uploading missing driving licenses (5MB maximum) and supporting documents (10MB maximum), using JPG, PNG, WEBP, or PDF. Uploads are available only for active bookings; Security uploads additionally require today's scheduled date. Verified licenses cannot be replaced from this panel. Completed, cancelled, and no-show bookings retain document viewing only.

Pre- and post-drive inspection forms show the vehicle's model, variant, year, registration, color, and VIN when recorded. Inspection reports show saved Scratches / Damage and Additional Notes for each inspection, retaining line breaks and hiding empty fields.

- Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `MAIL_FROM` in the API environment.
- Set `PUBLIC_FRONTEND_URL` to the customer-accessible frontend origin. Completion emails link to `/test-drive-feedback?td=<test-drive-id>` on that origin.
- The API queues the completion email when a drive is marked `completed`, regardless of which dashboard completes it. The email worker processes the queue every 30 seconds.
- The 15-minute reminder job recovers missed completion emails for drives updated within the last two hours. Pending messages and successful sends are checked using a drive-specific message ID.
- `email_send_log` records SMTP success or failure; missing SMTP configuration is a failure, not a successful delivery. Failed messages are retried and eventually moved to the dead-letter queue. SMTP acceptance does not confirm inbox delivery.
- Sales dashboard journey-summary emails are additional to the API completion email.

## Conversion Status

Supabase client usage has been replaced with a compatibility adapter that routes to:

- Firebase Authentication for login/session
- Node.js API (`apps/api`) for database reads/writes
- Local file storage endpoints for uploads/public URLs/signed URLs
- RPC/function invocation endpoints on API

## API Structure

The backend is organized into controllers, services, models, routes, and middleware:

- Controllers: request/response handlers
- Services: database, storage, RPC/function business logic
- Models: dynamic Mongo collection model resolver
- Middleware: Firebase token attachment and auth guards
