# Portal offline mode — office device
Purpose: operate a single dedicated office computer during an interruption of several days.

## Before the interruption
1. Sign into the manager account in a normal, non-private Chrome or Edge profile on the office computer.
2. Open https://avayehezardastan.com/portal and enable «حالت آفلاین» → «روشن کردن روی این دستگاه».
3. Wait for «آنلاین · آمادهٔ آفلاین». After a site update, fully reload the portal online and use «آماده‌سازی دوباره». Wait for the current release to be ready. An incomplete update leaves the previous snapshot intact; do not clear browser data to retry. Open the attendance and monthly tuition views while connected.
4. Bookmark the exact portal URL. Use a computer password/automatic lock; do not enable on a shared or student device. Prepare paper receipt copies as a fallback.
5. Test by disconnecting Wi-Fi and reopening the portal before relying on it; do not create dummy financial records.

## During interruption
- Closing the browser or shutting down does not intentionally delete IndexedDB records, the saved device identity, or the cached page. Reopen the same browser profile and bookmarked portal URL. The portal can restore the previously verified staff identity from cached data only when the server is unreachable; it does not create a valid server session offline.
- The manager can record money physically received or otherwise personally verified for existing published, unpaid monthly tuition slots. Select student/class/month and exact sessions, enter a unique receipt number, confirm the actual receipt. Pending receipts for the same slot must be checked online first. No fake bank confirmation.
- That exact session's attendance is temporarily enabled on that device. The status indicates the payment is queued, not confirmed by the server. The payment and dependent attendance are linked in the durable queue. Financial analytics do not prematurely count the provisional monthly receipt as confirmed.
- Attendance, legacy payments and expenses can also be recorded as before. New students, timetable changes, receipt approvals and other online-only operations remain unavailable.
- Do not use incognito, change browser profile or computer, clear cookies/site storage, reset/reinstall the browser, or attempt to sign out while transactions remain queued. Never enable offline mode on multiple devices for the same office. Browser storage can still be evicted or a disk can fail; keep paper receipts until confirmed online.

## When connection returns
- Keep the portal open until the queue clears; it checks repeatedly and replays items in order. Use «ارسال الان» if needed.
- If the normal login expired, choose «ورود دوباره برای ارسال» and log into the same manager account. Queued records belong to that account and cannot be sent using another account.
- Server checks are final: receipt UUID makes a retry idempotent; exact dates and amount are checked; slots already paid/pending or altered are rejected, never overwritten. If a payment fails, dependent attendance is not sent; resolve payment and review attendance, then retry. Never delete an unsent transaction unless deliberately abandoning that entry.
- Verify «آنلاین · آمادهٔ آفلاین» and an empty outbox, and compare the received amounts/attendance with the paper receipts.
- Signout is blocked while any unsent item remains. When the queue is empty, signout removes local snapshots and disables offline mode on that device. Re-enable before the next outage.
