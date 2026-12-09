import { h, toast, confirmDialog, copyText, plural } from '../ui.js';
import { api } from '../api.js';
import { wineCard, maskedBottle } from './wine.js';

const SCORE_OPTIONS = [
  { points: 2, label: 'Correct (2 pts)' },
  { points: 1, label: 'Partial (1 pt)' },
  { points: 0, label: 'Incorrect (0 pts)' },
];

export function renderHostDesk(ctx) {
  const { state, refresh, nav, setHostBlind } = ctx;
  const { event, bags, submissions, members } = state.room;
  const deskTab = state.ui.deskTab;

  async function run(action, successMessage) {
    try {
      await action();
      if (successMessage) toast(successMessage);
      refresh();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  const assign = (submission, number) =>
    run(async () => {
      if (!number) {
        if (submission.bagId) await api(`/api/events/${event.id}/bags/${submission.bagId}`, { method: 'DELETE' });
        return;
      }
      await api(`/api/events/${event.id}/bags`, {
        method: 'POST',
        body: { submissionId: submission.id, number },
      });
    });

  const toggleLock = (bag) =>
    run(
      () => api(`/api/events/${event.id}/bags/${bag.id}/lock`, { method: 'POST', body: { locked: !bag.locked } }),
      bag.locked ? `Bag #${bag.number} is open for guessing.` : `Bag #${bag.number} is locked.`,
    );

  const toggleReveal = (bag) =>
    run(
      () => api(`/api/events/${event.id}/bags/${bag.id}/reveal`, { method: 'POST', body: { revealed: !bag.revealed } }),
      bag.revealed ? `Bag #${bag.number} is hidden again.` : `Bag #${bag.number} revealed to the room.`,
    );

  const move = (bag, direction) =>
    run(() => api(`/api/events/${event.id}/bags/reorder`, { method: 'POST', body: { bagId: bag.id, direction } }));

  const peekBag = (bag) =>
    run(async () => {
      const { wine } = await api(`/api/events/${event.id}/bags/${bag.id}/wine`);
      state.ui.bagPeeks[bag.id] = wine;
    });

  const peekSubmission = (submission) =>
    run(async () => {
      const { wine } = await api(`/api/events/${event.id}/submissions/${submission.id}/wine`);
      state.ui.subPeeks[submission.id] = wine;
    });

  const score = (bag, userId, points) =>
    run(() => api(`/api/events/${event.id}/bags/${bag.id}/score`, { method: 'POST', body: { userId, points } }));

  const refreshKey = () =>
    run(async () => {
      const { pin } = await api(`/api/events/${event.id}/refresh-pin`, { method: 'POST' });
      toast(`New room key: ${pin}`);
    });

  async function removeGuest(member) {
    const confirmed = await confirmDialog({
      title: `Remove ${member.name}?`,
      message: 'They leave the room and their guesses and points are removed. Their bottles stay on the table.',
      confirmLabel: 'Remove guest',
      danger: true,
    });
    if (!confirmed) return;
    run(() => api(`/api/events/${event.id}/members/${member.userId}/remove`, { method: 'POST' }), `${member.name} was removed.`);
  }

  async function revealAll() {
    const confirmed = await confirmDialog({
      title: 'Reveal every bag?',
      message: 'All guests will see every bottle, who brought it, and every guess.',
      confirmLabel: 'Reveal all',
    });
    if (!confirmed) return;
    run(() => api(`/api/events/${event.id}/bags/reveal-all`, { method: 'POST' }), 'Every bag is revealed.');
  }

  async function deleteNight() {
    const confirmed = await confirmDialog({
      title: `Delete “${event.name}”?`,
      message: 'Every bottle, guess and score in this night will be removed. This cannot be undone.',
      confirmLabel: 'Delete night',
      danger: true,
    });
    if (!confirmed) return;
    try {
      await api(`/api/events/${event.id}`, { method: 'DELETE' });
      toast('The night has been deleted.');
      nav('/lobby');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  const switchControl = ({ on, label, onClick }) =>
    h('button', { class: `switch ${on ? 'on' : ''}`, type: 'button', onclick: onClick }, h('span', { class: 'track' }), h('span', null, label));

  const hostWineFor = (bag) => state.ui.bagPeeks[bag.id] || bag.wine;
  const hostWineForSubmission = (submission) => state.ui.subPeeks[submission.id] || submission.wine;

  function bagOptions(submission) {
    const used = new Set(bags.filter((bag) => bag.submissionId !== submission.id).map((bag) => bag.number));
    const numbers = new Set(Array.from({ length: 30 }, (_, index) => index + 1));
    if (submission.bagNumber) numbers.add(submission.bagNumber);
    return [
      h('option', { value: '', selected: !submission.bagNumber }, 'No bag'),
      ...[...numbers]
        .sort((a, b) => a - b)
        .map((number) =>
          h(
            'option',
            {
              value: String(number),
              disabled: used.has(number),
              selected: submission.bagNumber === number,
            },
            `Bag #${number}`,
          ),
        ),
    ];
  }

  function assignmentControl(submission) {
    const custom = h('input', {
      class: 'input',
      type: 'number',
      min: 1,
      max: 999,
      placeholder: 'Other',
      style: 'width:6.5rem',
      dataset: { key: `bag.custom.${submission.id}` },
    });
    return h(
      'div',
      { class: 'row' },
      h(
        'select',
        {
          class: 'select',
          style: 'width:auto',
          dataset: { key: `bag.select.${submission.id}` },
          onchange: (changeEvent) =>
            assign(submission, changeEvent.target.value ? Number(changeEvent.target.value) : null),
        },
        bagOptions(submission),
      ),
      custom,
      h(
        'button',
        {
          class: 'btn btn-ghost btn-sm',
          type: 'button',
          onclick: () => {
            const number = Number(custom.value);
            if (number) assign(submission, number);
          },
        },
        'Set',
      ),
    );
  }

  function mappingPanel() {
    return h(
      'section',
      null,
      h(
        'div',
        { class: 'section-head' },
        h('h2', null, 'Bottles and bag numbers'),
        h('span', { class: 'muted' }, plural(submissions.length, 'bottle')),
      ),
      submissions.length
        ? h(
            'div',
            { class: 'stack' },
            submissions.map((submission) => {
              const wine = hostWineForSubmission(submission);
              return h(
                'div',
                { class: 'mapping-row' },
                h(
                  'div',
                  { class: 'stack', style: 'gap:0.35rem' },
                  h(
                    'div',
                    { class: 'row' },
                    h('span', { class: 'tag-chip' }, submission.tag),
                    h('span', { class: 'badge' }, submission.category),
                    submission.bagNumber && h('span', { class: 'badge badge-gold' }, `Bag #${submission.bagNumber}`),
                  ),
                  wine
                    ? h(
                        'div',
                        { class: 'muted' },
                        `${wine.wineName}${wine.producer ? ` · ${wine.producer}` : ''} · ${wine.vintage || 'NV'}`,
                      )
                    : maskedBottle(
                        h(
                          'button',
                          { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => peekSubmission(submission) },
                          'Peek',
                        ),
                      ),
                ),
                assignmentControl(submission),
              );
            }),
          )
        : h('div', { class: 'empty' }, 'No bottles have been submitted yet.'),
    );
  }

  function sequencePanel() {
    return h(
      'section',
      null,
      h(
        'div',
        { class: 'section-head' },
        h('h2', null, 'Pouring order'),
        h('span', { class: 'muted' }, 'Need not follow the bag numbers'),
      ),
      bags.length
        ? h(
            'div',
            { class: 'stack' },
            bags.map((bag, index) =>
              h(
                'div',
                { class: 'seq-row' },
                h(
                  'div',
                  { class: 'row', style: 'gap:0.3rem' },
                  h(
                    'button',
                    {
                      class: 'btn btn-ghost btn-sm',
                      type: 'button',
                      disabled: index === 0,
                      title: 'Move earlier',
                      onclick: () => move(bag, 'up'),
                    },
                    '↑',
                  ),
                  h(
                    'button',
                    {
                      class: 'btn btn-ghost btn-sm',
                      type: 'button',
                      disabled: index === bags.length - 1,
                      title: 'Move later',
                      onclick: () => move(bag, 'down'),
                    },
                    '↓',
                  ),
                ),
                h(
                  'div',
                  null,
                  h('span', { class: 'row-title' }, `Bag #${bag.number}`),
                  h(
                    'div',
                    { class: 'muted', style: 'font-size:0.85rem' },
                    `${bag.category} · ${bag.tag}${hostWineFor(bag) ? ` · ${hostWineFor(bag).wineName}` : ''}`,
                  ),
                ),
                h(
                  'div',
                  { class: 'row' },
                  switchControl({
                    on: bag.locked,
                    label: bag.locked ? 'Locked' : 'Open',
                    onClick: () => toggleLock(bag),
                  }),
                  switchControl({
                    on: bag.revealed,
                    label: bag.revealed ? 'Revealed' : 'Hidden',
                    onClick: () => toggleReveal(bag),
                  }),
                ),
              ),
            ),
          )
        : h('div', { class: 'empty' }, 'Assign bag numbers above to build the pouring order.'),
    );
  }

  function guestsPanel() {
    return h(
      'section',
      null,
      h(
        'div',
        { class: 'section-head' },
        h('h2', null, 'Guests in the room'),
        h('span', { class: 'muted' }, plural(members.length, 'guest')),
      ),
      h(
        'div',
        { class: 'stack' },
        members.map((member) =>
          h(
            'div',
            { class: 'guest-row' },
            h(
              'div',
              null,
              h(
                'div',
                { class: 'row' },
                h('span', { class: 'row-title' }, member.name),
                member.isHost && h('span', { class: 'badge badge-burgundy' }, 'Host'),
              ),
              h(
                'div',
                { class: 'muted', style: 'font-size:0.85rem' },
                `${member.email} · ${plural(member.submissions, 'bottle')}`,
              ),
            ),
            !member.isHost &&
              h(
                'button',
                { class: 'btn btn-danger btn-sm', type: 'button', onclick: () => removeGuest(member) },
                'Remove',
              ),
          ),
        ),
      ),
    );
  }

  function roomKeyPanel() {
    return h(
      'section',
      { class: 'card stack' },
      h('span', { class: 'eyebrow' }, 'Room key'),
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          { class: 'key-chip', type: 'button', title: 'Copy the room key', onclick: () => copyText(event.pin) },
          event.pin,
        ),
        h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: refreshKey }, 'Refresh key'),
      ),
      h('p', { class: 'hint' }, 'Share this key with your guests. Refresh it if it leaks.'),
      h(
        'button',
        { class: 'btn btn-danger btn-sm', type: 'button', style: 'justify-self:start', onclick: deleteNight },
        'Delete this night',
      ),
    );
  }

  function gradingPanel() {
    if (!bags.length) {
      return h('div', { class: 'empty' }, 'Assign bag numbers first, then grade the guesses here.');
    }
    const selected = bags.find((bag) => bag.id === state.ui.gradingBagId) || bags[0];
    const wine = hostWineFor(selected);

    return h(
      'div',
      { class: 'stack' },
      h(
        'div',
        { class: 'chips' },
        bags.map((bag) =>
          h(
            'button',
            {
              class: `chip ${bag.id === selected.id ? 'active' : ''} ${bag.revealed ? 'revealed' : ''} ${bag.locked ? 'locked' : ''}`,
              type: 'button',
              onclick: () => {
                state.ui.gradingBagId = bag.id;
                refresh();
              },
            },
            `Bag #${bag.number}`,
          ),
        ),
      ),

      h(
        'section',
        { class: 'card stack' },
        h(
          'div',
          { class: 'spread' },
          h(
            'div',
            null,
            h('span', { class: 'eyebrow' }, `${selected.category} · ${selected.tag}`),
            h('h2', { style: 'font-size:2rem;margin-top:0.25rem' }, `Bag #${selected.number}`),
          ),
          h(
            'div',
            { class: 'row' },
            switchControl({
              on: selected.locked,
              label: selected.locked ? 'Locked' : 'Open',
              onClick: () => toggleLock(selected),
            }),
            switchControl({
              on: selected.revealed,
              label: selected.revealed ? 'Revealed' : 'Hidden',
              onClick: () => toggleReveal(selected),
            }),
          ),
        ),

        wine
          ? wineCard(wine, { tag: selected.tag })
          : maskedBottle(
              h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => peekBag(selected) }, 'Peek'),
            ),

        h('hr', { class: 'rule', style: 'margin:0.25rem 0' }),
        h('span', { class: 'eyebrow' }, 'Guesses'),
        h(
          'div',
          { class: 'guess-list' },
          selected.guesses.map((entry) =>
            h(
              'div',
              { class: 'guess-row' },
              h(
                'span',
                { class: 'who' },
                entry.name,
                entry.isOwner && h('span', { class: 'badge badge-gold', style: 'margin-left:0.5rem' }, 'Owner'),
              ),
              entry.hasGuess
                ? h('span', { class: 'what' }, entry.text)
                : h('span', { class: 'muted' }, 'No guess submitted'),
              entry.isOwner
                ? h('span', { class: 'muted' }, 'No points on their own bottle')
                : entry.hasGuess
                  ? h(
                      'div',
                      { class: 'score-buttons' },
                      SCORE_OPTIONS.map((option) =>
                        h(
                          'button',
                          {
                            class: `score-btn ${entry.points === option.points ? 'on' : ''}`,
                            type: 'button',
                            onclick: () =>
                              score(selected, entry.userId, entry.points === option.points ? null : option.points),
                          },
                          option.label,
                        ),
                      ),
                    )
                  : h('span'),
            ),
          ),
        ),
      ),
    );
  }

  return h(
    'div',
    { class: 'stack' },
    h(
      'div',
      { class: 'spread' },
      h(
        'div',
        { class: 'subtabs' },
        h(
          'button',
          {
            class: `subtab ${deskTab === 'table' ? 'active' : ''}`,
            type: 'button',
            onclick: () => {
              state.ui.deskTab = 'table';
              refresh();
            },
          },
          'The table',
        ),
        h(
          'button',
          {
            class: `subtab ${deskTab === 'grading' ? 'active' : ''}`,
            type: 'button',
            onclick: () => {
              state.ui.deskTab = 'grading';
              refresh();
            },
          },
          'Grading',
        ),
      ),
      h(
        'div',
        { class: 'row' },
        switchControl({
          on: !state.ui.hostBlind,
          label: state.ui.hostBlind ? 'Host blind mode' : 'Host sees bottles',
          onClick: () => {
            setHostBlind(!state.ui.hostBlind);
            refresh();
          },
        }),
        h('button', { class: 'btn btn-gold btn-sm', type: 'button', onclick: revealAll }, 'Reveal all bags'),
      ),
    ),

    state.ui.hostBlind &&
      h(
        'p',
        { class: 'notice' },
        'Host blind mode is on, so bottles stay hidden here until you reveal or peek at them. Turn it off if you would rather see everything.',
      ),

    deskTab === 'grading'
      ? gradingPanel()
      : h(
          'div',
          { class: 'stack' },
          h('div', { class: 'desk-grid' }, roomKeyPanel(), guestsPanel()),
          mappingPanel(),
          sequencePanel(),
        ),
  );
}
