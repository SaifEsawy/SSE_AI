const STORAGE_KEY = "sse_ai_chats_v2";
const API_KEY_STORAGE = "sse_ai_gemini_key_v1";
const MODEL_CACHE_KEY = "sse_ai_gemini_model_v2";
const PROXY_URL_STORAGE = "sse_ai_proxy_url_v1";
const STYLE_STORAGE = "sse_ai_response_style_v1";
const DRAFT_KEY = "sse_ai_draft_v1";
const PIN_KEY = "sse_ai_pinned_chats_v1";

const DEFAULT_PROXY_URL = "https://sse-ai-proxy.saifesawy58.workers.dev";
const MAX_MEDIA_BYTES = 50 * 1024 * 1024;
const INLINE_PDF_SAFE_BYTES = 18 * 1024 * 1024;

let chats = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
let activeChatId = null;
let isIncognito = false;
let incognitoChat = null;
let pendingAttachment = null;
let isSending = false;
let responseStyle = localStorage.getItem(STYLE_STORAGE) || "adaptive";
let pinnedIds = new Set(JSON.parse(localStorage.getItem(PIN_KEY) || "[]"));

const sidebarEl = document.getElementById("sidebar");
const backdropEl = document.getElementById("sidebarBackdrop");
const menuToggleBtn = document.getElementById("menuToggleBtn");
const mobileMenuBtn = document.getElementById("mobileMenuBtn");
const newChatBtn = document.getElementById("newChatBtn");
const incognitoBtn = document.getElementById("incognitoBtn");
const historyListEl = document.getElementById("historyList");
const settingsMenuBtn = document.getElementById("settingsMenuBtn");
const clearAllBtn = document.getElementById("clearAllBtn");
const chatTitleEl = document.getElementById("chatTitle");
const modeBadgeEl = document.getElementById("modeBadge");
const connStatusEl = document.getElementById("connStatus");
const messagesEl = document.getElementById("messages");
const attachmentPreviewEl = document.getElementById("attachmentPreview");
const chatForm = document.getElementById("chatForm");
const mediaInput = document.getElementById("mediaInput");
const attachBtn = document.getElementById("attachBtn");
const voiceBtn = document.getElementById("voiceBtn");
const promptInput = document.getElementById("promptInput");
const submitBtn = chatForm.querySelector('button[type="submit"]');
const composerWrapEl = chatForm.closest(".composer-wrap");

const settingsModal = document.getElementById("settingsModal");
const closeSettingsBtn = document.getElementById("closeSettingsBtn");
const proxyInput = document.getElementById("proxyInput");
const apiKeyInput = document.getElementById("apiKeyInput");
const resetModelCacheBtn = document.getElementById("resetModelCacheBtn");
const saveSettingsBtn = document.getElementById("saveSettingsBtn");

newChatBtn.textContent = "✎ محادثة جديدة";

// Toast
const toastEl = document.createElement("div");
toastEl.className = "toast-banner";
document.body.appendChild(toastEl);
let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 1800);
}

// شريط أسلوب الرد
const styleBarEl = document.createElement("div");
styleBarEl.className = "style-bar";
const STYLES = [
  { id: "adaptive", label: "متكيف" },
  { id: "short", label: "مختصر" },
  { id: "detailed", label: "مفصل" },
  { id: "deep", label: "شرح عميق" }
];
STYLES.forEach((s) => {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "style-chip";
  b.dataset.style = s.id;
  b.textContent = s.label;
  b.onclick = () => {
    responseStyle = s.id;
    localStorage.setItem(STYLE_STORAGE, responseStyle);
    syncStyleButtons();
  };
  styleBarEl.appendChild(b);
});
messagesEl?.parentElement?.insertBefore(styleBarEl, messagesEl);

function syncStyleButtons() {
  styleBarEl.querySelectorAll(".style-chip").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.style === responseStyle);
  });
}

// أزرار الهيدر (TXT + PDF)
const topbarActions = chatTitleEl?.closest(".topbar")?.querySelector(".topbar-actions");
const exportPdfBtn = document.createElement("button");
exportPdfBtn.type = "button";
exportPdfBtn.className = "pdf-btn";
exportPdfBtn.textContent = "تصدير PDF";
topbarActions?.prepend(exportPdfBtn);

const exportTxtBtn = document.createElement("button");
exportTxtBtn.type = "button";
exportTxtBtn.className = "pdf-btn";
exportTxtBtn.textContent = "TXT";
topbarActions?.prepend(exportTxtBtn);

// مدخلات المرفقات
const photoInput = document.createElement("input");
photoInput.type = "file";
photoInput.accept = "image/jpeg,image/png,image/webp,image/gif";
photoInput.className = "hidden";

const cameraInput = document.createElement("input");
cameraInput.type = "file";
cameraInput.accept = "image/*";
cameraInput.setAttribute("capture", "environment");
cameraInput.className = "hidden";

const docInput = document.createElement("input");
docInput.type = "file";
docInput.accept = ".pdf,.txt,.md,.csv,.json,application/pdf,text/plain";
docInput.className = "hidden";
document.body.append(photoInput, cameraInput, docInput);

// قائمة (+)
attachBtn.textContent = "+";
attachBtn.title = "إضافة مرفق";

const attachMenuEl = document.createElement("div");
attachMenuEl.className = "attach-popover hidden";
attachMenuEl.innerHTML = `
  <button type="button" class="attach-item" data-pick="photo">🖼️ رفع صورة</button>
  <button type="button" class="attach-item" data-pick="camera">📷 تصوير بالكاميرا</button>
  <button type="button" class="attach-item" data-pick="doc">📄 رفع ملف</button>
`;
composerWrapEl?.appendChild(attachMenuEl);

attachBtn.onclick = (e) => {
  e.stopPropagation();
  if (isSending) return;
  attachMenuEl.classList.toggle("hidden");
};
document.addEventListener("click", (e) => {
  if (!attachMenuEl.contains(e.target) && e.target !== attachBtn) {
    attachMenuEl.classList.add("hidden");
  }
});
attachMenuEl.querySelectorAll(".attach-item").forEach((btn) => {
  btn.onclick = () => {
    attachMenuEl.classList.add("hidden");
    if (btn.dataset.pick === "photo") photoInput.click();
    if (btn.dataset.pick === "camera") cameraInput.click();
    if (btn.dataset.pick === "doc") docInput.click();
  };
});

