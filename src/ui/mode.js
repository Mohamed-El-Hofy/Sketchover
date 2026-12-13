import { state } from '../core/state.js';
import { t } from '../i18n/index.js';
import { api } from './api.js';
import { finishEdit } from './editor.js';
import { render } from './canvas.js';
import { icon } from '../brand/pa-icons.js';
import { keysList } from './shortcuts.js';
import { setTip } from './tooltip.js';

const dock = document.querySelector('#dock');

// В сквозном режиме клики уходят в окна под холстом, кроме области панели —
// Rust-сторона сама следит за курсором, ей нужен только прямоугольник панели.
export function syncPassThrough() {
  const r = dock.getBoundingClientRect();
  api.setPassThrough(state.mode === 'pass', { x: r.x, y: r.y, w: r.width, h: r.height });
}
new ResizeObserver(syncPassThrough).observe(dock);

let backKeys = () => []; // чем вернуться к рисованию из сквозного режима — знает main.js

export function initMode({ back }) {
  backKeys = back;
}

export function relabelMode() {
  const draw = state.mode === 'draw';
  const button = document.querySelector('#mode');
  // Режим назван словом; иконка — тот же смысл знаком: карандаш или клик сквозь холст.
  // Обе подписи лежат в одной клетке, видна одна: ширина кнопки — по длинной, и при
  // переключении соседние кнопки не сдвигаются.
  const labels = document.createElement('span');
  labels.className = 'mode-labels';
  for (const mode of ['draw', 'pass']) {
    const label = document.createElement('span');
    label.textContent = t(`mode.${mode}`);
    if (mode !== state.mode) label.className = 'off';
    labels.append(label);
  }
  button.replaceChildren(icon(draw ? 'pencil' : 'mouse-pointer-click', { size: 16 }), labels);
  // В сквозном режиме клавиши холста до него не доходят: подсказка называет то, что вернёт к рисованию.
  setTip(button, t('toolbar.mode'), draw ? keysList('pass') : backKeys());
  // Имя кнопки для диктора — видимое слово режима, а не общая подпись подсказки.
  button.setAttribute('aria-label', t(draw ? 'mode.draw' : 'mode.pass'));
}

export function setMode(mode) {
  finishEdit();
  state.mode = mode;
  document.body.className = `mode-${mode}`;
  relabelMode();
  if (mode === 'draw') api.focus();
  syncPassThrough();
  render(); // доска видна только в режиме рисования
}

export const toggleMode = () => setMode(state.mode === 'draw' ? 'pass' : 'draw');
