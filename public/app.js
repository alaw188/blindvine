import { api, getToken, setToken, clearToken, connectStream, disconnectStream } from './api.js';
import { h, toast } from './ui.js';
import { renderLanding } from './views/landing.js';
import { renderAuth } from './views/auth.js';
import { renderLobby } from './views/lobby.js';
import { renderRoom } from './views/room.js';
import { renderProfile } from './views/profile.js';
import { renderAdmin } from './views/admin.js';

const HOST_BLIND_KEY = 'blind-tasting.hostBlind';

const state = {
  user: null,
  lobby: null,
  room: null,
  users: null,
  ui: {
    authTab: 'signin',
    roomId: null,
    roomTab: 'cellar',
    deskTab: 'table',
    openBags: new Set(),
    gradingBagId: null,
    bagPeeks: {},
    subPeeks: {},
    hostBlind: localStorage.getItem(HOST_BLIND_KEY) !== '0',
    draft: null,
    guessDrafts: {},
  },
};

let streamConnected = false;
let busy = false;
let again = false;

export function setHostBlind(value) {
  state.ui.hostBlind = value;
  localStorage.setItem(HOST_BLIND_KEY, value ? '1' : '0');
}

function resetRoomUi() {
  state.ui.roomId = null;
  state.ui.roomTab = 'cellar';
  state.ui.deskTab = 'table';
  state.ui.openBags = new Set();
  state.ui.gradingBagId = null;
  state.ui.bagPeeks = {};
  state.ui.subPeeks = {};
  state.ui.draft = null;
  state.ui.guessDrafts = {};
}

export function nav(path, replace = false) {
  if (location.pathname !== path) {
    if (replace) history.replaceState({}, '', path);
    else history.pushState({}, '', path);
  }
  render();
}

function link(path) {
  return (event) => {
    event.preventDefault();
    nav(path);
  };
}

async function signOut() {
  try {
    await api('/api/auth/signout', { method: 'POST' });
  } catch {
    /* the session is going away regardless */
  }
  clearToken();
  disconnectStream();
  streamConnected = false;
  state.user = null;
  state.lobby = null;
  state.room = null;
  state.users = null;
  resetRoomUi();
  nav('/');
}

function onStream(message) {
  if (message.scope === 'ready') return;
  if (message.scope === 'me') state.user = null;
  render();
}

function parseRoute() {
  const path = location.pathname.replace(/\/+$/, '') || '/';
  if (path.startsWith('/room/')) return { name: 'room', id: decodeURIComponent(path.slice(6)) };
  if (path === '/lobby') return { name: 'lobby' };
  if (path === '/profile') return { name: 'profile' };
  if (path === '/admin') return { name: 'admin' };
  if (path === '/enter') return { name: 'auth' };
  return { name: 'home' };
}

function shell(content) {
  const path = location.pathname;
  const navLink = (target, label) =>
    h(
      'a',
      {
        class: `navlink ${path.startsWith(target) ? 'active' : ''}`,
        href: target,
        onclick: link(target),
      },
      label,
    );

  return h(
    'div',
    { class: 'app' },
    h(
      'header',
      { class: 'topbar' },
      h('a', { class: 'wordmark', href: '/lobby', onclick: link('/lobby') }, 'Blind Tasting ', h('span', null, 'Club')),
      h(
        'nav',
        { class: 'topnav' },
        navLink('/lobby', 'Lobby'),
        state.user.isHeadAdmin && navLink('/admin', 'House'),
        navLink('/profile', 'Profile'),
      ),
      h(
        'div',
        { class: 'topbar-user' },
        h('span', null, state.user.name),
        h('button', { class: 'navlink', type: 'button', onclick: signOut }, 'Sign out'),
      ),
    ),
    h('main', { class: 'page' }, content),
  );
}

