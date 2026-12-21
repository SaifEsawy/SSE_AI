const STORAGE_KEY = "sse_ai_chats_v2";
const API_KEY_STORAGE = "sse_ai_gemini_key_v1";
const MODEL_CACHE_KEY = "sse_ai_gemini_model_v2";
const PROXY_URL_STORAGE = "sse_ai_proxy_url_v1";
const STYLE_STORAGE = "sse_ai_response_style_v1";

const DEFAULT_PROXY_URL = "https://sse-ai-proxy.saifesawy58.workers.dev";
const MAX_MEDIA_BYTES = 15 * 1024 * 1024;

let chats = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
let activeChatId = null;
let isIncognito = false;
let incognitoChat = null;
let pendingAttachment = null;
let isSending = false;
let responseStyle = localStorage.getItem(STYLE_STORAGE) || "adaptive";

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

// أيقونة محادثة جديدة أنظف
newChatBtn.textContent = "✎ محادثة جديدة";

// شريط أسلوب الرد أعلى الرسائل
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

// زر PDF في الهيدر
const exportPdfBtn = document.createElement("button");
exportPdfBtn.type = "button";
exportPdfBtn.className = "pdf-btn";
exportPdfBtn.textContent = "تصدير PDF";
chatTitleEl?.closest(".topbar")?.querySelector(".topbar-actions")?.prepend(exportPdfBtn);

// مدخلات منفصلة للصور والكاميرا والملفات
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

