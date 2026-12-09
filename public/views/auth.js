import { h, toast } from '../ui.js';
import { api, setToken } from '../api.js';

export function renderAuth({ state, nav }) {
  const tab = state.ui.authTab === 'signup' ? 'signup' : 'signin';
  const error = h('p', { class: 'error-text', role: 'alert' });
  const submitButton = h(
    'button',
    { class: 'btn btn-block', type: 'submit' },
    tab === 'signup' ? 'Join the club' : 'Sign in',
  );

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const email = form.querySelector('[name="email"]').value.trim();
    const nameField = form.querySelector('[name="name"]');
    error.textContent = '';
    submitButton.disabled = true;
    try {
      const data =
        tab === 'signup'
          ? await api('/api/auth/signup', { method: 'POST', body: { email, name: nameField.value } })
          : await api('/api/auth/signin', { method: 'POST', body: { email } });
      setToken(data.token);
      state.user = data.user;
      if (data.existing) toast('Welcome back — you already had a profile here.');
      nav('/lobby');
    } catch (err) {
      error.textContent = err.message;
      submitButton.disabled = false;
    }
  }

  const switchTab = (next) => () => {
    state.ui.authTab = next;
    nav('/enter');
  };

  return h(
    'div',
    { class: 'auth-wrap' },
    h(
      'div',
      { class: 'auth-card' },
      h(
        'div',
        { class: 'center stack' },
        h('span', { class: 'eyebrow' }, 'Blind Tasting Club'),
        h('h1', null, tab === 'signup' ? 'Join the club' : 'Welcome back'),
        h(
          'p',
          { class: 'hint' },
          'No password. Your email address is your key to the house — and to the nights you are invited to.',
        ),
      ),

      h(
        'div',
        { class: 'subtabs', style: 'justify-self:center' },
        h(
          'button',
          { class: `subtab ${tab === 'signin' ? 'active' : ''}`, type: 'button', onclick: switchTab('signin') },
          'Sign in',
        ),
        h(
          'button',
          { class: `subtab ${tab === 'signup' ? 'active' : ''}`, type: 'button', onclick: switchTab('signup') },
          'Sign up',
        ),
      ),

      h(
        'form',
        { class: 'stack', onsubmit: submit },
        tab === 'signup' &&
          h(
            'label',
            { class: 'field' },
            h('span', { class: 'label' }, 'Your name'),
            h('input', {
              class: 'input',
              name: 'name',
              type: 'text',
              maxlength: 60,
              autocomplete: 'name',
              placeholder: 'Sam',
              required: true,
            }),
            h('span', { class: 'hint' }, 'This is how your bottles are labelled, e.g. “Sam 1”.'),
          ),
        h(
          'label',
          { class: 'field' },
          h('span', { class: 'label' }, 'Email address'),
          h('input', {
            class: 'input',
            name: 'email',
            type: 'email',
            autocomplete: 'email',
            placeholder: 'leo@example.com',
            required: true,
          }),
        ),
        error,
        submitButton,
      ),

      h(
        'p',
        { class: 'hint center' },
        tab === 'signup'
          ? 'Already a member? '
          : 'Never been here before? ',
        h(
          'button',
          {
            class: 'navlink',
            type: 'button',
            style: 'color:var(--burgundy-800);padding:0',
            onclick: switchTab(tab === 'signup' ? 'signin' : 'signup'),
          },
          tab === 'signup' ? 'Sign in' : 'Join the club',
        ),
      ),
      h(
        'p',
        { class: 'center' },
        h('a', { class: 'hint', href: '/', onclick: (e) => { e.preventDefault(); nav('/'); } }, '← Back to the club'),
      ),
    ),
  );
}