function errorView(err) {
  return h(
    'div',
    { class: 'stack' },
    h(
      'div',
      { class: 'page-head' },
      h('span', { class: 'eyebrow' }, 'Something went wrong'),
      h('h1', null, err.status === 403 || err.status === 404 ? 'This page is not available to you' : 'We hit a snag'),
      h('p', { class: 'muted' }, err.message),
    ),
    h(
      'div',
      null,
      h('a', { class: 'btn', href: '/lobby', onclick: link('/lobby') }, 'Back to the lobby'),
    ),
  );
}

async function buildView() {
  const ctx = { state, nav, refresh: () => render(), signOut, setHostBlind, dropDraft };
  let route = parseRoute();

  if (getToken()) {
    if (!state.user) {
      try {
        state.user = (await api('/api/me')).user;
      } catch {
        clearToken();
        disconnectStream();
        streamConnected = false;
      }
    }
    if (state.user && !streamConnected) {
      connectStream(onStream);
      streamConnected = true;
    }
  }

  if (!state.user) {
    if (route.name === 'auth') return renderAuth(ctx);
    if (route.name !== 'home') history.replaceState({}, '', '/');
    return renderLanding(ctx);
  }

  if (route.name === 'auth' || route.name === 'home') {
    history.replaceState({}, '', '/lobby');
    route = { name: 'lobby' };
  }

  if (route.name === 'room') {
    if (state.ui.roomId !== route.id) resetRoomUi();
    state.ui.roomId = route.id;
    state.room = await api(`/api/events/${encodeURIComponent(route.id)}?hostBlind=${state.ui.hostBlind ? 1 : 0}`);
    return shell(renderRoom(ctx));
  }

  if (route.name === 'profile') return shell(renderProfile(ctx));

  if (route.name === 'admin' && state.user.isHeadAdmin) {
    state.users = await api('/api/admin/users');
    return shell(renderAdmin(ctx));
  }

  state.lobby = await api('/api/lobby');
  return shell(renderLobby(ctx));
}

const droppedKeys = new Set();

export function dropDraft(...keys) {
  for (const key of keys) droppedKeys.add(key);
}

function captureFocus() {
  const active = document.activeElement;
  const key = active && active.dataset ? active.dataset.key : null;
  const values = {};
  document.querySelectorAll('#app [data-key]').forEach((el) => {
    if (el.tagName === 'SELECT') return;
    if (!droppedKeys.has(el.dataset.key)) values[el.dataset.key] = el.value;
  });
  let start = null;
  try {
    start = active && typeof active.selectionStart === 'number' ? active.selectionStart : null;
  } catch {
    start = null;
  }
  return { key, start, values, scrollY: window.scrollY };
}

function restoreFocus(snapshot) {
  for (const [key, value] of Object.entries(snapshot.values)) {
    const el = document.querySelector(`#app [data-key="${CSS.escape(key)}"]`);
    if (el && el.value !== value) el.value = value;
  }
  droppedKeys.clear();
  if (snapshot.key) {
    const el = document.querySelector(`#app [data-key="${CSS.escape(snapshot.key)}"]`);
    if (el) {
      el.focus({ preventScroll: true });
      if (snapshot.start !== null && typeof el.setSelectionRange === 'function') {
        try {
          el.setSelectionRange(snapshot.start, snapshot.start);
        } catch {
          /* not all input types support selection ranges */
        }
      }
    }
  }
  window.scrollTo(0, snapshot.scrollY);
}

export async function render() {
  if (busy) {
    again = true;
    return;
  }
  busy = true;
  const root = document.getElementById('app');
  try {
    const view = await buildView();
    const snapshot = captureFocus();
    root.replaceChildren(view);
    restoreFocus(snapshot);
  } catch (err) {
    console.error(err);
    const snapshot = captureFocus();
    root.replaceChildren(state.user ? shell(errorView(err)) : h('div', { class: 'loading' }, err.message));
    restoreFocus(snapshot);
  } finally {
    busy = false;
    if (again) {
      again = false;
      render();
    }
  }
}

window.addEventListener('popstate', () => render());

export { state, setToken, toast };
render();
