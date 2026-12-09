import { h, toast, confirmDialog, plural } from '../ui.js';
import { api } from '../api.js';

export function renderAdmin({ state, refresh }) {
  const { users, grants } = state.users;
  const me = state.user;

  async function run(action, message) {
    try {
      await action();
      if (message) toast(message);
      refresh();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  const grantHost = (event) => {
    event.preventDefault();
    const email = event.currentTarget.querySelector('[name="email"]').value;
    return run(() => api('/api/admin/hosts', { method: 'POST', body: { email } }), `${email} can now host tasting nights.`);
  };

  const revokeHost = (email) =>
    run(() => api(`/api/admin/hosts/${encodeURIComponent(email)}`, { method: 'DELETE' }), `${email} can no longer host.`);

  const grantExisting = (email) =>
    run(() => api('/api/admin/hosts', { method: 'POST', body: { email } }), `${email} can now host tasting nights.`);

  const setBlocked = (user, blocked) =>
    run(
      () => api(`/api/admin/users/${user.id}/block`, { method: 'POST', body: { blocked } }),
      blocked ? `${user.name} is blocked.` : `${user.name} is unblocked.`,
    );

  async function removeMember(user) {
    const confirmed = await confirmDialog({
      title: `Remove ${user.name} from the house?`,
      message: 'Their profile, guesses and scores are deleted. Bottles they brought stay in their nights.',
      confirmLabel: 'Remove member',
      danger: true,
    });
    if (!confirmed) return;
    run(() => api(`/api/admin/users/${user.id}`, { method: 'DELETE' }), `${user.name} was removed.`);
  }

  return h(
    'div',
    { class: 'stack' },
    h(
      'div',
      { class: 'page-head' },
      h('span', { class: 'eyebrow' }, 'House admin'),
      h('h1', null, 'Members and hosts'),
      h(
        'p',
        { class: 'muted' },
        'Approve members to host tasting nights, block anyone who should not be at the table, or remove them from the house.',
      ),
    ),

    h(
      'form',
      { class: 'card stack', style: 'max-width:36rem', onsubmit: grantHost },
      h('span', { class: 'eyebrow' }, 'Event host permission'),
      h(
        'label',
        { class: 'field' },
        h('span', { class: 'label' }, 'Email address'),
        h('input', {
          class: 'input',
          name: 'email',
          type: 'email',
          dataset: { key: 'admin.email' },
          placeholder: 'leo@example.com',
          required: true,
        }),
        h('span', { class: 'hint' }, 'They can open tasting nights as soon as they sign in with this email.'),
      ),
      h('button', { class: 'btn', type: 'submit', style: 'justify-self:start' }, 'Grant hosting'),
    ),

    grants.length
      ? h(
          'section',
          null,
          h(
            'div',
            { class: 'section-head' },
            h('h2', null, 'Invited, not yet joined'),
            h('span', { class: 'muted' }, plural(grants.length, 'invitation')),
          ),
          h(
            'div',
            { class: 'stack' },
            grants.map((grant) =>
              h(
                'div',
                { class: 'guest-row' },
                h('span', null, grant.email),
                h(
                  'button',
                  { class: 'btn btn-danger btn-sm', type: 'button', onclick: () => revokeHost(grant.email) },
                  'Revoke',
                ),
              ),
            ),
          ),
        )
      : null,

    h(
      'section',
      null,
      h(
        'div',
        { class: 'section-head' },
        h('h2', null, 'Members'),
        h('span', { class: 'muted' }, plural(users.length, 'member')),
      ),
      h(
        'div',
        { class: 'stack' },
        users.map((user) => {
          const isSelf = user.id === me.id;
          return h(
            'div',
            { class: 'guest-row' },
            h(
              'div',
              null,
              h(
                'div',
                { class: 'row' },
                h('span', { class: 'row-title' }, user.name),
                isSelf && h('span', { class: 'badge badge-gold' }, 'You'),
                user.isHeadAdmin && h('span', { class: 'badge badge-dark' }, 'Head Admin'),
                user.canHost && !user.isHeadAdmin && h('span', { class: 'badge badge-burgundy' }, 'Event Host'),
                user.blocked && h('span', { class: 'badge' }, 'Blocked'),
              ),
              h(
                'div',
                { class: 'muted', style: 'font-size:0.85rem' },
                `${user.email} · ${plural(user.nightsHosted, 'night')} hosted`,
              ),
            ),
            !isSelf &&
              h(
                'div',
                { class: 'row' },
                user.canHost && !user.isHeadAdmin
                  ? h(
                      'button',
                      { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => revokeHost(user.email) },
                      'Revoke hosting',
                    )
                  : !user.isHeadAdmin &&
                      h(
                        'button',
                        { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => grantExisting(user.email) },
                        'Grant hosting',
                      ),
                !user.isHeadAdmin &&
                  h(
                    'button',
                    { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => setBlocked(user, !user.blocked) },
                    user.blocked ? 'Unblock' : 'Block',
                  ),
                !user.isHeadAdmin &&
                  h(
                    'button',
                    { class: 'btn btn-danger btn-sm', type: 'button', onclick: () => removeMember(user) },
                    'Remove',
                  ),
              ),
          );
        }),
      ),
    ),
  );
}
