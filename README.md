# Fold — event registration and ticket management

Local portfolio application for a trusted computer. Node.js 26, SQLite, qrcode and jsQR. All built-in event art is AI-generated. Demo venues, people and financial entries are fictional.

![Discover](home.png)

## Run

Install Node.js 26. From this folder run **npm ci** and **npm start**. Open http://127.0.0.1:3250/. Set PORT or DB_PATH to override the local port or the default fold.sqlite file.

## Explore the temporary demo

- Before setup, the first visit opens an isolated in-memory demo. From an existing private workspace, use Account & demo → Open temporary demo. Demo records are not shared between sessions. Switching workspaces, signing out, restarting or session expiry clears them.
- Try Afterglow Live with FOLD20 for 20% off. Use made-up guest details. Clay & Coffee is full so you can try its group waitlist. Souq After Dark offers free entry.
- Under My tickets open an individual booking, copy the private link or print to PDF. Keep the link private. It lets the holder view and cancel the entire group before the event begins. This browser keeps up to 50 recent references. Forgetting a reference does not cancel it.
- In Organizer → Manage open a booking to record full offline collection, cancel, reissue a ticket or record a completed refund. No card charges, refunds or emails are sent. Waitlisted groups are promoted in registration order when enough seats open for the whole group. Refresh the private page to check status.
- Select Check-in, choose the correct event and scan a QR image, use a permitted camera or type a ticket code. A successful scan immediately marks admission. Paid bookings must be recorded as collected first. Staff can check tickets before the start, up until event end. Only an organizer can reverse an admission.

## Private workspace

Use Set up private workspace in the footer to create the first organizer password. Keep it safe. There is no password recovery. The private catalog starts empty. Create an event, choose artwork or upload a photo, set local Bahrain times and ticket tiers, save a draft and publish. This publishes to the local catalog only. Use a separate browser profile to experience guest access. The organizer can set a separate door staff password in Settings. Sessions expire after eight hours or server restart. Persistent data stays in SQLite.

## Discovery and support

Open the menu to browse categories, find organizers, read about Fold or check the FAQs. Each event links to its host and category. Organizers can edit the public biography on a host page.

To try the enquiry workflow, open a host profile, choose **Contact organizer** and send a sample question. In **Organizer → Inbox**, find the message by its reference, mark it resolved and reopen it. All hosts share the workspace inbox. Messages stay in Fold and no email is sent.

## Screenshots

[Event](event.png) · [Registration](registration.png) · [Sample ticket](ticket.png) · [Organizer](organizer.png) · [Check-in](checkin.png) · [Mobile](mobile.png)

## Tests and deployment

Run **npm test** with Chrome installed. The test creates a temporary database and regenerates screenshots, including a sample QR code that expires when the test server stops. It covers booking races, duplicate scans, cancellation, reissue, staff access, billing states, uploads, exports, waitlisting and restart persistence.

Never publish the private database, guest exports or active booking links. Before exposing this app beyond localhost, provide HTTPS, secured onboarding, individual staff identities, managed backups, rate limiting, data retention controls, a notification service and a verified payment provider if accepting online payments.
