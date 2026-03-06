require('dotenv').config();
const { neon } = require('@neondatabase/serverless');

const sql = neon(process.env.DATABASE_URL);

const KNOWN_BUILDERS = [
  { code: 'bc_n0vop0yg', project_name: 'DARKSOL', category: 'infra' },
];

async function seed() {
  const now = Math.floor(Date.now() / 1000);
  for (const b of KNOWN_BUILDERS) {
    await sql`
      INSERT INTO builders (code, first_seen, last_seen, tx_count, project_name, category)
      VALUES (${b.code}, ${now}, ${now}, 0, ${b.project_name}, ${b.category})
      ON CONFLICT (code) DO UPDATE SET
        project_name = COALESCE(EXCLUDED.project_name, builders.project_name),
        category = COALESCE(EXCLUDED.category, builders.category)
    `;
    console.log(`[seed] Upserted: ${b.code} (${b.project_name})`);
  }
  console.log('[seed] Done');
}

seed().catch(e => { console.error(e); process.exit(1); });
