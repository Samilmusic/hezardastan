# Portal offline mode (حالت آفلاین دفتر)

For days when the academy has no internet. Turned on per device, on one front-desk device only.

## What works without internet

| Works offline, sent later | Needs internet, as before |
|---|---|
| Attendance: held / absent (office), teacher's own mark | Enrolment approval, new students, class changes |
| Recording a tuition payment | Approving a student's receipt |
| Recording an expense (admin) | Staff, rules, Notex, theory, practice tools |
| Viewing the last saved students, sessions, payments | Anything never opened on this device before |

## How it works

- `dist/offline-sync.js` (loaded last in `portal.html`) wraps the portal's `api()`, `reload()`, `portalRestore()`
  and `portalSignOut()`. Nothing changes until a staff member presses «حالت آفلاین» → «روشن کردن روی این دستگاه».
- When it is on: every server answer for this account is kept in IndexedDB (`hz-offline`), and `dist/sw.js` keeps
  the portal's own files, so the portal opens and shows the last data with no network. API responses are never in
  the service-worker cache, and public pages behave as before.
- Offline (or when the server's answer is lost), attendance, payments and expenses go into an outbox and appear in
  the portal at once. When the server is reachable again they are sent **in the order recorded**, then the data reloads.
- Safe resend: new rows get their id on the device, so a resend can't create a second row (a 409 on our own id
  counts as already saved). Attendance is only applied if the session still has the status this device saw. A
  tracking number can't be queued twice.
- The server's rules still decide everything (paid tuition, finalised sessions, unique tracking numbers). A record
  the server refuses stays in the list, marked «ارسال نشد», with the reason, and can be resent or dropped. It is
  never forced.
- The token is not needed offline. When the connection returns, the normal Supabase session refresh is used. If the
  login has expired, the pill says to log in again, and the outbox waits for the same account.
- Logging out removes this account's saved data and outbox from the device, after a warning if anything is unsent.
  «خاموش کردن حالت آفلاین» removes everything (only when the outbox is empty).

## Limits

- One device: if two devices record offline for the same session, the later one is refused and shown, not merged.
- A payment recorded offline does not mark that month's tuition as paid on the device. The server does that on sync,
  so attendance that depends on that payment can be recorded only after it syncs.
- The portal must have been opened online on the device once after offline mode was turned on.

## Test

`node tests/offline-sync.e2e.mjs`: headless Chromium, fake Supabase endpoints. Covers queueing, opening with the
browser fully offline, ordered sync, a lost server answer, a conflict and logout. Browser simulation only.

The switch is in the portal's top bar («⇅ حالت آفلاین», next to «↻ به‌روزرسانی») and in the manager overview's header.
