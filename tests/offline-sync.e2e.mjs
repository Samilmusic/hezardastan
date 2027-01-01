// Portal offline mode (dist/offline-sync.js + dist/sw.js) in headless Chromium against an in-test
// fake of the Supabase REST/auth endpoints. "Internet down" is simulated two ways: the fake server
// refusing connections while the site itself still loads (local network up, internet down), and
// the browser fully offline (the portal must then open from the service worker's cache).
// Browser simulation only: no real academy data, no physical device.
// node tests/offline-sync.e2e.mjs
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const pw = createRequire(join(root, '..', 'hamnavaz', 'package.json'))('playwright');
const results = [];
const check = (name, ok, detail = '') => { results.push(!!ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : '')); };

// ---- static site (dist/)
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const site = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p === '/portal') p = '/portal.html';
    const f = join(root, p); if (!f.startsWith(root) || (await stat(f)).isDirectory()) throw 0;
    res.writeHead(200, { 'Content-Type': types[extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); res.end(await readFile(f));
  } catch { res.writeHead(404); res.end(''); }
});
await new Promise(r => site.listen(0, '127.0.0.1', r));
const ORIGIN = `http://127.0.0.1:${site.address().port}`;

// ---- fake Supabase
const API = 'https://azastzjxnzjaloxmnbfd.supabase.co';
const ADMIN = { id: '0b0b0b0b-0000-4000-8000-000000000001', email: 'office@example.com' };
const T1 = '7a7a7a7a-0000-4000-8000-000000000001', S1 = '5e5e5e5e-0000-4000-8000-000000000001', S2 = '5e5e5e5e-0000-4000-8000-000000000002';
const SES = ['c1', 'c2', 'c3'].map((x, i) => `c0c0c0c0-0000-4000-8000-00000000000${i + 1}`);
const TUIT='a0a0a0a0-0000-4000-8000-000000000001';
const MDATES=['2026-12-22','2026-12-29','2027-01-05','2027-01-12','2027-01-19'];
const fresh = () => ({
  academy_staff: [{ user_id: ADMIN.id, role: 'admin', teacher_id: null }],
  teachers: [{ id: T1, name: 'نمونه', subjects: ['ویولن'] }],
  students: [S1, S2].map((id, i) => ({ id, first_name: ['سارا', 'نیما'][i], last_name: 'آزمون', subject: 'ویولن', teacher_id: T1, weekday: 1, class_time: '17:00:00', opening_credit: 4, opening_debt: 0, archived_at: null, created_at: '2026-11-01T00:00:00Z' })),
  sessions: SES.map((id, i) => ({ id, student_id: i < 2 ? S1 : S2, starts_at: `2026-12-2${i}T17:00:00+03:30`, status: 'scheduled', teacher_share: 0 })),
  monthly_tuition:[{id:TUIT,student_id:S2,month_key:'1405/10',published:true,dates:MDATES,paid:[false,false,false,false,false],session_price:500000,discount_percent:0,notex_credit:0,credit_session_count:5}],monthly_receipts:[],academy_months:[{key:'1405/10',starts_on:MDATES[0],ends_on:'2027-01-20'}],
  payments: [], expenses: [], notices: [], session_instructors: [], absence_requests: [], payroll: [], class_payment_instructors: [],
});
let data = fresh(), internet = true, log = [], loseNextResponse = null;
const session = () => ({ access_token: 'test-access-' + Date.now(), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'test-refresh', user: { ...ADMIN, aud: 'authenticated', role: 'authenticated' } });
function match(row, q) { for (const [k, v] of q) { if (['select', 'order', 'on_conflict', 'limit'].includes(k)) continue; const m = /^eq\.(.*)$/.exec(v); if (m && String(row[k]) !== m[1]) return false; } return true; }
async function backend(route) {
  const r = route.request(), url = new URL(r.url()), method = r.method(), path = url.pathname;
  if (!internet) return route.abort('internetdisconnected');
  const body = r.postData() ? JSON.parse(r.postData()) : undefined;
  const json = (status, v) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(v) });
  if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
  if (path === '/auth/v1/health') return json(200, { ok: true });
  if (path === '/auth/v1/user') return json(200, session().user);
  if (path === '/auth/v1/token') return json(200, session());
  if (path === '/auth/v1/logout') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } });
  if(path==='/rest/v1/rpc/office_monthly_payment'){
    const d=body.data;log.push({method,table:'office_monthly_payment',body:d});
    const prior=data.monthly_receipts.find(r=>r.id===d.receipt_id);
    if(prior)return json(200,{id:prior.id,already_saved:true});
    const t=data.monthly_tuition.find(r=>r.id===d.tuition_id);
    if(!t||JSON.stringify(t.dates)!==JSON.stringify(d.dates)||d.slots.some(n=>t.paid[n-1])||d.amount!==d.slots.length*t.session_price)return json(400,{message:'شهریه تغییر کرده است'});
    d.slots.forEach(n=>t.paid[n-1]=true);data.monthly_receipts.push({id:d.receipt_id,tuition_id:t.id,slots:d.slots,amount:d.amount,status:'approved',reference:d.reference});
    return json(200,{id:d.receipt_id});
  }
  if (path.startsWith('/rest/v1/rpc/')) return json(200, path.endsWith('_dashboard') ? {} : null);
  const table = path.slice('/rest/v1/'.length), q = [...url.searchParams];
  if (method !== 'GET') log.push({ method, table, query: url.search, body });
  if (!data[table]) return json(200, []);
  if (method === 'GET') return json(200, data[table].filter(row => match(row, q)));
  if (method === 'POST') {
    const rows = (Array.isArray(body) ? body : [body]).map(b => ({ id: crypto.randomUUID(), ...b }));
    for (const row of rows) {
      if (data[table].some(x => x.id === row.id)) return json(409, { code: '23505', message: 'duplicate key value violates unique constraint' });
      if (table === 'payments' && data[table].some(x => x.reference === row.reference)) return json(409, { code: '23505', message: 'duplicate key value violates unique constraint "payments_reference_key"' });
    }
    data[table].push(...rows);
    if (loseNextResponse === table) { loseNextResponse = null; return route.abort('connectionreset'); } // saved, but the answer never arrives
    return json(201, rows);
  }
  if (method === 'PATCH') {
    const rows = data[table].filter(row => match(row, q));
    if (table === 'sessions' && rows.some(x => x.status !== 'scheduled')) return json(400, { message: 'جلسه نهایی شده قابل تغییر نیست' });
    rows.forEach(row => Object.assign(row, body));
    return json(200, rows);
  }
  return json(405, {});
}