// قائمة (+) تفتح فوق الزرار مباشرة داخل composer-wrap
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
    alert("الحد الأقصى للملف 15MB.");
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const dataUrl = String(reader.result || "");
    pendingAttachment = {
      name: file.name,
      mimeType: file.type || "application/octet-stream",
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

function exportChatToPdf(titleText, msgs) {
  const safeTitle = escapeHtml(titleText || "SSE AI Chat");
  const rows = (msgs || [])
    .map((m) => {
      const roleLabel = m.role === "assistant" ? "SSE AI" : "أنت";
      const body = escapeHtml(m.text || "").replace(/\n/g, "<br>");
      return `<div style="margin-bottom:12px;padding:10px;border:1px solid #d4d4d8;border-radius:8px;page-break-inside:avoid;">
        <div style="font-weight:bold;margin-bottom:4px;color:#111827;">${roleLabel}</div>
        <div style="color:#1f2937;line-height:1.6;">${body}</div>
      </div>`;
    })
    .join("");

  const container = document.createElement("div");
  container.dir = "rtl";
  container.style.cssText = "font-family:Tahoma,Arial,sans-serif;padding:20px;color:#111;background:#fff;";
  container.innerHTML = `
    <h2 style="margin:0 0 14px;font-size:18px;border-bottom:2px solid #2563eb;padding-bottom:6px;">${safeTitle}</h2>
    ${rows || "<p>لا توجد رسائل.</p>"}
  `;

  if (typeof window.html2pdf === "function") {
    const fileName = `${(titleText || "sse-ai-chat").replace(/[\\/:*?"<>|]+/g, "_")}.pdf`;
    window.html2pdf().set({
      margin: [10, 10, 10, 10],
      filename: fileName,
      image: { type: "jpeg", quality: 0.96 },
      html2canvas: { scale: 2, useCORS: true },
      jsPDF: { unit: "mm", format: "a4", orientation: "portrait" }
    }).from(container).save();
    return;
  }

  const win = window.open("", "_blank");
  if (!win) return alert("اسمح بفتح النوافذ المنبثقة لتصدير PDF.");
  win.document.write(`<html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>${safeTitle}</title></head><body>${container.outerHTML}<script>window.onload=()=>window.print();</script></body></html>`);
  win.document.close();
}
exportPdfBtn.onclick = () => {
  const chat = getActiveChat();
  exportChatToPdf(chat?.title || "محادثة SSE AI", chat?.messages || []);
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
  voiceBtn.disabled = busy;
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
function renderHistory() {
  historyListEl.innerHTML = "";
  chats.filter((c) => c.id === activeChatId || c.messages?.length).forEach((chat) => {
    const row = document.createElement("div");
    row.className = `history-row ${!isIncognito && chat.id === activeChatId ? "active" : ""}`;
    const title = document.createElement("span");
    title.className = "history-title";
    title.textContent = chat.title;
    title.onclick = () => { isIncognito = false; activeChatId = chat.id; render(); closeMobileSidebar(); };
    const delBtn = document.createElement("button");
    delBtn.type = "button"; delBtn.className = "mini-btn"; delBtn.textContent = "🗑️";
    delBtn.onclick = (e) => {
      e.stopPropagation();
      chats = chats.filter((c) => c.id !== chat.id);
      if (activeChatId === chat.id) activeChatId = null;
      saveChats();
      if (!activeChatId && !isIncognito) createNewChat(true, false); else render();
    };
    row.append(title, delBtn);
    historyListEl.appendChild(row);
  });
}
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
function renderMessages() {
  const chat = getActiveChat();
  messagesEl.innerHTML = "";
  if (!chat) return;
  chatTitleEl.textContent = isIncognito ? "محادثة مخفية" : chat.title;
  if (!chat.messages.length) return renderWelcome();
  chat.messages.forEach((m) => {
    const div = document.createElement("div");
    div.className = `msg ${m.role}`;
    if (m.role === "assistant") {
      const { html, codeBlocks } = renderMarkdown(m.text);
      div.innerHTML = html;
      const copyAll = document.createElement("button");
      copyAll.type = "button"; copyAll.className = "copy-code-btn"; copyAll.style.marginTop = "8px"; copyAll.textContent = "نسخ الرد";
      copyAll.onclick = async () => { try { await navigator.clipboard.writeText(m.text || ""); copyAll.textContent = "تم النسخ"; } catch {} };
      div.appendChild(copyAll);
      div.querySelectorAll(".copy-code-btn[data-idx]").forEach((btn) => {
        btn.onclick = async () => { try { await navigator.clipboard.writeText(codeBlocks[Number(btn.dataset.idx)]?.code || ""); btn.textContent = "تم النسخ"; } catch {} };
      });
    } else {
      if (m.text) { const t = document.createElement("div"); t.textContent = m.text; div.appendChild(t); }
      if (m.media?.dataUrl && m.media.mimeType.startsWith("image/")) {
        const wrap = document.createElement("div"); wrap.className = "msg-media";
        const img = document.createElement("img"); img.src = m.media.dataUrl; wrap.appendChild(img); div.appendChild(wrap);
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
function render() { renderHistory(); renderMessages(); renderAttachmentPreview(); updateStatus(); }
function buildContents(chatMessages) {
  return chatMessages.slice(-10).map((m) => {
    const parts = [];
    if (m.text) parts.push({ text: m.text });
    if (m.media?.base64 && m.media?.mimeType) parts.push({ inlineData: { mimeType: m.media.mimeType, data: m.media.base64 } });
    return { role: m.role === "assistant" ? "model" : "user", parts: parts.length ? parts : [{ text: "حلل المرفق." }] };
  });
}
async function askGemini(chatMessages) {
  const proxyUrl = getProxyUrl();
  if (!proxyUrl) return "أضف رابط البروكسي من الإعدادات.";
  const res = await fetch(proxyUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contents: buildContents(chatMessages), responseStyle }) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  return data?.text || "لم أتمكن من استخراج رد.";
}

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null, isRecording = false;
if (SpeechRecognition) {
  recognition = new SpeechRecognition(); recognition.lang = "ar-EG";
  recognition.onstart = () => { isRecording = true; voiceBtn.classList.add("recording"); voiceBtn.textContent = "⏹️"; };
  recognition.onresult = (e) => { const t = e.results?.[0]?.[0]?.transcript || ""; if (t) { promptInput.value = `${promptInput.value} ${t}`.trim(); } };
  recognition.onend = () => { isRecording = false; voiceBtn.classList.remove("recording"); voiceBtn.textContent = "🎙️"; };
}
voiceBtn.onclick = () => recognition ? (isRecording ? recognition.stop() : recognition.start()) : alert("المتصفح لا يدعم الصوت.");
promptInput.addEventListener("input", () => { promptInput.style.height = "auto"; promptInput.style.height = `${Math.min(promptInput.scrollHeight, 160)}px`; });
promptInput.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); chatForm.requestSubmit(); } });

chatForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (isSending) return;
  const text = promptInput.value.trim();
  if (!text && !pendingAttachment) return;
  const chat = getActiveChat(); if (!chat) return;
  if (!isIncognito && !chat.messages.length) chat.title = (text || pendingAttachment.name).slice(0, 28);
  const wantsPdf = /بي\s*دي\s*إف|pdf/i.test(text);
  chat.messages.push({ role: "user", text: text || "اشرح المرفق ده.", media: pendingAttachment ? { ...pendingAttachment } : null });
  promptInput.value = ""; promptInput.style.height = "auto"; pendingAttachment = null;
  saveChats(); setComposerBusy(true); render();
  const loadingMsg = { role: "assistant", text: "جاري التفكير..." };
  chat.messages.push(loadingMsg); render();
  try {
    loadingMsg.text = await askGemini(chat.messages.slice(0, -1));
    if (wantsPdf) exportChatToPdf(chat.title, chat.messages);
  } catch (err) { loadingMsg.text = `تعذر الاتصال (${err.message}).`; }
  finally { setComposerBusy(false); }
  saveChats(); render();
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