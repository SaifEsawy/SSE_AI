const STORAGE_KEY = "sse_ai_chats_v2";
const API_KEY_STORAGE = "sse_ai_gemini_key_v1";
const MODEL_CACHE_KEY = "sse_ai_gemini_model_v2";
const PROXY_URL_STORAGE = "sse_ai_proxy_url_v1";
const STYLE_STORAGE = "sse_ai_response_style_v1";
const DRAFT_KEY = "sse_ai_draft_v1";
const PIN_KEY = "sse_ai_pinned_chats_v1";
const UI_LANG_KEY = "sse_ai_ui_lang_v1";
const THEME_KEY = "sse_ai_theme_v1";
const VOICE_PERSONA_KEY = "sse_ai_voice_persona_v1";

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
let uiLang = localStorage.getItem(UI_LANG_KEY) || "ar";
let uiTheme = localStorage.getItem(THEME_KEY) || "dark";
let voicePersona = localStorage.getItem(VOICE_PERSONA_KEY) || "saif";
let isLiveMode = false;
let liveSpeaking = false;
let lastDetectedSpeechLang = uiLang;

const FULL_I18N = {
  ar: {
    dir: "rtl",
    lang: "ar",
    newChat: "✎ محادثة جديدة",
    incognito: "محادثة مخفية (بدون حفظ)",
    chatsLabel: "المحادثات",
    settings: "⚙️ الإعدادات",
    clearAll: "🗑️ مسح الكل",
    searchPlaceholder: "ابحث في المحادثات...",
    placeholder: "اسأل SSE AI...",
    send: "↑",
    exportPdf: "تصدير PDF",
    exportTxt: "TXT",
    darkLabel: "🌙 دارك",
    langBtn: "EN",
    ready: "جاهز تلقائياً",
    sending: "جاري الإرسال...",
    hiddenBadge: "مخفي",
    copy: "نسخ",
    copied: "تم النسخ",
    listen: "🔊 استماع",
    stopListen: "⏹️ إيقاف",
    pdfOne: "📄 PDF",
    regen: "🔄 إعادة توليد",
    editLast: "✏️ تعديل وإعادة إرسال",
    removeAttach: "إزالة",
    clearDraft: "مسح المسودة",
    wordsChars: (w, c) => `${w} كلمة • ${c} حرف`,
    attachPhoto: "🖼️ رفع صورة",
    attachCamera: "📷 تصوير بالكاميرا",
    attachDoc: "📄 رفع ملف",
    modalTitle: "إعدادات SSE AI",
    proxyLabel: "رابط البروكسي السري (للدخول المباشر للجميع بدون مفتاح)",
    apiKeyLabel: "مفتاح Gemini API (للتجربة المحلية فقط)",
    resetCache: "إعادة فحص الموديل",
    saveSettings: "حفظ الإعدادات",
    welcomeDesc: "اختر الأسلوب بالأعلى، اضغط + لإرفاق صورة/كاميرا/ملف، أو صدّر المحادثة PDF.",
    liveStart: "🔴 لايف",
    liveStop: "⏹️ إيقاف اللايف",
    liveStatus: (persona, langCode) =>
      `وضع مباشر نشط • الصوت: ${persona === "aisha" ? "Aisha" : "Saif"} (${langCode === "en" ? "EN" : "AR"})`,
    stopBtn: "إيقاف",
    newChatToast: "تم فتح محادثة جديدة",
    pinnedToast: "تم تثبيت المحادثة",
    unpinnedToast: "تم إلغاء التثبيت",
    txtToast: "تم تنزيل ملف TXT",
    thinking: "جاري التفكير...",
    noReply: "لم أتمكن من استخراج رد.",
    defaultAttachPrompt: "اشرح المرفق ده.",
    pdfCardTitle: "محادثة SSE AI.pdf",
    openPdf: "فتح PDF",
    downloadPdf: "تحميل PDF"
  },
  en: {
    dir: "ltr",
    lang: "en",
    newChat: "✎ New chat",
    incognito: "Incognito (no save)",
    chatsLabel: "Chats",
    settings: "⚙️ Settings",
    clearAll: "🗑️ Clear all",
    searchPlaceholder: "Search chats...",
    placeholder: "Ask SSE AI...",
    send: "↑",
    exportPdf: "Export PDF",
    exportTxt: "TXT",
    darkLabel: "🌙 Dark",
    langBtn: "عربي",
    ready: "Ready",
    sending: "Sending...",
    hiddenBadge: "Incognito",
    copy: "Copy",
    copied: "Copied",
    listen: "🔊 Listen",
    stopListen: "⏹️ Stop",
    pdfOne: "📄 PDF",
    regen: "🔄 Regenerate",
    editLast: "✏️ Edit & resend",
    removeAttach: "Remove",
    clearDraft: "Clear draft",
    wordsChars: (w, c) => `${w} words • ${c} chars`,
    attachPhoto: "🖼️ Upload photo",
    attachCamera: "📷 Camera",
    attachDoc: "📄 Upload file",
    modalTitle: "SSE AI Settings",
    proxyLabel: "Proxy URL (direct access without API key)",
    apiKeyLabel: "Gemini API Key (local testing only)",
    resetCache: "Reset model cache",
    saveSettings: "Save settings",
    welcomeDesc: "Pick a style above, tap + to attach photos/files, or export as PDF.",
    liveStart: "🔴 Live",
    liveStop: "⏹️ Stop Live",
    liveStatus: (persona, langCode) =>
      `Live active • Voice: ${persona === "aisha" ? "Aisha" : "Saif"} (${langCode === "ar" ? "AR" : "EN"})`,
    stopBtn: "Stop",
    newChatToast: "New chat opened",
    pinnedToast: "Chat pinned",
    unpinnedToast: "Chat unpinned",
    txtToast: "TXT downloaded",
    thinking: "Thinking...",
    noReply: "Could not extract a reply.",
    defaultAttachPrompt: "Explain this attachment.",
    pdfCardTitle: "SSE AI Chat.pdf",
    openPdf: "Open PDF",
    downloadPdf: "Download PDF"
  }
};

