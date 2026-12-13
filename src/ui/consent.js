// Вопрос о статистике (ProAnima Brand, stat-consent): последний шаг первого запуска, а на
// установках постарше — один раз при показе холста. Две равные кнопки и никакого ответа
// по умолчанию: Esc и клик мимо окна ничего не решают. До ответа не уходит ничего (stats.rs).
// Окно — <dialog> с showModal(): фокус не уходит на панель под затемнением.
import { t, isRtl } from '../i18n/index.js';

const PRODUCT = 'Sketchover';

let dialog = null;
let onAnswer = () => {};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function answerButton(key, enabled) {
  const b = el('button', 'secondary consent-answer', t(key));
  b.addEventListener('click', () => {
    closeConsent();
    onAnswer(enabled);
  });
  return b;
}

// Клавиши холста молчат, пока вопрос на экране. Tab, Enter и пробел работают у кнопок сами:
// остановка всплытия не отменяет действие по умолчанию. Esc гасим: он закрыл бы окно без ответа.
function onKey(e) {
  e.stopImmediatePropagation();
  if (e.key === 'Escape') e.preventDefault();
}

export function askConsent() {
  if (dialog) return;
  const product = { product: PRODUCT };
  dialog = el('dialog', 'dialog');
  dialog.dir = isRtl() ? 'rtl' : 'ltr';
  dialog.tabIndex = -1;
  const title = el('h3', null, t('consent.title', product));
  title.id = 'consent-title';
  dialog.setAttribute('aria-labelledby', title.id);
  const actions = el('div', 'card-actions consent-actions');
  actions.append(answerButton('consent.no', false), answerButton('consent.yes', true));
  dialog.append(
    title,
    el('p', null, t('consent.body', product)),
    el('p', 'note', t('consent.updates')),
    actions,
  );
  // Закрытие в обход кнопок (система, повторный Esc) — не ответ: спросим в следующий раз.
  dialog.addEventListener('close', closeConsent);
  document.body.append(dialog);
  addEventListener('keydown', onKey, true);
  dialog.showModal();
  dialog.focus(); // ни одна из кнопок не выбрана заранее
}

/** Убрать без ответа: спросим при следующем показе холста. */
export function closeConsent() {
  if (!dialog) return;
  removeEventListener('keydown', onKey, true);
  dialog.remove();
  dialog = null;
}

export function initConsent({ answer }) {
  onAnswer = answer;
}
