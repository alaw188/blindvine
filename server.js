import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDb, save, flush } from './lib/store.js';
import { uid, genPin, normalizeEmail, isValidEmail, now } from './lib/util.js';
import { generateTastingNotes, aiStatus } from './lib/ai.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT || 3000);
const HEAD_ADMIN_EMAIL = normalizeEmail(process.env.HEAD_ADMIN_EMAIL || '');
const CATEGORIES = ['Red', 'White', 'Bubbles'];

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// ---------------------------------------------------------------- utilities

const cleanText = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const cleanNotes = (value, max) => String(value ?? '').replace(/\r\n/g, '\n').trim().slice(0, max);
const cleanName = (value) => cleanText(value, 60);

function send(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 512 * 1024) {
        reject(new HttpError(413, 'That request was too large.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new HttpError(400, 'The request body was not valid JSON.'));
      }
    });
    req.on('error', reject);
  });
}

// ---------------------------------------------------------------- live updates

const clients = new Set();

function push(client, payload) {
  try {
    client.res.write(`data: ${JSON.stringify(payload)}\n\n`);
  } catch {
    clients.delete(client);
  }
}

function notifyEvent(eventId) {
  const db = getDb();
  const event = db.events.find((e) => e.id === eventId);
  for (const client of clients) {
    const user = db.users.find((u) => u.id === client.userId);
    if (user && event && eventRole(event, user)) push(client, { scope: 'event', eventId });
  }
}

function notifyLobby() {
  for (const client of clients) push(client, { scope: 'lobby' });
}

function notifyUsers() {
  const db = getDb();
  for (const client of clients) {
    const user = db.users.find((u) => u.id === client.userId);
    if (user?.isHeadAdmin) push(client, { scope: 'users' });
  }
}

function notifyUser(userId) {
  for (const client of clients) {
    if (client.userId === userId) push(client, { scope: 'me' });
  }
}

// Structural change: refresh both the room and the lobby cards.
function touch(eventId) {
  notifyEvent(eventId);
  notifyLobby();
}

// ---------------------------------------------------------------- users

const publicUser = (user) => ({
  id: user.id,
  email: user.email,
  name: user.name,
  isHeadAdmin: Boolean(user.isHeadAdmin),
  canHost: Boolean(user.canHost || user.isHeadAdmin),
});

function currentUser(req, url) {
  const header = req.headers.authorization || '';
  const bearer = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const token = bearer || url.searchParams.get('token') || '';
  if (!token) return null;
  const db = getDb();
  const session = db.sessions.find((s) => s.token === token);
  if (!session) return null;
  const user = db.users.find((u) => u.id === session.userId);
  return user && !user.blocked ? user : null;
}

function requireUser(user) {
  if (!user) throw new HttpError(401, 'Please sign in to continue.');
  return user;
}

function createSession(userId) {
  const db = getDb();
  const token = uid('sess') + uid('');
  db.sessions.push({ token, userId, createdAt: now() });
  save();
  return token;
}

function applyHostGrants(user) {
  const db = getDb();
  const grantIndex = db.hostGrants.findIndex((g) => g.email === user.email);
  if (grantIndex !== -1) {
    user.canHost = true;
    db.hostGrants.splice(grantIndex, 1);
  }
}

function bootstrapHeadAdmin() {
  const db = getDb();
  if (!HEAD_ADMIN_EMAIL) {
    if (!db.users.some((u) => u.isHeadAdmin)) {
      console.warn('[setup] HEAD_ADMIN_EMAIL is not set — the first member to join becomes Head Admin.');
    }
    return;
  }
  const configured = db.users.find((u) => u.email === HEAD_ADMIN_EMAIL);
  if (configured && !configured.isHeadAdmin) {
    configured.isHeadAdmin = true;
    save();
  }
}

// ---------------------------------------------------------------- events

const isMember = (event, userId) => event.members.some((m) => m.userId === userId);

function eventRole(event, user) {
  if (!user) return null;
  if (event.hostId === user.id) return 'host';
  if (isMember(event, user.id)) return 'guest';
  if (user.isHeadAdmin) return 'headadmin';
  return null;
}

function getEventOr404(id) {
  const event = getDb().events.find((e) => e.id === id);
  if (!event) throw new HttpError(404, 'That tasting night no longer exists.');
  return event;
}

