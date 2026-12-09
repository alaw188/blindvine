import { h, toast } from '../ui.js';
import { api } from '../api.js';

export function renderProfile({ state, refresh, signOut }) {
  const user = state.user;
  const error = h('p', { class: 'error-text', role: 'alert' });

  async function save(event) {
    event.preventDefault();
    const name = event.currentTarget.querySelector('[name="name"]').value;
    error.textContent = '';
    try {
      const { user: updated } = await api('/api/profile', { method: 'PATCH', body: { name } });
      state.user = updated;
      toast('Profile updated.');
      refresh();
    } catch (err) {
      error.textContent = err.message;
    }
  }

  return h(
    'div',
    { class: 'stack' },
    h(
      'div',
      { class: 'page-head' },
      h('span', { class: 'eyebrow' }, 'Your profile'),
      h('h1', null, user.name),
      h('p', { class: 'muted' }, 'Your name is how your bottles are labelled at the table.'),
    ),

    h(
      'form',
      { class: 'card stack', style: 'max-width:32rem', onsubmit: save },
      h(
        'label',
        { class: 'field' },
        h('span', { class: 'label' }, 'Display name'),
        h('input', {
          class: 'input',
          name: 'name',
          value: user.name,
          maxlength: 60,
          required: true,
        }),
        h('span', { class: 'hint' }, 'Changing this relabels your bottles, e.g. “Sam 1” becomes “Samira 1”.'),
      ),
      error,
      h('button', { class: 'btn', type: 'submit', style: 'justify-self:start' }, 'Save name'),
    ),

    h(
      'div',
      { class: 'card-quiet stack', style: 'max-width:32rem' },
      h(
        'div',
        { class: 'row' },
        h('span', { class: 'label' }, 'Email'),
        h('span', null, user.email),
      ),
      h(
        'div',
        { class: 'row' },
        h('span', { class: 'label' }, 'Roles'),
        user.isHeadAdmin && h('span', { class: 'badge badge-dark' }, 'Head Admin'),
        user.canHost && h('span', { class: 'badge badge-burgundy' }, 'Event Host'),
        !user.isHeadAdmin && !user.canHost && h('span', { class: 'badge' }, 'Guest'),
      ),
      h(
        'button',
        { class: 'btn btn-ghost btn-sm', type: 'button', style: 'justify-self:start', onclick: signOut },
        'Sign out',
      ),
    ),
  );
}
