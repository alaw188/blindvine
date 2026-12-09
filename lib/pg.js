let client = null;

export function hasDatabase() {
  return Boolean(process.env.POSTGRES_URL || process.env.DATABASE_URL || process.env.PGLITE_DIR);
}

// Tagged-template SQL client. Production uses Neon's HTTP driver (Vercel Postgres is
// Neon); local development can point PGLITE_DIR at a folder to run real Postgres in
// process instead of a JSON file.
export async function getSql() {
  if (client) return client;

  if (process.env.PGLITE_DIR) {
    const { PGlite } = await import('@electric-sql/pglite');
    const db = new PGlite(process.env.PGLITE_DIR);
    client = (strings, ...values) => {
      const text = strings.reduce((acc, part, index) => acc + part + (index < values.length ? `$${index + 1}` : ''), '');
      return db.query(text, values).then((result) => result.rows);
    };
    return client;
  }

  const { neon } = await import('@neondatabase/serverless');
  client = neon(process.env.POSTGRES_URL || process.env.DATABASE_URL);
  return client;
}