function requireEventAccess(event, user) {
  const role = eventRole(event, user);
  if (!role) throw new HttpError(403, 'You need the room key to enter this tasting night.');
  return role;
}

function requireMember(event, user) {
  if (!isMember(event, user.id)) {
    throw new HttpError(403, 'Join this tasting night with its room key first.');
  }
}

function requireHostControl(event, user) {
  if (!user.isHeadAdmin && event.hostId !== user.id) {
    throw new HttpError(403, 'Only the host of this night, or the Head Admin, can do that.');
  }
}

function orderBags(event) {
  const byId = new Map(event.bags.map((bag) => [bag.id, bag]));
  const ordered = [];
  for (const id of event.bagOrder || []) {
    const bag = byId.get(id);
    if (bag) {
      ordered.push(bag);
      byId.delete(id);
    }
  }
  const rest = [...byId.values()].sort((a, b) => a.number - b.number);
  return [...ordered, ...rest];
}

function syncBagOrder(event) {
  event.bagOrder = orderBags(event).map((bag) => bag.id);
}

function retag(event) {
  const byUser = new Map();
  for (const submission of event.submissions) {
    if (!byUser.has(submission.userId)) byUser.set(submission.userId, []);
    byUser.get(submission.userId).push(submission);
  }
  for (const [userId, subs] of byUser) {
    subs.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    const base = event.tagBases?.[userId] || 'Guest';
    subs.forEach((submission, index) => {
      submission.tag = `${base} ${index + 1}`;
    });
  }
}

function ensureTagBase(event, user) {
  if (!event.tagBases) event.tagBases = {};
  if (event.tagBases[user.id]) return;
  const taken = new Set(
    Object.entries(event.tagBases)
      .filter(([id]) => id !== user.id)
      .map(([, base]) => base.toLowerCase()),
  );
  let base = user.name;
  if (taken.has(base.toLowerCase())) {
    const initial = (user.email.split('@')[0][0] || 'x').toUpperCase();
    base = `${user.name} ${initial}`;
    let suffix = 2;
    while (taken.has(base.toLowerCase())) {
      base = `${user.name} ${initial}${suffix}`;
      suffix += 1;
    }
  }
  event.tagBases[user.id] = base;
}

const wineOf = (submission) => ({
  wineName: submission.wineName,
  producer: submission.producer,
  vintage: submission.vintage,
  category: submission.category,
  varietals: submission.varietals,
  region: submission.region,
  notes: submission.notes,
});

function summarize(event, user) {
  const db = getDb();
  const host = db.users.find((u) => u.id === event.hostId);
  return {
    id: event.id,
    name: event.name,
    date: event.date,
    pin: event.pin,
    hostId: event.hostId,
    hostName: host?.name || 'Former member',
    createdAt: event.createdAt,
    memberCount: event.members.length,
    bagCount: event.bags.length,
    revealedCount: event.bags.filter((bag) => bag.revealed).length,
    myRole: event.hostId === user.id ? 'host' : isMember(event, user.id) ? 'guest' : 'headadmin',
  };
}