const tNow = () => FULL_I18N[uiLang] || FULL_I18N.ar;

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
  { id: "adaptive", ar: "متكيف", en: "Adaptive" },
  { id: "short", ar: "مختصر", en: "Short" },
  { id: "detailed", ar: "مفصل", en: "Detailed" },
  { id: "deep", ar: "شرح عميق", en: "Deep" }
];
STYLES.forEach((s) => {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "style-chip";
  b.dataset.style = s.id;
  b.textContent = s[uiLang] || s.ar;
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
    const def = STYLES.find((x) => x.id === btn.dataset.style);
    if (def) btn.textContent = def[uiLang] || def.ar;
    btn.classList.toggle("active", btn.dataset.style === responseStyle);
  });
}

// أزرار الهيدر
const topbarActionsEl = chatTitleEl?.closest(".topbar")?.querySelector(".topbar-actions");
const controlsWrap = document.createElement("div");
controlsWrap.className = "topbar-controls";

const langBtn = document.createElement("button");
langBtn.type = "button";
langBtn.className = "ctrl-chip";

const themeBtn = document.createElement("button");
themeBtn.type = "button";

const personaBtn = document.createElement("button");
personaBtn.type = "button";
personaBtn.className = "ctrl-chip";

const liveBtn = document.createElement("button");
liveBtn.type = "button";
liveBtn.className = "ctrl-chip live-btn hidden";

const exportPdfBtn = document.createElement("button");
exportPdfBtn.type = "button";
exportPdfBtn.className = "pdf-btn";

const exportTxtBtn = document.createElement("button");
exportTxtBtn.type = "button";
exportTxtBtn.className = "pdf-btn";

controlsWrap.append(langBtn, themeBtn, personaBtn, liveBtn, exportTxtBtn, exportPdfBtn);
topbarActionsEl?.prepend(controlsWrap);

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
attachBtn.title = "Attach";

const attachMenuEl = document.createElement("div");
attachMenuEl.className = "attach-popover hidden";
attachMenuEl.innerHTML = `
  <button type="button" class="attach-item" data-pick="photo"></button>
  <button type="button" class="attach-item" data-pick="camera"></button>
  <button type="button" class="attach-item" data-pick="doc"></button>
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
    alert(uiLang === "en" ? "File exceeds 50MB; split it first." : "الملف أكبر من 50MB؛ قسّمه أو فرّغ صفحاته أولاً.");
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
    syncComposerSubmitMode();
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
      const roleLabel = m.role === "assistant" ? "SSE AI" : (uiLang === "en" ? "You" : "أنت");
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
  container.dir = tNow().dir;
  container.style.cssText = "font-family:Tahoma,Arial,sans-serif;padding:22px;color:#111827;background:#ffffff;";
  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #2563eb;padding-bottom:8px;margin-bottom:16px;">
      <h2 style="margin:0;font-size:19px;color:#0f172a;">${safeTitle}</h2>
      <span style="font-size:12px;color:#64748b;">SSE AI</span>
    </div>
    ${rows || "<p>-</p>"}
  `;
  return container;
}

