import { h, toast, confirmDialog } from '../ui.js';
import { api } from '../api.js';
import { wineCard } from './wine.js';

const CATEGORIES = ['Red', 'White', 'Bubbles'];

const SOURCE_LABEL = {
  ai: ['AI tasting notes', 'badge-ok'],
  reference: ['House reference — please verify', 'badge-gold'],
  template: ['Not identified', 'badge'],
};

export function renderCellar(ctx) {
  const { state, refresh } = ctx;
  const { event, me, submissions, ai } = state.room;
  const mine = submissions.filter((submission) => submission.userId === state.user.id);

  const draft = (state.ui.draft ??= {
    wineName: '',
    producer: '',
    vintage: '',
    category: 'Red',
    varietals: '',
    region: '',
    notes: '',
    fetched: false,
    loading: false,
    source: '',
    message: '',
  });

  const update = (field) => (inputEvent) => {
    draft[field] = inputEvent.target.value;
  };

  async function fetchNotes() {
    draft.loading = true;
    refresh();
    try {
      const result = await api(`/api/events/${event.id}/tasting-notes`, {
        method: 'POST',
        body: {
          wineName: draft.wineName,
          producer: draft.producer,
          vintage: draft.vintage,
          category: draft.category,
        },
      });
      draft.varietals = result.varietals;
      draft.region = result.region;
      draft.notes = result.notes;
      draft.source = result.source;
      draft.message = result.message;
      draft.fetched = true;
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      draft.loading = false;
      refresh();
    }
  }

  async function confirmSubmission(submitEvent) {
    submitEvent.preventDefault();
    if (!draft.fetched) {
      toast('Fetch the tasting notes first, then confirm.');
      return;
    }
    try {
      await api(`/api/events/${event.id}/submissions`, {
        method: 'POST',
        body: {
          wineName: draft.wineName,
          producer: draft.producer,
          vintage: draft.vintage,
          category: draft.category,
          varietals: draft.varietals,
          region: draft.region,
          notes: draft.notes,
        },
      });
      state.ui.draft = null;
      toast('Bottle submitted.');
      refresh();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function removeBottle(submission) {
    const confirmed = await confirmDialog({
      title: `Remove ${submission.tag}?`,
      message: 'This bottle will no longer be part of the night.',
      confirmLabel: 'Remove bottle',
      danger: true,
    });
    if (!confirmed) return;
    try {
      await api(`/api/events/${event.id}/submissions/${submission.id}`, { method: 'DELETE' });
      toast('Bottle removed.');
      refresh();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  const form = !me.isMember
    ? h(
        'div',
        { class: 'notice' },
        'You are looking in as Head Admin. Join with the room key to bring a bottle or guess.',
      )
    : h(
        'form',
        { class: 'card stack', onsubmit: confirmSubmission },
        h(
          'div',
          null,
          h('span', { class: 'eyebrow' }, 'Step one'),
          h('h2', { style: 'font-size:1.7rem;margin-top:0.3rem' }, 'The bottle'),
        ),
        h(
          'div',
          { class: 'form-grid' },
          h(
            'label',
            { class: 'field' },
            h('span', { class: 'label' }, 'Wine name'),
            h('input', {
              class: 'input',
              value: draft.wineName,
              oninput: update('wineName'),
              maxlength: 120,
              placeholder: 'Barolo Bussia',
              required: true,
            }),
          ),
          h(
            'label',
            { class: 'field' },
            h('span', { class: 'label' }, 'Producer'),
            h('input', {
              class: 'input',
              value: draft.producer,
              oninput: update('producer'),
              maxlength: 120,
              placeholder: 'Aldo Conterno',
            }),
          ),
          h(
            'label',
            { class: 'field' },
            h('span', { class: 'label' }, 'Vintage'),
            h('input', {
              class: 'input',
              value: draft.vintage,
              oninput: update('vintage'),
              maxlength: 20,
              placeholder: '2018 or NV',
            }),
          ),
          h(
            'label',
            { class: 'field' },
            h('span', { class: 'label' }, 'Category'),
            h(
              'select',
              { class: 'select', value: draft.category, onchange: update('category') },
              CATEGORIES.map((category) => h('option', { value: category, selected: draft.category === category }, category)),
            ),
          ),
        ),
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            { class: 'btn btn-ghost', type: 'button', onclick: fetchNotes, disabled: draft.loading },
            draft.loading ? 'Fetching…' : 'Fetch tasting notes',
          ),
          h(
            'span',
            { class: 'hint' },
            ai.configured
              ? 'We look the bottle up and fill in the notes for you.'
              : 'No AI key is configured on this server, so notes come from our house reference list.',
          ),
        ),

        draft.fetched &&
          h(
            'div',
            { class: 'stack' },
            h('hr', { class: 'rule', style: 'margin:0.5rem 0' }),
            h(
              'div',
              { class: 'spread' },
              h('span', { class: 'eyebrow' }, 'Step two'),
              h(
                'span',
                { class: `badge ${SOURCE_LABEL[draft.source]?.[1] || 'badge'}` },
                SOURCE_LABEL[draft.source]?.[0] || 'Notes',
              ),
            ),
            draft.message && h('p', { class: `notice ${draft.source === 'template' ? 'notice-warn' : ''}` }, draft.message),
            h(
              'div',
              { class: 'form-grid' },
              h(
                'label',
                { class: 'field' },
                h('span', { class: 'label' }, 'Grape varietals'),
                h('input', {
                  class: 'input',
                  value: draft.varietals,
                  oninput: update('varietals'),
                  maxlength: 200,
                  placeholder: 'Nebbiolo',
                }),
              ),
              h(
                'label',
                { class: 'field' },
                h('span', { class: 'label' }, 'Region / appellation'),
                h('input', {
                  class: 'input',
                  value: draft.region,
                  oninput: update('region'),
                  maxlength: 200,
                  placeholder: 'Barolo DOCG, Piedmont, Italy',
                }),
              ),
            ),
            h(
              'label',
              { class: 'field' },
              h('span', { class: 'label' }, 'Tasting notes — edit freely'),
              h('textarea', {
                class: 'textarea',
                value: draft.notes,
                oninput: update('notes'),
                maxlength: 2000,
                placeholder: 'Appearance, nose, palate…',
              }),
            ),
            h(
              'button',
              { class: 'btn', type: 'submit' },
              'Confirm submission',
            ),
          ),
      );

  return h(
    'div',
    { class: 'stack' },
    form,

    h(
      'section',
      null,
      h(
        'div',
        { class: 'section-head' },
        h('h2', null, 'Your bottles'),
        h('span', { class: 'muted' }, `${mine.length} submitted`),
      ),
      mine.length
        ? h(
            'div',
            { class: 'stack' },
            mine.map((submission) =>
              h(
                'div',
                { class: 'stack' },
                h(
                  'div',
                  { class: 'row' },
                  h('span', { class: 'tag-chip' }, submission.tag),
                  submission.bagNumber
                    ? h('span', { class: 'badge badge-gold' }, `Bag #${submission.bagNumber}`)
                    : h('span', { class: 'badge' }, 'Not bagged yet'),
                  submission.revealed && h('span', { class: 'badge badge-ok' }, 'Revealed'),
                  !submission.bagId &&
                    h(
                      'button',
                      {
                        class: 'btn btn-danger btn-sm',
                        type: 'button',
                        style: 'margin-left:auto',
                        onclick: () => removeBottle(submission),
                      },
                      'Remove',
                    ),
                ),
                wineCard(submission.wine),
              ),
            ),
          )
        : h('div', { class: 'empty' }, 'You have not brought a bottle yet. Submit as many as you like.'),
    ),
  );
}