function buildEventView(event, user, role, hostBlind) {
  const db = getDb();
  const isHostLevel = role === 'host' || role === 'headadmin';
  const usersById = new Map(db.users.map((u) => [u.id, u]));
  const subsById = new Map(event.submissions.map((s) => [s.id, s]));
  const host = usersById.get(event.hostId);
  const memberIds = event.members.map((m) => m.userId);
  const orderedBags = orderBags(event);

  const bags = orderedBags
    .map((bag, index) => {
      const submission = subsById.get(bag.submissionId);
      if (!submission) return null;
      const isMine = submission.userId === user.id;
      const wineVisible = bag.revealed || isMine || (isHostLevel && !hostBlind);
      const guessMap = event.guesses[bag.id] || {};
      const scoreMap = event.scores[bag.id] || {};

      const view = {
        id: bag.id,
        number: bag.number,
        seq: index + 1,
        category: submission.category,
        locked: Boolean(bag.locked),
        revealed: Boolean(bag.revealed),
        isMine,
        ownerView: isMine && !bag.revealed,
        masked: !wineVisible,
        tag: bag.revealed || isMine || isHostLevel ? submission.tag : null,
        wine: wineVisible ? wineOf(submission) : null,
        myGuess: guessMap[user.id]?.text || '',
        myGuessAt: guessMap[user.id]?.updatedAt || null,
      };

      if (bag.revealed || isHostLevel) {
        view.guesses = memberIds.map((memberId) => {
          const member = usersById.get(memberId);
          const guess = guessMap[memberId];
          const isOwner = submission.userId === memberId;
          return {
            userId: memberId,
            name: member?.name || 'Former member',
            text: guess?.text || '',
            hasGuess: Boolean(guess),
            updatedAt: guess?.updatedAt || null,
            isOwner,
            points: isOwner ? null : scoreMap[memberId] ?? null,
          };
        });
      }
      return view;
    })
    .filter(Boolean);

  const scoreboard = memberIds
    .map((memberId) => {
      const member = usersById.get(memberId);
      const cells = orderedBags.map((bag) => {
        const submission = subsById.get(bag.submissionId);
        const isOwner = submission?.userId === memberId;
        const points = event.scores[bag.id]?.[memberId];
        const ownerVisible = bag.revealed || isHostLevel;
        return {
          bagId: bag.id,
          number: bag.number,
          isOwner: ownerVisible ? isOwner : false,
          points: isOwner ? null : points ?? null,
        };
      });
      const total = cells.reduce((sum, cell) => sum + (cell.points || 0), 0);
      return {
        userId: memberId,
        name: member?.name || 'Former member',
        isHost: memberId === event.hostId,
        total,
        cells,
      };
    })
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));

  let rank = 0;
  let previous = null;
  scoreboard.forEach((row, index) => {
    if (previous === null || row.total !== previous) rank = index + 1;
    row.rank = rank;
    previous = row.total;
  });

  const submissions = event.submissions
    .filter((submission) => isHostLevel || submission.userId === user.id)
    .map((submission) => {
      const bag = event.bags.find((b) => b.submissionId === submission.id);
      const isMine = submission.userId === user.id;
      const wineVisible = isMine || Boolean(bag?.revealed) || (isHostLevel && !hostBlind);
      return {
        id: submission.id,
        userId: submission.userId,
        tag: submission.tag,
        category: submission.category,
        createdAt: submission.createdAt,
        bagId: bag?.id || null,
        bagNumber: bag?.number ?? null,
        revealed: Boolean(bag?.revealed),
        masked: !wineVisible,
        wine: wineVisible ? wineOf(submission) : null,
      };
    });

  const members = event.members.map((member) => {
    const memberUser = usersById.get(member.userId);
    return {
      userId: member.userId,
      name: memberUser?.name || 'Former member',
      email: isHostLevel ? memberUser?.email || '' : undefined,
      joinedAt: member.joinedAt,
      isHost: member.userId === event.hostId,
      submissions: event.submissions.filter((s) => s.userId === member.userId).length,
    };
  });

  return {
    event: {
      id: event.id,
      name: event.name,
      date: event.date,
      pin: event.pin,
      hostId: event.hostId,
      hostName: host?.name || 'Former member',
      createdAt: event.createdAt,
    },
    me: { id: user.id, role, isHostLevel, isMember: isMember(event, user.id) },
    members,
    submissions,
    bags,
    scoreboard,
    ai: aiStatus(),
  };
}

// ---------------------------------------------------------------- routing

const routes = [];

function route(method, pattern, handler) {
  routes.push({ method, parts: pattern.split('/').filter(Boolean), handler });
}

function matchRoute(method, pathname) {
  const segments = pathname.split('/').filter(Boolean);
  for (const candidate of routes) {
    if (candidate.method !== method || candidate.parts.length !== segments.length) continue;
    const params = {};
    let matched = true;
    for (let i = 0; i < segments.length; i += 1) {
      const part = candidate.parts[i];
      if (part.startsWith(':')) params[part.slice(1)] = decodeURIComponent(segments[i]);
      else if (part !== segments[i]) {
        matched = false;
        break;
      }
    }
    if (matched) return { handler: candidate.handler, params };
  }
  return null;
}

// ---------------------------------------------------------------- auth routes

route('GET', '/api/me', ({ user }) => {
  requireUser(user);
  return { user: publicUser(user) };
});

