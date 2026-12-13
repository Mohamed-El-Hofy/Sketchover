// Подсказка у кнопки (ProAnima Brand, «Взаимодействие»): появляется через 400 мс, уходит сразу.
// Одна на всё окно: подпись — data-tip, клавиши — data-keys. Системная подсказка (title) приходила
// бы через секунду, в облике системы и без плашек клавиш.
const SHOW_DELAY_MS = 400;
const GAP = 8; // от кнопки
const MARGIN = 8; // от края экрана
const KEYS_SEPARATOR = ' / ';

const box = document.createElement('div');
box.id = 'tip';
// Имя кнопки несёт её aria-label; подсказка повторяет его для глаз.
box.setAttribute('aria-hidden', 'true');
box.hidden = true;
document.body.append(box);

let timer = 0;
let owner = null;
let pressed = null; // нажатая кнопка: её подсказка не возвращается, пока указатель не уйдёт с неё

/** Подпись и клавиши кнопки; подпись — она же имя кнопки-иконки для экранного диктора. */
export function setTip(el, label, keys = []) {
  el.dataset.tip = label;
  el.dataset.keys = keys.join(KEYS_SEPARATOR);
  el.setAttribute('aria-label', label);
  // Клавиши — и для экранного диктора: сама подсказка от него скрыта.
  if (keys.length) el.setAttribute('aria-description', keys.join(', '));
  else el.removeAttribute('aria-description');
}

function show(el) {
  if (!el.isConnected) return; // строку перестроили, пока ждали 400 мс
  const keys = el.dataset.keys ? el.dataset.keys.split(KEYS_SEPARATOR) : [];
  box.replaceChildren(el.dataset.tip, ...keys.map((text) => {
    const kbd = document.createElement('kbd');
    kbd.textContent = text;
    return kbd;
  }));
  box.hidden = false;
  // Под кнопкой, а у нижнего края экрана — над ней; по горизонтали — в пределах экрана.
  // У панели инструментов (data-tip-anchor) — под всей панелью: подсказка верхней строки
  // не закрывает кнопки нижней.
  const r = el.getBoundingClientRect();
  const edge = (el.closest('[data-tip-anchor]') ?? el).getBoundingClientRect();
  const { width, height } = box.getBoundingClientRect();
  const below = edge.bottom + GAP;
  const top = below + height + MARGIN <= innerHeight ? below : edge.top - GAP - height;
  const left = Math.min(Math.max(MARGIN, r.left + r.width / 2 - width / 2), innerWidth - width - MARGIN);
  box.style.left = `${left}px`;
  box.style.top = `${top}px`;
}

function hide() {
  clearTimeout(timer);
  owner = null;
  box.hidden = true;
}

function plan(target) {
  const el = target instanceof Element ? target.closest('[data-tip]') : null;
  if (el !== pressed) pressed = null;
  if (el === owner || el === pressed) return;
  hide();
  if (!el) return;
  owner = el;
  timer = setTimeout(() => show(el), SHOW_DELAY_MS);
}

addEventListener('pointerover', (e) => plan(e.target));
// Нажал — подсказка уже не нужна: она закрывала бы то, что открылось под кнопкой.
addEventListener('pointerdown', (e) => {
  hide();
  pressed = e.target instanceof Element ? e.target.closest('[data-tip]') : null;
});
// В фазе захвата: панель настроек останавливает всплытие своих клавиш.
addEventListener('keydown', hide, true);
addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) plan(e.target); });
addEventListener('focusout', hide);
// В сквозном режиме курсор уходит с панели в чужое окно, и pointerover по холсту уже не придёт.
document.documentElement.addEventListener('pointerleave', hide);
