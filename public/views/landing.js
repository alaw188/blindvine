import { h } from '../ui.js';

export function renderLanding({ state, nav }) {
  const enter = (tab) => (event) => {
    event.preventDefault();
    state.ui.authTab = tab;
    nav('/enter');
  };

  return h(
    'div',
    { class: 'landing' },
    h(
      'div',
      { class: 'landing-nav' },
      h('a', { class: 'wordmark', href: '/', onclick: (e) => e.preventDefault() }, 'Blind Tasting ', h('span', null, 'Club')),
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: enter('signin') }, 'Sign in'),
        h('button', { class: 'btn btn-gold btn-sm', type: 'button', onclick: enter('signup') }, 'Sign up'),
      ),
    ),

    h(
      'section',
      { class: 'hero' },
      h('span', { class: 'eyebrow' }, 'A private dinner table'),
      h('h1', null, 'Blind Wine ', h('em', null, 'Tasting'), ' Dinner'),
      h(
        'p',
        { class: 'lede' },
        'Bring a bottle, pour it in the dark, and guess what is in the glass. Nothing is revealed until the host says so — not even to the host.',
      ),
      h(
        'div',
        { class: 'hero-actions' },
        h('button', { class: 'btn btn-gold', type: 'button', onclick: enter('signup') }, 'Join the club'),
        h('button', { class: 'btn btn-ghost', type: 'button', onclick: enter('signin') }, 'Sign in'),
      ),
    ),

    h(
      'section',
      { class: 'landing-section' },
      h('span', { class: 'eyebrow' }, 'The evening'),
      h('h2', null, 'Four pours, one reveal'),
      h(
        'div',
        { class: 'steps' },
        h(
          'div',
          { class: 'step' },
          h('div', { class: 'num' }, 'I'),
          h('h3', null, 'Bring a bottle'),
          h('p', null, 'Submit your wine with its tasting notes. We fetch the notes for you; you edit them until they are right.'),
        ),
        h(
          'div',
          { class: 'step' },
          h('div', { class: 'num' }, 'II'),
          h('h3', null, 'Into the bag'),
          h('p', null, 'The host pours every bottle into a numbered bag. The number is all anyone sees.'),
        ),
        h(
          'div',
          { class: 'step' },
          h('div', { class: 'num' }, 'III'),
          h('h3', null, 'Guess freely'),
          h('p', null, 'Taste in any order and write what you think: grape, region, producer, vintage.'),
        ),
        h(
          'div',
          { class: 'step' },
          h('div', { class: 'num' }, 'IV'),
          h('h3', null, 'The reveal'),
          h('p', null, 'The host reveals bag by bag and awards points. The scoreboard updates as the night unfolds.'),
        ),
      ),
    ),

    h(
      'section',
      { class: 'landing-section' },
      h('span', { class: 'eyebrow' }, 'House rules'),
      h('h2', null, 'Discretion, and a little friendly competition'),
      h(
        'div',
        { class: 'rules' },
        h(
          'ul',
          null,
          h('li', null, 'Nights are private. You need a six-character room key to enter one.'),
          h('li', null, 'Your bottles stay yours: only you can see them until they are revealed.'),
          h('li', null, 'You never score on your own bottle — but you can still enjoy it.'),
          h('li', null, 'The host plays along too. Bottles stay hidden on the host desk until revealed.'),
        ),
        h(
          'ul',
          null,
          h('li', null, 'Guessing can be locked bag by bag when the table is ready to commit.'),
          h('li', null, 'Everyone can see everyone else’s score, bottle by bottle.'),
          h('li', null, 'Two points for a correct call, one for a partial, none for a miss.'),
          h('li', null, 'No passwords. Your email is your key to the house.'),
        ),
      ),
    ),

    h(
      'footer',
      { class: 'landing-foot' },
      'Members only. No event, wine or guest information is visible to the public.',
    ),
  );
}
