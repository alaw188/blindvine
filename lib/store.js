import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getSql, hasDatabase } from './pg.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

const emptyDb = () => ({ version: 1, users: [], sessions: [], hostGrants: [], events: [] });

let current = null;
let currentRev = 0;
let dirty = false;

export function getDb() {
  return current;
}

export function getRev() {
  return currentRev;
}

export function save() {
  dirty = true;
}

// Every request runs against one document, and the document is written back before the
// response is sent. Postgres writes are guarded by the revision they were read at, so a
// request that loses a race is simply replayed against the newer document.
export async function withDb(run) {
  if (hasDatabase()) return withPostgres(run);
  if (process.env.VERCEL) {
    throw new Error('No database is configured. Add a Postgres database and set POSTGRES_URL.');
  }
  return withFile(run);
}

function loadFile() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) return { doc: emptyDb(), rev: 0 };
  try {
    return { doc: { ...emptyDb(), ...JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) }, rev: 0 };
  } catch (err) {
    const backup = `${DB_FILE}.unreadable-${Date.now()}`;
    fs.copyFileSync(DB_FILE, backup);
    console.error(`[store] db.json could not be parsed (${err.message}). Original kept at ${backup}`);
    return { doc: emptyDb(), rev: 0 };
  }
}

let fileState = null;

async function withFile(run) {
  if (!fileState) fileState = loadFile();
  current = fileState.doc;
  currentRev = fileState.rev;
  dirty = false;
  try {
    return await run();
  } finally {
    if (dirty) {
      fileState.rev += 1;
      const tmp = `${DB_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(fileState.doc, null, 2));
      fs.renameSync(tmp, DB_FILE);
    }
    current = null;
  }
}

let schemaReady = null;

async function withPostgres(run) {
  const sql = await getSql();
  if (!schemaReady) {
    schemaReady = (async () => {
      await sql`CREATE TABLE IF NOT EXISTS app_state (id int primary key, doc jsonb not null, rev bigint not null default 0)`;
      await sql`INSERT INTO app_state (id, doc, rev) VALUES (1, ${JSON.stringify(emptyDb())}::jsonb, 0) ON CONFLICT (id) DO NOTHING`;
    })().catch((err) => {
      schemaReady = null;
      throw err;
    });
  }
  await schemaReady;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const rows = await sql`SELECT doc, rev FROM app_state WHERE id = 1`;
    const row = rows[0];
    const rev = Number(row.rev);
    const doc = typeof row.doc === 'string' ? JSON.parse(row.doc) : row.doc;
    current = doc;
    currentRev = rev;
    dirty = false;
    let result;
    try {
      result = await run();
    } finally {
      current = null;
    }
    if (!dirty) return result;

    const updated = await sql`UPDATE app_state SET doc = ${JSON.stringify(doc)}::jsonb, rev = ${rev + 1} WHERE id = 1 AND rev = ${rev} RETURNING rev`;
    if (updated.length) return result;
  }
  throw new Error('The table is busy — please try that again.');
}