function handlePickedFile(file) {
  if (!file) return;
  if (file.size > MAX_MEDIA_BYTES) {
    alert("الملف أكبر من 50MB؛ قسّمه أو فرّغ صفحاته أولاً.");
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const dataUrl = String(reader.result || "");
    pendingAttachment = {
      name: file.name,
      mimeType: file.type || "application/octet-stream",
      size: file.size,
      dataUrl,
      base64: dataUrl.split(",")[1] || ""
    };
    renderAttachmentPreview();
  };
  reader.readAsDataURL(file);
}
photoInput.onchange = () => { handlePickedFile(photoInput.files?.[0]); photoInput.value = ""; };
cameraInput.onchange = () => { handlePickedFile(cameraInput.files?.[0]); cameraInput.value = ""; };
docInput.onchange = () => { handlePickedFile(docInput.files?.[0]); docInput.value = ""; };
mediaInput.onchange = () => { handlePickedFile(mediaInput.files?.[0]); mediaInput.value = ""; };

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function cleanForPdf(rawText) {
  return String(rawText || "")
    .replace(/```[a-zA-Z0-9_+-]*\n?/g, "")
    .replace(/```/g, "")
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/_([^_]+)_/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^\s*[-*•]\s+/gm, "• ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function buildPdfElement(titleText, msgs) {
  const safeTitle = escapeHtml(cleanForPdf(titleText || "SSE AI Chat"));
  const rows = (msgs || [])
    .filter((m) => m.type !== "pdf")
    .map((m) => {
      const roleLabel = m.role === "assistant" ? "SSE AI" : "أنت";
      const body = escapeHtml(cleanForPdf(m.text || "")).replace(/\n/g, "<br>");
      return `
        <div style="margin-bottom:12px;padding:12px;border:1px solid #d4d4d8;border-radius:10px;page-break-inside:avoid;">
          <div style="font-weight:700;margin-bottom:6px;color:#1d4ed8;">${roleLabel}</div>
          <div style="color:#111827;line-height:1.75;font-size:14px;">${body}</div>
        </div>
      `;
    })
    .join("");

  const container = document.createElement("div");
  container.dir = "rtl";
  container.style.cssText = "font-family:Tahoma,Arial,sans-serif;padding:22px;color:#111827;background:#ffffff;";
  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #2563eb;padding-bottom:8px;margin-bottom:16px;">
      <h2 style="margin:0;font-size:19px;color:#0f172a;">${safeTitle}</h2>
      <span style="font-size:12px;color:#64748b;">SSE AI</span>
    </div>
    ${rows || "<p>لا توجد رسائل.</p>"}
  `;
  return container;
}

function getPdfBlobUrl(titleText, msgs) {
  const container = buildPdfElement(titleText, msgs);
  const html = `
    <html dir="rtl" lang="ar">
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(cleanForPdf(titleText || "SSE AI PDF"))}</title>
        <style>
          body { margin: 0; background: #f1f5f9; font-family: Tahoma, Arial, sans-serif; }
          .sheet { max-width: 820px; margin: 20px auto; background: #fff; border-radius: 12px; box-shadow: 0 10px 30px rgba(0,0,0,.08); }
          @media print { body { background: #fff; } .sheet { box-shadow: none; margin: 0; max-width: none; } }
        </style>
      </head>
      <body><div class="sheet">${container.outerHTML}</div></body>
    </html>
  `;
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  return URL.createObjectURL(blob);
}

function downloadPdfFile(titleText, msgs) {
  const container = buildPdfElement(titleText, msgs);
  const fileName = `${cleanForPdf(titleText || "sse-ai-chat").replace(/[\\/:*?"<>|]+/g, "_")}.pdf`;
  if (typeof window.html2pdf === "function") {
    window.html2pdf().set({
      margin: [10, 10, 10, 10],
      filename: fileName,
      image: { type: "jpeg", quality: 0.96 },
      html2canvas: { scale: 2, useCORS: true, backgroundColor: "#ffffff" },
      jsPDF: { unit: "mm", format: "a4", orientation: "portrait" }
    }).from(container).save();
    return;
  }
  const url = getPdfBlobUrl(titleText, msgs);
  const win = window.open(url, "_blank");
  if (win) win.onload = () => win.print();
}

function openPdfPreview(titleText, msgs) {
  const url = getPdfBlobUrl(titleText, msgs);
  const win = window.open(url, "_blank");
  if (!win) alert("اسمح بفتح النوافذ المنبثقة لفتح معاينة PDF.");
}

function appendPdfCardToChat(chat, titleText) {
  if (!chat) return;
  const snapshot = chat.messages.filter((m) => m.type !== "pdf").map((m) => ({ role: m.role, text: m.text || "" }));
  chat.messages.push({ type: "pdf", role: "assistant", title: `${cleanForPdf(titleText || "محادثة SSE AI")}.pdf`, snapshot });
}

exportPdfBtn.onclick = () => {
  const chat = getActiveChat();
  if (!chat) return;
  appendPdfCardToChat(chat, chat.title);
  saveChats();
  render();
};

exportTxtBtn.onclick = () => {
  const chat = getActiveChat();
  if (!chat) return;
  const content = (chat.messages || [])
    .filter((m) => m.type !== "pdf")
    .map((m) => `${m.role === "assistant" ? "SSE AI" : "أنت"}:\n${cleanForPdf(m.text || "")}`)
    .join("\n\n---\n\n");
  const blob = new Blob([content || "لا توجد رسائل."], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${cleanForPdf(chat.title || "sse-ai-chat").replace(/[\\/:*?"<>|]+/g, "_")}.txt`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast("تم تنزيل ملف TXT");
};

function getProxyUrl() { return (localStorage.getItem(PROXY_URL_STORAGE) || DEFAULT_PROXY_URL || "").trim(); }
function updateStatus() {
  modeBadgeEl.classList.toggle("hidden", !isIncognito);
  incognitoBtn.classList.toggle("active", isIncognito);
  syncStyleButtons();
  connStatusEl.textContent = isSending ? "جاري الإرسال..." : getProxyUrl() ? "جاهز تلقائياً" : "يحتاج إعداد";
}
function setComposerBusy(busy) {
  isSending = busy;
  if (submitBtn) submitBtn.disabled = busy;
  promptInput.disabled = busy;
  attachBtn.disabled = busy;
  updateStatus();
}
function saveChats() {
  if (isIncognito) return;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(chats.filter((c) => c.messages?.length))); } catch {}
}
function closeMobileSidebar() { sidebarEl.classList.remove("open"); backdropEl.classList.remove("open"); }
function getActiveChat() {
  if (isIncognito) return incognitoChat || (incognitoChat = { id: "incognito", title: "محادثة مخفية", messages: [] });
  return chats.find((c) => c.id === activeChatId) || null;
}
function createNewChat(forceNormal = true, shouldSave = false) {
  if (forceNormal) isIncognito = false;
  const chat = { id: Date.now().toString(), title: "محادثة جديدة", messages: [] };
  chats.unshift(chat);
  activeChatId = chat.id;
  if (shouldSave) saveChats();
  render();
  closeMobileSidebar();
}
function formatInline(text) {
  return text.split(/(`[^`\n]+`)/g).map((p) =>
    p.startsWith("`") && p.endsWith("`") ? `<code class="inline-code">${escapeHtml(p.slice(1, -1))}</code>`
      : escapeHtml(p).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
  ).join("");
}
function renderMarkdown(rawText) {
  const normalized = String(rawText || "").replace(/\r\n/g, "\n");
  const codeBlocks = [];
  const placeholderText = normalized.replace(/```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push({ lang: (lang || "code").trim(), code: code.replace(/\n$/, "") });
    return `@@CODE_${idx}@@`;
  });
  let html = "", inList = false;
  const closeList = () => { if (inList) { html += "</ul>"; inList = false; } };
  for (const line of placeholderText.split("\n")) {
    const trimmed = line.trim();
    const cm = trimmed.match(/^@@CODE_(\d+)@@$/);
    if (cm) {
      closeList();
      const blk = codeBlocks[Number(cm[1])];
      html += `<div class="code-block"><div class="code-header"><span>${escapeHtml(blk.lang)}</span><button type="button" class="copy-code-btn" data-idx="${cm[1]}">نسخ</button></div><pre><code>${escapeHtml(blk.code)}</code></pre></div>`;
      continue;
    }
    if (!trimmed) { closeList(); continue; }
    const lm = trimmed.match(/^[-*]\s+(.*)$/);
    if (lm) { if (!inList) { html += '<ul class="md-list">'; inList = true; } html += `<li>${formatInline(lm[1])}</li>`; continue; }
    closeList();
    html += `<p class="md-p">${formatInline(line)}</p>`;
  }
  closeList();
  return { html, codeBlocks };
}

// بحث السجل
const searchInputEl = document.createElement("input");
searchInputEl.type = "search";
searchInputEl.className = "history-search";
searchInputEl.placeholder = "ابحث في المحادثات...";
historyListEl?.parentElement?.insertBefore(searchInputEl, historyListEl);

function renderHistory() {
  historyListEl.innerHTML = "";
  const q = (searchInputEl.value || "").trim().toLowerCase();
  const sorted = [...chats]
    .sort((a, b) => (pinnedIds.has(b.id) ? 1 : 0) - (pinnedIds.has(a.id) ? 1 : 0))
    .filter((c) => c.id === activeChatId || c.messages?.length)
    .filter((c) => !q || (c.title || "").toLowerCase().includes(q));

  sorted.forEach((chat) => {
    const row = document.createElement("div");
    row.className = `history-row ${!isIncognito && chat.id === activeChatId ? "active" : ""}`;
    const title = document.createElement("span");
    title.className = "history-title";
    title.textContent = chat.title;
    title.onclick = () => { isIncognito = false; activeChatId = chat.id; render(); closeMobileSidebar(); };

    const actions = document.createElement("div");
    actions.className = "history-actions";

    const pinBtn = document.createElement("button");
    pinBtn.type = "button";
    pinBtn.className = `pin-btn ${pinnedIds.has(chat.id) ? "pinned" : ""}`;
    pinBtn.textContent = "📌";
    pinBtn.onclick = (e) => {
      e.stopPropagation();
      if (pinnedIds.has(chat.id)) pinnedIds.delete(chat.id); else pinnedIds.add(chat.id);
      localStorage.setItem(PIN_KEY, JSON.stringify([...pinnedIds]));
      renderHistory();
      showToast(pinnedIds.has(chat.id) ? "تم تثبيت المحادثة" : "تم إلغاء التثبيت");
    };

    const delBtn = document.createElement("button");
    delBtn.type = "button"; delBtn.className = "mini-btn"; delBtn.textContent = "🗑️";
    delBtn.onclick = (e) => {
      e.stopPropagation();
      chats = chats.filter((c) => c.id !== chat.id);
      if (activeChatId === chat.id) activeChatId = null;
      saveChats();
      if (!activeChatId && !isIncognito) createNewChat(true, false); else render();
    };

    actions.append(pinBtn, delBtn);
    row.append(title, actions);
    historyListEl.appendChild(row);
  });
}
searchInputEl.addEventListener("input", renderHistory);

function renderWelcome() {
  const card = document.createElement("div");
  card.className = "welcome-card";
  card.innerHTML = `<h2>SSE AI</h2><p style="color:var(--muted)">اختر الأسلوب بالأعلى، اضغط + لإرفاق صورة/كاميرا/ملف، أو صدّر المحادثة PDF.</p>
    <div class="chips"><button type="button" class="chip" data-q="من هو كريستيانو رونالدو">كريستيانو رونالدو</button><button type="button" class="chip" data-q="من هو مروان سري">مروان سري</button></div>`;
  card.querySelectorAll(".chip").forEach((chip) => {
    chip.onclick = () => { if (!isSending) { promptInput.value = chip.dataset.q; chatForm.requestSubmit(); } };
  });
  messagesEl.appendChild(card);
}

// سحب لفتح محادثة جديدة + أزرار ↑ / ↓
const pullIndicatorEl = document.createElement("div");
pullIndicatorEl.className = "pull-new-chat-indicator";
pullIndicatorEl.textContent = "اسحب لفتح محادثة جديدة";

const navGroupEl = document.createElement("div");
navGroupEl.className = "scroll-nav-group";
navGroupEl.innerHTML = `
  <button type="button" class="scroll-nav-btn hidden" id="scrollTopBtn" title="الأعلى">↑</button>
  <button type="button" class="scroll-nav-btn hidden" id="scrollDownBtn" title="الأسفل">↓</button>
`;
document.querySelector(".chat-area")?.appendChild(navGroupEl);
const scrollTopBtn = document.getElementById("scrollTopBtn");
const scrollDownBtn = document.getElementById("scrollDownBtn");

function syncScrollNav() {
  if (!messagesEl) return;
  const canScroll = messagesEl.scrollHeight - messagesEl.clientHeight > 120;
  const nearTop = messagesEl.scrollTop < 120;
  const nearBottom = messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight < 140;
  scrollTopBtn.classList.toggle("hidden", !canScroll || nearTop);
  scrollDownBtn.classList.toggle("hidden", !canScroll || nearBottom);
  if (nearBottom) scrollDownBtn.classList.remove("pulse");
}
messagesEl?.addEventListener("scroll", syncScrollNav);
scrollTopBtn.onclick = () => messagesEl.scrollTo({ top: 0, behavior: "smooth" });
scrollDownBtn.onclick = () => { scrollDownBtn.classList.remove("pulse"); messagesEl.scrollTo({ top: messagesEl.scrollHeight, behavior: "smooth" }); };

let touchStartY = 0, pullDistance = 0;
messagesEl?.addEventListener("touchstart", (e) => { touchStartY = messagesEl.scrollTop <= 2 ? e.touches[0].clientY : 0; pullDistance = 0; }, { passive: true });
messagesEl?.addEventListener("touchmove", (e) => {
  if (!touchStartY || messagesEl.scrollTop > 2) return;
  pullDistance = Math.max(0, e.touches[0].clientY - touchStartY);
  if (pullDistance > 16) {
    pullIndicatorEl.classList.add("visible");
    pullIndicatorEl.textContent = pullDistance >= 95 ? "اترك الآن لفتح محادثة جديدة" : "اسحب لفتح محادثة جديدة";
  }
}, { passive: true });
const resetPull = () => {
  if (pullDistance >= 95 && !isSending) { createNewChat(true, false); showToast("تم فتح محادثة جديدة"); }
  touchStartY = 0; pullDistance = 0; pullIndicatorEl.classList.remove("visible");
};
messagesEl?.addEventListener("touchend", resetPull);
messagesEl?.addEventListener("touchcancel", resetPull);

function speakArabicText(text, btn) {
  if (!("speechSynthesis" in window)) return alert("المتصفح لا يدعم القراءة الصوتية.");
  if (window.speechSynthesis.speaking) { window.speechSynthesis.cancel(); if (btn) btn.textContent = "🔊 استماع"; return; }
  const clean = cleanForPdf(text || "");
  if (!clean) return;
  const utter = new SpeechSynthesisUtterance(clean);
  utter.lang = "ar-EG";
  utter.onend = () => { if (btn) btn.textContent = "🔊 استماع"; };
  utter.onerror = () => { if (btn) btn.textContent = "🔊 استماع"; };
  if (btn) btn.textContent = "⏹️ إيقاف";
  window.speechSynthesis.speak(utter);
}

async function regenerateLastAssistantReply() {
  if (isSending) return;
  const chat = getActiveChat();
  if (!chat || !chat.messages.length) return;
  const lastIdx = chat.messages.length - 1;
  if (chat.messages[lastIdx].role !== "assistant" || chat.messages[lastIdx].type === "pdf") return;
  chat.messages[lastIdx].text = "جاري التفكير...";
  setComposerBusy(true); render();
  try { chat.messages[lastIdx].text = await askGemini(chat.messages.slice(0, lastIdx)); }
  catch (err) { chat.messages[lastIdx].text = `تعذر الاتصال (${err.message}).`; }
  finally { setComposerBusy(false); }
  saveChats(); render();
}

function renderMessages() {
  const chat = getActiveChat();
  messagesEl.innerHTML = "";
  messagesEl.prepend(pullIndicatorEl);
  if (!chat) return;
  chatTitleEl.textContent = isIncognito ? "محادثة مخفية" : chat.title;
  if (!chat.messages.length) return renderWelcome();

  let lastUserIdx = -1;
  for (let i = chat.messages.length - 1; i >= 0; i--) {
    if (chat.messages[i].role === "user" && chat.messages[i].type !== "pdf") { lastUserIdx = i; break; }
  }

  chat.messages.forEach((m, idx) => {
    const div = document.createElement("div");
    div.className = `msg ${m.role}`;

    if (m.type === "pdf") {
      div.className = "msg assistant pdf-card";
      div.innerHTML = `
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;">
          <span style="font-size:22px;">📕</span>
          <div style="font-weight:700;font-size:14px;">${escapeHtml(m.title || "محادثة SSE AI.pdf")}</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="copy-code-btn pdf-open-btn">فتح PDF</button>
          <button type="button" class="copy-code-btn pdf-dl-btn">تحميل PDF</button>
        </div>
      `;
      const snap = m.snapshot || chat.messages;
      div.querySelector(".pdf-open-btn").onclick = () => openPdfPreview(chat.title, snap);
      div.querySelector(".pdf-dl-btn").onclick = () => downloadPdfFile(chat.title, snap);
      messagesEl.appendChild(div);
      return;
    }

    if (m.role === "assistant") {
      if (m.text === "جاري التفكير...") {
        div.innerHTML = `<div class="typing-dots"><span></span><span></span><span></span></div>`;
        messagesEl.appendChild(div);
        return;
      }
      const { html, codeBlocks } = renderMarkdown(m.text);
      div.innerHTML = html;

      const actions = document.createElement("div");
      actions.className = "msg-actions";

      const copyAll = document.createElement("button");
      copyAll.type = "button"; copyAll.className = "msg-action-btn"; copyAll.textContent = "نسخ";
      copyAll.onclick = async () => { try { await navigator.clipboard.writeText(m.text || ""); copyAll.textContent = "تم النسخ"; setTimeout(() => (copyAll.textContent = "نسخ"), 1400); } catch {} };

      const speakBtn = document.createElement("button");
      speakBtn.type = "button"; speakBtn.className = "msg-action-btn"; speakBtn.textContent = "🔊 استماع";
      speakBtn.onclick = () => speakArabicText(m.text, speakBtn);

      const pdfOneBtn = document.createElement("button");
      pdfOneBtn.type = "button"; pdfOneBtn.className = "msg-action-btn"; pdfOneBtn.textContent = "📄 PDF";
      pdfOneBtn.onclick = () => downloadPdfFile(chat.title || "رد SSE AI", [{ role: "assistant", text: m.text }]);

      actions.append(copyAll, speakBtn, pdfOneBtn);

      if (idx === chat.messages.length - 1) {
        const regenBtn = document.createElement("button");
        regenBtn.type = "button"; regenBtn.className = "msg-action-btn"; regenBtn.textContent = "🔄 إعادة توليد";
        regenBtn.onclick = regenerateLastAssistantReply;
        actions.appendChild(regenBtn);
      }
      div.appendChild(actions);

      div.querySelectorAll(".copy-code-btn[data-idx]").forEach((btn) => {
        btn.onclick = async () => { try { await navigator.clipboard.writeText(codeBlocks[Number(btn.dataset.idx)]?.code || ""); btn.textContent = "تم النسخ"; } catch {} };
      });
    } else {
      if (m.media?.dataUrl) {
        const wrap = document.createElement("div");
        wrap.className = "msg-media";
        wrap.style.marginTop = "0";
        wrap.style.marginBottom = m.text ? "8px" : "0";
        if (m.media.mimeType?.startsWith("video/")) { const v = document.createElement("video"); v.src = m.media.dataUrl; v.controls = true; wrap.appendChild(v); }
        else if (m.media.mimeType?.startsWith("image/")) { const img = document.createElement("img"); img.src = m.media.dataUrl; wrap.appendChild(img); }
        else { const d = document.createElement("div"); d.textContent = `📎 ${m.media.name}`; wrap.appendChild(d); }
        div.appendChild(wrap);
      }
      if (m.text) { const t = document.createElement("div"); t.textContent = m.text; div.appendChild(t); }

      if (idx === lastUserIdx) {
        const editBtn = document.createElement("button");
        editBtn.type = "button"; editBtn.className = "msg-action-btn"; editBtn.style.marginTop = "8px"; editBtn.textContent = "✏️ تعديل وإعادة إرسال";
        editBtn.onclick = async () => {
          if (isSending) return;
          const nextText = prompt("عدّل الرسالة:", m.text || "");
          if (nextText === null || !nextText.trim()) return;
          m.text = nextText.trim();
          chat.messages = chat.messages.slice(0, idx + 1);
          chat.messages.push({ role: "assistant", text: "جاري التفكير..." });
          saveChats(); setComposerBusy(true); render();
          try { chat.messages[chat.messages.length - 1].text = await askGemini(chat.messages.slice(0, -1)); }
          catch (err) { chat.messages[chat.messages.length - 1].text = `تعذر الاتصال (${err.message}).`; }
          finally { setComposerBusy(false); }
          saveChats(); render();
        };
        div.appendChild(editBtn);
      }
    }
    messagesEl.appendChild(div);
  });
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function renderAttachmentPreview() {
  if (!pendingAttachment) return attachmentPreviewEl.classList.add("hidden");
  attachmentPreviewEl.classList.remove("hidden");
  attachmentPreviewEl.innerHTML = `<div class="attachment-info"><span>📎 ${escapeHtml(pendingAttachment.name)}</span></div><button type="button" id="removeAttachBtn" class="remove-attach-btn">إزالة</button>`;
  document.getElementById("removeAttachBtn").onclick = () => { pendingAttachment = null; renderAttachmentPreview(); };
}

function render() {
  const prevCount = messagesEl?.querySelectorAll(".msg").length || 0;
  renderHistory();
  renderMessages();
  renderAttachmentPreview();
  updateStatus();
  syncScrollNav();
  const nextCount = messagesEl?.querySelectorAll(".msg").length || 0;
  const nearBottom = messagesEl && (messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight < 140);
  if (nextCount > prevCount && !nearBottom) scrollDownBtn.classList.add("pulse");
}

function buildContents(chatMessages) {
  return chatMessages.filter((m) => m.type !== "pdf").slice(-10).map((m) => {
    const parts = [];
    if (m.text) parts.push({ text: m.text });
    const isOversizedPdf = m.media?.mimeType === "application/pdf" && (m.media?.size || 0) > INLINE_PDF_SAFE_BYTES;
    if (m.media?.base64 && m.media?.mimeType && !isOversizedPdf) {
      parts.push({ inlineData: { mimeType: m.media.mimeType, data: m.media.base64 } });
    } else if (isOversizedPdf) {
      parts.push({ text: `[تنبيه: الملف ${m.media.name} كبير جداً للإرسال المباشر؛ اطلب من المستخدم تقسيمه أو رفع عبر Files API.]` });
    }
    return { role: m.role === "assistant" ? "model" : "user", parts: parts.length ? parts : [{ text: "حلل المرفق." }] };
  });
}

async function askGemini(chatMessages) {
  const proxyUrl = getProxyUrl();
  if (!proxyUrl) return "أضف رابط البروكسي من الإعدادات.";
  const contents = buildContents(chatMessages);
  contents.unshift({
    role: "user",
    parts: [{ text: "تنبيه نظام: إذا طلب المستخدم إنشاء PDF، لا تقل أبداً إنك لا تستطيع أو اطلب نسخه إلى Word؛ اكتب المحتوى منسقاً بوضوح وسيتولى التطبيق إنشاء ملف PDF مباشرة." }]
  });
  const res = await fetch(proxyUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contents, responseStyle }) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  return data?.text || "لم أتمكن من استخراج رد.";
}

// فويس مستمر
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null, isRecording = false, voiceBaseText = "", voiceFinalText = "";
if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.lang = "ar-EG";
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.onstart = () => { isRecording = true; voiceFinalText = ""; voiceBaseText = promptInput.value.trim(); voiceBtn.classList.add("recording"); voiceBtn.textContent = "⏹️"; };
  recognition.onresult = (e) => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0]?.transcript || "";
      if (e.results[i].isFinal) voiceFinalText += `${t} `; else interim += t;
    }
    promptInput.value = `${voiceBaseText} ${voiceFinalText} ${interim}`.replace(/\s+/g, " ").trim();
    promptInput.dispatchEvent(new Event("input"));
  };
  recognition.onerror = (e) => { if (e?.error === "no-speech" && isRecording) return; isRecording = false; voiceBtn.classList.remove("recording"); voiceBtn.textContent = "🎙️"; };
  recognition.onend = () => { if (isRecording) { try { recognition.start(); } catch { isRecording = false; voiceBtn.classList.remove("recording"); voiceBtn.textContent = "🎙️"; } return; } voiceBtn.classList.remove("recording"); voiceBtn.textContent = "🎙️"; };
}
voiceBtn.onclick = () => {
  if (!recognition) return alert("المتصفح لا يدعم الصوت.");
  if (isRecording) { isRecording = false; recognition.stop(); voiceBtn.classList.remove("recording"); voiceBtn.textContent = "🎙️"; }
  else { try { recognition.start(); } catch {} }
};

// أوامر سريعة + عدّاد + مسودة
const quickPromptsEl = document.createElement("div");
quickPromptsEl.className = "quick-prompts";
[
  { label: "لخّص", prefix: "لخّص الكلام ده في نقاط واضحة:\n" },
  { label: "صحّح الكود", prefix: "راجع الكود ده وصحّح أي أخطاء مع الشرح:\n" },
  { label: "حوّل لجدول", prefix: "رتّب المعلومات دي في جدول منظم:\n" },
  { label: "اشرح ببساطة", prefix: "اشرح ده بأسلوب بسيط ومباشر:\n" }
].forEach((act) => {
  const b = document.createElement("button");
  b.type = "button"; b.className = "quick-prompt-btn"; b.textContent = act.label;
  b.onclick = () => { const cur = promptInput.value.trim(); promptInput.value = cur ? `${act.prefix}${cur}` : act.prefix; promptInput.dispatchEvent(new Event("input")); promptInput.focus(); };
  quickPromptsEl.appendChild(b);
});
composerWrapEl?.insertBefore(quickPromptsEl, chatForm);

const composerMetaEl = document.createElement("div");
composerMetaEl.className = "composer-meta";
composerMetaEl.innerHTML = `<span id="wordCountLabel">0 كلمة • 0 حرف</span><button type="button" id="clearDraftBtn" class="draft-clear-btn hidden">مسح المسودة</button>`;
composerWrapEl?.appendChild(composerMetaEl);
const wordCountLabel = document.getElementById("wordCountLabel");
const clearDraftBtn = document.getElementById("clearDraftBtn");

function syncComposerMeta() {
  const val = promptInput.value || "";
  const words = val.trim() ? val.trim().split(/\s+/).length : 0;
  wordCountLabel.textContent = `${words} كلمة • ${val.length} حرف`;
  clearDraftBtn.classList.toggle("hidden", !val.length);
  try { localStorage.setItem(DRAFT_KEY, val); } catch {}
}
clearDraftBtn.onclick = () => { promptInput.value = ""; promptInput.style.height = "auto"; syncComposerMeta(); };

promptInput.addEventListener("input", () => { promptInput.style.height = "auto"; promptInput.style.height = `${Math.min(promptInput.scrollHeight, 160)}px`; syncComposerMeta(); });
promptInput.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); chatForm.requestSubmit(); } });

chatForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (isSending) return;
  if (isRecording && recognition) { isRecording = false; recognition.stop(); voiceBtn.classList.remove("recording"); voiceBtn.textContent = "🎙️"; }
  const text = promptInput.value.trim();
  if (!text && !pendingAttachment) return;
  const chat = getActiveChat(); if (!chat) return;
  if (!isIncognito && !chat.messages.length) chat.title = (text || pendingAttachment.name).slice(0, 28);
  const wantsPdf = /بي\s*دي\s*إف|pdf/i.test(text);
  chat.messages.push({ role: "user", text: text || "اشرح المرفق ده.", media: pendingAttachment ? { ...pendingAttachment } : null });
  promptInput.value = ""; promptInput.style.height = "auto"; pendingAttachment = null;
  try { localStorage.removeItem(DRAFT_KEY); } catch {}
  syncComposerMeta();
  saveChats(); setComposerBusy(true);
  const loadingMsg = { role: "assistant", text: "جاري التفكير..." };
  chat.messages.push(loadingMsg); render();
  try {
    loadingMsg.text = await askGemini(chat.messages.slice(0, -1));
    if (wantsPdf) appendPdfCardToChat(chat, chat.title);
  } catch (err) { loadingMsg.text = `تعذر الاتصال (${err.message}).`; }
  finally { setComposerBusy(false); }
  saveChats(); render();
});

