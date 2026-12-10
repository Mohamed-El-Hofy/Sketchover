// Раздел «Обновления» (ProAnima Brand, upd-settings): статус и «Проверить обновления», найденная
// версия с «Что нового» и «Обновить», автопроверка (`updates.auto`) и канал (`updates.channel`).
// Ставится обновление только по кнопке; проверка не зависит от согласия на статистику.
import { t } from '../i18n/index.js';
import { api } from './api.js';
import { relabelAbout } from './about.js';

const $ = (s) => document.querySelector(s);
const toggle = $('#settings-toggle');
const statusEl = $('#update-status');
const actionEl = $('#update-action');
const progressEl = $('#update-progress');
const notesToggle = $('#update-notes-toggle');
const notesEl = $('#update-notes');

let info = null;
let status = { key: '', params: {} }; // последний статус — чтобы перевести при смене языка

function setStatus(key, params = {}) {
  status = { key, params };
  statusEl.textContent = key ? t(key, params) : '';
}

function setAction(key, handler) {
  actionEl.hidden = !key;
  if (!key) return;
  actionEl.dataset.i18n = key;
  actionEl.textContent = t(key);
  actionEl.onclick = handler;
}

// Заметки к версии из latest.json — обычный текст, без разметки.
function showNotes(notes) {
  notesToggle.hidden = !notes;
  notesEl.hidden = true;
  notesEl.textContent = notes ?? '';
}

export async function checkUpdate() {
  setStatus('update.checking');
  setAction(null);
  showNotes(null);
  let found;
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
    showNotes(found.notes?.trim());
  } else {
    setStatus('settings.updates.current');
    setAction('settings.updates.check', checkUpdate);
  }
}

async function installUpdate() {
  setAction(null);
  progressEl.hidden = false;
  progressEl.removeAttribute('value');
  try {
    await api.installUpdate(); // при успехе приложение перезапустится
  } catch {
    progressEl.hidden = true;
    setStatus('update.failed');
    setAction('settings.updates.check', checkUpdate);
  }
}

/** Ещё не проверяли — проверить (при первом открытии настроек). */
export function checkOnce() {
  if (!status.key) checkUpdate();
}

export const relabelUpdates = () => setStatus(status.key, status.params);

function buildChannels() {
  const select = $('#update-channel');
  for (const channel of ['stable', 'beta']) {
    const option = new Option('', channel);
    option.dataset.i18n = `settings.updates.${channel}`;
    select.append(option);
  }
  select.value = info.updatesChannel;
  select.addEventListener('change', () => {
    const was = info.updatesChannel;
    info.updatesChannel = select.value;
    api.setUpdateChannel(select.value).then(() => { relabelAbout(); checkUpdate(); }, () => {
      info.updatesChannel = was;
      select.value = was;
    });
  });
}

export function initUpdates(appInfo) {
  info = appInfo;
  buildChannels();
  $('#auto-update').checked = info.updatesAuto;
  $('#auto-update').addEventListener('change', (e) => api.setAutoUpdate(e.target.checked));
  notesToggle.addEventListener('click', () => { notesEl.hidden = !notesEl.hidden; });
  api.on('update:progress', ({ received, total }) => {
    if (!total) return;
    const percent = Math.floor((received / total) * 100);
    progressEl.value = percent;
    setStatus('update.downloading', { percent });
  });
  api.on('update:installing', () => setStatus('update.installing'));
  if (info.updatesAuto) checkUpdate();
}