const browser = await pw.chromium.launch();
const context = await browser.newContext({ viewport: { width: 1100, height: 800 } });
await context.route(API + '/**', backend);
await context.addInitScript(([key, s]) => { if (!localStorage.getItem('seeded')) { localStorage.setItem(key, JSON.stringify(s)); localStorage.setItem('seeded', '1'); } }, ['avaye-hezardastan.session.v1', session()]);
const page = await context.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('dialog', d => d.accept());
const outbox = () => page.evaluate(() => window.HezardastanOffline.outbox());
const pill = () => page.textContent('#hz-offline');
async function poll(fn, ms = 30000) { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return; await new Promise(r => setTimeout(r, 250)); } throw new Error('poll timed out'); }
const until = (fn, ms = 15000) => page.waitForFunction(fn, null, { timeout: ms, polling: 200 });

console.log('goto'); page.on('console', m => { if (m.type() === 'error') console.log('console:', m.text().slice(0, 200)); }); await page.goto(ORIGIN + '/portal.html', { waitUntil: 'domcontentloaded' }); console.log('loaded');
await until(() => typeof role !== 'undefined' && role === 'admin' && db.students.length === 2);
check('admin restored online, offline mode off by default', (await pill()).includes('حالت آفلاین'));
check('nothing stored on the device before it is turned on', (await page.evaluate(() => new Promise(ok => { const r = indexedDB.open('hz-offline'); r.onupgradeneeded = () => r.transaction.abort(); r.onsuccess = () => ok(r.result.objectStoreNames.length); r.onerror = () => ok(0); }))) === 0);

await page.click('#hz-offline');
await page.click('#hz-offline-panel [data-act=on]');
await until(() => navigator.serviceWorker.controller && /آمادهٔ آفلاین/.test(document.getElementById('hz-offline').textContent),60000);
const shell = await page.evaluate(async () => { const control = await caches.open('hz-portal-shell-v1'); const metadata = await (await control.match(location.origin+'/.hz-offline-shell-active')).json(); const c=await caches.open(metadata.name); return (await c.keys()).map(r => new URL(r.url).pathname); });
check('turning it on keeps the portal files for offline use', shell.includes('/portal.html') && shell.includes('/app.js') && shell.includes('/offline-sync.js'), shell.length + ' files');
check('pill: online, all sent', (await pill()).includes('آنلاین'));