document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); sidebarEl.classList.remove("collapsed"); searchInputEl.focus(); }
  else if (e.altKey && e.key.toLowerCase() === "n") { e.preventDefault(); createNewChat(true, false); showToast("محادثة جديدة"); }
  else if (e.key === "Escape") { attachMenuEl.classList.add("hidden"); settingsModal.classList.add("hidden"); closeMobileSidebar(); if ("speechSynthesis" in window) window.speechSynthesis.cancel(); }
});

newChatBtn.onclick = () => createNewChat(true, false);
incognitoBtn.onclick = () => { isIncognito = !isIncognito; incognitoChat = { id: "incognito", title: "محادثة مخفية", messages: [] }; render(); closeMobileSidebar(); };
clearAllBtn.onclick = () => { if (confirm("مسح كل المحادثات؟")) { chats = []; activeChatId = null; saveChats(); createNewChat(true, false); } };
menuToggleBtn.onclick = () => sidebarEl.classList.toggle("collapsed");
mobileMenuBtn.onclick = () => { sidebarEl.classList.add("open"); backdropEl.classList.add("open"); };
backdropEl.onclick = closeMobileSidebar;
settingsMenuBtn.onclick = () => { proxyInput.value = localStorage.getItem(PROXY_URL_STORAGE) || ""; apiKeyInput.value = localStorage.getItem(API_KEY_STORAGE) || ""; settingsModal.classList.remove("hidden"); };
closeSettingsBtn.onclick = () => settingsModal.classList.add("hidden");
resetModelCacheBtn.onclick = () => { localStorage.removeItem(MODEL_CACHE_KEY); alert("تم مسح الكاش."); };
saveSettingsBtn.onclick = () => { localStorage.setItem(PROXY_URL_STORAGE, proxyInput.value.trim()); localStorage.setItem(API_KEY_STORAGE, apiKeyInput.value.trim()); settingsModal.classList.add("hidden"); updateStatus(); };

