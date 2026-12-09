import { h } from '../ui.js';

export function renderScoreboard({ state }) {
  const { scoreboard, bags } = state.room;

  if (!scoreboard.length) {
    return h('div', { class: 'empty' }, 'Nobody is in the room yet.');
  }

  const rows = scoreboard.map((row) =>
    h(
      'div',
      { class: `board-row ${row.rank === 1 ? 'first' : ''}` },
      h('span', { class: 'rank' }, row.rank),
      h(
        'span',
        { class: 'name' },
        row.name,
        row.userId === state.user.id && h('span', { class: 'badge badge-gold', style: 'margin-left:0.6rem' }, 'You'),
        row.isHost && h('span', { class: 'badge', style: 'margin-left:0.4rem' }, 'Host'),
      ),
      h('span', { class: 'pts' }, row.total, h('small', null, row.total === 1 ? 'point' : 'points')),
    ),
  );

  const matrix = bags.length
    ? h(
        'div',
        { class: 'table-wrap' },
        h(
          'table',
          { class: 'matrix' },
          h(
            'thead',
            null,
            h(
              'tr',
              null,
              h('th', null, 'Guest'),
              bags.map((bag) => h('th', null, `Bag #${bag.number}`)),
              h('th', null, 'Total'),
            ),
          ),
          h(
            'tbody',
            null,
            scoreboard.map((row) =>
              h(
                'tr',
                null,
                h('td', null, row.name),
                row.cells.map((cell) =>
                  h(
                    'td',
                    null,
                    cell.isOwner
                      ? h('span', { class: 'cell-owner' }, 'Owner')
                      : cell.points === null
                        ? h('span', { class: 'cell-none' }, '·')
                        : h('span', { class: 'cell-pts' }, cell.points),
                  ),
                ),
                h('td', null, h('span', { class: 'cell-pts' }, row.total)),
              ),
            ),
          ),
        ),
      )
    : h('div', { class: 'empty' }, 'Scores appear once the bottles are bagged and graded.');

  return h(
    'div',
    { class: 'stack' },
    h(
      'section',
      null,
      h(
        'div',
        { class: 'section-head' },
        h('h2', null, 'Leaderboard'),
        h('span', { class: 'muted' }, 'Updates live as the host grades'),
      ),
      h('div', { class: 'board' }, rows),
    ),
    h(
      'section',
      null,
      h(
        'div',
        { class: 'section-head' },
        h('h2', null, 'Bottle by bottle'),
        h('span', { class: 'muted' }, 'Everyone can see everyone else’s score'),
      ),
      matrix,
    ),
  );
}
