'use strict';
const el = id => document.getElementById(id);
const boxes = [...document.querySelectorAll('#setup input[type=checkbox]')];
const dateToday = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const settings = () => ({
  className: el('className').value.trim(),
  date: el('classDate').value,
  fields: boxes.filter(box => box.checked).map(box => box.value)
});
function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}
function studentCard(config) {
  const card = element('article');
  card.className = 'checkin';
  const date = config.date && new Date(config.date + 'T12:00:00').toLocaleDateString(undefined, {dateStyle:'long'});
  card.append(element('h1', config.className || 'Your class'), element('p', 'Attendance · ' + (date || 'Class date')));
  const form = element('form');
  form.dataset.attendance = '1';
  for (const name of ['Name', ...config.fields]) {
    const label = element('label', name);
    const input = element('input');
    input.name = name;
    input.type = name === 'Email' ? 'email' : 'text';
    input.maxLength = 200;
    input.required = true;
    label.append(input);
    form.append(label);
  }
  const submit = element('button', 'Record my attendance');
  submit.type = 'submit';
  form.append(submit);
  card.append(form);
  return card;
}
function preview() { el('preview').replaceChildren(studentCard(settings())); }
let token;
let hostedOrigin = location.origin;
let sheets = [];
let rows = [];
let fields = [];
let revision = 0;
const selected = () => sheets.find(s => s.slug === el('sheet').value);
const parseAttConfig = raw => {
  try {
    const parsed = JSON.parse(raw || '{}');
    return {
      className: typeof parsed.className === 'string' ? parsed.className : '',
      date: typeof parsed.date === 'string' ? parsed.date : '',
      fields: Array.isArray(parsed.fields) ? parsed.fields : [],
    };
  } catch {
    return { className: '', date: '', fields: [] };
  }
};
const notify = (msg, isError = false) => {
  const n = el('notice');
  n.className = 'status-banner ' + (isError ? 'status-banner--error' : 'status-banner--success');
  n.textContent = msg;
};
async function api(path, method = 'GET', body) {
  const init = { method, cache: 'no-store', headers: { 'X-Owner-Token': token } };
  if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  const response = await fetch(path, init);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Request failed. Try again.');
  return data;
}
async function loadSheets(preferred) {
  const data = await api('/api/dashboard');
  hostedOrigin = data.hostedOrigin || location.origin;
  sheets = data.sites.filter(site => site.attendance_config);
  el('sheet').replaceChildren(...sheets.map(s => new Option(s.title, s.slug)));
  if (sheets.some(s => s.slug === preferred)) el('sheet').value = preferred;
  el('empty').textContent = 'Your published attendance sheets will appear here.';
  el('empty').hidden = Boolean(sheets.length);
  el('manage').hidden = el('picker').hidden = !sheets.length;
  if (sheets.length) await showSheet();
}
async function showSheet() {
  const version = ++revision;
  const site = selected();
  if (!site) return;
  el('shareUrl').value = new URL('/s/' + site.slug, hostedOrigin).href;
  el('toggle').textContent = site.attendance_closed ? 'Reopen attendance' : 'Close attendance';
  el('records').replaceChildren();
  rows = [];
  el('csv').disabled = true;
  el('count').textContent = 'Loading check-ins…';
  try {
    const data = await api('/api/submissions/export?slug=' + encodeURIComponent(site.slug));
    if (version !== revision) return;
    fields = ['Name', ...parseAttConfig(site.attendance_config).fields, 'Received (UTC)'];
    rows = data.submissions.map(s => {
      let values = {};
      try { values = JSON.parse(s.payload_json || '{}'); } catch {}
      return [...fields.slice(0,-1).map(key => values[key] || ''), s.created_at];
    });
    for (const [index, values] of [fields,...rows].entries()) {
      const tr = element('tr');
      tr.append(...values.map(value => element(index ? 'td' : 'th', value)));
      el('records').append(tr);
    }
    el('count').textContent = rows.length + (rows.length === 1 ? ' check-in' : ' check-ins');
    el('csv').disabled = !rows.length;
  } catch (err) { if (version === revision) el('count').textContent = 'Could not load check-ins. Refresh to retry.'; }
}
el('classDate').value = dateToday();
el('setup').oninput = preview;
preview();
el('setup').onsubmit = async event => {
  event.preventDefault();
  const attendance = settings();
  if (!attendance.className) { el('className').focus(); return; }
  el('publish').disabled = true;
  let published;
  try {
    let savedToken = localStorage.getItem('drophost_owner_token');
    if (!savedToken) {
      savedToken = token || crypto.randomUUID();
      localStorage.setItem('drophost_owner_token', savedToken);
    }
    token = savedToken;
    const doc = document.implementation.createHTMLDocument(attendance.className);
    doc.documentElement.lang = 'en';
    const viewport = doc.createElement('meta');
    viewport.name = 'viewport';
    viewport.content = 'width=device-width, initial-scale=1';
    doc.head.append(viewport, el('studentStyle').cloneNode(true));
    doc.body.style.cssText = 'margin:0;padding:clamp(20px,8vh,80px) 16px;background:#eaf0eb';
    doc.body.append(studentCard(attendance));
    published = await api('/api/deploy','POST',{
      slug:'class-' + crypto.randomUUID(), title:attendance.className + ' · ' + attendance.date,
      attendance, html:'<!doctype html>' + doc.documentElement.outerHTML
    });
    await loadSheets(published.slug);
    notify('Published. Copy the student link to share it with your class.');
    el('copy').focus();
  } catch (err) { notify(published ? 'Published. Reload to view your sheet.' : err.message, !published); }
  finally { el('publish').disabled = false; }
};
el('sheet').onchange = el('refresh').onclick = showSheet;
el('toggle').onclick = async () => {
  const site = selected();
  if (!site) return;
  el('toggle').disabled = true;
  try {
    await api('/api/sites/' + site.slug, 'PATCH', {attendanceClosed:!site.attendance_closed});
    site.attendance_closed = !site.attendance_closed;
    notify(site.attendance_closed ? 'Attendance closed.' : 'Attendance reopened.');
    await showSheet();
  } catch (err) { notify(err.message, true); }
  finally { el('toggle').disabled = false; }
};
el('reuse').onclick = () => {
  const site = selected();
  if (!site) return;
  const config = parseAttConfig(site.attendance_config);
  el('className').value = config.className;
  el('classDate').value = dateToday();
  boxes.forEach(box => { box.checked = config.fields.includes(box.value); });
  preview();
  el('classDate').focus();
  notify('Choose the date and publish a new sheet.');
};
el('copy').onclick = async () => {
  try { await navigator.clipboard.writeText(el('shareUrl').value); notify('Student link copied.'); }
  catch { el('shareUrl').select(); notify('Copy the selected student link.'); }
};
el('csv').onclick = () => {
  const site = selected();
  if (!site) return;
  const cell = value => {
    const text = String(value);
    const safe = /^[\s]*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"','""') + '"';
  };
  const csv = [fields,...rows].map(row => row.map(cell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
  const a = element('a'); a.href = url; a.download = site.slug + '.csv'; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
try {
  token = localStorage.getItem('drophost_owner_token');
  if (token) {
    loadSheets().catch(() => { el('empty').textContent = 'Could not load your sheets. Reload to retry.'; });
  }
} catch {
  el('publish').disabled = true;
  el('empty').textContent = 'Enable browser storage to create and manage your attendance sheets.';
}
