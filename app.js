// === Constants ===
const MILE_TO_KM = 1.60934;
const STORAGE_KEY = 'speedverse_v2';
const MIN_CHIPS = [4, 5, 6, 7, 8, 9, 10, 11, 12];
const SEC_CHIPS = [0, 15, 30, 45];

// === State (pace is always stored as seconds per chosen unit) ===
const state = {
  unit: 'km',      // 'km' | 'mi'
  step: 0.1,       // treadmill button increment
  paceSec: 480,    // seconds per km (or per mile)
  plan: []         // [{label, paceSec, unit}]
};
let lastRacePaceKm = null; // sec/km from race calculator

const $ = (id) => document.getElementById(id);

// === DOM: Tabs / Race ===
const tabBtns = document.querySelectorAll('.tab-btn');
const panels = document.querySelectorAll('.panel');
const raceDistInput = $('race-distance');
const raceHrInput = $('race-hr');
const raceMinInput = $('race-min');
const raceSecInput = $('race-sec');
const raceDistUnitBtn = $('race-dist-unit-btn');
const raceDistUnitLabel = $('race-dist-unit');
const raceCalcBtn = $('race-calc-btn');
const raceClearBtn = $('race-clear-btn');
const raceResultDisplay = $('race-result-display');
const raceUseBtn = $('race-use-btn');
const quickBtns = document.querySelectorAll('.quick-btn');
let raceDistUnit = 'km';

// === Core math ===
// 3600 sec/h: pace(sec per unit) <-> speed(unit per hour)
const paceToSpeed = (sec) => 3600 / sec;
const speedToPace = (spd) => 3600 / spd;
const unitSpeed = () => (state.unit === 'km' ? 'km/h' : 'mph');
const unitPace = () => (state.unit === 'km' ? '/km' : '/mile');

