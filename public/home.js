const byId = id => document.getElementById(id);
const lookup = byId('lookup');
const codeInput = byId('deviceLookup');
const lookupError = byId('lookupError');
let composingCode = false;
const validCode = /^LF-[A-Z0-9]{6}$/;
const normalizeCode = () => codeInput.value.trim().toUpperCase();

function clearLookupError() {
  lookupError.hidden = true;
  lookupError.textContent = '';
  codeInput.removeAttribute('aria-invalid');
}

codeInput.addEventListener('compositionstart', () => { composingCode = true; });
codeInput.addEventListener('compositionend', () => {
  composingCode = false;
  if (validCode.test(normalizeCode())) clearLookupError();
});
codeInput.addEventListener('input', () => {
  if (!composingCode && validCode.test(normalizeCode())) clearLookupError();
});
codeInput.addEventListener('keydown', event => {
  if (event.key === 'Enter' && (composingCode || event.isComposing || event.keyCode === 229)) event.preventDefault();
});
lookup.addEventListener('submit', event => {
  if (composingCode) {
    event.preventDefault();
    return;
  }
  const code = normalizeCode();
  if (validCode.test(code)) {
    codeInput.value = code;
    return;
  }
  event.preventDefault();
  codeInput.setAttribute('aria-invalid', 'true');
  lookupError.textContent = code ? '编号格式应为 LF- 加 6 位字母或数字。' : '请输入设备贴纸上的预约编号。';
  lookupError.hidden = false;
  codeInput.focus();
});
byId('focusLookup').addEventListener('click', event => {
  event.preventDefault();
  codeInput.focus();
  codeInput.scrollIntoView({block:'center'});
});

const header = byId('header');
const menu = byId('menuToggle');
const navigation = byId('navigation');
const compact = matchMedia('(max-width:999px)');
function setMenu(open, restoreFocus = false) {
  const hadNavFocus = navigation.contains(document.activeElement);
  menu.hidden = !compact.matches;
  menu.setAttribute('aria-expanded', String(open));
  navigation.classList.toggle('collapsed', compact.matches && !open);
  if (restoreFocus || (compact.matches && !open && hadNavFocus && document.activeElement === document.body)) menu.focus();
}
setMenu(false);
compact.addEventListener('change', () => {
  const moveFocus = !compact.matches && document.activeElement === menu;
  setMenu(false);
  if (moveFocus) navigation.querySelector('a').focus();
});
menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
header.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    event.preventDefault();
    setMenu(false, true);
  }
});
navigation.addEventListener('click', event => {
  const link = event.target.closest('a');
  if (!link || !compact.matches) return;
  setMenu(false);
  if (link.hash && link.getAttribute('href').startsWith('#')) {
    const target = byId(link.hash.slice(1));
    target.tabIndex = -1;
    target.focus({preventScroll:true});
  }
});
document.addEventListener('click', event => {
  if (!header.contains(event.target) && menu.getAttribute('aria-expanded') === 'true') setMenu(false);
});
const updateHeader = () => header.classList.toggle('scrolled', scrollY > 12);
addEventListener('scroll', updateHeader, {passive:true});
updateHeader();

const query = byId('equipmentQuery');
const statusFilter = byId('statusFilter');
const list = byId('equipmentList');
const result = byId('equipmentResult');
const retry = byId('equipmentRetry');
const more = byId('showMore');
const clear = byId('clearSearch');
const reset = byId('resetFilters');
const updated = byId('updated');
const knownStatuses = new Set(['available', 'reserved', 'maintenance']);
const pageSize = 6;
let devices = null;
let loading = false;
let failed = false;
let shown = pageSize;
let search = '';
let composingSearch = false;
const cards = new Map();

function element(tag, value, className) {
  const node = document.createElement(tag);
  node.textContent = value;
  if (className) node.className = className;
  return node;
}

function deviceCard(id) {
  const card = element('li', '', 'panel device-card');
  card.dataset.id = id;
  const thumb = document.createElement('img');
  thumb.className = 'device-thumb';
  thumb.alt = '';
  thumb.loading = 'lazy';
  thumb.decoding = 'async';
  thumb.hidden = true;
  const title = element('h3', '');
  const model = element('p', '', 'device-model');
  const details = element('p', '', 'device-type');
  const status = element('span', '');
  const code = element('code', '');
  const statusLine = element('p', '', 'status-line');
  statusLine.append(status, code);
  const description = element('p', '', 'device-description');
  const actions = element('div', '', 'actions');
  const detail = element('a', '查看设备与预约 ↗');
  const qr = element('a', '查看二维码');
  detail.href = 'device.html?device=' + encodeURIComponent(id);
  qr.href = '/api/devices/' + encodeURIComponent(id) + '/qr.svg';
  actions.append(detail, qr);
  card.append(thumb, title, model, details, statusLine, description, actions);
  return {card, thumb, title, model, details, status, code, description, detail, qr};
}

