# Visitor Management Pro — Product Requirements

Status: MVP spec · Last updated: 2026-12-02

## 1. Purpose

Visitor Management Pro (VMP) lets one organization know **who is on site, who they are visiting, and when they arrived and left**. It replaces paper sign-in sheets with pre-registration, fast front-desk check-in, host notifications, printed badges and a searchable visit history.

## 2. Scope

- **Tenancy:** a single organization. A minimal `Site` model exists from day one so that multi-site (and later multi-tenant) can be added without a migration. The MVP UI assumes one site.
- **Language:** English only.
- **Time:** stored in UTC, displayed in the site's timezone.

## 3. Roles

| Role | Can do |
|---|---|
| **Admin** | Everything. Manages users (invite, deactivate, change role), sites and settings. Sees all visitors, visits, reports. |
| **Receptionist** | Registers visitors, records walk-ins, checks visitors in and out, prints badges, sees the on-site list and today's expected visits. |
| **Host** (employee) | Pre-registers their own guests, sees their own upcoming and past visits, approves or declines appointment requests made on their behalf, receives an email when their visitor arrives. |

There is **no public self-registration**. Accounts are created only by admin invite.

## 4. Core concepts

- **Visitor**: a person. One record per person, reused across visits (matched by email or phone; email is *not* unique).
- **Appointment**: a plan for a visitor to come on a date to see a host. Has an approval status.
- **Visit**: something that actually happened (or was expected to happen) at the front desk: check-in time, check-out time, status, badge/QR token.

## 5. MVP features

### 5.1 Accounts and auth
- Admin invites a user (name, email, role, site). The user gets an email with a **set-password link** (single use, expires in 72 hours).
- Login with email and password. Inactive users cannot log in.
- **Forgot password**: the user requests a reset link by email (single use, expires in 1 hour). The response is the same whether or not the email exists.
- Users can edit their profile and change their password.
- Admin can deactivate or reactivate a user and change their role.

### 5.2 Pre-registration
- A host (or receptionist or admin, on behalf of a host) creates an appointment: visitor (existing or new), host, date and expected time, purpose.
- If the **host creates it for themselves**, it is approved automatically.
- If someone else creates it for a host, it starts as `pending`; the host approves or declines it.
- When an appointment is approved, a `Visit` with status `expected` is created and the **visitor gets an email** with the visit details and a **QR code**.
- The QR encodes an opaque random token only, never personal data.
- Cancelling an approved appointment cancels the expected visit and emails the visitor. A declined request sends the visitor nothing, because they were never invited.

### 5.3 Front-desk check-in
- One search field accepts: a scanned QR token (a USB/Bluetooth scanner typing into the field), a QR scanned with the webcam, or a typed name, email or company.
- **Expected visitor:** find, confirm, check in.
- **Walk-in:** find or create the visitor, pick the host and purpose, check in immediately. (Host approval for walk-ins is a later phase.)
- On check-in: record `checkInAt`, `checkedInBy`, set status `checked_in`, **email the host**, and offer the badge for printing.

### 5.4 Badge
- HTML badge page with print CSS: visitor name, company, host, date, site name and the QR.
- Label size is a site setting (default 4×3 in; 62 mm continuous label supported).

### 5.5 Check-out and on-site list
- **On-site list:** everyone currently checked in at the site, with host and time in, live-refreshed.
- Check out from the list or by scanning the badge QR again.
- **Nightly job** (in the site's timezone): visitors still checked in are checked out and flagged `autoCheckedOut`; expected visits from past days are marked `no_show`.

### 5.6 Dashboard
Real data only, with no template leftovers:
- Counts: on site now, expected today, checked in today, no-shows this week.
- Today's expected visits and recent check-ins.
- Hosts see a personal version (their own visitors).

### 5.7 Reports
- Visit history: filter by date range, host, status and visitor or company search.
- Export the filtered result as CSV.

### 5.8 Settings
- Profile and password (all users).
- Site settings (admin): name, address, timezone, badge label size.

## 6. Later phases (not MVP)
Self-service kiosk mode · photo and ID capture · watchlist / blocklist · walk-in host approval (per-site setting) · SMS notifications · audit log · 2FA · multi-site UI and site switcher · analytics charts · visitor agreements / NDA signing · data retention policy and personal-data purge · multi-tenant SaaS.

## 7. Non-functional requirements
- **Security:** no secrets in git; bcrypt passwords; short-lived access token plus refresh cookie; rate-limited auth endpoints; role checks on every endpoint; request validation on every write.
- **Privacy:** QR tokens are opaque; personal data never goes in URLs or logs.
- **Reliability:** an email failure must never block check-in (log it and continue).
- **Usability:** check-in of an expected visitor takes 3 actions or fewer (scan, confirm, print). Works on desktops, tablets and phones (360 px and up). Front-desk flows are designed for desktop and tablet, host flows (approvals, booking, today's visitors) for phones, and admin screens stay usable on a phone.
- **Quality:** every phase ships with tests for its API endpoints and key UI flows.