createNewChat(true, false);
const savedDraft = localStorage.getItem(DRAFT_KEY);
if (savedDraft && !promptInput.value) { promptInput.value = savedDraft; promptInput.dispatchEvent(new Event("input")); }
syncComposerMeta();
// === اللغة (AR/EN)، الثيم (Dark/Light)، أصوات Saif/Aisha، ووضع Live المباشر ===
const UI_LANG_KEY = "sse_ai_ui_lang_v1";
const THEME_KEY = "sse_ai_theme_v1";
const VOICE_PERSONA_KEY = "sse_ai_voice_persona_v1"; // "saif" | "aisha"

let uiLang = localStorage.getItem(UI_LANG_KEY) || "ar";
let uiTheme = localStorage.getItem(THEME_KEY) || "dark";
let voicePersona = localStorage.getItem(VOICE_PERSONA_KEY) || "saif";
let isLiveMode = false;
let liveSpeaking = false;

const I18N = {
  ar: {
    dir: "rtl",
    langAttr: "ar",
    newChat: "✎ محادثة جديدة",
    placeholder: "اسأل SSE AI...",
    send: "إرسال",
    pdf: "تصدير PDF",
    themeLight: "☀️ عادي",
    themeDark: "🌙 داكن",
    langToggle: "EN",
    saif: "🎙️ Saif",
    aisha: "🎙️ Aisha",
    liveStart: "🔴 لايف",
    liveStop: "⏹️ إيقاف اللايف",
    liveStatus: (persona, langCode) =>
      `وضع مباشر نشط • الصوت: ${persona === "aisha" ? "Aisha" : "Saif"} (${langCode === "en" ? "EN" : "AR"})`,
    stopBtn: "إيقاف"
  },
  en: {
    dir: "ltr",
    langAttr: "en",
    newChat: "✎ New chat",
    placeholder: "Ask SSE AI...",
    send: "Send",
    pdf: "Export PDF",
    themeLight: "☀️ Light",
    themeDark: "🌙 Dark",
    langToggle: "عربي",
    saif: "🎙️ Saif",
    aisha: "🎙️ Aisha",
    liveStart: "🔴 Live",
    liveStop: "⏹️ Stop Live",
    liveStatus: (persona, langCode) =>
      `Live active • Voice: ${persona === "aisha" ? "Aisha" : "Saif"} (${langCode === "ar" ? "AR" : "EN"})`,
    stopBtn: "Stop"
  }
};