route('POST', '/api/auth/signin', ({ body }) => {
  const email = normalizeEmail(body.email);
  if (!isValidEmail(email)) throw new HttpError(400, 'Please enter a valid email address.');
  const user = getDb().users.find((u) => u.email === email);
  if (!user) {
    throw new HttpError(404, 'No profile found for that email. Join the club to create one.');
  }
  if (user.blocked) throw new HttpError(403, 'This profile has been blocked by the Head Admin.');
  return { token: createSession(user.id), user: publicUser(user) };
});

route('POST', '/api/auth/signup', ({ body }) => {
  const email = normalizeEmail(body.email);
  const name = cleanName(body.name);
  if (!isValidEmail(email)) throw new HttpError(400, 'Please enter a valid email address.');
  if (!name) throw new HttpError(400, 'Please tell us your name — it labels your bottles.');

  const db = getDb();
  let user = db.users.find((u) => u.email === email);
  if (user) {
    if (user.blocked) throw new HttpError(403, 'This profile has been blocked by the Head Admin.');
    return { token: createSession(user.id), user: publicUser(user), existing: true };
  }

  const noHeadAdminYet = !db.users.some((u) => u.isHeadAdmin);
  user = {
    id: uid('usr'),
    email,
    name,
    isHeadAdmin: Boolean(HEAD_ADMIN_EMAIL ? email === HEAD_ADMIN_EMAIL : noHeadAdminYet),
    canHost: false,
    blocked: false,
    createdAt: now(),
  };
  applyHostGrants(user);
  db.users.push(user);
  save();
  return { token: createSession(user.id), user: publicUser(user), existing: false };
});

route('POST', '/api/auth/signout', ({ user, req }) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const db = getDb();
  const index = db.sessions.findIndex((s) => s.token === token);
  if (index !== -1) {
    db.sessions.splice(index, 1);
    save();
  }
  if (user) notifyUser(user.id);
  return { ok: true };
});

route('PATCH', '/api/profile', ({ user, body }) => {
  requireUser(user);
  const name = cleanName(body.name);
  if (!name) throw new HttpError(400, 'Your name cannot be empty.');
  if (name === user.name) return { user: publicUser(user) };

  user.name = name;
  const db = getDb();
  for (const event of db.events) {
    if (!event.submissions.some((s) => s.userId === user.id)) continue;
    delete event.tagBases?.[user.id];
    ensureTagBase(event, user);
    retag(event);
    notifyEvent(event.id);
  }
  save();
  notifyLobby();
  return { user: publicUser(user) };
});

// ---------------------------------------------------------------- lobby & events

route('GET', '/api/lobby', ({ user }) => {
  requireUser(user);
  const db = getDb();
  const mine = [];
  const others = [];
  for (const event of db.events) {
    if (event.hostId === user.id) mine.push(summarize(event, user));
    else if (isMember(event, user.id) || user.isHeadAdmin) others.push(summarize(event, user));
  }
  const byDate = (a, b) => String(a.date).localeCompare(String(b.date)) || a.createdAt.localeCompare(b.createdAt);
  mine.sort(byDate);
  others.sort(byDate);
  return { mine, others, canHost: Boolean(user.canHost || user.isHeadAdmin), ai: aiStatus() };
});

route('POST', '/api/events', ({ user, body }) => {
  requireUser(user);
  if (!user.canHost && !user.isHeadAdmin) {
    throw new HttpError(403, 'The Head Admin has not approved you to host tasting nights yet.');
  }
  const name = cleanText(body.name, 80);
  const date = cleanText(body.date, 40);
  if (!name) throw new HttpError(400, 'Give the night a name.');
  if (!date) throw new HttpError(400, 'Pick a date for the night.');

  const db = getDb();
  const event = {
    id: uid('evt'),
    name,
    date,
    pin: genPin(new Set(db.events.map((e) => e.pin))),
    hostId: user.id,
    createdAt: now(),
    members: [{ userId: user.id, joinedAt: now() }],
    submissions: [],
    bags: [],
    bagOrder: [],
    tagBases: {},
    guesses: {},
    scores: {},
  };
  db.events.push(event);
  save();
  touch(event.id);
  return { event: summarize(event, user) };
});

route('POST', '/api/events/join', ({ user, body }) => {
  requireUser(user);
  const pin = cleanText(body.pin, 12).toUpperCase();
  const event = getDb().events.find((e) => e.pin === pin);
  if (!event) throw new HttpError(404, 'No tasting night matches that room key.');
  if (!isMember(event, user.id)) {
    event.members.push({ userId: user.id, joinedAt: now() });
    save();
    touch(event.id);
  }
  return { eventId: event.id };
});

