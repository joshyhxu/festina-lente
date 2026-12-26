'use strict';

/* The list lives in items.txt. See README.md for the format.
   Visitors read it. Josh can change it from this page once his browser holds a
   GitHub key: every change is then a commit to items.txt. The key is kept in
   that browser only and is sent to api.github.com and nowhere else. */

const REPO = 'joshyhxu/festina-lente';
const BRANCH = 'main';
const API = `https://api.github.com/repos/${REPO}/contents/`;
const PHOTO_SIZE = 1600; // longest side, in pixels
const KEY_NAME = 'festina-lente-key';
const NEW_KEY_URL = 'https://github.com/settings/personal-access-tokens/new?' + new URLSearchParams({
  name: 'Festina Lente list',
  description: 'Lets me tick and edit my list from the website',
  target_name: 'joshyhxu',
  expires_in: '366',
  contents: 'write',
});
// Things done that were never on the list go under this heading in items.txt.
const PAST = 'Reverse bucket list';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

const $ = (selector) => document.querySelector(selector);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

let lines = [];
let filter = '';
let key = readKey();
const fresh = new Map(); // photos added in this visit, shown before the site has caught up

/* ---------- the file format ---------- */

function parseItem(raw) {
  const item = { raw, name: raw.trim(), tag: '', plan: '', done: '', until: '', note: '', high: false, photo: '' };
  let m = item.name.match(/^(.*?)\s+::\s+(.*)$/);
  if (m) { item.name = m[1]; item.note = m[2]; }
  m = item.name.match(/^(.*?)\s*--\s*(\d{4}(?:-\d{2}){0,2})(?:\s+to\s+(\d{4}(?:-\d{2}){0,2}))?$/);
  if (m) { item.name = m[1]; item.done = m[2]; item.until = m[3] || ''; }
  while ((m = item.name.match(/^(.*\S)\s+(?:#(\S+)|@(\d{4}(?:-\d{2})?)|\^([\w.-]*))$/))) {
    item.name = m[1];
    if (m[2]) item.tag = m[2].replace(/-/g, ' ');
    else if (m[3]) item.plan = m[3];
    else { item.high = true; item.photo = m[4]; }
  }
  return item;
}

function writeItem(item) {
  let s = clean(item.name);
  if (item.plan) s += `  @${item.plan}`;
  if (clean(item.tag)) s += `  #${clean(item.tag).replace(/\s+/g, '-')}`;
  if (item.high) s += `  ^${item.photo}`;
  if (item.done) s += `  -- ${item.done}${item.until ? ` to ${item.until}` : ''}`;
  if (item.note && item.note.trim()) s += `  :: ${item.note.trim().replace(/\s+/g, ' ')}`;
  return s;
}

// Keeps typed text from being read as part of the format.
function clean(s) {
  return (s || '').replace(/\s+/g, ' ').replace(/::/g, ':').replace(/--+/g, '-')
    .replace(/^[\s>#]+/, '').trim();
}

const isBucket = (line) => line.trim().startsWith('>');
const isItem = (line) => line.trim() && !/^[>#]/.test(line.trim());

function parse(all) {
  const buckets = [];
  all.forEach((line) => {
    if (isBucket(line)) {
      buckets.push({ raw: line, name: line.trim().slice(1).trim(), items: [] });
    } else if (isItem(line)) {
      if (!buckets.length) buckets.push({ raw: '', name: 'The list', items: [] });
      buckets[buckets.length - 1].items.push(parseItem(line));
    }
  });
  return buckets;
}

/* ---------- dates ---------- */

const pad = (n) => String(n).padStart(2, '0');

function sayDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return [d, m && MONTHS[m - 1], y].filter(Boolean).join(' ');
}

// "August to September 2022", "August 2025 to August 2026", "3 to 9 May 2026"
function sayRange(from, until) {
  if (!until || until === from) return sayDate(from);
  const a = from.split('-');
  const b = until.split('-');
  let start = sayDate(from);
  if (a.length === b.length && a.length > 1 && a[0] === b[0]) {
    start = a.length === 3 && a[1] === b[1] ? String(Number(a[2])) : start.replace(` ${a[0]}`, '');
  }
  return `${start} to ${sayDate(until)}`;
}

function monthsAway(plan) {
  const [y, m] = plan.split('-').map(Number);
  const now = new Date();
  return (y - now.getFullYear()) * 12 + (m - 1 - now.getMonth());
}

function sayAway(n) {
  return n === 0 ? 'this month' : n === 1 ? 'next month' : `in ${n} months`;
}

/* ---------- drawing the page ---------- */

function draw() {
  const buckets = parse(lines);
  const all = buckets.flatMap((b) => b.items);
  const tags = [...new Set(all.map((i) => i.tag).filter(Boolean))];
  if (filter && !tags.includes(filter)) filter = '';
  const shown = (i) => !filter || i.tag === filter;
  document.body.classList.toggle('owner', !!key);

  const next = all
    .filter((i) => !i.done && i.plan.length === 7 && monthsAway(i.plan) >= 0)
    .sort((a, b) => a.plan.localeCompare(b.plan))[0];
  $('#next').hidden = !next;
  if (next) {
    $('#next-name').textContent = next.name;
    $('#next-name').classList.toggle('long', next.name.length > 12);
    $('#next-when').textContent = `${sayDate(next.plan)}, ${sayAway(monthsAway(next.plan))}`;
  }

  $('#filters').innerHTML = ['', ...tags].map((t) =>
    `<button type="button" data-filter="${esc(t)}" aria-pressed="${t === filter}">${esc(t || 'Everything')}</button>`).join('');

  $('#buckets').innerHTML = buckets.map((b, n) => {
    const items = b.items.filter((i) => !i.done && shown(i))
      .sort((x, y) => (planOrder(x) < planOrder(y) ? -1 : planOrder(x) > planOrder(y) ? 1 : 0));
    if (!items.length && (filter || !key || b.name === PAST)) return '';
    return `<section class="band depth-${Math.min(n, 2)}"><div class="wrap">
      <header><h2>${esc(b.name)}</h2>${key && b.raw
        ? `<button type="button" class="link" data-bucket="${esc(b.raw)}">Rename<span class="sr"> ${esc(b.name)}</span></button>` : ''}</header>
      <ul>${items.map(itemRow).join('') || '<li class="empty">Nothing here at the moment.</li>'}</ul>
    </div></section>`;
  }).join('');

  const done = all.filter((i) => i.done && shown(i)).sort((a, b) => b.done.localeCompare(a.done));
  $('#done').hidden = !done.length && !key;
  $('#jump').hidden = !done.length;
  const years = [...new Set(done.map((i) => i.done.slice(0, 4)))];
  $('#years').innerHTML = years.map((y) => `<section class="year"><h3>${esc(y)}</h3>
    <ul>${done.filter((i) => i.done.startsWith(y)).map(doneRow).join('')}</ul></section>`).join('');

  drawHighlights(all.filter((i) => i.done && i.high));

  $('#unlock').hidden = !!key;
  $('#lock').hidden = !key;
}

// The highlights page: every done item marked with ^, told in order through each year.
function drawHighlights(picked) {
  $('#to-highlights').hidden = !picked.length && !key;
  const years = [...new Set(picked.map((i) => i.done.slice(0, 4)))].sort().reverse();
  $('#highlight-years').innerHTML = years.map((y) => `<section class="wrap" aria-label="${esc(y)}"><h2>${esc(y)}</h2>
    <div class="spread">${picked.filter((i) => i.done.startsWith(y)).sort((a, b) => (a.done < b.done ? -1 : 1)).map(highlight).join('')}</div></section>`).join('')
    || `<p class="wrap none">${key ? 'Nothing picked yet. Go to the list, tick something you’ve done, and choose “One of the year’s highlights”.' : 'Nothing here yet.'}</p>`;
}

function highlight(i) {
  const month = MONTHS[Number(i.done.split('-')[1]) - 1] || i.done.slice(0, 4);
  const edit = (label) => `<button type="button" class="link" data-tick="${esc(i.raw)}">${label}<span class="sr"> ${esc(i.name)}</span></button>`;
  const picture = i.photo
    ? `<img src="${esc(fresh.get(i.photo) || `photos/${i.photo}`)}" alt="${esc(i.name)}" loading="lazy">`
    : `<div class="blank"><span aria-hidden="true">${esc(month)}</span>${key ? edit('Add your photo') : ''}</div>`;
  const words = i.note ? `<p>${esc(i.note)}</p>` : key ? '<p class="todo">Your line goes here</p>' : '';
  return `<figure>${picture}<figcaption><h3>${esc(i.name)}</h3><span class="when">${esc(sayRange(i.done, i.until))}</span>${words}${key ? edit('Edit') : ''}</figcaption></figure>`;
}

function showView() {
  const on = location.hash === '#highlights';
  $('#highlights').hidden = !on;
  $('#list').hidden = on;
  document.title = on ? 'Highlights, Festina Lente' : 'Festina Lente';
  if (location.hash === '#done') $('#done').scrollIntoView();
  else scrollTo(0, 0);
}

function box(i) {
  const cls = `box${i.done ? ' ticked' : ''}`;
  return key
    ? `<button type="button" class="${cls}" data-tick="${esc(i.raw)}" aria-label="${i.done ? 'Change when I did' : 'Tick off'} ${esc(i.name)}"></button>`
    : `<span class="${cls}" aria-hidden="true"></span>`;
}

function editButton(i) {
  return key ? `<button type="button" class="link" data-edit="${esc(i.raw)}">Edit<span class="sr"> ${esc(i.name)}</span></button>` : '';
}

// Soonest first; a plan with only a year comes after that year's months, no plan comes last.
const planOrder = (i) => (i.plan ? i.plan.padEnd(7, '~') : '~');

function doneRow(i) {
  return `<li>${box(i)}<div><span class="name">${esc(i.name)}</span>
    <span class="when">${esc(sayRange(i.done, i.until))}</span>${i.note ? `<p>${esc(i.note)}</p>` : ''}</div>${editButton(i)}</li>`;
}

function itemRow(i) {
  const small = [i.plan && sayDate(i.plan), i.tag].filter(Boolean).map(esc).join(', ');
  return `<li${i.plan ? ' class="planned"' : ''}>${box(i)}<div><span class="name">${esc(i.name)}</span>${small ? ` <small>${small}</small>` : ''}${i.note ? `<p>${esc(i.note)}</p>` : ''}</div>${editButton(i)}</li>`;
}

/* ---------- reading and saving ---------- */

function readKey() {
  try { return localStorage.getItem(KEY_NAME) || ''; } catch { return ''; }
}

function setKey(value) {
  key = value;
  try {
    if (value) localStorage.setItem(KEY_NAME, value);
    else localStorage.removeItem(KEY_NAME);
  } catch { /* private browsing: the key lasts until the tab closes */ }
}

async function github(path, options = {}) {
  const url = API + path + (options.method ? '' : `?ref=${BRANCH}`);
  const res = await fetch(url, {
    ...options,
    cache: 'no-store',
    headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${key}` },
  });
  if (res.ok) return res.json();
  const error = new Error({
    401: 'Your key has expired or been removed. Lock this device, then unlock it with a new key.',
    403: 'This key isn’t allowed to change the list. Make a new one and check that festina-lente is selected.',
    404: 'This key can’t see the list. Make a new one and check that festina-lente is selected.',
  }[res.status] || 'GitHub didn’t accept that. Try again in a minute.');
  error.status = res.status;
  throw error;
}

async function readRemote() {
  const file = await github('items.txt');
  const bytes = Uint8Array.from(atob(file.content.replace(/\s/g, '')), (c) => c.charCodeAt(0));
  return { sha: file.sha, lines: new TextDecoder().decode(bytes).split(/\r?\n/) };
}

const encode = (text) => encodeBytes(new TextEncoder().encode(text));

function encodeBytes(bytes) {
  let s = '';
  bytes.forEach((b) => { s += String.fromCharCode(b); });
  return btoa(s);
}

// Applies one change to the newest copy of the file, so edits made elsewhere survive.
async function commit(change, message) {
  for (let attempt = 0; ; attempt++) {
    const remote = await readRemote();
    const updated = change(remote.lines);
    try {
      await github('items.txt', {
        method: 'PUT',
        body: JSON.stringify({ message, branch: BRANCH, sha: remote.sha, content: encode(updated.join('\n')) }),
      });
      return { before: remote.lines, after: updated };
    } catch (e) {
      if (e.status !== 409 || attempt === 2) throw e;
    }
  }
}

// Redraws a photo at a sensible size. Drawing it afresh also leaves behind everything
// the camera stored with it, including where it was taken.
async function shrink(file) {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, PHOTO_SIZE / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  const pen = canvas.getContext('2d');
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return new Promise((done, fail) => {
    canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error())), 'image/jpeg', 0.85);
  });
}

async function uploadPhoto(name, blob) {
  const content = encodeBytes(new Uint8Array(await blob.arrayBuffer()));
  await github(`photos/${name}`, { method: 'PUT', body: JSON.stringify({ message: 'Add a photo', branch: BRANCH, content }) });
}

async function deletePhoto(name) {
  const { sha } = await github(`photos/${name}`);
  await github(`photos/${name}`, { method: 'DELETE', body: JSON.stringify({ message: 'Remove a photo', branch: BRANCH, sha }) });
}

let queue = Promise.resolve();

// before and after are extra steps around the save, used for photos.
function save(change, message, said, { before: first, after: last } = {}) {
  queue = queue.then(async () => {
    const previous = lines;
    try {
      lines = change(lines);
      draw();
      tell('Saving…');
      if (first) await first();
      const { before, after } = await commit(change, message);
      lines = after;
      draw();
      if (last) {
        try { await last(); } catch { said += ' The old photo is still in the photos folder on GitHub.'; }
        tell(said);
        return;
      }
      tell(said, () => save((now) => {
        if (now.join('\n') !== after.join('\n')) throw new Error('The list has changed since, so that can’t be undone here.');
        return before;
      }, `Undo: ${message}`, 'Undone.'));
    } catch (e) {
      lines = previous;
      draw();
      tell(`Not saved. ${e instanceof TypeError ? 'Check your connection and try again.' : e.message}`);
    }
  });
}

function replaceLine(raw, make) {
  return (all) => {
    const at = all.indexOf(raw);
    if (at < 0) throw new Error('That line was changed somewhere else. Reload the page to see the newest list.');
    return make(all, at);
  };
}

function swapLine(raw, item) {
  return replaceLine(raw, (all, at) => all.with(at, writeItem(item)));
}

// Puts an item at the end of a bucket, adding the bucket if it is new.
function insert(all, bucketName, line) {
  const out = [...all];
  let start = out.findIndex((l) => isBucket(l) && l.trim().slice(1).trim() === bucketName);
  if (start < 0) {
    while (out.length && !out[out.length - 1].trim()) out.pop();
    out.push('', `> ${bucketName}`, line, '');
    return out;
  }
  let end = start + 1;
  while (end < out.length && !isBucket(out[end])) end++;
  while (end > start + 1 && !out[end - 1].trim()) end--;
  out.splice(end, 0, line);
  return out;
}

let toastTimer;
function tell(text, undo) {
  const toast = $('#toast');
  clearTimeout(toastTimer);
  toast.replaceChildren(text);
  if (undo) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = 'Undo';
    b.onclick = undo;
    toast.append(b);
  }
  toast.classList.add('up');
  if (text !== 'Saving…') toastTimer = setTimeout(() => toast.classList.remove('up'), 9000);
}

/* ---------- dialogs ---------- */

function ask(title, body, buttons, onSubmit) {
  const dialog = $('#dialog');
  dialog.innerHTML = `<form method="dialog" novalidate><h2 id="dialog-title">${esc(title)}</h2>${body}
    <p class="problem" role="alert"></p>
    <footer>${buttons.map(([value, label, cls]) =>
      `<button value="${value}" class="${cls || ''}" ${value === 'cancel' ? 'type="button"' : ''}>${label}</button>`).join('')}</footer></form>`;
  const form = dialog.firstElementChild;
  dialog.querySelector('[value=cancel]').onclick = () => dialog.close();
  form.onsubmit = async (e) => {
    e.preventDefault();
    const problem = await onSubmit(new FormData(form), e.submitter ? e.submitter.value : 'ok');
    if (problem) form.querySelector('.problem').textContent = problem;
    else dialog.close();
  };
  dialog.showModal();
  return form;
}

const option = (value, label, chosen) =>
  `<option value="${esc(value)}"${String(value) === String(chosen) ? ' selected' : ''}>${esc(label)}</option>`;

function dateFields(iso, { from, to, day, id = '' }) {
  const [y = '', m = '', d = ''] = iso.split('-');
  const years = [];
  for (let n = from; n <= to; n++) years.push(n);
  if (y && !years.includes(Number(y))) years.push(Number(y));
  return `<div class="date">
    ${day ? `<label for="f-${id}day">Day<select id="f-${id}day" name="${id}day">${option('', '–', d)}${Array.from({ length: 31 }, (_, n) => option(pad(n + 1), n + 1, d)).join('')}</select></label>` : ''}
    <label for="f-${id}month">Month<select id="f-${id}month" name="${id}month">${option('', day ? 'Not sure' : 'Any', m)}${MONTHS.map((n, k) => option(pad(k + 1), n, m)).join('')}</select></label>
    <label for="f-${id}year">Year<select id="f-${id}year" name="${id}year">${day ? '' : option('', 'No date', y)}${years.map((n) => option(n, n, y)).join('')}</select></label></div>`;
}

function readDate(data, id = '') {
  const y = data.get(`${id}year`);
  const m = data.get(`${id}month`);
  const d = data.get(`${id}day`);
  if (!y) return '';
  if (!m) return y;
  if (!d) return `${y}-${m}`;
  const last = new Date(Number(y), Number(m), 0).getDate();
  return Number(d) > last ? null : `${y}-${m}-${d}`;
}

function localToday() {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// The "when did you do it" part of a dialog, with an optional end date.
function whenFields(from, until) {
  const years = { from: 2000, to: new Date().getFullYear(), day: true };
  return `<fieldset><legend>When did you do it?</legend>${dateFields(from, years)}</fieldset>
    <label class="check" for="f-long"><input id="f-long" name="long" type="checkbox"${until ? ' checked' : ''}>It went on for a while</label>
    <fieldset id="f-end"${until ? '' : ' hidden'}><legend>Until</legend>${dateFields(until || from, { ...years, id: 'end-' })}</fieldset>`;
}

function wireWhen(form) {
  form.elements.high.onchange = (e) => { form.querySelector('#f-picture').hidden = !e.target.checked; };
  form.elements.long.onchange = (e) => { form.querySelector('#f-end').hidden = !e.target.checked; };
}

function readWhen(data) {
  const done = readDate(data);
  const until = data.get('long') ? readDate(data, 'end-') : '';
  const today = localToday();
  if (done === null || until === null) return { problem: 'That month doesn’t have that many days.' };
  if (done > today || until > today) return { problem: 'That date hasn’t happened yet.' };
  const shared = Math.min(done.length, until.length);
  if (until && until.slice(0, shared) < done.slice(0, shared)) return { problem: 'The end is before the start.' };
  return { done, until: until === done ? '' : until };
}

const noteField = (note) =>
  `<label for="f-note">A line about it, if you like<input id="f-note" name="note" value="${esc(note)}" autocomplete="off"></label>`;

function highlightFields(item) {
  return `<label class="check" for="f-high"><input id="f-high" name="high" type="checkbox"${item.high ? ' checked' : ''}>One of the year’s highlights</label>
    <div id="f-picture"${item.high ? '' : ' hidden'}>
      <label for="f-photo">${item.photo ? 'Swap the photo' : 'A photo for it'}<input id="f-photo" name="photo" type="file" accept="image/*"></label>
      ${item.photo ? '<label class="check" for="f-drop"><input id="f-drop" name="drop" type="checkbox">Remove the photo</label>' : ''}
      <p class="hint">It’s made smaller, and its location is removed, before it leaves this device.</p></div>`;
}

// Reads those fields. Returns what to store, and the photo steps to pass to save().
async function readHighlight(data, item) {
  const high = !!data.get('high');
  const file = data.get('photo');
  const steps = {};
  let photo = high && !data.get('drop') ? item.photo : '';
  if (high && file && file.size) {
    let blob;
    try { blob = await shrink(file); } catch { return { problem: 'This browser can’t open that photo. Try a JPEG, or add it from your phone.' }; }
    const slug = item.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'photo';
    photo = `${slug}-${Date.now().toString(36)}.jpg`;
    fresh.set(photo, URL.createObjectURL(blob));
    steps.before = () => uploadPhoto(photo, blob);
  }
  if (item.photo && item.photo !== photo) steps.after = () => deletePhoto(item.photo);
  return { high, photo, steps };
}

function tagField(tag) {
  const tags = [...new Set(parse(lines).flatMap((b) => b.items.map((i) => i.tag)).filter(Boolean))];
  return `<label for="f-tag">Type<input id="f-tag" name="tag" list="tags" value="${esc(tag)}" autocomplete="off"><datalist id="tags">${tags.map((t) => option(t, t)).join('')}</datalist></label>`;
}

function tickDialog(raw) {
  const item = parseItem(raw);
  const home = parse(lines).find((b) => b.items.some((i) => i.raw === raw));
  const canUntick = item.done && home && home.name !== PAST;
  wireWhen(ask(item.name, whenFields(item.done || localToday(), item.until) + noteField(item.note) + highlightFields(item),
    [['ok', item.done ? 'Save' : 'Tick it off', 'main'], ...(canUntick ? [['undo', 'Not done yet']] : []), ['cancel', 'Cancel']],
    async (data, pressed) => {
      if (pressed === 'undo') {
        save(swapLine(raw, { ...item, done: '', until: '', note: '', high: false, photo: '' }), `Untick: ${item.name}`, `${item.name} is back on the list.`,
          item.photo ? { after: () => deletePhoto(item.photo) } : {});
        return '';
      }
      const { problem, done, until } = readWhen(data);
      if (problem) return problem;
      const extra = await readHighlight(data, item);
      if (extra.problem) return extra.problem;
      save(swapLine(raw, { ...item, done, until, note: data.get('note'), high: extra.high, photo: extra.photo }),
        `Done: ${item.name}`, item.done ? 'Saved.' : `${item.name}, done.`, extra.steps);
      return '';
    }));
}

function addDoneDialog() {
  wireWhen(ask('Add something you’ve done', `
    <label for="f-name">What<input id="f-name" name="name" autocomplete="off"></label>
    ${tagField('')}${whenFields(localToday().slice(0, 4), '')}${noteField('')}${highlightFields(parseItem(''))}`,
  [['ok', 'Add', 'main'], ['cancel', 'Cancel']],
  async (data) => {
    const name = clean(data.get('name'));
    if (!name) return 'Give it a name first.';
    const { problem, done, until } = readWhen(data);
    if (problem) return problem;
    const { problem: trouble, high, photo, steps } = await readHighlight(data, { ...parseItem(''), name });
    if (trouble) return trouble;
    const line = writeItem({ name, tag: data.get('tag'), done, until, note: data.get('note'), high, photo });
    save((all) => insert(all, PAST, line), `Add done: ${name}`, `${name} added.`, steps);
    return '';
  }));
}

function editDialog(raw) {
  const item = raw ? parseItem(raw) : parseItem('');
  const buckets = parse(lines);
  const home = raw ? buckets.find((b) => b.items.some((i) => i.raw === raw)) : buckets[0];
  const homeName = home ? home.name : '';
  const year = new Date().getFullYear();
  const form = ask(raw ? 'Edit' : 'Add something', `
    <label for="f-name">What<input id="f-name" name="name" value="${esc(item.name)}" autocomplete="off"></label>
    <label for="f-bucket">Time of life<select id="f-bucket" name="bucket">${buckets.filter((b) => b.name !== PAST || homeName === PAST).map((b) => option(b.name, b.name, homeName)).join('')}${option('+', 'New time of life…')}</select></label>
    <label for="f-new" hidden>Name for the new one<input id="f-new" name="fresh" autocomplete="off"></label>
    ${tagField(item.tag)}
    ${item.done ? '' : `<fieldset><legend>Planned for</legend>${dateFields(item.plan, { from: year, to: year + 15 })}</fieldset>`}
    ${noteField(item.note)}`,
  [['ok', raw ? 'Save' : 'Add', 'main'], ...(raw ? [['delete', 'Delete']] : []), ['cancel', 'Cancel']],
  (data, pressed) => {
    if (pressed === 'delete') {
      save(replaceLine(raw, (all, at) => all.toSpliced(at, 1)), `Remove: ${item.name}`, `${item.name} removed.`);
      return '';
    }
    const name = clean(data.get('name'));
    const bucket = data.get('bucket') === '+' ? clean(data.get('fresh')) : data.get('bucket');
    if (!name) return 'Give it a name first.';
    if (!bucket) return 'Name the new time of life.';
    if (data.get('month') && !data.get('year')) return 'Pick a year to go with that month.';
    const line = writeItem({ ...item, name, tag: data.get('tag'), plan: item.done ? item.plan : readDate(data), note: data.get('note') });
    if (!raw) save((all) => insert(all, bucket, line), `Add: ${name}`, `${name} added.`);
    else if (bucket === homeName) save(replaceLine(raw, (all, at) => all.with(at, line)), `Edit: ${name}`, 'Saved.');
    else save(replaceLine(raw, (all, at) => insert(all.toSpliced(at, 1), bucket, line)), `Move: ${name} to ${bucket}`, `${name} moved to ${bucket}.`);
    return '';
  });
  form.elements.bucket.onchange = (e) => {
    const field = form.elements.fresh;
    field.parentElement.hidden = e.target.value !== '+';
    if (e.target.value === '+') field.focus();
  };
}

function bucketDialog(raw) {
  const all = parse(lines);
  const at = all.findIndex((b) => b.raw === raw);
  const { name, items } = all[at];
  ask('Rename', `<label for="f-bucket-name">Time of life<input id="f-bucket-name" name="name" value="${esc(name)}" autocomplete="off"></label>`,
    [['ok', 'Save', 'main'], ...(at > 0 ? [['up', 'Move up']] : []), ...(items.length ? [] : [['delete', 'Delete']]), ['cancel', 'Cancel']],
    (data, pressed) => {
      if (pressed === 'delete') {
        save(replaceLine(raw, (ls, n) => {
          const end = ls.findIndex((l, k) => k > n && isBucket(l));
          if (ls.slice(n + 1, end < 0 ? undefined : end).some(isItem)) throw new Error('There’s something in there now.');
          return ls.toSpliced(n, 1);
        }), `Remove section: ${name}`, `${name} removed.`);
        return '';
      }
      if (pressed === 'up') {
        save(replaceLine(raw, (ls, n) => {
          const above = ls.slice(0, n).findLastIndex(isBucket);
          if (above < 0) return ls;
          let end = ls.findIndex((l, k) => k > n && isBucket(l));
          if (end < 0) end = ls.length;
          const block = ls.slice(n, end);
          if (block[block.length - 1].trim()) block.push('');
          return [...ls.slice(0, above), ...block, ...ls.slice(above, n), ...ls.slice(end)];
        }), `Move section up: ${name}`, `${name} moved up.`);
        return '';
      }
      const fresh = clean(data.get('name'));
      if (!fresh) return 'Give it a name first.';
      if (fresh !== name && all.some((b) => b.name === fresh)) return 'There’s already one called that.';
      save(replaceLine(raw, (ls, n) => ls.with(n, `> ${fresh}`)), `Rename section: ${name} to ${fresh}`, 'Renamed.');
      return '';
    });
}

function unlockDialog() {
  ask('Edit this list', `<p>If you’re Josh, you need a key from GitHub, once for each device.</p>
    <ol><li><a href="${esc(NEW_KEY_URL)}" target="_blank" rel="noopener">Open GitHub’s key page</a>. Most of it is filled in.</li>
    <li>Under “Repository access”, choose “Only select repositories” and pick festina-lente.</li>
    <li>Press “Generate token”, copy it, and paste it here.</li></ol>
    <label for="f-key">Your key<input id="f-key" name="key" type="password" autocomplete="off" spellcheck="false"></label>
    <p class="hint">It stays in this browser, can only change this one site, and lasts a year.</p>`,
  [['ok', 'Unlock', 'main'], ['cancel', 'Cancel']],
  async (data) => {
    const value = data.get('key').trim();
    if (!value.startsWith('github_pat_')) return 'That doesn’t look right. The key starts with github_pat_';
    key = value;
    try {
      lines = (await readRemote()).lines;
    } catch (e) {
      key = '';
      return e.status === 401 ? 'GitHub didn’t recognise that key. Check you copied all of it.'
        : e instanceof TypeError ? 'Couldn’t reach GitHub. Check your connection.' : e.message;
    }
    setKey(value);
    draw();
    tell('Unlocked. You can tick and edit from here.');
    return '';
  });
}

/* ---------- start ---------- */

document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.filter !== undefined) {
    filter = b.dataset.filter;
    draw();
    [...document.querySelectorAll('[data-filter]')].find((x) => x.dataset.filter === filter).focus();
  } else if (b.dataset.tick) tickDialog(b.dataset.tick);
  else if (b.dataset.edit) editDialog(b.dataset.edit);
  else if (b.dataset.bucket) bucketDialog(b.dataset.bucket);
  else if (b.id === 'add') editDialog('');
  else if (b.id === 'add-done') addDoneDialog();
  else if (b.id === 'unlock') unlockDialog();
  else if (b.id === 'lock') { setKey(''); draw(); tell('Locked. This device can only read the list now.'); }
});

addEventListener('hashchange', showView);

async function start() {
  let problem = '';
  if (key) {
    try {
      lines = (await readRemote()).lines;
      return draw();
    } catch (e) {
      problem = e.status ? e.message : '';
    }
  }
  try {
    const res = await fetch(`items.txt?v=${Date.now()}`);
    if (!res.ok) throw new Error();
    lines = (await res.text()).split(/\r?\n/);
    draw();
    if (problem) tell(problem);
  } catch {
    $('#buckets').innerHTML = '<p class="wrap">The list didn’t load. Try refreshing the page.</p>';
  }
}

start().then(showView);
