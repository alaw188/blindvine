import { h } from '../ui.js';

export function wineCard(wine, { tag, badge } = {}) {
  return h(
    'div',
    { class: 'wine-card' },
    badge,
    h('h3', null, wine.wineName),
    h(
      'div',
      { class: 'wine-facts' },
      wine.producer && h('span', null, wine.producer),
      h('span', null, wine.vintage || 'NV'),
      h('span', null, wine.category),
      wine.varietals && h('span', null, wine.varietals),
      wine.region && h('span', null, wine.region),
    ),
    wine.notes
      ? h('p', { class: 'wine-notes' }, wine.notes)
      : h('p', { class: 'muted' }, 'No tasting notes were recorded for this bottle.'),
    tag && h('p', { class: 'muted' }, `Brought by ${tag}`),
  );
}

export function maskedBottle(action) {
  return h(
    'div',
    { class: 'row' },
    h('span', { class: 'masked-bottle' }, 'Bottle hidden until it is revealed.'),
    action,
  );
}