function detectSpokenLanguage(text, fallback) {
  const arabicMatches = (String(text || "").match(/[\u0600-\u06FF]/g) || []).length;
  const latinMatches = (String(text || "").match(/[A-Za-z]/g) || []).length;
  if (arabicMatches > latinMatches && arabicMatches > 0) return "ar";
  if (latinMatches > arabicMatches && latinMatches > 0) return "en";
  return fallback;
}

function pickBrowserVoice(persona, langCode) {
  const voices = window.speechSynthesis?.getVoices?.() || [];
  const prefix = langCode === "en" ? "en" : "ar";
  const langVoices = voices.filter((v) => (v.lang || "").toLowerCase().startsWith(prefix));
  const pool = langVoices.length ? langVoices : voices;

  const femaleHints = ["female", "woman", "zira", "samantha", "victoria", "salma", "hoda", "google uk english female", "aria", "jenny"];
  const maleHints = ["male", "man", "david", "daniel", "mark", "tarik", "hamed", "google us english", "guy"];
  const hints = persona === "aisha" ? femaleHints : maleHints;

  return (
    pool.find((v) => hints.some((h) => (v.name || "").toLowerCase().includes(h))) ||
    pool[0] ||
    null
  );
}

function speakWithPersona(text, langCode, onDone) {
  if (!("speechSynthesis" in window)) {
    onDone?.();
    return;
  }
  window.speechSynthesis.cancel();
  const clean = typeof cleanForPdf === "function" ? cleanForPdf(text || "") : String(text || "");
  if (!clean) {
    onDone?.();
    return;
  }
  const utter = new SpeechSynthesisUtterance(clean);
  utter.lang = langCode === "en" ? "en-US" : "ar-EG";
  const chosen = pickBrowserVoice(voicePersona, langCode);
  if (chosen) utter.voice = chosen;
  utter.rate = voicePersona === "aisha" ? 1.03 : 0.98;
  utter.pitch = voicePersona === "aisha" ? 1.16 : 0.9;
  liveSpeaking = true;
  utter.onend = () => {
    liveSpeaking = false;
    onDone?.();
  };
  utter.onerror = () => {
    liveSpeaking = false;
    onDone?.();
  };
  window.speechSynthesis.speak(utter);
}