route('GET', '/api/events/:id', ({ params, user, url }) => {
  requireUser(user);
  const event = getEventOr404(params.id);
  const role = requireEventAccess(event, user);
  const hostBlind = url.searchParams.get('hostBlind') !== '0';
  return buildEventView(event, user, role, hostBlind);
});

route('DELETE', '/api/events/:id', ({ params, user }) => {
  requireUser(user);
  const db = getDb();
  const event = getEventOr404(params.id);
  requireHostControl(event, user);
  db.events.splice(
    db.events.findIndex((e) => e.id === event.id),
    1,
  );
  save();
  for (const client of clients) push(client, { scope: 'event', eventId: event.id });
  notifyLobby();
  return { ok: true };
});

route('POST', '/api/events/:id/refresh-pin', ({ params, user }) => {
  requireUser(user);
  const db = getDb();
  const event = getEventOr404(params.id);
  requireHostControl(event, user);
  const taken = new Set(db.events.filter((e) => e.id !== event.id).map((e) => e.pin));
  event.pin = genPin(taken);
  save();
  touch(event.id);
  return { pin: event.pin };
});

// ---------------------------------------------------------------- members

route('POST', '/api/events/:id/members/:userId/remove', ({ params, user }) => {
  requireUser(user);
  const event = getEventOr404(params.id);
  requireHostControl(event, user);
  if (params.userId === event.hostId) {
    throw new HttpError(400, 'The host cannot be removed from their own night.');
  }
  const memberIndex = event.members.findIndex((m) => m.userId === params.userId);
  if (memberIndex === -1) throw new HttpError(404, 'That guest is not in this room.');

  event.members.splice(memberIndex, 1);
  for (const bag of event.bags) {
    delete event.guesses[bag.id]?.[params.userId];
    delete event.scores[bag.id]?.[params.userId];
  }
  save();
  touch(event.id);
  return { ok: true };
});

// ---------------------------------------------------------------- submissions

route('POST', '/api/events/:id/tasting-notes', async ({ params, user, body }) => {
  requireUser(user);
  const event = getEventOr404(params.id);
  requireEventAccess(event, user);
  requireMember(event, user);

  const wineName = cleanText(body.wineName, 120);
  const producer = cleanText(body.producer, 120);
  const vintage = cleanText(body.vintage, 20);
  const category = CATEGORIES.includes(body.category) ? body.category : null;
  if (!wineName && !producer) throw new HttpError(400, 'Enter the wine name or producer first.');
  if (!category) throw new HttpError(400, 'Choose a category first.');

  return generateTastingNotes({ wineName, producer, vintage, category });
});

route('POST', '/api/events/:id/submissions', ({ params, user, body }) => {
  requireUser(user);
  const event = getEventOr404(params.id);
  requireEventAccess(event, user);
  requireMember(event, user);

  const wineName = cleanText(body.wineName, 120);
  const producer = cleanText(body.producer, 120);
  const vintage = cleanText(body.vintage, 20) || 'NV';
  const category = CATEGORIES.includes(body.category) ? body.category : null;
  const varietals = cleanText(body.varietals, 200);
  const region = cleanText(body.region, 200);
  const notes = cleanNotes(body.notes, 2000);

  if (!wineName) throw new HttpError(400, 'Enter the wine name.');
  if (!category) throw new HttpError(400, 'Choose a category.');

  event.submissions.push({
    id: uid('sub'),
    userId: user.id,
    tag: '',
    wineName,
    producer,
    vintage,
    category,
    varietals,
    region,
    notes,
    createdAt: now(),
  });
  ensureTagBase(event, user);
  retag(event);
  save();
  touch(event.id);
  return { ok: true };
});

