// Раздел «Обновления» (ProAnima Brand, upd-settings): статус и «Проверить обновления», найденная
// версия с «Что нового» и «Обновить», автопроверка (`updates.auto`) и канал (`updates.channel`).
// Ставится обновление только по кнопке; проверка не зависит от согласия на статистику.
import { t } from '../i18n/index.js';
import { api } from './api.js';
import { relabelAbout } from './about.js';
import { icon } from '../brand/pa-icons.js';

const $ = (s) => document.querySelector(s);
const toggle = $('#settings-toggle');
const statusEl = $('#update-status');
const actionEl = $('#update-action');
const progressEl = $('#update-progress');
const progressBar = progressEl.querySelector('i');
const notesToggle = $('#update-notes-toggle');
const notesEl = $('#update-notes');

let info = null;
let installing = false;
let status = { key: '', params: {}, busy: false }; // последний статус — чтобы перевести при смене языка

// busy — идёт короткое ожидание: рядом с текстом крутится loader-circle (индикаторы работы бренда).
function setStatus(key, params = {}, busy = false) {
  status = { key, params, busy };
  const spinner = busy ? [icon('loader-circle', { size: 16, className: 'pa-ui-icon spin' })] : [];
  statusEl.replaceChildren(...spinner, key ? t(key, params) : '');
}

// Полоса загрузки: число — процент; без числа — идёт, но сколько осталось, неизвестно; null — убрать.
function setProgress(percent) {
  const known = typeof percent === 'number';
  progressEl.hidden = percent === null;
  progressEl.classList.toggle('indeterminate', !known);
  progressBar.style.width = known ? `${percent}%` : '';
  if (known) progressEl.setAttribute('aria-valuenow', String(percent)); else progressEl.removeAttribute('aria-valuenow');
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
  notesToggle.setAttribute('aria-expanded', 'false');
  notesEl.hidden = true;
  notesEl.textContent = notes ?? '';
}

export async function checkUpdate() {
  // Пока ставится найденная версия, новая проверка (например, после смены канала) сбила бы её прогресс.
  if (installing) return;
  setStatus('update.checking', {}, true);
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
  installing = true;
  setAction(null);
  setProgress();
  try {
    await api.installUpdate(); // при успехе приложение перезапустится
  } catch {
    installing = false;
    setProgress(null);
    setStatus('update.failed');
    setAction('settings.updates.check', checkUpdate);
  }
}

/** Ещё не проверяли — проверить (при первом открытии настроек). */
export function checkOnce() {
  if (!status.key) checkUpdate();
}

export const relabelUpdates = () => setStatus(status.key, status.params, status.busy);

// Канал — два варианта, поэтому сегменты, а не список (FormControls бренда).
function buildChannels() {
  const group = $('#update-channel');
  const mark = () => group.querySelectorAll('button').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.channel === info.updatesChannel));
  });
  for (const channel of ['stable', 'beta']) {
    const b = document.createElement('button');
    b.dataset.channel = channel;
    b.dataset.i18n = `settings.updates.${channel}`;
    b.addEventListener('click', () => {
      const was = info.updatesChannel;
      if (channel === was) return;
      info.updatesChannel = channel;
      mark();
      api.setUpdateChannel(channel).then(() => { relabelAbout(); checkUpdate(); }, () => {
        info.updatesChannel = was;
        mark();
      });
    });
    group.append(b);
  }
  mark();
}

export function initUpdates(appInfo) {
  info = appInfo;
  buildChannels();
  $('#auto-update').checked = info.updatesAuto;
  $('#auto-update').addEventListener('change', (e) => api.setAutoUpdate(e.target.checked));
  notesToggle.addEventListener('click', () => {
    notesEl.hidden = !notesEl.hidden;
    notesToggle.setAttribute('aria-expanded', String(!notesEl.hidden));
  });
  api.on('update:progress', ({ received, total }) => {
    if (!total) return;
    const percent = Math.floor((received / total) * 100);
    setProgress(percent);
    setStatus('update.downloading', { percent });
  });
  api.on('update:installing', () => { setProgress(); setStatus('update.installing', {}, true); });
  if (info.updatesAuto) checkUpdate();
}