// ---- internet down (the site still loads, Supabase unreachable)
internet = false;
await page.evaluate(id => finishSession(id, 'completed'), SES[0]);
await until(() => db.sessions.find(s => s.status === 'completed'));
const toastText = await page.textContent('#toast');
await page.evaluate(s1 => api('/rest/v1/payments', 'POST', { student_id: s1, purpose: 'tuition', terms: 1, amount: 2000000, reference: 'TR-1001', paid_on: '2026-12-20', payer_note: '', status: 'approved' }), S1);
await page.evaluate(() => api('/rest/v1/expenses', 'POST', { category: 'آب', description: 'قبض آذر', amount: 350000, expense_date: '2026-12-20' }));
let ob = await outbox();
check('three records queued while offline, in order', ob.map(x => x.kind).join() === 'session-status,payment,expense', ob.map(x => x.kind).join());
check('new rows got their own id before sending', UUID(ob[1].body.id) && UUID(ob[2].body.id));
check('attendance toast says it was saved offline', /بدون اینترنت ذخیره شد/.test(toastText), toastText);
check('pill shows offline with 3 waiting', /بدون اینترنت.*۳ مورد/.test(await pill()), await pill());
check('server received nothing yet', log.length === 0);
const refused = await page.evaluate(() => api('/rest/v1/rpc/learner_action', 'POST', { op: 'archive' }).then(() => 'ok', e => e.message));
check('online-only actions are refused with a clear message', /اینترنت لازم است/.test(refused), refused);
const dupRef = await page.evaluate(s1 => api('/rest/v1/payments', 'POST', { student_id: s1, purpose: 'tuition', terms: 1, amount: 2000000, reference: 'TR-1001', paid_on: '2026-12-20', status: 'approved' }).then(() => 'ok', e => e.message), S1);
check('same tracking number twice offline is refused', /قبلاً ثبت شده/.test(dupRef), dupRef);

// ---- browser fully offline: the portal must open from the cache with the queue applied
await context.setOffline(true);
await page.reload();
await until(() => typeof role !== 'undefined' && role === 'admin' && db.students.length === 2, 30000).catch(async e => { console.log('STATE', await page.evaluate(() => JSON.stringify({ role: typeof role === 'undefined' ? 'no-app' : role, uid: typeof uid === 'undefined' ? null : uid, notice: document.getElementById('notice')?.textContent, flag: localStorage.getItem('hz-offline-device'), ctrl: !!navigator.serviceWorker.controller, title: document.title, body: document.body.innerText.slice(0, 200) })).catch(x => 'eval failed ' + x.message)); throw e; });
const view = await page.evaluate(id => ({ status: db.sessions.find(s => s.id === id).status, payments: db.payments.length, expenses: db.expenses.length, notice: document.getElementById('notice').textContent }), SES[0]);
check('reopened with no network: last data plus queued records', view.status === 'completed' && view.payments === 1 && view.expenses === 1, JSON.stringify(view));
check('the page says it is showing saved data', /بدون اینترنت/.test(view.notice), view.notice);

// ---- back online: everything goes, in order, once
await context.setOffline(false);
internet = true;
await page.evaluate(() => document.querySelector('#hz-offline').click());
await page.evaluate(() => document.querySelector('#hz-offline-panel [data-act=probe],#hz-offline-panel [data-act=sync]')?.click());
await poll(async () => (await outbox()).length === 0);
check('sent in the recorded order', log.map(x => x.method + ' ' + x.table).join() === 'PATCH sessions,POST payments,POST expenses', log.map(x => x.method + ' ' + x.table).join());
check('attendance only applies if the session was still unmarked', log[0].query.includes('status=eq.scheduled'), log[0].query);
check('server state matches', data.sessions[0].status === 'completed' && data.payments.length === 1 && data.payments[0].id === ob[1].body.id && data.expenses.length === 1);
await until(() => /آنلاین/.test(document.getElementById('hz-offline').textContent));
check('pill back to online', true);

