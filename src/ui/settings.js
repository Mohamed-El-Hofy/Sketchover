// Раскрываемая панель настроек в порядке разделов бренда (set-order): общие (язык, автозапуск,
// обучение), горячие клавиши (keys-settings, globals-settings), обновления, конфиденциальность,
// (updates.js), дополнительно, «О программе» (about.js). Изменения действуют сразу, без «Сохранить».
import { LANGS, setLang, isRtl, t, translatePage } from '../i18n/index.js';
import { api } from './api.js';
import { initAbout, relabelAbout } from './about.js';
import { showToast } from './toast.js';
import { initUpdates, checkOnce, relabelUpdates } from './updates.js';
import { actionFor } from './shortcuts.js';
import { comboFromEvent } from '../core/keymap.js';
import { isMac } from './keys.js';

const $ = (s) => document.querySelector(s);
const panel = $('#settings');
const toggle = $('#settings-toggle');

let info = null; // ответ get_settings
let onRelabel = () => {};

/* ---------- язык ---------- */
function applyLanguage() {
  translatePage();
  panel.dir = isRtl() ? 'rtl' : 'ltr';
  relabelAbout();
  relabelUpdates();
  onRelabel();
  api.setLanguage(info.language, { show: t('tray.show'), quit: t('tray.quit') });
}

function buildLanguageList() {
  const select = $('#lang');
  const system = document.createElement('option');
  system.value = 'system';
  system.dataset.i18n = 'settings.language.system';
  select.append(system);
  for (const { code, name } of LANGS) select.append(new Option(name, code));
  select.value = info.language;
  select.addEventListener('change', () => {
    info.language = select.value;
    setLang(info.language);
    applyLanguage();
  });
}

/* ---------- конфиденциальность ---------- */
export function showStatistics(enabled) {
  $('#statistics').checked = enabled;
}

// Ответ на вопрос о статистике; выключатель — тоже ответ: после него не спрашиваем.
export function setStatistics(enabled) {
  const was = info.statisticsEnabled;
  info.statisticsEnabled = enabled;
  info.statisticsAsked = true;
  showStatistics(enabled);
  api.setStatistics(enabled).catch(() => { info.statisticsEnabled = was; showStatistics(was); });
}

/* ---------- панель ---------- */
function setOpen(open) {
  panel.hidden = !open;
  // Памятка справа просвечивала бы сквозь настройки на небольших экранах.
  document.body.classList.toggle('settings-open', open);
  toggle.setAttribute('aria-expanded', String(open));
  if (open) checkOnce();
}
export const isSettingsOpen = () => !panel.hidden;
/** Ctrl+, (Cmd+, на macOS) — открыть или свернуть настройки (set-shortcut). */
export const toggleSettings = () => setOpen(panel.hidden);

export function initSettings(appInfo, { relabel, tour }) {
  info = appInfo;
  onRelabel = relabel;
  $('#tour-again').addEventListener('click', () => { setOpen(false); tour(); });
  setLang(info.language);
  buildLanguageList();

  $('#autostart').checked = info.autostart;
  $('#autostart').addEventListener('change', (e) => {
    api.setAutostart(e.target.checked).catch(() => { e.target.checked = !e.target.checked; });
  });
  showStatistics(info.statisticsEnabled);
  $('#statistics').addEventListener('change', (e) => setStatistics(e.target.checked));
  // Данные и ответы человека остаются (Settings::reset); интерфейс перечитывает настройки заново.
  $('#reset-settings').addEventListener('click', () => {
    api.resetSettings().then(() => location.reload(), (e) => showToast(String(e)));
  });
  $('#quit').addEventListener('click', () => api.quit());
  initAbout(info);

  toggle.addEventListener('click', () => setOpen(panel.hidden));
  // Клавиши внутри панели не должны переключать инструменты; Esc и клавиша настроек сворачивают панель.
  panel.addEventListener('keydown', (e) => {
    e.stopPropagation();
    const combo = comboFromEvent(e, isMac());
    if (e.key === 'Escape' || (combo && actionFor(combo) === 'settings')) {
      e.preventDefault();
      setOpen(false);
      toggle.focus();
    }
  });

  initUpdates(info);
  applyLanguage();
}