route('DELETE', '/api/events/:id/submissions/:submissionId', ({ params, user }) => {
  requireUser(user);
  const event = getEventOr404(params.id);
  const role = requireEventAccess(event, user);
  const index = event.submissions.findIndex((s) => s.id === params.submissionId);
  if (index === -1) throw new HttpError(404, 'That bottle is no longer listed.');

  const submission = event.submissions[index];
  const bag = event.bags.find((b) => b.submissionId === submission.id);
  const isHostLevel = role === 'host' || role === 'headadmin';
  if (!isHostLevel) {
    if (submission.userId !== user.id) throw new HttpError(403, 'That bottle is not yours.');
    if (bag) throw new HttpError(400, 'The host has already bagged this bottle.');
  }

  if (bag) removeBag(event, bag.id);
  event.submissions.splice(index, 1);
  retag(event);
  save();
  touch(event.id);
  return { ok: true };
});

route('GET', '/api/events/:id/submissions/:submissionId/wine', ({ params, user }) => {
  requireUser(user);
  const event = getEventOr404(params.id);
  requireHostControl(event, user);
  const submission = event.submissions.find((s) => s.id === params.submissionId);
  if (!submission) throw new HttpError(404, 'That bottle is no longer listed.');
  return { wine: wineOf(submission) };
});

// ---------------------------------------------------------------- bags

function removeBag(event, bagId) {
  const index = event.bags.findIndex((b) => b.id === bagId);
  if (index === -1) return;
  event.bags.splice(index, 1);
  delete event.guesses[bagId];
  delete event.scores[bagId];
  syncBagOrder(event);
}

function getBagOr404(event, bagId) {
  const bag = event.bags.find((b) => b.id === bagId);
  if (!bag) throw new HttpError(404, 'That bag is no longer on the table.');
  return bag;
}

route('POST', '/api/events/:id/bags', ({ params, user, body }) => {
  requireUser(user);
  const event = getEventOr404(params.id);
  requireHostControl(event, user);

  const submission = event.submissions.find((s) => s.id === body.submissionId);
  if (!submission) throw new HttpError(404, 'That bottle is no longer listed.');
  if (event.bags.some((b) => b.submissionId === submission.id)) {
    throw new HttpError(400, 'That bottle already has a bag number.');
  }

  const number = Number.parseInt(body.number, 10);
  if (!Number.isInteger(number) || number < 1 || number > 999) {
    throw new HttpError(400, 'Bag numbers run from 1 to 999.');
  }
  if (event.bags.some((b) => b.number === number)) {
    throw new HttpError(400, `Bag #${number} is already taken.`);
  }

  event.bags.push({ id: uid('bag'), submissionId: submission.id, number, locked: false, revealed: false });
  syncBagOrder(event);
  save();
  touch(event.id);
  return { ok: true };
});

route('DELETE', '/api/events/:id/bags/:bagId', ({ params, user }) => {
  requireUser(user);
  const event = getEventOr404(params.id);
  requireHostControl(event, user);
  getBagOr404(event, params.bagId);
  removeBag(event, params.bagId);
  save();
  touch(event.id);
  return { ok: true };
});

route('POST', '/api/events/:id/bags/reorder', ({ params, user, body }) => {
  requireUser(user);
  const event = getEventOr404(params.id);
  requireHostControl(event, user);
  const ids = orderBags(event).map((bag) => bag.id);
  const index = ids.indexOf(body.bagId);
  if (index === -1) throw new HttpError(404, 'That bag is no longer on the table.');
  const target = body.direction === 'up' ? index - 1 : index + 1;
  if (target >= 0 && target < ids.length) {
    [ids[index], ids[target]] = [ids[target], ids[index]];
    event.bagOrder = ids;
    save();
    touch(event.id);
  }
  return { ok: true };
});

route('POST', '/api/events/:id/bags/reveal-all', ({ params, user }) => {
  requireUser(user);
  const event = getEventOr404(params.id);
  requireHostControl(event, user);
  for (const bag of event.bags) bag.revealed = true;
  save();
  touch(event.id);
  return { ok: true };
});

route('POST', '/api/events/:id/bags/:bagId/lock', ({ params, user, body }) => {
  requireUser(user);
  const event = getEventOr404(params.id);
  requireHostControl(event, user);
  const bag = getBagOr404(event, params.bagId);
  bag.locked = Boolean(body.locked);
  save();
  notifyEvent(event.id);
  return { ok: true };
});

route('POST', '/api/events/:id/bags/:bagId/reveal', ({ params, user, body }) => {
  requireUser(user);
  const event = getEventOr404(params.id);
  requireHostControl(event, user);
  const bag = getBagOr404(event, params.bagId);
  bag.revealed = Boolean(body.revealed);
  save();
  notifyEvent(event.id);
  return { ok: true };
});