// ---- the request reached the server but the answer was lost: no second row
log = []; loseNextResponse = 'expenses';
await page.evaluate(() => api('/rest/v1/expenses', 'POST', { category: 'برق', description: 'قبض', amount: 200000, expense_date: '2026-12-21' }));
ob = await outbox();
check('lost answer: the expense waits in the queue', ob.length === 1 && ob[0].kind === 'expense');
await page.evaluate(() => window.HezardastanOffline.sync());
await poll(async () => (await outbox()).length === 0);
check('lost answer: still exactly one expense on the server', data.expenses.filter(e => e.description === 'قبض').length === 1, JSON.stringify(data.expenses.map(e => e.description)));

// ---- conflict: offline mark, meanwhile someone else marks the same session differently
internet = false;
await page.evaluate(id => finishSession(id, 'completed'), SES[1]);
data.sessions[1].status = 'absent';
internet = true;
await page.evaluate(() => window.HezardastanOffline.sync());
await poll(async () => (await outbox()).some(x => x.status === 'failed'));
ob = await outbox();
check('conflict is not forced: kept as "not sent" with the reason', ob[0].status === 'failed' && ob[0].error, ob[0].error);
check('server keeps the other device\'s mark', data.sessions[1].status === 'absent');
check('pill asks for a review', /ارسال نشد/.test(await pill()), await pill());
await page.evaluate(() => document.querySelector('#hz-offline').click());
await page.click('#hz-offline-panel [data-act=drop]');
await poll(async () => (await outbox()).length === 0);
check('the conflicting record can be dropped', true);
await page.evaluate(() => document.getElementById('hz-offline-panel').close());

// ---- monthly tuition allows local attendance without claiming server confirmation
internet=false;
const receivedAt=new Date().toISOString(),paymentId=crypto.randomUUID();
await page.evaluate(async ({paymentId,TUIT,MDATES,receivedAt})=>{await api('/rest/v1/rpc/office_monthly_payment','POST',{data:{receipt_id:paymentId,tuition_id:TUIT,slots:[1],dates:MDATES,amount:500000,reference:'OFFICE-2027-1',received_at:receivedAt}});await reload();},{paymentId,TUIT,MDATES,receivedAt});
check('queued monthly payment opens only that local attendance slot',await page.evaluate(({S2,MDATES,TUIT})=>dailyClassRows(MDATES[0]).some(r=>r.student.id===S2&&r.paid&&r.offlinePayment)&&monthRows.find(t=>t.id===TUIT).paid[0]===false&&!dailyClassRows(MDATES[1]).some(r=>r.student.id===S2&&r.offlinePayment),{S2,MDATES,TUIT}));
await page.evaluate(async (id)=>{await api('/rest/v1/sessions?id=eq.'+id+'&status=eq.scheduled','PATCH',{status:'completed'});await reload();},SES[2]);
ob=await outbox();check('dependent attendance queued after linked payment',ob[0]?.kind==='monthly-payment'&&ob[1]?.dependsOn===paymentId);
await context.setOffline(true);await page.reload();await until(()=>role==='admin'&&db.students.length===2,30000);check('monthly queue and local permission survive reopening', (await outbox()).length===2);
await context.setOffline(false);internet=true;log=[];await page.evaluate(()=>window.HezardastanOffline.sync());await poll(async()=>(await outbox()).length===0);check('monthly receipt synced before dependent attendance',log[0]?.table==='office_monthly_payment'&&log[1]?.table==='sessions'&&data.monthly_receipts.length===1);

// ---- logging out with something unsent is blocked, queue survives
internet = false;
await page.evaluate(() => api('/rest/v1/expenses', 'POST', { category: 'گاز', description: 'x', amount: 1000, expense_date: '2026-12-22' }));
await page.evaluate(()=>portalSignOut());
check('logout is blocked while records are unsent',await page.evaluate(()=>role==='admin')&&(await outbox()).length===1);
internet=true;await page.evaluate(()=>window.HezardastanOffline.sync());await poll(async()=>(await outbox()).length===0);
await page.evaluate(()=>portalSignOut());await until(()=>role==='guest');
const left=await page.evaluate(()=>new Promise(ok=>{const r=indexedDB.open('hz-offline');r.onsuccess=()=>{const t=r.result.transaction(['reads','outbox']);const a=t.objectStore('reads').count(),b=t.objectStore('outbox').count();t.oncomplete=()=>ok([a.result,b.result]);};}));
check('logout after successful sync removes cache and queue',left[0]===0&&left[1]===0,JSON.stringify(left));
check('no page errors', !errors.length, errors.join(' | '));

function UUID(v) { return /^[0-9a-f-]{36}$/.test(v || ''); }
await browser.close(); site.close();
const failed = results.filter(x => !x).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
