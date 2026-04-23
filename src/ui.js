const LOCALE_MESSAGES = {
  en: {
    pageTitle: "Temp Mail",
    subtitle: "Messages expire after one hour. Supports inbox browsing and batch forwarding.",
    inboxTab: "Inbox",
    batchTab: "Batch",
    mailboxPlaceholder: "Enter mailbox prefix...",
    openMailbox: "Open mailbox",
    random: "Random",
    copy: "Copy",
    inboxRetention: "Each message is kept for up to one hour",
    inboxSection: "Inbox",
    refresh: "Refresh",
    clear: "Clear",
    enterAddressFirst: "Generate or enter an address first",
    createBatchTitle: "Create batch",
    batchTargetPlaceholder: "Forward target email, e.g. you@gmail.com",
    batchSizePlaceholder: "Size",
    createBatch: "Create batch",
    batchIntro: "Enter a target address to generate a forwarding batch.",
    switchedTo: "Switched to {address}",
    generatedWaiting: "New address generated. Waiting for mail...",
    copiedAddress: "Address copied",
    loading: "Loading...",
    noMessages: "No messages yet",
    clearInboxConfirm: "Clear the current inbox?",
    inboxCleared: "Inbox cleared",
    createBatchMissingTarget: "Please enter a forwarding target",
    creatingBatch: "Creating batch...",
    createBatchFailed: "Create failed: {detail}",
    batchCreated: "Batch {id} created with {size} addresses",
    noBatches: "No batches yet",
    batchLabel: "Batch {id}",
    batchAddresses: "{size} addresses",
    batchMeta: "Target: {target} | Created: {date}",
    copyAddresses: "Copy addresses",
    deleteBatch: "Delete",
    updateTargetPlaceholder: "Update forwarding target...",
    saveTarget: "Save",
    copiedAddresses: "Copied {count} addresses to clipboard",
    deleteBatchConfirm: "Delete this batch and all of its routes?",
    targetUpdated: "Forwarding target updated",
    enterMailboxPrefix: "Please enter a mailbox prefix",
    fromLabel: "From: {from}",
    signedInAs: "Signed in as",
    logout: "Log out",
    zhLabel: "中文",
    enLabel: "English",
  },
  zh: {
    pageTitle: "临时邮箱",
    subtitle: "邮件保留一小时，支持收件箱查看和批量中转。",
    inboxTab: "收件箱",
    batchTab: "批次管理",
    mailboxPlaceholder: "输入邮箱前缀...",
    openMailbox: "打开邮箱",
    random: "随机",
    copy: "复制",
    inboxRetention: "每封邮件最多保留一小时",
    inboxSection: "收件箱",
    refresh: "刷新",
    clear: "清空",
    enterAddressFirst: "请先生成或输入一个邮箱地址",
    createBatchTitle: "创建批次",
    batchTargetPlaceholder: "输入转发目标邮箱，例如 you@gmail.com",
    batchSizePlaceholder: "数量",
    createBatch: "创建批次",
    batchIntro: "输入目标邮箱后，可批量生成用于中转的地址。",
    switchedTo: "已切换到 {address}",
    generatedWaiting: "新地址已生成，等待来信...",
    copiedAddress: "地址已复制",
    loading: "加载中...",
    noMessages: "暂无邮件",
    clearInboxConfirm: "确定要清空当前收件箱吗？",
    inboxCleared: "收件箱已清空",
    createBatchMissingTarget: "请输入转发目标",
    creatingBatch: "正在创建批次...",
    createBatchFailed: "创建失败：{detail}",
    batchCreated: "批次 {id} 已创建，共 {size} 个地址",
    noBatches: "还没有批次",
    batchLabel: "批次 {id}",
    batchAddresses: "{size} 个地址",
    batchMeta: "目标邮箱：{target} | 创建时间：{date}",
    copyAddresses: "复制地址",
    deleteBatch: "删除",
    updateTargetPlaceholder: "更新转发目标邮箱...",
    saveTarget: "保存",
    copiedAddresses: "已复制 {count} 个地址到剪贴板",
    deleteBatchConfirm: "删除这个批次以及它的全部转发规则？",
    targetUpdated: "转发目标已更新",
    enterMailboxPrefix: "请输入邮箱前缀",
    fromLabel: "发件人：{from}",
    signedInAs: "当前登录",
    logout: "退出登录",
    zhLabel: "中文",
    enLabel: "English",
  },
};

