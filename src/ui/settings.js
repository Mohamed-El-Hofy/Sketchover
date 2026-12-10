// Раскрываемая панель настроек в порядке разделов бренда (set-order): общие (язык, автозапуск,
// обучение), горячие клавиши (keys-settings, globals-settings), обновления, конфиденциальность,
// дополнительно, «О программе» (about.js). Изменения действуют сразу, без «Сохранить».
import { LANGS, setLang, isRtl, t, translatePage } from '../i18n/index.js';
import { api } from './api.js';
import { initAbout, relabelAbout } from './about.js';
import { showToast } from './toast.js';

const $ = (s) => document.querySelector(s);
const panel = $('#settings');
const toggle = $('#settings-toggle');
const updateStatus = $('#update-status');
const updateAction = $('#update-action');
const updateProgress = $('#update-progress');

let info = null; // ответ get_settings
let onRelabel = () => {};
let status = { key: '', params: {} }; // последний статус обновлений — чтобы перевести при смене языка
let found = null; // найденное обновление

/* ---------- язык ---------- */
function applyLanguage() {
  translatePage();
  panel.dir = isRtl() ? 'rtl' : 'ltr';
  relabelAbout();
  setStatus(status.key, status.params);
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

/* ---------- обновления ---------- */
function setStatus(key, params = {}) {
  status = { key, params };
  updateStatus.textContent = key ? t(key, params) : '';
}

function setAction(key, handler) {
  updateAction.hidden = !key;
  if (!key) return;
  updateAction.dataset.i18n = key;
  updateAction.textContent = t(key);
  updateAction.onclick = handler;
}

async function checkUpdate() {
  setStatus('update.checking');
  setAction(null);
  try {
    found = await api.checkUpdate();
  } catch {
    setStatus('update.failed');
    setAction('settings.updates.check', checkUpdate);
    return;
  }
  toggle.classList.toggle('has-update', Boolean(found));
  if (found) {
    setStatus('update.available', { version: found.version });
    setAction('update.install', installUpdate);
  } else {
    setStatus('settings.updates.current');
    setAction('settings.updates.check', checkUpdate);
  }
}

async function installUpdate() {
  setAction(null);
  updateProgress.hidden = false;
  updateProgress.removeAttribute('value');
  try {
    await api.installUpdate(); // при успехе приложение перезапустится
  } catch {
    updateProgress.hidden = true;
    setStatus('update.failed');
    setAction('settings.updates.check', checkUpdate);
  }
}

api.on('update:progress', ({ received, total }) => {
  if (!total) return;
  const percent = Math.floor((received / total) * 100);
  updateProgress.value = percent;
  setStatus('update.downloading', { percent });
});
api.on('update:installing', () => setStatus('update.installing'));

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
  if (open && !status.key) checkUpdate();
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
  $('#auto-update').checked = info.updatesAuto;
  $('#auto-update').addEventListener('change', (e) => api.setAutoUpdate(e.target.checked));
  showStatistics(info.statisticsEnabled);
  $('#statistics').addEventListener('change', (e) => setStatistics(e.target.checked));
  // Данные и ответы человека остаются (Settings::reset); интерфейс перечитывает настройки заново.
  $('#reset-settings').addEventListener('click', () => {
    api.resetSettings().then(() => location.reload(), (e) => showToast(String(e)));
  });
  $('#quit').addEventListener('click', () => api.quit());
  initAbout(info);

  toggle.addEventListener('click', () => setOpen(panel.hidden));
  // Клавиши внутри панели не должны переключать инструменты; Esc сворачивает панель.
  panel.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') { setOpen(false); toggle.focus(); }
  });

  applyLanguage();
  if (info.updatesAuto) checkUpdate();
}