route('GET', '/api/events/:id/bags/:bagId/wine', ({ params, user }) => {
  requireUser(user);
  const event = getEventOr404(params.id);
  requireHostControl(event, user);
  const bag = getBagOr404(event, params.bagId);
  const submission = event.submissions.find((s) => s.id === bag.submissionId);
  if (!submission) throw new HttpError(404, 'That bottle is no longer listed.');
  return { wine: wineOf(submission) };
});

route('POST', '/api/events/:id/bags/:bagId/guess', ({ params, user, body }) => {
  requireUser(user);
  const event = getEventOr404(params.id);
  requireEventAccess(event, user);
  requireMember(event, user);

  const bag = getBagOr404(event, params.bagId);
  const submission = event.submissions.find((s) => s.id === bag.submissionId);
  if (submission?.userId === user.id) {
    throw new HttpError(400, 'This is your own bottle — no points are awarded for it.');
  }
  if (bag.locked) throw new HttpError(403, 'Guessing is locked for this bag.');

  const text = cleanNotes(body.text, 400);
  if (!event.guesses[bag.id]) event.guesses[bag.id] = {};
  if (!text) delete event.guesses[bag.id][user.id];
  else event.guesses[bag.id][user.id] = { text, updatedAt: now() };

  save();
  notifyEvent(event.id);
  return { ok: true };
});

route('POST', '/api/events/:id/bags/:bagId/score', ({ params, user, body }) => {
  requireUser(user);
  const event = getEventOr404(params.id);
  requireHostControl(event, user);
  const bag = getBagOr404(event, params.bagId);
  const submission = event.submissions.find((s) => s.id === bag.submissionId);
  const targetId = body.userId;
  if (!isMember(event, targetId)) throw new HttpError(404, 'That guest is not in this room.');
  if (submission?.userId === targetId) {
    throw new HttpError(400, 'The owner of a bottle never scores on it.');
  }

  const points = body.points === null ? null : Number(body.points);
  if (points !== null && ![0, 1, 2].includes(points)) {
    throw new HttpError(400, 'Points must be 0, 1 or 2.');
  }

  if (!event.scores[bag.id]) event.scores[bag.id] = {};
  if (points === null) delete event.scores[bag.id][targetId];
  else event.scores[bag.id][targetId] = points;

  save();
  notifyEvent(event.id);
  return { ok: true };
});

// ---------------------------------------------------------------- head admin

function requireHeadAdmin(user) {
  requireUser(user);
  if (!user.isHeadAdmin) throw new HttpError(403, 'Only the Head Admin can do that.');
}

route('GET', '/api/admin/users', ({ user }) => {
  requireHeadAdmin(user);
  const db = getDb();
  return {
    users: db.users.map((u) => ({
      ...publicUser(u),
      blocked: Boolean(u.blocked),
      createdAt: u.createdAt,
      nightsHosted: db.events.filter((e) => e.hostId === u.id).length,
    })),
    grants: db.hostGrants,
  };
});

route('POST', '/api/admin/hosts', ({ user, body }) => {
  requireHeadAdmin(user);
  const email = normalizeEmail(body.email);
  if (!isValidEmail(email)) throw new HttpError(400, 'Please enter a valid email address.');

  const db = getDb();
  const existing = db.users.find((u) => u.email === email);
  if (existing) {
    existing.canHost = true;
  } else if (!db.hostGrants.some((g) => g.email === email)) {
    db.hostGrants.push({ email, grantedAt: now(), grantedBy: user.id });
  }
  save();
  notifyUsers();
  if (existing) notifyUser(existing.id);
  return { ok: true };
});

route('DELETE', '/api/admin/hosts/:email', ({ params, user }) => {
  requireHeadAdmin(user);
  const email = normalizeEmail(params.email);
  const db = getDb();
  const existing = db.users.find((u) => u.email === email);
  if (existing) {
    if (existing.isHeadAdmin) throw new HttpError(400, 'The Head Admin always keeps hosting rights.');
    existing.canHost = false;
  }
  db.hostGrants = db.hostGrants.filter((g) => g.email !== email);
  save();
  notifyUsers();
  if (existing) notifyUser(existing.id);
  return { ok: true };
});