export function normalizeLocale(locale = "") {
  return String(locale).toLowerCase().startsWith("zh") ? "zh" : "en";
}

export function getLocaleMessages(locale = "en") {
  return LOCALE_MESSAGES[normalizeLocale(locale)];
}

function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderAppHtml({ userEmail = "" } = {}) {
  const translations = JSON.stringify(LOCALE_MESSAGES).replace(/</g, "\\u003c");
  const safeUserEmail = escapeHtml(userEmail);
  const sessionHtml = safeUserEmail
    ? `
    <div class="session-card" id="sessionCard">
      <div class="session-label" data-i18n="signedInAs">Signed in as</div>
      <div class="session-row">
        <div class="session-email" id="sessionEmail">${safeUserEmail}</div>
        <a class="btn-secondary logout-link" href="/cdn-cgi/access/logout" data-i18n="logout">Log out</a>
      </div>
    </div>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>Temp Mail</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:'Segoe UI',sans-serif;background:#0f172a;color:#e2e8f0;min-height:100vh}
  .container{max-width:880px;margin:0 auto;padding:32px 16px}
  .header{display:flex;justify-content:space-between;gap:16px;align-items:flex-start}
  .header-actions{display:flex;flex-direction:column;align-items:flex-end;gap:12px}
  h1{font-size:2rem;font-weight:700;background:linear-gradient(135deg,#38bdf8,#818cf8);
     -webkit-background-clip:text;-webkit-text-fill-color:transparent;margin-bottom:4px}
  .sub{color:#94a3b8;margin-bottom:28px;font-size:0.9rem}
  .session-card{display:flex;flex-direction:column;align-items:flex-end;gap:8px;background:#111827;border:1px solid #334155;border-radius:12px;padding:12px 14px;max-width:100%}
  .session-label{color:#94a3b8;font-size:0.75rem}
  .session-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap;justify-content:flex-end}
  .session-email{color:#e2e8f0;font-size:0.85rem;font-weight:600;word-break:break-all}
  .lang-toggle{display:flex;gap:6px}
  .lang-btn{padding:7px 12px;border-radius:999px;border:1px solid #334155;background:#1e293b;color:#94a3b8;cursor:pointer;font-size:0.8rem;font-weight:600;transition:all .2s}
  .lang-btn.active{background:linear-gradient(135deg,#38bdf8,#818cf8);color:#fff;border-color:transparent}
  .tabs{display:flex;gap:4px;margin-bottom:24px}
  .tab{padding:8px 20px;border-radius:8px;cursor:pointer;font-weight:600;font-size:0.9rem;
       background:#1e293b;color:#94a3b8;border:1px solid #334155;transition:all .2s}
  .tab.active{background:linear-gradient(135deg,#38bdf8,#818cf8);color:#fff;border-color:transparent}
  .card{background:#1e293b;border-radius:12px;padding:20px;margin-bottom:16px;border:1px solid #334155}
  .addr-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
  .addr-input{flex:1;background:#0f172a;border:1px solid #38bdf8;border-radius:8px;
    padding:10px 14px;font-size:1rem;color:#38bdf8;font-weight:600;min-width:0;outline:none}
  .addr-domain{color:#94a3b8;font-weight:600}
  button,.logout-link{padding:9px 16px;border:none;border-radius:8px;cursor:pointer;font-size:0.82rem;font-weight:600;transition:all .2s}
  .logout-link{text-decoration:none;display:inline-flex;align-items:center}
  .btn-primary{background:linear-gradient(135deg,#38bdf8,#818cf8);color:#fff}
  .btn-secondary{background:#334155;color:#94a3b8}
  .btn-secondary:hover{background:#475569;color:#e2e8f0}
  .btn-refresh{background:#0f4c75;color:#38bdf8}
  .btn-danger{background:#450a0a;color:#f87171}
  .status{color:#94a3b8;font-size:0.8rem;margin-top:8px}
  .mail-list{display:flex;flex-direction:column;gap:10px}
  .mail-item{background:#0f172a;border-radius:10px;padding:14px;border:1px solid #334155;cursor:pointer;transition:border-color .2s}
  .mail-item:hover{border-color:#38bdf8}
  .mail-from{font-size:0.82rem;color:#94a3b8;margin-bottom:3px}
  .mail-subject{font-weight:600;margin-bottom:3px}
  .mail-date{font-size:0.75rem;color:#475569}
  .mail-body{margin-top:10px;font-size:0.82rem;color:#cbd5e1;white-space:pre-wrap;word-break:break-word;border-top:1px solid #334155;padding-top:8px;display:none}
  .empty{text-align:center;color:#475569;padding:36px 0;font-size:0.9rem}
  .loader{display:inline-block;width:14px;height:14px;border:2px solid #334155;border-top-color:#38bdf8;border-radius:50%;animation:spin .7s linear infinite;margin-right:6px;vertical-align:middle}
  @keyframes spin{to{transform:rotate(360deg)}}
  .form-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:12px}
  .form-input{background:#0f172a;border:1px solid #334155;border-radius:8px;padding:9px 14px;
    color:#e2e8f0;font-size:0.9rem;outline:none;transition:border-color .2s}
  .form-input:focus{border-color:#38bdf8}
  .form-input.wide{flex:1;min-width:200px}
  .batch-card{background:#0f172a;border-radius:10px;padding:14px;border:1px solid #334155;margin-bottom:10px}
  .batch-id{font-weight:700;color:#38bdf8;font-size:0.9rem}
  .batch-meta{font-size:0.8rem;color:#94a3b8;margin:4px 0 8px}
  .badge{display:inline-block;padding:2px 8px;border-radius:12px;font-size:0.75rem;font-weight:600;background:#0f4c75;color:#38bdf8;margin-right:6px}
  .addr-list{max-height:120px;overflow-y:auto;font-size:0.78rem;color:#64748b;line-height:1.6;margin-top:6px;padding:6px;background:#1e293b;border-radius:6px;white-space:pre-line}
  @media (max-width: 720px){
    .header{flex-direction:column}
    .header-actions{width:100%;align-items:flex-start}
    .session-card{width:100%;align-items:flex-start}
    .session-row{justify-content:flex-start}
    .lang-toggle{align-self:flex-start}
  }
</style>
</head>
<body>
<div class="container">
  <div class="header">
    <div>
      <h1 data-i18n="pageTitle">Temp Mail</h1>
      <p class="sub" data-i18n="subtitle">Messages expire after one hour. Supports inbox browsing and batch forwarding.</p>
    </div>
    <div class="header-actions">
      ${sessionHtml}
      <div class="lang-toggle" id="langToggle">
        <button class="lang-btn" type="button" data-lang="zh">中文</button>
        <button class="lang-btn" type="button" data-lang="en">English</button>
      </div>
    </div>
  </div>

  <div class="tabs">
    <div class="tab active" onclick="switchTab('inbox',this)" data-i18n="inboxTab">Inbox</div>
    <div class="tab" onclick="switchTab('batch',this)" data-i18n="batchTab">Batch</div>
  </div>

  <div id="tab-inbox">
    <div class="card">
      <div class="addr-row">
        <input type="text" id="addrInput" class="addr-input" data-i18n-placeholder="mailboxPlaceholder" placeholder="Enter mailbox prefix..." />
        <span class="addr-domain" id="domainSpan">@...</span>
        <button class="btn-refresh" type="button" onclick="checkCustom()" data-i18n="openMailbox">Open mailbox</button>
        <button class="btn-primary" type="button" onclick="generate()" data-i18n="random">Random</button>
        <button class="btn-secondary" type="button" onclick="copyAddr()" data-i18n="copy">Copy</button>
      </div>
      <div class="status" id="statusText" data-i18n="inboxRetention">Each message is kept for up to one hour</div>
    </div>

    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
        <span style="font-weight:600" data-i18n="inboxSection">Inbox</span>
        <div style="display:flex;gap:8px">
          <button class="btn-refresh" type="button" onclick="refresh()" data-i18n="refresh">Refresh</button>
          <button class="btn-danger" type="button" onclick="clearBox()" data-i18n="clear">Clear</button>
        </div>
      </div>
      <div id="mailList" class="mail-list"><div class="empty" data-i18n="enterAddressFirst">Generate or enter an address first</div></div>
    </div>
  </div>

  <div id="tab-batch" style="display:none">
    <div class="card">
      <div style="font-weight:600;margin-bottom:14px" data-i18n="createBatchTitle">Create batch</div>
      <div class="form-row">
        <input type="email" id="batchTarget" class="form-input wide" data-i18n-placeholder="batchTargetPlaceholder" placeholder="Forward target email, e.g. you@gmail.com" />
        <input type="number" id="batchSize" class="form-input" style="width:90px" value="200" min="1" max="500" data-i18n-placeholder="batchSizePlaceholder" placeholder="Size" />
        <button class="btn-primary" type="button" onclick="createBatch()" data-i18n="createBatch">Create batch</button>
      </div>
      <div class="status" id="batchStatus" data-i18n="batchIntro">Enter a target address to generate a forwarding batch.</div>
    </div>
    <div id="batchList"></div>
  </div>
</div>

<script>
const I18N = ${translations};
let locale = normalizeLocale(localStorage.getItem('tmpmail_lang') || navigator.language || 'en');
let currentAddr = localStorage.getItem('tmpmail_addr') || '';
let domain = '';
let batches = JSON.parse(localStorage.getItem('tmpmail_batches') || '[]');

function normalizeLocale(value) {
  return String(value || '').toLowerCase().startsWith('zh') ? 'zh' : 'en';
}

function wrapTag(tag, content, attrs = "") {
  return '<' + tag + (attrs ? ' ' + attrs : '') + '>' + content + '</' + tag + '>';
}

function t(key, params = {}) {
  let value = (I18N[locale] || I18N.en)[key] || I18N.en[key] || key;
  for (const [param, text] of Object.entries(params)) {
    value = value.replaceAll('{' + param + '}', String(text));
  }
  return value;
}

function setStatus(key, params) {
  document.getElementById('statusText').textContent = t(key, params);
}

function setBatchStatus(key, params) {
  document.getElementById('batchStatus').textContent = t(key, params);
}

function formatDate(value) {
  return new Date(value).toLocaleString(locale === 'zh' ? 'zh-CN' : 'en-US');
}

function applyLocale(nextLocale) {
  locale = normalizeLocale(nextLocale);
  localStorage.setItem('tmpmail_lang', locale);
  document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en';
  document.title = t('pageTitle');

  document.querySelectorAll('[data-i18n]').forEach((node) => {
    node.textContent = t(node.dataset.i18n);
  });

  document.querySelectorAll('[data-i18n-placeholder]').forEach((node) => {
    node.placeholder = t(node.dataset.i18nPlaceholder);
  });

  document.querySelectorAll('[data-lang]').forEach((node) => {
    node.classList.toggle('active', node.dataset.lang === locale);
  });

  if (!currentAddr) {
    setStatus('inboxRetention');
    document.getElementById('mailList').innerHTML = '<div class="empty">' + esc(t('enterAddressFirst')) + '</div>';
  }

  setBatchStatus('batchIntro');
  renderBatches();
}

document.getElementById('langToggle').addEventListener('click', (event) => {
  const button = event.target.closest('[data-lang]');
  if (!button) return;
  applyLocale(button.dataset.lang);
});

fetch('/api/generate', { method: 'POST' }).then((response) => response.json()).then((data) => {
  domain = data.address.split('@')[1];
  document.getElementById('domainSpan').textContent = '@' + domain;
  applyLocale(locale);
  if (currentAddr) {
    const parts = currentAddr.split('@');
    document.getElementById('addrInput').value = parts[0];
    document.getElementById('domainSpan').textContent = '@' + parts[1];
    refresh();
  }
});

function switchTab(name, el) {
  document.querySelectorAll('.tab').forEach((tab) => tab.classList.remove('active'));
  el.classList.add('active');
  document.getElementById('tab-inbox').style.display = name === 'inbox' ? '' : 'none';
  document.getElementById('tab-batch').style.display = name === 'batch' ? '' : 'none';
  if (name === 'batch') loadBatches();
}

function getFullAddr() {
  const prefix = document.getElementById('addrInput').value.trim();
  const suffix = document.getElementById('domainSpan').textContent.trim();
  return prefix ? prefix + suffix : '';
}

function checkCustom() {
  const addr = getFullAddr();
  if (!addr) {
    alert(t('enterMailboxPrefix'));
    return;
  }
  currentAddr = addr;
  localStorage.setItem('tmpmail_addr', addr);
  setStatus('switchedTo', { address: addr });
  refresh();
}

async function generate() {
  const response = await fetch('/api/generate', { method: 'POST' });
  const { address } = await response.json();
  currentAddr = address;
  localStorage.setItem('tmpmail_addr', address);
  const parts = address.split('@');
  document.getElementById('addrInput').value = parts[0];
  document.getElementById('domainSpan').textContent = '@' + parts[1];
  setStatus('generatedWaiting');
  document.getElementById('mailList').innerHTML = '<div class="empty">' + esc(t('generatedWaiting')) + '</div>';
}

function copyAddr() {
  const addr = getFullAddr();
  if (!addr) return;
  navigator.clipboard.writeText(addr);
  setStatus('copiedAddress');
}

async function refresh() {
  if (!currentAddr) return;
  const list = document.getElementById('mailList');
  list.innerHTML = '<div class="empty"><span class="loader"></span>' + esc(t('loading')) + '</div>';
  const response = await fetch('/api/inbox/' + encodeURIComponent(currentAddr));
  const { mails } = await response.json();
  if (!mails.length) {
    list.innerHTML = '<div class="empty">' + esc(t('noMessages')) + '</div>';
    return;
  }
  list.innerHTML = mails.map((mail) => (
    '<div class="mail-item" onclick="toggle(this)">' +
      wrapTag('div', esc(t('fromLabel', { from: mail.from })), 'class="mail-from"') +
      wrapTag('div', esc(mail.subject), 'class="mail-subject"') +
      wrapTag('div', formatDate(mail.date), 'class="mail-date"') +
      wrapTag('div', esc(mail.body), 'class="mail-body"') +
    '</div>'
  )).join('');
}

async function clearBox() {
  if (!currentAddr || !confirm(t('clearInboxConfirm'))) return;
  await fetch('/api/inbox/' + encodeURIComponent(currentAddr), { method: 'DELETE' });
  document.getElementById('mailList').innerHTML = '<div class="empty">' + esc(t('inboxCleared')) + '</div>';
}

function toggle(el) {
  const body = el.querySelector('.mail-body');
  body.style.display = body.style.display === 'block' ? 'none' : 'block';
}

function esc(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escAttr(value) {
  return esc(value)
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

setInterval(() => {
  if (currentAddr && document.getElementById('tab-inbox').style.display !== 'none') {
    refresh();
  }
}, 30000);

function saveBatches() {
  localStorage.setItem('tmpmail_batches', JSON.stringify(batches));
}

async function createBatch() {
  const target = document.getElementById('batchTarget').value.trim();
  const size = parseInt(document.getElementById('batchSize').value, 10) || 200;
  if (!target) {
    alert(t('createBatchMissingTarget'));
    return;
  }
  setBatchStatus('creatingBatch');
  const response = await fetch('/api/batch/create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ target, size }),
  });
  const data = await response.json();
  if (!data.ok) {
    setBatchStatus('createBatchFailed', { detail: JSON.stringify(data) });
    return;
  }
  batches.unshift(data.batch);
  saveBatches();
  setBatchStatus('batchCreated', { id: data.batch.id, size: data.batch.size });
  document.getElementById('batchTarget').value = '';
  renderBatches();
}

function loadBatches() {
  renderBatches();
}

function renderBatches() {
  const container = document.getElementById('batchList');
  if (!batches.length) {
    container.innerHTML = '<div class="card"><div class="empty">' + esc(t('noBatches')) + '</div></div>';
    return;
  }

  container.innerHTML = batches.map((batch, index) => (
    '<div class="batch-card">' +
      '<div style="display:flex;justify-content:space-between;align-items:flex-start">' +
        '<div>' +
          '<span class="batch-id">' + esc(t('batchLabel', { id: batch.id })) + '</span>' +
          '<span class="badge">' + esc(t('batchAddresses', { size: batch.size })) + '</span>' +
          '<div class="batch-meta">' + esc(t('batchMeta', { target: batch.target, date: formatDate(batch.created) })) + '</div>' +
        '</div>' +
        '<div style="display:flex;gap:6px;flex-shrink:0">' +
          '<button class="btn-secondary" type="button" onclick="copyAddrs(' + index + ')" style="font-size:0.75rem;padding:6px 10px">' + esc(t('copyAddresses')) + '</button>' +
          '<button class="btn-danger" type="button" onclick="deleteBatch(\'' + escAttr(batch.id) + '\', ' + index + ')" style="font-size:0.75rem;padding:6px 10px">' + esc(t('deleteBatch')) + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="addr-list">' + batch.addresses.map(esc).join('<br>') + '</div>' +
      '<div style="margin-top:10px;display:flex;gap:8px;align-items:center">' +
        '<input type="email" class="form-input wide" id="newTarget-' + index + '" placeholder="' + escAttr(t('updateTargetPlaceholder')) + '" value="' + escAttr(batch.target) + '" />' +
        '<button class="btn-primary" type="button" onclick="updateTarget(\'' + escAttr(batch.id) + '\', ' + index + ')" style="font-size:0.8rem">' + esc(t('saveTarget')) + '</button>' +
      '</div>' +
    '</div>'
  )).join('');
}

function copyAddrs(index) {
  navigator.clipboard.writeText(batches[index].addresses.join('\\n'));
  alert(t('copiedAddresses', { count: batches[index].addresses.length }));
}

async function deleteBatch(batchId, index) {
  if (!confirm(t('deleteBatchConfirm'))) return;
  await fetch('/api/batch/' + batchId, { method: 'DELETE' });
  batches.splice(index, 1);
  saveBatches();
  renderBatches();
}

async function updateTarget(batchId, index) {
  const newTarget = document.getElementById('newTarget-' + index).value.trim();
  if (!newTarget) return;
  const response = await fetch('/api/batch/' + batchId + '/target', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ target: newTarget }),
  });
  const data = await response.json();
  if (data.ok) {
    batches[index].target = newTarget;
    saveBatches();
    renderBatches();
    alert(t('targetUpdated'));
  }
}
</script>
</body>
</html>`;
}
