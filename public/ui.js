export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (value === null || value === undefined || value === false) continue;
      if (key === 'class') el.className = value;
      else if (key === 'dataset') Object.assign(el.dataset, value);
      else if (key === 'for') el.htmlFor = value;
      else if (key.startsWith('on') && typeof value === 'function') {
        el.addEventListener(key.slice(2).toLowerCase(), value);
      } else if (key in el) el[key] = value;
      else el.setAttribute(key, value === true ? '' : value);
    }
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return el;
}

export function toast(message, kind = 'info') {
  let stack = document.querySelector('.toast-stack');
  if (!stack) {
    stack = h('div', { class: 'toast-stack' });
    document.body.append(stack);
  }
  const item = h('div', { class: `toast ${kind === 'error' ? 'error' : ''}` }, message);
  stack.append(item);
  setTimeout(() => item.remove(), 4200);
}

export function confirmDialog({ title, message, confirmLabel = 'Confirm', danger = false }) {
  return new Promise((resolve) => {
    const dialog = h(
      'dialog',
      { class: 'sheet' },
      h('h2', null, title),
      h('p', { class: 'muted' }, message),
      h(
        'div',
        { class: 'sheet-actions' },
        h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => dialog.close('cancel') }, 'Cancel'),
        h(
          'button',
          { class: `btn btn-sm ${danger ? 'btn-danger' : ''}`, type: 'button', onclick: () => dialog.close('confirm') },
          confirmLabel,
        ),
      ),
    );
    dialog.addEventListener('close', () => {
      const result = dialog.returnValue === 'confirm';
      dialog.remove();
      resolve(result);
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function formatDate(value) {
  if (!value) return 'Date to be announced';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (Number.isNaN(date.getTime())) return value;
  return `${WEEKDAYS[date.getUTCDay()]}, ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied to clipboard');
  } catch {
    toast('Copy is not available in this browser', 'error');
  }
}

export const plural = (count, singular, pluralForm = `${singular}s`) =>
  `${count} ${count === 1 ? singular : pluralForm}`;
