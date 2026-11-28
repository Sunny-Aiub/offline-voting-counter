const get = id => document.getElementById(id);
const roster = JSON.parse(get('data').textContent);
const groups = Map.groupBy(roster, row => row.office);
const number = new Intl.NumberFormat('bn-BD');
const demo = location.pathname === '/preview.html';
const navigation = get('viewer').closest('nav');
if (!demo) navigation.remove();
const tally = new Map();
let editing = demo || location.pathname.replace(/\/$/, '') === '/operator';
let published = demo;
let key = '';

function node(tag, label) {
  const el = document.createElement(tag);
  if (label !== undefined) el.textContent = label;
  return el;
}

function unopposed(candidates) {
  return candidates.length === 1 || (candidates[0].office === 'সহ-সভাপতি' &&
    candidates.length === 4 && candidates[0].seats === 4);
}

if (demo) {
  for (const candidates of groups.values()) {
    candidates.forEach((candidate, index) => tally.set(candidate.number, Math.max(0, 65 - index * 5)));
  }
}

async function request(payload) {
  const response = await fetch('/api/count' + (editing ? '?operator=1' : ''), {
    method: payload ? 'POST' : 'GET',
    headers: {'Content-Type':'application/json', ...(key && {Authorization:'Bearer '+key})},
    body: payload ? JSON.stringify(payload) : undefined,
    signal: AbortSignal.timeout(10000)
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error || 'সংযোগ পাওয়া যাচ্ছে না।');
  return result;
}

async function refresh() {
  const data = await request();
  published = data.published || data.operator;
  tally.clear();
  for (const [id, votes] of Object.entries(data.tally ?? {})) tally.set(Number(id), votes);
}

function render() {
  get('heading').textContent = editing ? 'কাগজের ব্যালট গণনা' : 'কাগজের ব্যালটের ফলাফল';
  if (demo) {
    get('operator').setAttribute('aria-pressed', editing);
    get('viewer').setAttribute('aria-pressed', !editing);
  }
  get('data-label').textContent = demo ? 'প্রিভিউ · নমুনা ভোটসংখ্যা' :
    !published ? (editing ? 'গণনাকারীর অ্যাক্সেস কী দিয়ে প্রবেশ করুন।' : 'ভোটের হিসাব লোড হচ্ছে…') :
    editing ? 'প্রতি প্রার্থীর এ পর্যন্ত গণনা করা মোট ভোট লিখুন।' : 'প্রার্থীভিত্তিক কাগজের ভোট';
  if (!published) return;
  const cards = [];
  for (const [office, candidates] of groups) {
    const card = node('article');
    const table = node('table');
    const uncontested = unopposed(candidates);
    const head = table.createTHead().insertRow();
    head.append(node('th', 'প্রার্থী'), node('th', uncontested ? 'অবস্থা' : 'কাগজের ভোট'));
    const body = table.createTBody();
    const ordered = editing || uncontested ? candidates : [...candidates].sort((a, b) =>
      (tally.get(b.number) ?? 0) - (tally.get(a.number) ?? 0) || a.number - b.number);
    for (const candidate of ordered) {
      const row = body.insertRow();
      const identity = node('div');
      identity.className = 'candidate';
      const photo = node('img');
      photo.src = candidate.photo;
      photo.alt = '';
      photo.loading = 'lazy';
      const name = node('div', candidate.name);
      name.append(node('small', 'ব্যালট ' + number.format(candidate.number)));
      identity.append(photo, name);
      row.insertCell().append(identity);
      const votes = tally.get(candidate.number) ?? 0;
      if (uncontested) row.append(node('td', 'বিনা প্রতিদ্বন্দ্বিতায় নির্বাচিত'));
      else if (!editing) row.append(node('td', number.format(votes)));
      else {
        const form = node('form');
        form.className = 'edit';
        const input = node('input');
        Object.assign(input, {type:'text',inputMode:'numeric',required:true,value:number.format(votes)});
        input.setAttribute('aria-label', candidate.name + ' কাগজের ভোট');
        const save = node('button', 'সেভ');
        form.append(input, save);
        form.onsubmit = async event => {
          event.preventDefault();
          const digits = input.value.trim().replace(/[০-৯]/g, digit => String('০১২৩৪৫৬৭৮৯'.indexOf(digit)));
          const count = Number(digits);
          if (!/^\d+$/.test(digits) || count > 575) {
            get('status').textContent = '০ থেকে ৫৭৫ এর মধ্যে পূর্ণসংখ্যা লিখুন।';
            return;
          }
          save.disabled = true;
          try {
            if (!demo) await request({id:String(candidate.number),votes:count});
            tally.set(candidate.number,count);
            input.value = number.format(count);
            get('status').textContent = candidate.name + ' এর ভোট সেভ হয়েছে।';
          } catch (error) { get('status').textContent = error.message; }
          finally { save.disabled = false; }
        };
        row.insertCell().append(form);
      }
    }
    card.append(node('h2',office),table);
    cards.push(card);
  }
  get('positions').replaceChildren(...cards);
}

if (demo) {
  get('operator').onclick = () => { editing = true; render(); };
  get('viewer').onclick = () => { editing = false; render(); };
}

if (!demo && editing) {
  const login = node('form');
  const input = node('input');
  input.type = 'password';
  input.required = true;
  input.setAttribute('aria-label','গণনাকারীর অ্যাক্সেস কী');
  login.append(input,node('button','প্রবেশ করুন'));
  get('status').before(login);
  login.onsubmit = async event => {
    event.preventDefault();
    key = input.value;
    try { await refresh(); login.remove(); get('status').textContent = ''; render(); }
    catch (error) { key = ''; get('status').textContent = error.message; }
  };
}
if (!demo && !editing) {
  async function poll() {
    try { await refresh(); render(); get('status').textContent = ''; }
    catch (error) { get('status').textContent = error.message; }
    setTimeout(poll,3000);
  }
  poll();
}
render();