route('POST', '/api/admin/users/:userId/block', ({ params, user, body }) => {
  requireHeadAdmin(user);
  if (params.userId === user.id) throw new HttpError(400, 'You cannot block yourself.');
  const db = getDb();
  const target = db.users.find((u) => u.id === params.userId);
  if (!target) throw new HttpError(404, 'No such member.');
  if (target.isHeadAdmin) throw new HttpError(400, 'The Head Admin cannot be blocked.');

  target.blocked = Boolean(body.blocked);
  if (target.blocked) db.sessions = db.sessions.filter((s) => s.userId !== target.id);
  save();
  notifyUsers();
  notifyUser(target.id);
  return { ok: true };
});

route('DELETE', '/api/admin/users/:userId', ({ params, user }) => {
  requireHeadAdmin(user);
  if (params.userId === user.id) throw new HttpError(400, 'You cannot remove yourself from the house.');
  const db = getDb();
  const index = db.users.findIndex((u) => u.id === params.userId);
  if (index === -1) throw new HttpError(404, 'No such member.');
  const target = db.users[index];
  if (target.isHeadAdmin) throw new HttpError(400, 'The Head Admin cannot be removed.');

  db.users.splice(index, 1);
  db.sessions = db.sessions.filter((s) => s.userId !== target.id);
  db.hostGrants = db.hostGrants.filter((g) => g.email !== target.email);
  for (const event of db.events) {
    const touched = event.members.some((m) => m.userId === target.id);
    event.members = event.members.filter((m) => m.userId !== target.id);
    for (const bag of event.bags) {
      delete event.guesses[bag.id]?.[target.id];
      delete event.scores[bag.id]?.[target.id];
    }
    if (touched) notifyEvent(event.id);
  }
  save();
  notifyUsers();
  notifyLobby();
  return { ok: true };
});

// ---------------------------------------------------------------- http plumbing

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function serveStatic(req, res, url) {
  const requested = decodeURIComponent(url.pathname);
  const resolved = path.normalize(path.join(PUBLIC_DIR, requested));
  if (!resolved.startsWith(PUBLIC_DIR)) {
    res.writeHead(403).end('Forbidden');
    return;
  }

  let file = resolved;
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    if (path.extname(requested)) {
      res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
      return;
    }
    file = path.join(PUBLIC_DIR, 'index.html');
  }

  res.writeHead(200, {
    'content-type': MIME[path.extname(file)] || 'application/octet-stream',
    'cache-control': 'no-cache',
  });
  fs.createReadStream(file).pipe(res);
}

function handleStream(req, res, url) {
  const user = currentUser(req, url);
  if (!user) {
    send(res, 401, { error: 'Please sign in to continue.' });
    return;
  }
  res.writeHead(200, {
    'content-type': 'text/event-stream',
    'cache-control': 'no-cache',
    connection: 'keep-alive',
  });
  res.write('data: {"scope":"ready"}\n\n');

  const client = { res, userId: user.id };
  clients.add(client);
  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
      clients.delete(client);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    clients.delete(client);
  });
}

async function handleApi(req, res, url) {
  if (url.pathname === '/api/stream') return handleStream(req, res, url);

  const match = matchRoute(req.method, url.pathname);
  if (!match) return send(res, 404, { error: 'Unknown endpoint.' });

  try {
    const user = currentUser(req, url);
    const body = ['POST', 'PATCH', 'PUT'].includes(req.method) ? await readBody(req) : {};
    const payload = await match.handler({ req, res, url, params: match.params, user, body });
    if (!res.writableEnded) send(res, 200, payload ?? { ok: true });
  } catch (err) {
    if (err instanceof HttpError) return send(res, err.status, { error: err.message });
    console.error('[api]', err);
    send(res, 500, { error: 'Something went wrong on our side.' });
  }
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (url.pathname.startsWith('/api/')) return handleApi(req, res, url);
  return serveStatic(req, res, url);
});

bootstrapHeadAdmin();

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    flush();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 500).unref();
  });
}

server.listen(PORT, () => {
  const status = aiStatus();
  console.log(`Blind Wine Tasting Dinner running at http://localhost:${PORT}`);
  console.log(
    status.configured
      ? `[ai] tasting notes powered by ${status.provider}`
      : '[ai] no AI key configured — tasting notes fall back to the house reference list',
  );
});
