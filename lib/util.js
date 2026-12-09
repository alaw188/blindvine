import crypto from 'node:crypto';

export const now = () => new Date().toISOString();

export function uid(prefix = 'id') {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

// Ambiguous characters (0/O, 1/I/L) are left out so keys survive being read aloud.
const PIN_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function genPin(taken) {
  for (let attempt = 0; attempt < 500; attempt += 1) {
    const bytes = crypto.randomBytes(6);
    let pin = '';
    for (let i = 0; i < 6; i += 1) pin += PIN_ALPHABET[bytes[i] % PIN_ALPHABET.length];
    if (!taken.has(pin)) return pin;
  }
  throw new Error('Could not generate a unique room key');
}

export const normalizeEmail = (value) => String(value ?? '').trim().toLowerCase();

export const isValidEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

export const stripAccents = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
