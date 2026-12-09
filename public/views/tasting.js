import { h, toast } from '../ui.js';
import { api } from '../api.js';
import { wineCard } from './wine.js';

export function renderTasting(ctx) {
  const { state, refresh } = ctx;
  const { event, me, bags } = state.room;

  if (!bags.length) {
    return h(
      'div',
      { class: 'empty' },
      'No bags on the table yet. Once the host numbers the bottles, they appear here in pouring order.',
    );
  }

  async function saveGuess(bag) {
    const text = state.ui.guessDrafts[bag.id] ?? bag.myGuess;
    try {
      await api(`/api/events/${event.id}/bags/${bag.id}/guess`, { method: 'POST', body: { text } });
      delete state.ui.guessDrafts[bag.id];
      toast(text ? 'Guess saved.' : 'Guess cleared.');
      refresh();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  function toggle(bag) {
    if (state.ui.openBags.has(bag.id)) state.ui.openBags.delete(bag.id);
    else state.ui.openBags.add(bag.id);
    refresh();
  }

  function guessForm(bag) {
    if (!me.isMember) {
      return h('p', { class: 'notice' }, 'Join with the room key to submit a guess.');
    }
    if (bag.isMine) return null;
    if (bag.revealed) return null;
    if (bag.locked) {
      return h('p', { class: 'notice' }, 'Guessing is locked for this bag.');
    }
    const value = state.ui.guessDrafts[bag.id] ?? bag.myGuess;
    return h(
      'div',
      { class: 'stack' },
      h(
        'label',
        { class: 'field' },
        h('span', { class: 'label' }, 'Your guess'),
        h('textarea', {
          class: 'textarea',
          dataset: { key: `guess.${bag.id}` },
          value,
          maxlength: 400,
          placeholder: 'Grape, region, producer, vintage — whatever you think is in the glass.',
          oninput: (inputEvent) => {
            state.ui.guessDrafts[bag.id] = inputEvent.target.value;
          },
        }),
      ),
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'btn btn-sm', type: 'button', onclick: () => saveGuess(bag) }, 'Save guess'),
        bag.myGuessAt && h('span', { class: 'hint' }, 'Your guess is saved and can be edited until the bag is locked.'),
      ),
    );
  }

  function revealedGuesses(bag) {
    if (!bag.guesses) return null;
    const rows = bag.guesses.filter((entry) => entry.hasGuess);
    return h(
      'div',
      { class: 'stack' },
      h('span', { class: 'eyebrow' }, 'What everyone guessed'),
      rows.length
        ? h(
            'div',
            { class: 'guess-list' },
            rows.map((entry) =>
              h(
                'div',
                { class: 'guess-row' },
                h('span', { class: 'who' }, entry.name),
                h('span', { class: 'what' }, entry.text),
                entry.isOwner
                  ? h('span', { class: 'badge badge-gold' }, 'Owner')
                  : entry.points === null
                    ? h('span', { class: 'badge' }, 'Not graded')
                    : h('span', { class: 'badge badge-burgundy' }, `${entry.points} pt${entry.points === 1 ? '' : 's'}`),
              ),
            ),
          )
        : h('p', { class: 'muted' }, 'Nobody submitted a guess for this bag.'),
    );
  }

  return h(
    'div',
    { class: 'stack' },
    h(
      'p',
      { class: 'muted' },
      'Taste in any order. You see only the bag number and category until the host reveals the bottle.',
    ),
    h(
      'div',
      { class: 'bag-list' },
      bags.map((bag) => {
        const open = state.ui.openBags.has(bag.id);
        return h(
          'article',
          { class: `bag ${open ? 'open' : ''}` },
          h(
            'button',
            { class: 'bag-head', type: 'button', onclick: () => toggle(bag) },
            h('span', { class: 'bag-num' }, bag.number),
            h(
              'span',
              { class: 'bag-title' },
              h('span', { class: 'name' }, `Bag #${bag.number}`),
              h('span', { class: 'sub' }, `${bag.category} · pour ${bag.seq} of ${bags.length}`),
            ),
            h(
              'span',
              { class: 'row' },
              bag.isMine && h('span', { class: 'badge badge-gold' }, 'Your bottle'),
              bag.locked && h('span', { class: 'badge' }, 'Locked'),
              bag.revealed && h('span', { class: 'badge badge-ok' }, 'Revealed'),
              h('span', { class: 'badge badge-burgundy' }, open ? 'Hide' : 'Open'),
            ),
          ),
          open &&
            h(
              'div',
              { class: 'bag-body' },
              bag.ownerView &&
                wineCard(bag.wine, {
                  badge: h(
                    'span',
                    { class: 'badge badge-gold' },
                    'Your Submission (No points awarded)',
                  ),
                }),
              bag.revealed && wineCard(bag.wine, { tag: bag.tag }),
              !bag.revealed &&
                !bag.isMine &&
                h(
                  'p',
                  { class: 'muted' },
                  'The bottle behind this bag is hidden until the host reveals it.',
                ),
              guessForm(bag),
              bag.revealed && revealedGuesses(bag),
            ),
        );
      }),
    ),
  );
}