function roundToStep(v) {
  const s = state.step;
  return Math.round(v / s) * s;
}
function fmtSpeed(v) {
  const decimals = state.step >= 1 ? 0 : 1;
  // step 1.0 still shows one decimal so "7.0" reads like a treadmill display
  return v.toFixed(Math.max(decimals, 1));
}
function fmtPace(sec) {
  const total = Math.round(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

// === Render ===
function render() {
  const speed = roundToStep(paceToSpeed(state.paceSec));
  const safeSpeed = speed > 0 ? speed : state.step;
  const actualPace = speedToPace(safeSpeed);
  const diff = Math.round(actualPace - state.paceSec);

  $('hero-speed').textContent = fmtSpeed(safeSpeed);
  $('hero-unit').textContent = unitSpeed();
  $('pace-readout').textContent = fmtPace(state.paceSec);
  $('pace-unit-label').textContent = unitPace();

  let sub;
  if (Math.abs(diff) === 0) {
    sub = `剛好 = 配速 ${fmtPace(state.paceSec)} ${unitPace()}`;
  } else {
    const dir = diff > 0 ? '慢' : '快';
    sub = `實際配速 ${fmtPace(actualPace)} ${unitPace()}（比課表${dir} ${Math.abs(diff)} 秒）`;
  }
  $('hero-sub').textContent = sub;

  // chips
  const curMin = Math.floor(state.paceSec / 60);
  const curSec = state.paceSec % 60;
  buildChips('min-chips', MIN_CHIPS, curMin, (v) => String(v), (v) => {
    state.paceSec = v * 60 + (state.paceSec % 60);
    afterChange();
  });
  buildChips('sec-chips', SEC_CHIPS, curSec, (v) => ':' + String(v).padStart(2, '0'), (v) => {
    state.paceSec = Math.floor(state.paceSec / 60) * 60 + v;
    afterChange();
  });

  // settings
  document.querySelectorAll('#step-seg .seg-btn').forEach((b) =>
    b.classList.toggle('active', parseFloat(b.dataset.step) === state.step));
  document.querySelectorAll('#unit-seg .seg-btn').forEach((b) =>
    b.classList.toggle('active', b.dataset.unit === state.unit));

  renderPlan();
}

function buildChips(containerId, values, current, label, onPick) {
  const el = $(containerId);
  el.innerHTML = '';
  values.forEach((v) => {
    const b = document.createElement('button');
    b.className = 'chip' + (v === current ? ' active' : '');
    b.textContent = label(v);
    b.addEventListener('click', () => onPick(v));
    el.appendChild(b);
  });
}

function renderPlan() {
  const list = $('plan-list');
  list.innerHTML = '';
  $('plan-empty').hidden = state.plan.length > 0;
  $('plan-clear').hidden = state.plan.length === 0;

  state.plan.forEach((item, idx) => {
    // Convert to current unit for display
    let sec = item.paceSec;
    if (item.unit !== state.unit) {
      sec = state.unit === 'mi' ? sec * MILE_TO_KM : sec / MILE_TO_KM;
    }
    const speed = roundToStep(paceToSpeed(sec));
    const active = Math.abs(sec - state.paceSec) < 1;

    const li = document.createElement('li');
    li.className = 'plan-item' + (active ? ' active' : '');

    const main = document.createElement('button');
    main.className = 'plan-main';
    const name = document.createElement('span');
    name.className = 'plan-name';
    name.textContent = item.label || `第 ${idx + 1} 段`;
    const pace = document.createElement('span');
    pace.className = 'plan-pace';
    pace.textContent = `${fmtPace(sec)} ${unitPace()}`;
    const spd = document.createElement('span');
    spd.className = 'plan-speed';
    spd.textContent = fmtSpeed(speed);
    const u = document.createElement('small');
    u.textContent = unitSpeed();
    spd.appendChild(u);
    main.append(name, pace, spd);
    main.addEventListener('click', () => {
      state.paceSec = Math.round(sec);
      afterChange();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    const del = document.createElement('button');
    del.className = 'plan-del';
    del.setAttribute('aria-label', '刪除');
    del.textContent = '×';
    del.addEventListener('click', () => {
      state.plan.splice(idx, 1);
      afterChange();
    });

    li.append(main, del);
    list.appendChild(li);
  });
}

function afterChange() {
  state.paceSec = Math.max(60, Math.min(state.paceSec, 99 * 60));
  save();
  render();
  const hero = $('hero');
  hero.classList.remove('pop');
  void hero.offsetWidth;
  hero.classList.add('pop');
}

// === Actions ===
function nudgeSpeed(dir) {
  const cur = roundToStep(paceToSpeed(state.paceSec));
  const next = Math.max(state.step, cur + dir * state.step);
  state.paceSec = Math.round(speedToPace(next));
  afterChange();
}

function switchUnit(unit) {
  if (unit === state.unit) return;
  state.paceSec = Math.round(unit === 'mi' ? state.paceSec * MILE_TO_KM : state.paceSec / MILE_TO_KM);
  state.unit = unit;
  afterChange();
}

function addToPlan() {
  const label = $('plan-label').value.trim();
  state.plan.push({ label, paceSec: state.paceSec, unit: state.unit });
  $('plan-label').value = '';
  afterChange();
}

// === Events ===
function bindEvents() {
  bindTabEvents();

  $('speed-up').addEventListener('click', () => nudgeSpeed(1));
  $('speed-down').addEventListener('click', () => nudgeSpeed(-1));
  $('sec-plus').addEventListener('click', () => { state.paceSec += 5; afterChange(); });
  $('sec-minus').addEventListener('click', () => { state.paceSec -= 5; afterChange(); });

  document.querySelectorAll('#step-seg .seg-btn').forEach((b) =>
    b.addEventListener('click', () => { state.step = parseFloat(b.dataset.step); afterChange(); }));
  document.querySelectorAll('#unit-seg .seg-btn').forEach((b) =>
    b.addEventListener('click', () => switchUnit(b.dataset.unit)));

  $('plan-add').addEventListener('click', addToPlan);
  $('plan-label').addEventListener('keypress', (e) => { if (e.key === 'Enter') addToPlan(); });
  $('plan-clear').addEventListener('click', () => {
    if (confirm('清除整份課表？')) { state.plan = []; afterChange(); }
  });

  // Race
  raceDistUnitBtn.addEventListener('click', toggleRaceDistUnit);
  raceCalcBtn.addEventListener('click', handleRaceCalc);
  raceClearBtn.addEventListener('click', clearRace);
  raceUseBtn.addEventListener('click', () => {
    if (!lastRacePaceKm) return;
    state.paceSec = Math.round(state.unit === 'mi' ? lastRacePaceKm * MILE_TO_KM : lastRacePaceKm);
    activateTab('panel-converter');
    afterChange();
  });

  quickBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const km = parseFloat(btn.dataset.km);
      raceDistInput.value = raceDistUnit === 'km' ? km : Math.round((km / MILE_TO_KM) * 1000) / 1000;
      quickBtns.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });
  [raceDistInput, raceHrInput, raceMinInput, raceSecInput].forEach((input) => {
    input.addEventListener('keypress', (e) => { if (e.key === 'Enter') handleRaceCalc(); });
  });
  [raceSecInput, raceMinInput].forEach((inp) => inp.addEventListener('blur', () => {
    if (inp.value && inp.value.length === 1) inp.value = inp.value.padStart(2, '0');
  }));
}

function activateTab(targetId) {
  tabBtns.forEach((b) => {
    const on = b.getAttribute('aria-controls') === targetId;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', String(on));
  });
  panels.forEach((p) => {
    const on = p.id === targetId;
    p.classList.toggle('active', on);
    p.hidden = !on;
  });
}
function bindTabEvents() {
  tabBtns.forEach((btn) => btn.addEventListener('click', () => activateTab(btn.getAttribute('aria-controls'))));
}

// === Race distance unit ===
function toggleRaceDistUnit() {
  raceDistUnit = raceDistUnit === 'km' ? 'mi' : 'km';
  raceDistUnitLabel.textContent = raceDistUnit;
  const val = parseFloat(raceDistInput.value);
  if (val > 0) {
    raceDistInput.value = raceDistUnit === 'mi'
      ? Math.round((val / MILE_TO_KM) * 1000) / 1000
      : Math.round(val * MILE_TO_KM * 1000) / 1000;
    const kmVal = raceDistUnit === 'km' ? parseFloat(raceDistInput.value) : parseFloat(raceDistInput.value) * MILE_TO_KM;
    quickBtns.forEach((b) => b.classList.toggle('active', Math.abs(parseFloat(b.dataset.km) - kmVal) < 0.01));
  }
}

// === Race Pace Calculator ===
function handleRaceCalc() {
  const distRaw = parseFloat(raceDistInput.value);
  const hr = parseInt(raceHrInput.value) || 0;
  const min = parseInt(raceMinInput.value) || 0;
  const sec = parseInt(raceSecInput.value) || 0;

  if (!distRaw || distRaw <= 0) {
    raceUseBtn.hidden = true;
    showRaceResult('請輸入距離', false);
    return;
  }
  if (hr === 0 && min === 0 && sec === 0) {
    showRaceResult('請輸入完賽時間', false);
    return;
  }

  // Convert distance to km
  const distKm = raceDistUnit === 'mi' ? distRaw * MILE_TO_KM : distRaw;

  // Total time in minutes
  const totalMinutes = hr * 60 + min + sec / 60;

  // Pace in min/km
  const paceMinKm = totalMinutes / distKm;
  const paceM = Math.floor(paceMinKm);
  const paceS = Math.round((paceMinKm - paceM) * 60);

  // Speed in km/h
  const speedKmh = 60 / paceMinKm;

  // Format results
  const paceStr = `${paceM}:${paceS.toString().padStart(2, '0')}`;
  const speedStr = speedKmh.toFixed(1);

  // Build a rich multi-line result
  const lines = [
    { label: '均速 (配速)', value: `${paceStr} min/km` },
    { label: '均速 (時速)', value: `${speedStr} km/h` },
  ];

  // Also show min/mile and mph
  const paceMinMile = paceMinKm * MILE_TO_KM;
  const paceMileM = Math.floor(paceMinMile);
  const paceMileS = Math.round((paceMinMile - paceMileM) * 60);
  lines.push({ label: '均速 (配速)', value: `${paceMileM}:${paceMileS.toString().padStart(2, '0')} min/mi` });
  lines.push({ label: '均速 (時速)', value: `${(speedKmh / MILE_TO_KM).toFixed(1)} mph` });

  lastRacePaceKm = paceMinKm * 60;
  showRaceResult(lines, true);
}

// === Show Result (Race) ===
function showRaceResult(lines, isSuccess) {
  raceResultDisplay.classList.toggle('has-result', isSuccess);

  if (!isSuccess) {
    raceUseBtn.hidden = true;
    raceResultDisplay.innerHTML = `<p class="result-text">${lines}</p>`;
    return;
  }

  // lines is an array of {label, value}
  const html = `
    <div class="race-result-grid">
      <div class="race-result-row primary">
        <span class="race-result-label">配速</span>
        <span class="race-result-value">${lines[0].value}</span>
      </div>
      <div class="race-result-row primary">
        <span class="race-result-label">時速</span>
        <span class="race-result-value">${lines[1].value}</span>
      </div>
      <div class="race-result-divider"></div>
      <div class="race-result-row secondary">
        <span class="race-result-label">配速</span>
        <span class="race-result-value">${lines[2].value}</span>
      </div>
      <div class="race-result-row secondary">
        <span class="race-result-label">時速</span>
        <span class="race-result-value">${lines[3].value}</span>
      </div>
    </div>
  `;
  raceResultDisplay.innerHTML = html;
  raceUseBtn.hidden = false;
}

// === Clear Race ===
function clearRace() {
  raceDistInput.value = '';
  raceHrInput.value = '';
  raceMinInput.value = '';
  raceSecInput.value = '';
  quickBtns.forEach(b => b.classList.remove('active'));
  raceUseBtn.hidden = true;
  raceResultDisplay.classList.remove('has-result');
  raceResultDisplay.innerHTML = '<p class="result-text">輸入距離與完賽時間後計算均速</p>';
}

// === Local Storage ===
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!d) return;
    if (d.unit === 'km' || d.unit === 'mi') state.unit = d.unit;
    if ([0.1, 0.5, 1].includes(d.step)) state.step = d.step;
    if (Number.isFinite(d.paceSec) && d.paceSec >= 60) state.paceSec = Math.round(d.paceSec);
    if (Array.isArray(d.plan)) {
      state.plan = d.plan.filter((p) => p && Number.isFinite(p.paceSec)).slice(0, 30)
        .map((p) => ({ label: String(p.label || '').slice(0, 12), paceSec: p.paceSec, unit: p.unit === 'mi' ? 'mi' : 'km' }));
    }
  } catch (e) { /* ignore */ }
}

function init() {
  load();
  bindEvents();
  render();
}

// === Service Worker Registration ===
if ('serviceWorker' in navigator) {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', registerSW);
  } else {
    registerSW();
  }
}

function registerSW() {
  navigator.serviceWorker.register('./sw.js', { scope: './' })
    .then(reg => {
      console.log('SW registered:', reg.scope);
      reg.addEventListener('updatefound', () => {
        const newWorker = reg.installing;
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            console.log('New SW available');
          }
        });
      });
    })
    .catch(err => {
      console.error('SW registration failed:', err);
    });
}

// === Start App ===
init();