function setText(node, value) {
  if (node.textContent !== value) node.textContent = value;
}

function renderCatalog() {
  const oldFocus = document.activeElement;
  const focusedCard = oldFocus?.closest('.device-card');
  const matches = (devices ?? []).filter(device =>
    (!statusFilter.value || statusFilter.value === device.status) &&
    [device.name, device.room, device.type, device.code, device.model].some(value => String(value ?? '').toLowerCase().includes(search))
  );
  const visible = matches.slice(0, shown);
  const ids = new Set(visible.map(device => device.id));
  for (const [id, entry] of cards) {
    if (!ids.has(id)) {
      entry.card.remove();
      cards.delete(id);
    }
  }
  visible.forEach((device, index) => {
    const entry = cards.get(device.id) ?? deviceCard(device.id);
    cards.set(device.id, entry);
    setText(entry.title, device.name || '未命名设备');
    setText(entry.model, device.model ? '型号 ' + device.model : '');
    entry.model.hidden = !device.model;
    if (device.imageUrl) {
      if (entry.thumb.getAttribute('src') !== device.imageUrl) entry.thumb.src = device.imageUrl;
      entry.thumb.hidden = false;
    } else {
      entry.thumb.removeAttribute('src');
      entry.thumb.hidden = true;
    }
    setText(entry.details, [device.type, device.room].filter(Boolean).join(' · ') || '位置与类型待补充');
    const status = knownStatuses.has(device.status) ? device.status : '';
    entry.status.className = ('status ' + status).trim();
    setText(entry.status, status ? getStatusText(status) : '状态未知');
    setText(entry.code, device.code || '编号暂未分配');
    setText(entry.description, device.description || '暂无设备描述');
    entry.detail.setAttribute('aria-label', '查看设备与预约：' + entry.title.textContent);
    entry.qr.setAttribute('aria-label', '查看二维码：' + entry.title.textContent);
    if (list.children[index] !== entry.card) list.insertBefore(entry.card, list.children[index] ?? null);
  });
  clear.hidden = !query.value;
  reset.hidden = !devices?.length || matches.length > 0;
  retry.hidden = !failed && devices?.length !== 0;
  more.hidden = matches.length <= shown;

  let message = '正在读取设备目录…';
  if (devices === null && failed) message = '设备目录暂时不可用。';
  if (devices?.length === 0) message = '暂无已登记的设备。';
  if (devices?.length && matches.length === 0) message = '未找到匹配设备。试试更短的关键词或清除筛选。';
  if (matches.length) {
    message = '找到 ' + matches.length + ' 台设备 · 已显示 ' + visible.length + ' 台';
    if (shown > pageSize && more.hidden) message += ' · 已显示全部';
  }
  if (devices !== null && failed) message += ' 刷新失败，正在显示上次加载的设备。';
  if (focusedCard && !focusedCard.isConnected) {
    message += ' 当前设备已离开列表。';
    result.focus({preventScroll:true});
  } else if (focusedCard && document.activeElement !== oldFocus) {
    oldFocus.focus({preventScroll:true});
  }
  setText(result, message);
}

async function loadDevices() {
  if (loading) return;
  loading = true;
  const restoreRetry = document.activeElement === retry;
  retry.disabled = true;
  retry.textContent = '正在重新加载…';
  if (devices === null) list.setAttribute('aria-busy', 'true');
  try {
    const data = await api('/public/devices', {redirectOn401:false});
    if (!Array.isArray(data?.devices)) throw new Error('设备列表响应无效');
    devices = [...data.devices].sort((first, second) => first.id - second.id);
    failed = false;
    const now = new Date();
    updated.dateTime = now.toISOString();
    updated.textContent = '更新于 ' + now.toLocaleTimeString('zh-CN', {hour:'2-digit', minute:'2-digit', hour12:false});
    updated.hidden = false;
  } catch {
    failed = true;
  } finally {
    loading = false;
    retry.disabled = false;
    retry.textContent = '重新加载设备';
    list.setAttribute('aria-busy', 'false');
    const retryStillFocused = restoreRetry && [retry, document.body].includes(document.activeElement);
    renderCatalog();
    if (retryStillFocused && retry.hidden) result.focus();
  }
}