function applyThemeAndLang() {
  const t = I18N[uiLang] || I18N.ar;
  document.documentElement.lang = t.langAttr;
  document.documentElement.dir = t.dir;
  document.body.classList.toggle("theme-light", uiTheme === "light");

  if (newChatBtn) newChatBtn.textContent = t.newChat;
  if (promptInput) promptInput.placeholder = t.placeholder;
  if (submitBtn) submitBtn.textContent = t.send;
  if (typeof exportPdfBtn !== "undefined" && exportPdfBtn) exportPdfBtn.textContent = t.pdf;

  if (langBtn) langBtn.textContent = t.langToggle;
  if (themeBtn) themeBtn.textContent = uiTheme === "light" ? t.themeDark : t.themeLight;
  if (personaBtn) {
    personaBtn.textContent = voicePersona === "aisha" ? t.aisha : t.saif;
    personaBtn.classList.toggle("active", true);
  }
  if (liveBtn) {
    liveBtn.textContent = isLiveMode ? t.liveStop : t.liveStart;
    liveBtn.classList.toggle("live-active", isLiveMode);
  }
  syncLiveBanner();
}

const topbarActionsEl = chatTitleEl?.closest(".topbar")?.querySelector(".topbar-actions");
const controlsWrap = document.createElement("div");
controlsWrap.className = "topbar-controls";

