import { h, formatDate, copyText } from '../ui.js';
import { renderCellar } from './cellar.js';
import { renderTasting } from './tasting.js';
import { renderScoreboard } from './scoreboard.js';
import { renderHostDesk } from './hostdesk.js';

export function renderRoom(ctx) {
  const { state, refresh } = ctx;
  const { event, me } = state.room;
  const tab = state.ui.roomTab;

  const tabs = [
    { id: 'cellar', label: 'My bottles' },
    { id: 'tasting', label: 'Tasting' },
    { id: 'scoreboard', label: 'Scoreboard' },
    ...(me.isHostLevel ? [{ id: 'desk', label: 'Host desk' }] : []),
  ];

  const selectTab = (id) => () => {
    state.ui.roomTab = id;
    refresh();
  };

  return h(
    'div',
    { class: 'stack' },
    h(
      'div',
      { class: 'room-head' },
      h(
        'div',
        null,
        h('span', { class: 'eyebrow' }, 'Tasting night'),
        h('h1', null, event.name),
        h(
          'p',
          { class: 'muted', style: 'margin-top:0.4rem' },
          `${formatDate(event.date)} · Hosted by ${event.hostName}`,
        ),
      ),
      h(
        'div',
        { class: 'row' },
        h('span', { class: 'label' }, 'Room key'),
        h(
          'button',
          { class: 'key-chip', type: 'button', title: 'Copy the room key', onclick: () => copyText(event.pin) },
          event.pin,
        ),
      ),
    ),

    h(
      'div',
      { class: 'tabs' },
      tabs.map((item) =>
        h(
          'button',
          { class: `tab ${tab === item.id ? 'active' : ''}`, type: 'button', onclick: selectTab(item.id) },
          item.label,
        ),
      ),
    ),

    tab === 'cellar' && renderCellar(ctx),
    tab === 'tasting' && renderTasting(ctx),
    tab === 'scoreboard' && renderScoreboard(ctx),
    tab === 'desk' && me.isHostLevel && renderHostDesk(ctx),
  );
}
