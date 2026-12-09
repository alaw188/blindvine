import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

const emptyDb = () => ({ version: 1, users: [], sessions: [], hostGrants: [], events: [] });

function load() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) return emptyDb();
  try {
    return { ...emptyDb(), ...JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) };
  } catch (err) {
    const backup = `${DB_FILE}.unreadable-${Date.now()}`;
    fs.copyFileSync(DB_FILE, backup);
    console.error(`[store] db.json could not be parsed (${err.message}). Original kept at ${backup}`);
    return emptyDb();
  }
}

const db = load();
let pending = null;

export function getDb() {
  return db;
}

export function writeNow() {
  const tmp = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_FILE);
}

export function save() {
  if (pending) return;
  pending = setTimeout(() => {
    pending = null;
    writeNow();
  }, 120);
}

export function flush() {
  if (!pending) return;
  clearTimeout(pending);
  pending = null;
  writeNow();
}