const langBtn = document.createElement("button");
langBtn.type = "button";
langBtn.className = "ctrl-chip";

const themeBtn = document.createElement("button");
themeBtn.type = "button";
themeBtn.className = "ctrl-chip";

const personaBtn = document.createElement("button");
personaBtn.type = "button";
personaBtn.className = "ctrl-chip";
personaBtn.title = "Saif / Aisha";

const liveBtn = document.createElement("button");
liveBtn.type = "button";
liveBtn.className = "ctrl-chip live-btn";

controlsWrap.append(langBtn, themeBtn, personaBtn, liveBtn);
topbarActionsEl?.prepend(controlsWrap);

const liveBannerEl = document.createElement("div");
liveBannerEl.className = "live-banner hidden";
const liveBannerText = document.createElement("span");
const liveBannerStop = document.createElement("button");
liveBannerStop.type = "button";
liveBannerStop.className = "ctrl-chip";
liveBannerEl.append(liveBannerText, liveBannerStop);
composerWrapEl?.insertBefore(liveBannerEl, composerWrapEl.firstChild);

let lastDetectedSpeechLang = uiLang;
function syncLiveBanner() {
  const t = I18N[uiLang] || I18N.ar;
  liveBannerEl.classList.toggle("hidden", !isLiveMode);
  liveBannerText.textContent = t.liveStatus(voicePersona, lastDetectedSpeechLang);
  liveBannerStop.textContent = t.stopBtn;
}

langBtn.onclick = () => {
  uiLang = uiLang === "ar" ? "en" : "ar";
  localStorage.setItem(UI_LANG_KEY, uiLang);
  lastDetectedSpeechLang = uiLang;
  applyThemeAndLang();
};

themeBtn.onclick = () => {
  uiTheme = uiTheme === "dark" ? "light" : "dark";
  localStorage.setItem(THEME_KEY, uiTheme);
  applyThemeAndLang();
};

personaBtn.onclick = () => {
  voicePersona = voicePersona === "saif" ? "aisha" : "saif";
  localStorage.setItem(VOICE_PERSONA_KEY, voicePersona);
  applyThemeAndLang();
  if (typeof showToast === "function") {
    showToast(voicePersona === "aisha" ? "Voice: Aisha" : "Voice: Saif");
  }
};

function stopLiveSession() {
  isLiveMode = false;
  liveSpeaking = false;
  if (typeof recognition !== "undefined" && recognition && typeof isRecording !== "undefined" && isRecording) {
    isRecording = false;
    try { recognition.stop(); } catch {}
    if (voiceBtn) {
      voiceBtn.classList.remove("recording");
      voiceBtn.textContent = "🎙️";
    }
  }
  window.speechSynthesis?.cancel?.();
  applyThemeAndLang();
}

liveBannerStop.onclick = stopLiveSession;

liveBtn.onclick = () => {
  if (isLiveMode) {
    stopLiveSession();
    return;
  }
  if (typeof recognition === "undefined" || !recognition) {
    alert(uiLang === "en" ? "Speech recognition is not supported." : "المتصفح لا يدعم التعرف على الصوت.");
    return;
  }
  isLiveMode = true;
  lastDetectedSpeechLang = uiLang;
  recognition.lang = uiLang === "en" ? "en-US" : "ar-EG";
  applyThemeAndLang();
  try { recognition.start(); } catch {}
};

// ربط الرد المباشر في وضع Live + إرسال اللغة للـ Worker
if (typeof askGemini === "function") {
  const _origAskGemini = askGemini;
  askGemini = async function patchedAskGemini(chatMessages) {
    const proxyUrl = typeof getProxyUrl === "function" ? getProxyUrl() : "";
    if (!proxyUrl) return _origAskGemini(chatMessages);
    const contents = typeof buildContents === "function" ? buildContents(chatMessages) : [];
    const lastUserText = [...(chatMessages || [])].reverse().find((m) => m.role === "user")?.text || "";
    const activeLang = isLiveMode ? detectSpokenLanguage(lastUserText, uiLang) : uiLang;
    lastDetectedSpeechLang = activeLang;

    contents.unshift({
      role: "user",
      parts: [
        {
          text:
            activeLang === "en"
              ? "System instruction: Reply naturally in English without translating or mentioning voice options. If PDF is requested, write clean structured content."
              : "تنبيه نظام: أجب طبيعياً بالعربية بدون ترجمة أو ذكر خيارات الأصوات. إذا طُلب PDF فاكتب المحتوى منظماً بوضوح."
        }
      ]
    });

    const res = await fetch(proxyUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents,
        responseStyle: typeof responseStyle !== "undefined" ? responseStyle : "adaptive",
        lang: activeLang,
        voicePersona
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
    const reply = data?.text || "";
    if (isLiveMode && reply) {
      speakWithPersona(reply, detectSpokenLanguage(reply, activeLang), () => {
        if (isLiveMode && typeof recognition !== "undefined" && recognition && !isSending) {
          recognition.lang = lastDetectedSpeechLang === "en" ? "en-US" : "ar-EG";
          try { recognition.start(); } catch {}
        }
      });
    }
    return reply || "لم أتمكن من استخراج رد.";
  };
}

// إرسال تلقائي بعد انتهاء جملة في وضع Live
if (typeof recognition !== "undefined" && recognition) {
  const _origOnResult = recognition.onresult;
  recognition.onresult = (e) => {
    _origOnResult?.(e);
    if (!isLiveMode || isSending || liveSpeaking) return;
    const latest = e.results?.[e.results.length - 1];
    if (latest?.isFinal) {
      const spoken = (promptInput?.value || "").trim();
      if (spoken.length >= 2) {
        lastDetectedSpeechLang = detectSpokenLanguage(spoken, uiLang);
        syncLiveBanner();
        try { recognition.stop(); } catch {}
        chatForm?.requestSubmit?.();
      }
    }
  };
}

window.speechSynthesis?.addEventListener?.("voiceschanged", () => {});
applyThemeAndLang();