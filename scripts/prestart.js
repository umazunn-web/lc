'use strict';
// Runs BEFORE "prisma migrate deploy". Only does something when RESET_DB is set.
// RESET_DB=true  -> wipes the database tables ONLY IF the app has no users yet (safe to leave set).
// RESET_DB=force -> wipes everything, even with data (use once, then remove it!).
const { Client } = require('pg');
const mode = String(process.env.RESET_DB || '').toLowerCase();
if (!['true', 'force'].includes(mode)) process.exit(0);
function cleanUrl(u) { try { const x = new URL(u); ['sslmode', 'uselibpqcompat', 'sslrootcert', 'ssl', 'schema'].forEach(k => x.searchParams.delete(k)); return x.toString(); } catch { return u; } }
(async () => {
  const c = new Client({ connectionString: cleanUrl(process.env.DATABASE_URL || ''), ssl: process.env.DB_SSL === 'false' ? undefined : { rejectUnauthorized: false } });
  await c.connect();
  try {
    const t = await c.query(`SELECT tablename FROM pg_tables WHERE schemaname='public'`);
    const names = t.rows.map(r => r.tablename);
    if (names.includes('User') && mode !== 'force') {
      const n = (await c.query('SELECT count(*)::int AS n FROM "User"')).rows[0].n;
      if (n > 0) { console.log(`[prestart] RESET_DB ignored: the database already has ${n} user(s). Your data is safe.`); return; }
    }
    for (const n of names) await c.query(`DROP TABLE IF EXISTS "public"."${n.replace(/"/g, '""')}" CASCADE`);
    console.log(`[prestart] Database cleaned (${names.length} tables removed). Migrations will now run fresh.`);
  } finally { await c.end(); }
})().catch(e => { console.error('[prestart] failed:', e.message); process.exit(1); });