function updateSearch() {
  const next = query.value.trim().toLowerCase();
  if (next !== search) shown = pageSize;
  search = next;
  renderCatalog();
}
query.addEventListener('compositionstart', () => { composingSearch = true; });
query.addEventListener('compositionend', () => { composingSearch = false; updateSearch(); });
query.addEventListener('input', () => { if (!composingSearch) updateSearch(); });
statusFilter.addEventListener('change', () => { shown = pageSize; renderCatalog(); });
clear.addEventListener('click', () => { query.value = ''; updateSearch(); query.focus(); });
reset.addEventListener('click', () => {
  query.value = '';
  statusFilter.value = '';
  shown = pageSize;
  updateSearch();
  query.focus();
});
more.addEventListener('click', () => {
  const previousCount = list.children.length;
  shown += pageSize;
  renderCatalog();
  list.children[previousCount]?.querySelector('a')?.focus();
});
retry.addEventListener('click', loadDevices);
loadDevices();
setInterval(() => { if (!document.hidden) loadDevices(); }, 60000);
addEventListener('focus', () => { if (!document.hidden) loadDevices(); });

const processSection = byId('process');
const processList = byId('processSteps');
const preview = byId('processPreview');
const desktop = matchMedia('(min-width:1000px) and (prefers-reduced-motion:no-preference)');
const sticky = matchMedia('(min-width:1000px) and (min-height:760px) and (prefers-reduced-motion:no-preference)');
let steps = Array.from(processList.querySelectorAll('.step'));
let pinned = false;
let selected = -1;
let previewAnimation;

function selectStep(index, userAction = false) {
  if (userAction) pinned = true;
  if (selected === index) return;
  selected = index;
  steps.forEach((step, i) => step.setAttribute('aria-current', i === index ? 'step' : 'false'));
  byId('previewCopy').setAttribute('aria-live', userAction ? 'polite' : 'off');
  byId('previewNumber').textContent = '0' + (index + 1) + ' / 05';
  byId('previewExample').textContent = steps[index].dataset.example;
  byId('previewTitle').textContent = steps[index].querySelector('strong').textContent;
  byId('previewDescription').textContent = steps[index].querySelector('span').textContent;
  previewAnimation?.cancel();
  if (userAction && desktop.matches) {
    previewAnimation = byId('previewExample').animate([{opacity:.68}, {opacity:1}], {
      duration:180, easing:'ease-out'
    });
  }
}

function configureSteps() {
  previewAnimation?.cancel();
  const focusedIndex = steps.indexOf(document.activeElement);
  steps = steps.map((step, index) => {
    const replacement = element(desktop.matches ? 'button' : 'div', '', 'step');
    replacement.dataset.example = step.dataset.example;
    replacement.append(...step.childNodes);
    step.replaceWith(replacement);
    if (desktop.matches) {
      replacement.type = 'button';
      replacement.setAttribute('aria-controls', 'processPreview');
      replacement.addEventListener('click', () => selectStep(index, true));
      replacement.addEventListener('keydown', event => {
        const offset = {ArrowDown:1, ArrowRight:1, ArrowUp:-1, ArrowLeft:-1}[event.key];
        if (!offset && event.key !== 'Home' && event.key !== 'End') return;
        event.preventDefault();
        const target = event.key === 'Home' ? 0 : event.key === 'End' ? steps.length - 1 : (index + offset + steps.length) % steps.length;
        steps[target].focus();
        selectStep(target, true);
      });
    }
    return replacement;
  });
  preview.hidden = !desktop.matches;
  preview.parentElement.classList.toggle('enhanced', desktop.matches);
  const next = Math.max(0, selected);
  selected = -1;
  selectStep(next);
  if (focusedIndex >= 0) {
    steps[focusedIndex].tabIndex = desktop.matches ? 0 : -1;
    steps[focusedIndex].focus({preventScroll:true});
  }
}
configureSteps();
desktop.addEventListener('change', configureSteps);
let processFrame = 0;
function syncProcess() {
  processFrame = 0;
  const bounds = processSection.getBoundingClientRect();
  if (bounds.bottom <= 0 || bounds.top >= innerHeight) {
    pinned = false;
    return;
  }
  if (!sticky.matches || pinned || processList.contains(document.activeElement)) return;
  const highlightAt = innerHeight * .46;
  let index = 0;
  steps.forEach((step, i) => { if (step.getBoundingClientRect().top <= highlightAt) index = i; });
  selectStep(index);
}
function queueProcess() {
  if (!processFrame) processFrame = requestAnimationFrame(syncProcess);
}
addEventListener('scroll', queueProcess, {passive:true});
addEventListener('resize', queueProcess);
sticky.addEventListener('change', queueProcess);
