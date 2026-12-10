// Обратная связь (ProAnima Brand, fb-*): карточка с текстом, необязательным адресом для ответа и
// галочкой «приложить картинку холста». Уходит в ProAnima Hub только по «Отправить», без связи
// с согласием на статистику. Закрыл или не отправилось — черновик остаётся до следующего раза.
import { lang, t, isRtl } from '../i18n/index.js';
import { api } from './api.js';
import { hasDrawing, drawingPngBase64 } from './export.js';

const PRODUCT_CONTACT = 'info@proanima.net'; // name.contact бренда — запасной путь (fb-result)
const MAX_MESSAGE = 20000;

let root = null;
let draft = { message: '', email: '', image: false };
let sending = false;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function field(labelKey, control) {
  const label = el('label', 'feedback-field');
  label.append(el('span', null, t(labelKey)), control);
  return label;
}

// Клавиши холста молчат, пока форма открыта; ввод в поля работает как обычно. Esc — закрыть.
function onKey(e) {
  e.stopImmediatePropagation();
  if (e.key === 'Escape' && !sending) closeFeedback();
}

function button(key, className, onClick) {
  const b = el('button', className, t(key));
  b.addEventListener('click', onClick);
  return b;
}

function showSent(card, id) {
  draft = { message: '', email: '', image: false };
  const status = el('p', null, t('feedback.sent', { id }));
  status.setAttribute('role', 'status');
  const actions = el('div', 'tour-actions');
  actions.append(el('span', 'tour-gap'), button('feedback.close', 'primary', closeFeedback));
  card.replaceChildren(el('h3', null, t('feedback.title')), status, actions);
  actions.querySelector('button').focus();
}

export function openFeedback() {
  if (root) return;
  const card = el('div', 'tour-card feedback-card');
  card.dir = isRtl() ? 'rtl' : 'ltr';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  const title = el('h3', null, t('feedback.title'));
  title.id = 'feedback-title';
  card.setAttribute('aria-labelledby', title.id);

  const message = el('textarea');
  message.rows = 6;
  message.maxLength = MAX_MESSAGE;
  message.value = draft.message;
  const email = el('input');
  email.type = 'email';
  email.maxLength = 254;
  email.autocomplete = 'email';
  email.value = draft.email;
  // Картинку холста предлагаем, только если на нём что-то есть. Галочка по умолчанию снята.
  const image = el('input');
  image.type = 'checkbox';
  image.checked = draft.image;
  const imageRow = el('label', 'feedback-check');
  imageRow.append(image, el('span', null, t('feedback.screenshot')));
  imageRow.hidden = !hasDrawing();

  const status = el('p', 'feedback-status');
  status.setAttribute('role', 'status');
  const send = button('feedback.send', 'primary', () => submit());
  const actions = el('div', 'tour-actions');
  actions.append(el('span', 'tour-gap'), button('action.not_now', 'text', closeFeedback), send);

  const keep = () => { draft = { message: message.value, email: email.value, image: image.checked }; };
  for (const input of [message, email, image]) input.addEventListener('input', keep);
  const ready = () => { send.disabled = sending || !message.value.trim(); };
  message.addEventListener('input', ready);
  ready();

  async function submit() {
    if (sending || !message.value.trim()) return;
    sending = true;
    ready();
    status.textContent = '';
    email.removeAttribute('aria-invalid');
    try {
      const picture = image.checked && !imageRow.hidden ? await drawingPngBase64() : null;
      const id = await api.sendFeedback(message.value, email.value, picture, lang());
      sending = false;
      showSent(card, id);
    } catch (code) {
      sending = false;
      ready();
      if (code === 'feedback.email_invalid') email.setAttribute('aria-invalid', 'true');
      // Текст остаётся в форме, кнопка — та же «Отправить»; запасной путь — почта студии.
      status.textContent = `${t('feedback.failed')} ${t('feedback.contact', { email: PRODUCT_CONTACT })}`;
    }
  }

  card.append(
    title,
    field('feedback.message', message),
    field('feedback.email', email),
    imageRow,
    el('p', 'consent-note', t('feedback.meta')),
    status,
    actions,
  );
  root = el('div');
  root.id = 'feedback';
  root.append(card);
  document.body.append(root);
  addEventListener('keydown', onKey, true);
  card.classList.add('show');
  message.focus();
}

/** Убрать форму; черновик остаётся до следующего открытия. */
export function closeFeedback() {
  if (!root) return;
  removeEventListener('keydown', onKey, true);
  root.remove();
  root = null;
}
