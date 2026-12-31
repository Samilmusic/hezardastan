# Manager overview (نمای کلی مدیریت)

`dist/portal-insights.js` replaces the admin's «نمای کلی» page. `dist/portal-brand.css` is the burgundy layer for the whole
portal, loaded last. Both only read data the portal already loads (monthly tuition, receipts, enrolments, expenses,
sessions); nothing new is fetched or written. Secretary and teacher views are unchanged.

- **Month chips:** pick the report month (default: the current academy month).
- **KPIs:** expected tuition for the month (with change from last month), how much of it is collected, the academy's
  profit (40% of tuition minus that month's expenses), and active learners and classes with today's attendance progress.
- **«برای درآمد بیشتر چه کنیم؟»:** suggestions ranked by money at stake. Each has a button to the page where you act:
  - uncollected tuition;
  - classes from last month not renewed;
  - fastest-growing and falling subjects;
  - dependence on one teacher;
  - quiet weekdays;
  - discounts given;
  - pending enrolments and receipts;
  - bank account missing.
- **«کدام کلاس / استاد بیشتر درآمد دارد؟»:** ranking by subject or by teacher, with:
  - tuition and share of total;
  - classes and average per class;
  - collection rate;
  - change from last month;
  - for teachers, the academy's 40% share.
- **Kept from before:** the finance chart, today's attendance, and the teacher 60% allocation table (folded).

Revenue = sessions in the month × per-session tuition after discount (`tuitionUnit`); collected = approved receipts
and manual paid marks (`dashboardPayments`).

Check: `tests/portal-mock.mjs` serves `dist/` with a made-up academy at real scale (no real names) for screenshots.
