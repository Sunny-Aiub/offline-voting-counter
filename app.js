const find = id => document.getElementById(id);
const operator = location.pathname.replace(/\/$/, '') === '/operator';
const number = new Intl.NumberFormat('bn-BD');
let key = '';
let ballotFormReady = false;
let busy = false;

function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

async function request(payload) {
  const response = await fetch('/api/count' + (operator ? '?operator=1' : ''), {
    method: payload ? 'POST' : 'GET',
    headers: { ...(key && { Authorization: 'Bearer ' + key }), 'Content-Type': 'application/json' },
    body: payload ? JSON.stringify(payload) : undefined,
    signal: AbortSignal.timeout(12000)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

function render(data) {
  if (!operator && !data.published) {
    find('status').textContent = 'লাইভ ফল বিকেল ৫টায় প্রকাশ হবে (বাংলাদেশ সময়)।';
    return;
  }
  const groups = Map.groupBy(data.candidates, row => row.office);
  if (operator) {
    find('login').hidden = true;
    find('baseline').hidden = groups.size > 0;
    find('ballot').hidden = groups.size === 0;
    if (groups.size && !ballotFormReady) {
      for (const [office, candidates] of groups) {
        const section = element('fieldset');
        section.append(element('legend', office + ' · সর্বোচ্চ ' + number.format(candidates[0].seats)));
        for (const row of candidates) {
          const box = element('input');
          box.type = 'checkbox';
          box.value = row.id;
          box.addEventListener('change', () => {
            if (section.querySelectorAll(':checked').length > row.seats) box.checked = false;
          });
          const label = element('label');
          label.append(box, ' ' + row.name);
          section.append(label);
        }
        find('choices').append(section);
      }
      ballotFormReady = true;
    }
  }
  find('status').textContent = groups.size
    ? 'গণনা করা কাগজের ব্যালট · ' + number.format(data.ballots)
    : 'অনলাইনের চূড়ান্ত ফল যোগ করার অপেক্ষায়।';
  const cards = [];
  for (const [office, candidates] of groups) {
    const card = element('article');
    const table = element('table');
    const head = table.createTHead().insertRow();
    for (const text of ['প্রার্থী', 'অনলাইন', 'কাগজ', 'মোট']) head.append(element('th', text));
    const body = table.createTBody();
    for (const row of candidates) {
      const line = body.insertRow();
      for (const value of [row.name, row.onlineVotes, row.paperVotes, row.onlineVotes + row.paperVotes]) {
        line.append(element('td', typeof value === 'number' ? number.format(value) : value));
      }
    }
    card.append(element('h2', office), table);
    cards.push(card);
  }
  find('results').replaceChildren(...cards);
}

async function refresh() {
  try { render(await request()); }
  catch (error) { find('status').textContent = error.message || 'সংযোগ বিচ্ছিন্ন।'; }
}

function submit(id, action) {
  find(id).addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    const button = event.submitter;
    button.disabled = true;
    try { await action(); }
    catch (error) { find('status').textContent = error.message; }
    finally { busy = false; button.disabled = false; }
  });
}

if (operator) {
  find('heading').textContent = 'কাগজের ভোট এন্ট্রি';
  find('status').textContent = 'অ্যাক্সেস কী দিয়ে প্রবেশ করুন।';
  find('login').hidden = false;
  submit('login', async () => {
    key = find('key').value;
    try { render(await request()); }
    catch (error) { key = ''; throw error; }
    find('key').value = '';
  });
  submit('baseline', async () => {
    const rows = JSON.parse(await find('file').files[0].text());
    if (!confirm('অনলাইনের চূড়ান্ত ফল সংরক্ষণ করবেন?')) return;
    await request({ action: 'load', rows });
    await refresh();
  });
  submit('ballot', async () => {
    const choices = [...find('choices').querySelectorAll(':checked')].map(box => box.value);
    const serial = find('serial').valueAsNumber;
    if (!confirm('ব্যালট ' + number.format(serial) + ' · ' + number.format(choices.length) + 'টি নির্বাচন। সংরক্ষণ করবেন?')) return;
    await request({ action: 'record', serial, choices });
    find('ballot').reset();
    find('serial').value = serial < 100000 ? serial + 1 : '';
    find('serial').focus();
    await refresh();
  });
} else {
  async function poll() {
    await refresh();
    setTimeout(poll, 2500);
  }
  poll();
}