function getPdfBlobUrl(titleText, msgs) {
  const container = buildPdfElement(titleText, msgs);
  const html = `
    <html dir="${tNow().dir}" lang="${tNow().lang}">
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
  if (!win) alert(uiLang === "en" ? "Allow pop-ups to preview PDF." : "اسمح بفتح النوافذ المنبثقة لفتح معاينة PDF.");
}

function appendPdfCardToChat(chat, titleText) {
  if (!chat) return;
  const snapshot = chat.messages.filter((m) => m.type !== "pdf").map((m) => ({ role: m.role, text: m.text || "" }));
  chat.messages.push({ type: "pdf", role: "assistant", title: `${cleanForPdf(titleText \vert{}\vert{} "SSE AI")}.pdf`, snapshot }); }  exportPdfBtn.onclick = () => { const chat = getActiveChat(); if (!chat) return; appendPdfCardToChat(chat, chat.title); saveChats(); render(); };  exportTxtBtn.onclick = () => { const chat = getActiveChat(); if (!chat) return; const content = (chat.messages \vert{}\vert{} []) .filter((m) => m.type !== "pdf") .map((m) => `${m.role === "assistant" ? "SSE AI" : (uiLang === "en" ? "You" : "أنت")}:\n${cleanForPdf(m.text \vert{}\vert{} "")}`) .join("\n\n---\n\n"); const blob = new Blob([content \vert{}\vert{} "-"], { type: "text/plain;charset=utf-8" }); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = `${cleanForPdf(chat.title || "sse-ai-chat").replace(/[\\/:*?"<>|]+/g, "_")}.txt`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(tNow().txtToast);
};

function getProxyUrl() { return (localStorage.getItem(PROXY_URL_STORAGE) || DEFAULT_PROXY_URL || "").trim(); }
function updateStatus() {
  const t = tNow();
  modeBadgeEl.classList.toggle("hidden", !isIncognito);
  incognitoBtn.classList.toggle("active", isIncognito);
  syncStyleButtons();
  connStatusEl.textContent = isSending ? t.sending : getProxyUrl() ? t.ready : (uiLang === "en" ? "Setup needed" : "يحتاج إعداد");
}
function setComposerBusy(busy) {
  isSending = busy;
  if (submitBtn) submitBtn.disabled = busy;
  promptInput.disabled = busy;
  attachBtn.disabled = busy;
  updateStatus();
  syncComposerSubmitMode();
}
function saveChats() {
  if (isIncognito) return;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(chats.filter((c) => c.messages?.length))); } catch {}
}
function closeMobileSidebar() { sidebarEl.classList.remove("open"); backdropEl.classList.remove("open"); }
function getActiveChat() {
  if (isIncognito) return incognitoChat || (incognitoChat = { id: "incognito", title: uiLang === "en" ? "Incognito" : "محادثة مخفية", messages: [] });
  return chats.find((c) => c.id === activeChatId) || null;
}
function createNewChat(forceNormal = true, shouldSave = false) {
  if (forceNormal) isIncognito = false;
  const chat = { id: Date.now().toString(), title: uiLang === "en" ? "New chat" : "محادثة جديدة", messages: [] };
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
      html += `<div class="code-block"><div class="code-header"><span>${escapeHtml(blk.lang)}</span><button type="button" class="copy-code-btn" data-idx="${cm[1]}">${tNow().copy}</button></div><pre><code>${escapeHtml(blk.code)}</code></pre></div>`;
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
      showToast(pinnedIds.has(chat.id) ? tNow().pinnedToast : tNow().unpinnedToast);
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
  const t = tNow();
  const card = document.createElement("div");
  card.className = "welcome-card";
  card.innerHTML = `<h2>SSE AI</h2><p>${t.welcomeDesc}</p>
    <div class="chips"><button type="button" class="chip" data-q="${uiLang === "en" ? "Who is Cristiano Ronaldo" : "من هو كريستيانو رونالدو"}">${uiLang === "en" ? "Cristiano Ronaldo" : "كريستيانو رونالدو"}</button><button type="button" class="chip" data-q="${uiLang === "en" ? "Who is Marwan Serry" : "من هو مروان سري"}">${uiLang === "en" ? "Marwan Serry" : "مروان سري"}</button></div>`;
  card.querySelectorAll(".chip").forEach((chip) => {
    chip.onclick = () => { if (!isSending) { promptInput.value = chip.dataset.q; chatForm.requestSubmit(); } };
  });
  messagesEl.appendChild(card);
}

// سحب لفتح محادثة جديدة + أزرار ↑ / ↓
const pullIndicatorEl = document.createElement("div");
pullIndicatorEl.className = "pull-new-chat-indicator";

const navGroupEl = document.createElement("div");
navGroupEl.className = "scroll-nav-group";
navGroupEl.innerHTML = `
  <button type="button" class="scroll-nav-btn hidden" id="scrollTopBtn" title="Top">↑</button>
  <button type="button" class="scroll-nav-btn hidden" id="scrollDownBtn" title="Bottom">↓</button>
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
    pullIndicatorEl.textContent = pullDistance >= 95
      ? (uiLang === "en" ? "Release for new chat" : "اترك الآن لفتح محادثة جديدة")
      : (uiLang === "en" ? "Pull for new chat" : "اسحب لفتح محادثة جديدة");
  }
}, { passive: true });
const resetPull = () => {
  if (pullDistance >= 95 && !isSending) { createNewChat(true, false); showToast(tNow().newChatToast); }
  touchStartY = 0; pullDistance = 0; pullIndicatorEl.classList.remove("visible");
};
messagesEl?.addEventListener("touchend", resetPull);
messagesEl?.addEventListener("touchcancel", resetPull);

function detectSpokenLanguage(text, fallback) {
  const arCount = (String(text || "").match(/[\u0600-\u06FF]/g) || []).length;
  const enCount = (String(text || "").match(/[A-Za-z]/g) || []).length;
  if (arCount > enCount && arCount > 0) return "ar";
  if (enCount > arCount && enCount > 0) return "en";
  return fallback;
}

function pickBrowserVoice(persona, langCode) {
  const voices = window.speechSynthesis?.getVoices?.() || [];
  const prefix = langCode === "en" ? "en" : "ar";
  const langVoices = voices.filter((v) => (v.lang || "").toLowerCase().startsWith(prefix));
  const pool = langVoices.length ? langVoices : voices;
  const femaleHints = ["female", "woman", "zira", "samantha", "victoria", "salma", "hoda", "aria", "jenny"];
  const maleHints = ["male", "man", "david", "daniel", "mark", "tarik", "hamed", "guy"];
  const hints = persona === "aisha" ? femaleHints : maleHints;
  return pool.find((v) => hints.some((h) => (v.name || "").toLowerCase().includes(h))) || pool[0] || null;
}

function speakWithPersona(text, langCode, onDone) {
  if (!("speechSynthesis" in window)) return onDone?.();
  window.speechSynthesis.cancel();
  const clean = cleanForPdf(text || "");
  if (!clean) return onDone?.();
  const utter = new SpeechSynthesisUtterance(clean);
  utter.lang = langCode === "en" ? "en-US" : "ar-EG";
  const chosen = pickBrowserVoice(voicePersona, langCode);
  if (chosen) utter.voice = chosen;
  utter.rate = voicePersona === "aisha" ? 1.03 : 0.98;
  utter.pitch = voicePersona === "aisha" ? 1.16 : 0.9;
  liveSpeaking = true;
  utter.onend = () => { liveSpeaking = false; onDone?.(); };
  utter.onerror = () => { liveSpeaking = false; onDone?.(); };
  window.speechSynthesis.speak(utter);
}

function speakText(text, btn) {
  const t = tNow();
  if (!("speechSynthesis" in window)) return alert(uiLang === "en" ? "Speech synthesis not supported." : "المتصفح لا يدعم القراءة الصوتية.");
  if (window.speechSynthesis.speaking) { window.speechSynthesis.cancel(); if (btn) btn.textContent = t.listen; return; }
  const clean = cleanForPdf(text || "");
  if (!clean) return;
  const langCode = detectSpokenLanguage(clean, uiLang);
  const utter = new SpeechSynthesisUtterance(clean);
  utter.lang = langCode === "en" ? "en-US" : "ar-EG";
  const chosen = pickBrowserVoice(voicePersona, langCode);
  if (chosen) utter.voice = chosen;
  utter.onend = () => { if (btn) btn.textContent = t.listen; };
  utter.onerror = () => { if (btn) btn.textContent = t.listen; };
  if (btn) btn.textContent = t.stopListen;
  window.speechSynthesis.speak(utter);
}

async function regenerateLastAssistantReply() {
  if (isSending) return;
  const chat = getActiveChat();
  if (!chat || !chat.messages.length) return;
  const lastIdx = chat.messages.length - 1;
  if (chat.messages[lastIdx].role !== "assistant" || chat.messages[lastIdx].type === "pdf") return;
  chat.messages[lastIdx].text = tNow().thinking;
  setComposerBusy(true); render();
  try { chat.messages[lastIdx].text = await askGemini(chat.messages.slice(0, lastIdx)); }
  catch (err) { chat.messages[lastIdx].text = `(${err.message})`; }
  finally { setComposerBusy(false); }
  saveChats(); render();
}

function renderMessages() {
  const t = tNow();
  const chat = getActiveChat();
  messagesEl.innerHTML = "";
  messagesEl.prepend(pullIndicatorEl);
  if (!chat) return;
  chatTitleEl.textContent = isIncognito ? t.hiddenBadge : chat.title;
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
          <div style="font-weight:700;font-size:14px;">${escapeHtml(m.title || t.pdfCardTitle)}</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="copy-code-btn pdf-open-btn">${t.openPdf}</button>
          <button type="button" class="copy-code-btn pdf-dl-btn">${t.downloadPdf}</button>
        </div>
      `;
      const snap = m.snapshot || chat.messages;
      div.querySelector(".pdf-open-btn").onclick = () => openPdfPreview(chat.title, snap);
      div.querySelector(".pdf-dl-btn").onclick = () => downloadPdfFile(chat.title, snap);
      messagesEl.appendChild(div);
      return;
    }

    if (m.role === "assistant") {
      if (m.text === FULL_I18N.ar.thinking || m.text === FULL_I18N.en.thinking) {
        div.innerHTML = `<div class="typing-dots"><span></span><span></span><span></span></div>`;
        messagesEl.appendChild(div);
        return;
      }
      const { html, codeBlocks } = renderMarkdown(m.text);
      div.innerHTML = html;

      const actions = document.createElement("div");
      actions.className = "msg-actions";

      const copyAll = document.createElement("button");
      copyAll.type = "button"; copyAll.className = "msg-action-btn"; copyAll.textContent = t.copy;
      copyAll.onclick = async () => {
        try {
          await navigator.clipboard.writeText(m.text || "");
          copyAll.textContent = t.copied;
          setTimeout(() => (copyAll.textContent = tNow().copy), 1400);
        } catch {}
      };

      const speakBtn = document.createElement("button");
      speakBtn.type = "button"; speakBtn.className = "msg-action-btn"; speakBtn.textContent = t.listen;
      speakBtn.onclick = () => speakText(m.text, speakBtn);

      const pdfOneBtn = document.createElement("button");
      pdfOneBtn.type = "button"; pdfOneBtn.className = "msg-action-btn"; pdfOneBtn.textContent = t.pdfOne;
      pdfOneBtn.onclick = () => downloadPdfFile(chat.title || "SSE AI", [{ role: "assistant", text: m.text }]);

      actions.append(copyAll, speakBtn, pdfOneBtn);

      if (idx === chat.messages.length - 1) {
        const regenBtn = document.createElement("button");
        regenBtn.type = "button"; regenBtn.className = "msg-action-btn"; regenBtn.textContent = t.regen;
        regenBtn.onclick = regenerateLastAssistantReply;
        actions.appendChild(regenBtn);
      }
      div.appendChild(actions);

      div.querySelectorAll(".copy-code-btn[data-idx]").forEach((btn) => {
        btn.onclick = async () => {
          try {
            await navigator.clipboard.writeText(codeBlocks[Number(btn.dataset.idx)]?.code || "");
            btn.textContent = tNow().copied;
          } catch {}
        };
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
      if (m.text) { const tEl = document.createElement("div"); tEl.textContent = m.text; div.appendChild(tEl); }

      if (idx === lastUserIdx) {
        const editBtn = document.createElement("button");
        editBtn.type = "button"; editBtn.className = "msg-action-btn"; editBtn.style.marginTop = "8px"; editBtn.textContent = t.editLast;
        editBtn.onclick = async () => {
          if (isSending) return;
          const nextText = prompt(uiLang === "en" ? "Edit message:" : "عدّل الرسالة:", m.text || "");
          if (nextText === null || !nextText.trim()) return;
          m.text = nextText.trim();
          chat.messages = chat.messages.slice(0, idx + 1);
          chat.messages.push({ role: "assistant", text: tNow().thinking });
          saveChats(); setComposerBusy(true); render();
          try { chat.messages[chat.messages.length - 1].text = await askGemini(chat.messages.slice(0, -1)); }
          catch (err) { chat.messages[chat.messages.length - 1].text = `(${err.message})`; }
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
  attachmentPreviewEl.innerHTML = `<div class="attachment-info"><span>📎 ${escapeHtml(pendingAttachment.name)}</span></div><button type="button" id="removeAttachBtn" class="remove-attach-btn">${tNow().removeAttach}</button>`;
  document.getElementById("removeAttachBtn").onclick = () => { pendingAttachment = null; renderAttachmentPreview(); syncComposerSubmitMode(); };
}

// Live banner & wave button
const liveBannerEl = document.createElement("div");
liveBannerEl.className = "live-banner hidden";
const liveBannerText = document.createElement("span");
const liveBannerStop = document.createElement("button");
liveBannerStop.type = "button";
liveBannerStop.className = "ctrl-chip";
liveBannerEl.append(liveBannerText, liveBannerStop);
composerWrapEl?.insertBefore(liveBannerEl, composerWrapEl.firstChild);

const liveWaveBtn = document.createElement("button");
liveWaveBtn.type = "button";
liveWaveBtn.className = "live-wave-btn";
liveWaveBtn.title = "Live";
liveWaveBtn.textContent = "〰️";
if (submitBtn?.parentElement) submitBtn.parentElement.insertBefore(liveWaveBtn, submitBtn);

function syncLiveBanner() {
  const t = tNow();
  liveBannerEl.classList.toggle("hidden", !isLiveMode);
  liveBannerText.textContent = t.liveStatus(voicePersona, lastDetectedSpeechLang);
  liveBannerStop.textContent = t.stopBtn;
}

function syncComposerSubmitMode() {
  const hasText = Boolean((promptInput?.value || "").trim()) || Boolean(pendingAttachment);
  chatForm?.classList.toggle("has-text", hasText);
  if (submitBtn) {
    submitBtn.textContent = "↑";
    submitBtn.classList.add("arrow-up");
    submitBtn.classList.toggle("hidden", !hasText && !isSending);
  }
  liveWaveBtn.classList.toggle("hidden", hasText || isSending);
  liveWaveBtn.classList.toggle("active", Boolean(isLiveMode));
}

function applyFullLocalization() {
  const t = tNow();
  document.documentElement.lang = t.lang;
  document.documentElement.dir = t.dir;
  document.body.classList.toggle("theme-light", uiTheme === "light");

  if (newChatBtn) newChatBtn.textContent = t.newChat;
  const incLabel = incognitoBtn?.querySelectorAll("span")?.[1];
  if (incLabel) incLabel.textContent = t.incognito;
  const secLabel = document.querySelector(".section-label");
  if (secLabel) secLabel.textContent = t.chatsLabel;

  if (settingsMenuBtn) settingsMenuBtn.textContent = t.settings;
  if (clearAllBtn) clearAllBtn.textContent = t.clearAll;
  if (searchInputEl) searchInputEl.placeholder = t.searchPlaceholder;
  if (promptInput) promptInput.placeholder = t.placeholder;
  if (exportPdfBtn) exportPdfBtn.textContent = t.exportPdf;
  if (exportTxtBtn) exportTxtBtn.textContent = t.exportTxt;
  if (modeBadgeEl) modeBadgeEl.textContent = t.hiddenBadge;
  if (connStatusEl) connStatusEl.text