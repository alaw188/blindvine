import { h, toast, confirmDialog, formatDate, copyText, plural } from '../ui.js';
import { api } from '../api.js';

const ROLE_LABEL = { host: 'You host', guest: 'Guest', headadmin: 'Head Admin' };
const ROLE_BADGE = { host: 'badge-burgundy', guest: 'badge-gold', headadmin: 'badge-dark' };

export function renderLobby({ state, nav, refresh, dropDraft }) {
  const { mine, others, canHost } = state.lobby;
  const isHeadAdmin = state.user.isHeadAdmin;

  const joinError = h('p', { class: 'error-text', role: 'alert' });

  async function join(event) {
    event.preventDefault();
    const pin = event.currentTarget.querySelector('[name="pin"]').value.trim().toUpperCase();
    joinError.textContent = '';
    try {
      const { eventId } = await api('/api/events/join', { method: 'POST', body: { pin } });
      nav(`/room/${eventId}`);
    } catch (err) {
      joinError.textContent = err.message;
    }
  }

  async function createNight(event) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      const { event: created } = await api('/api/events', {
        method: 'POST',
        body: {
          name: form.querySelector('[name="name"]').value,
          date: form.querySelector('[name="date"]').value,
        },
      });
      dropDraft('lobby.name', 'lobby.date');
      toast(`“${created.name}” is open. Room key ${created.pin}`);
      refresh();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function refreshKey(night) {
    try {
      const { pin } = await api(`/api/events/${night.id}/refresh-pin`, { method: 'POST' });
      toast(`New room key for “${night.name}”: ${pin}`);
      refresh();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function deleteNight(night) {
    const confirmed = await confirmDialog({
      title: `Delete “${night.name}”?`,
      message: 'Every bottle, guess and score in this night will be removed. This cannot be undone.',
      confirmLabel: 'Delete night',
      danger: true,
    });
    if (!confirmed) return;
    try {
      await api(`/api/events/${night.id}`, { method: 'DELETE' });
      toast('The night has been deleted.');
      refresh();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  function nightCard(night) {
    const canManage = night.myRole === 'host' || isHeadAdmin;
    return h(
      'article',
      { class: 'night' },
      h(
        'div',
        { class: 'spread' },
        h(
          'div',
          null,
          h('h3', null, night.name),
          h(
            'div',
            { class: 'night-meta' },
            h('span', null, formatDate(night.date)),
            h('span', null, `Hosted by ${night.hostName}`),
            h('span', null, plural(night.memberCount, 'guest')),
            h('span', null, plural(night.bagCount, 'bag')),
            night.revealedCount > 0 && h('span', null, `${night.revealedCount} revealed`),
          ),
        ),
        h('span', { class: `badge ${ROLE_BADGE[night.myRole]}` }, ROLE_LABEL[night.myRole]),
      ),
      h(
        'div',
        { class: 'night-actions' },
        h(
          'button',
          { class: 'key-chip', type: 'button', title: 'Copy the room key', onclick: () => copyText(night.pin) },
          night.pin,
        ),
        h('button', { class: 'btn btn-sm', type: 'button', onclick: () => nav(`/room/${night.id}`) }, 'Enter'),
        canManage &&
          h(
            'button',
            { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => refreshKey(night) },
            'Refresh key',
          ),
        canManage &&
          h(
            'button',
            { class: 'btn btn-danger btn-sm', type: 'button', onclick: () => deleteNight(night) },
            'Delete',
          ),
      ),
    );
  }

  return h(
    'div',
    { class: 'stack' },
    h(
      'div',
      { class: 'page-head' },
      h('span', { class: 'eyebrow' }, 'The lobby'),
      h('h1', null, 'Your nights'),
      h(
        'p',
        { class: 'muted' },
        'Nights you host, and the nights you have joined. A night stays private until you have its room key.',
      ),
    ),

    h(
      'div',
      { class: 'lobby-grid' },
      h(
        'div',
        { class: 'stack' },
        h(
          'section',
          null,
          h(
            'div',
            { class: 'section-head' },
            h('h2', null, 'Hosted by you'),
            h('span', { class: 'muted' }, plural(mine.length, 'night')),
          ),
          mine.length
            ? h('div', { class: 'night-list' }, mine.map(nightCard))
            : h(
                'div',
                { class: 'empty' },
                canHost
                  ? 'You are not hosting anything yet. Open a night from the panel on the right.'
                  : 'You are not hosting anything yet. The Head Admin can approve your email for hosting.',
              ),
        ),
        h(
          'section',
          null,
          h(
            'div',
            { class: 'section-head' },
            h('h2', null, 'Hosted by others'),
            h('span', { class: 'muted' }, plural(others.length, 'night')),
          ),
          others.length
            ? h('div', { class: 'night-list' }, others.map(nightCard))
            : h('div', { class: 'empty' }, 'Nothing here yet. Enter a room key to join a night.'),
        ),
      ),

      h(
        'div',
        { class: 'stack' },
        h(
          'section',
          { class: 'card' },
          h('span', { class: 'eyebrow' }, 'Join a night'),
          h('h2', { style: 'font-size:1.7rem;margin:0.4rem 0 1rem' }, 'Enter the room key'),
          h(
            'form',
            { class: 'stack', onsubmit: join },
            h(
              'label',
              { class: 'field' },
              h('span', { class: 'label' }, 'Six-character key'),
              h('input', {
                class: 'input input-pin',
                name: 'pin',
                dataset: { key: 'lobby.pin' },
                maxlength: 6,
                placeholder: 'ABC123',
                autocomplete: 'off',
                required: true,
              }),
            ),
            joinError,
            h('button', { class: 'btn btn-block', type: 'submit' }, 'Enter the room'),
          ),
        ),

        canHost
          ? h(
              'section',
              { class: 'card' },
              h('span', { class: 'eyebrow' }, 'Host'),
              h('h2', { style: 'font-size:1.7rem;margin:0.4rem 0 1rem' }, 'Open a tasting night'),
              h(
                'form',
                { class: 'stack', onsubmit: createNight },
                h(
                  'label',
                  { class: 'field' },
                  h('span', { class: 'label' }, 'Event name'),
                  h('input', {
                    class: 'input',
                    name: 'name',
                    dataset: { key: 'lobby.name' },
                    maxlength: 80,
                    placeholder: 'Winter Cellar',
                    required: true,
                  }),
                ),
                h(
                  'label',
                  { class: 'field' },
                  h('span', { class: 'label' }, 'Date'),
                  h('input', { class: 'input', name: 'date', type: 'date', dataset: { key: 'lobby.date' }, required: true }),
                ),
                h('p', { class: 'hint' }, 'A unique six-character room key is generated for you automatically.'),
                h('button', { class: 'btn btn-block', type: 'submit' }, 'Create night'),
              ),
            )
          : h(
              'section',
              { class: 'card-quiet' },
              h('span', { class: 'eyebrow' }, 'Hosting'),
              h(
                'p',
                { class: 'muted', style: 'margin-top:0.5rem' },
                'Only members approved by the Head Admin can open a tasting night. Ask them to approve ',
                h('strong', null, state.user.email),
                '.',
              ),
            ),
      ),
    ),
  );
}
