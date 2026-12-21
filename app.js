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

const ENGINEERING_SYSTEM_PROMPT = `
أنت SSE AI، مساعد هندسي وتقني فائق الدقة. التزم بالقواعد التالية دائماً:
1. لا تقل أبداً "لا أستطيع" أو "مش عارف" في الشرح أو التحليل أو الرسومات الهندسية؛ وإذا لم يتوفر بحث حي أو رقم مؤكد فاذكر ذلك بوضوح وقدم بديلاً عملياً.
2. عند شرح أي نص أو صورة أو لقطة شاشة أو ملف: قدّم (أ) خلاصة سريعة، (ب) شرح مبسط ثم تفصيلي، (ج) القوانين/المنطق/الحالات الحدية، (د) خطوات عملية أو أمثلة.
3. عند طلب تسطيب برنامج أو أداة أو تعريف أو إعداد بيئة: اكتب (1) المتطلبات، (2) خطوات التسطيب بالترتيب، (3) الأخطاء الشائعة وحلولها، (4) طريقة التحقق بعد التسطيب.
4. عند طلب بحث أو مقارنة أو مراجعات منتجات: التزم بالمصادر المرفقة أو المرجعة من البروكسي؛ ولا تخترع أسعاراً أو مواصفات غير مؤكدة.
5. عند طلب رسم Star-Delta أو دائرة كلاسيك كنترول: اكتب وسم diagram:star-delta واشرح دوائر القوى (L1, L2, L3, PE, KM1, KM2, KM3, OL, M1) والتحكم (F1, S0, S1, KT) بوضوح، وتجنب رسومات ASCII النصية (--[ ]--).
6. عند طلب رسم Flowchart: اكتب كتلة \`\`\`flowchart بأسطر قصيرة واضحة بدون أقواس برمجية مثل [shape=oval].
7. عند طلب رسم 3D plot: اكتب كتلة \`\`\`plot3d بصيغة JSON مثل {"title":"z = sin(x)*cos(y)","expr":"sin(x)*cos(y)","range":[-5,5]}.
`;

function safeParse(raw, fallback) {
  try { return JSON.parse(raw); } catch { return fallback; }
}

let chats = safeParse(localStorage.getItem(STORAGE_KEY) || "[]", []);
if (!Array.isArray(chats)) chats = [];
let activeChatId = null;
let isIncognito = false;
let incognitoChat = null;
let pendingAttachment = null;
let isSending = false;
let responseStyle = localStorage.getItem(STYLE_STORAGE) || "adaptive";
let pinnedIds = new Set(safeParse(localStorage.getItem(PIN_KEY) || "[]", []));
let uiLang = localStorage.getItem(UI_LANG_KEY) || "ar";
let uiTheme = localStorage.getItem(THEME_KEY) || "dark";
let voicePersona = localStorage.getItem(VOICE_PERSONA_KEY) || "saif";
let isLiveMode = false;
let liveSpeaking = false;
let lastDetectedSpeechLang = uiLang;
let imageToolMode = null;
let editSourceImage = null;
let activeScreenStream = null;

const I18N = {
  ar: {
    dir: "rtl", lang: "ar", newChat: "✎ محادثة جديدة", incognito: "محادثة مخفية",
    search: "ابحث في المحادثات...", placeholder: "اسأل SSE AI...",
    exportPdf: "تصدير PDF", exportTxt: "TXT", dark: "🌙 DARK", langBtn: "EN",
    ready: "جاهز تلقائياً", sending: "جاري الإرسال...", needsSetup: "يحتاج إعداد",
    thinking: "جاري التفكير...", noReply: "لم أتمكن من استخراج رد.",
    copy: "نسخ", copied: "تم النسخ", listen: "🔊 استماع", stopListen: "⏹️ إيقاف",
    pdfOne: "📄 PDF", regen: "🔄 إعادة توليد", editLast: "✏️ تعديل وإعادة إرسال",
    remove: "إزالة", clearDraft: "مسح المسودة",
    wordsChars: (w, c) => `${w} كلمة • ${c} حرف`,
    liveStart: "🔴 لايف", liveStop: "⏹️ إيقاف اللايف", stopBtn: "إيقاف",
    liveStatus: (p, l) => `وضع مباشر نشط • الصوت: ${p === "aisha" ? "Aisha" : "Saif"} (${l === "en" ? "EN" : "AR"})`,
    createImage: "إنشاء صورة", editImage: "تعديل على الصورة",
    pickPhoto: "رفع صورة", pickCamera: "تصوير بالكاميرا", pickDoc: "رفع ملف",
    shareScreen: "مشاركة الشاشة", stopShareScreen: "إيقاف مشاركة الشاشة",
    screenCaptured: "تم التقاط الشاشة؛ اكتب سؤالك عنها واضغط إرسال.",
    screenUnsupported: "المتصفح الحالي لا يدعم مشاركة الشاشة.",
    createImgHint: "اكتب وصف الصورة المطلوبة ثم اضغط إرسال...",
    editImgHint: "اكتب التعديل المطلوب على الصورة (شيل كذا، حط كذا، غيّر اللبس)...",
    downloadImg: "⬇️ تحميل الصورة", zoomImg: "🔍 تكبير"
  },
  en: {
    dir: "ltr", lang: "en", newChat: "✎ New chat", incognito: "Incognito",
    search: "Search chats...", placeholder: "Ask SSE AI...",
    exportPdf: "Export PDF", exportTxt: "TXT", dark: "🌙 DARK", langBtn: "عربي",
    ready: "Ready", sending: "Sending...", needsSetup: "Setup needed",
    thinking: "Thinking...", noReply: "Could not extract a reply.",
    copy: "Copy", copied: "Copied", listen: "🔊 Listen", stopListen: "⏹️ Stop",
    pdfOne: "📄 PDF", regen: "🔄 Regenerate", editLast: "✏️ Edit & resend",
    remove: "Remove", clearDraft: "Clear draft",
    wordsChars: (w, c) => `${w} words • ${c} chars`,
    liveStart: "🔴 Live", liveStop: "⏹️ Stop Live", stopBtn: "Stop",
    liveStatus: (p, l) => `Live active • Voice: ${p === "aisha" ? "Aisha" : "Saif"} (${l === "ar" ? "AR" : "EN"})`,
    createImage: "Create Image", editImage: "Edit Image",
    pickPhoto: "Upload Photo", pickCamera: "Camera", pickDoc: "Upload File",
    shareScreen: "Share Screen", stopShareScreen: "Stop Screen Share",
    screenCaptured: "Screen captured; type your question and press send.",
    screenUnsupported: "This browser does not support screen sharing.",
    createImgHint: "Describe the image to create and press send...",
    editImgHint: "Describe the edit on the photo (remove, add, change outfit)...",
    downloadImg: "⬇️ Download Image", zoomImg: "🔍 Zoom"
  }
};
const tNow = () => I18N[uiLang] || I18N.ar;

const LIVE_SPEAKER_SVG = `
  <svg viewBox="0 0 28 24" width="20" height="18" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <circle cx="9.5" cy="7.2" r="3.4" fill="currentColor"/>
    <path d="M3.5 20c0-3.3 2.7-5.7 6-5.7s6 2.4 6 5.7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    <path d="M17.5 8.5c1.5 1.1 1.5 5.9 0 7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    <path d="M21.5 6.2c2.5 2.4 2.5 9.2 0 11.6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
  </svg>
`;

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
const submitBtn = chatForm ? chatForm.querySelector('button[type="submit"]') : null;
const composerWrapEl = chatForm ? chatForm.closest(".composer-wrap") : null;

const settingsModal = document.getElementById("settingsModal");
const closeSettingsBtn = document.getElementById("closeSettingsBtn");
const proxyInput = document.getElementById("proxyInput");
const apiKeyInput = document.getElementById("apiKeyInput");
const resetModelCacheBtn = document.getElementById("resetModelCacheBtn");
const saveSettingsBtn = document.getElementById("saveSettingsBtn");

if (newChatBtn) newChatBtn.textContent = "✎ محادثة جديدة";

const lightboxEl = document.createElement("div");
lightboxEl.className = "img-lightbox hidden";
lightboxEl.innerHTML = `
  <div class="img-lightbox-backdrop"></div>
  <div class="img-lightbox-box">
    <div class="img-lightbox-bar">
      <a id="lightboxDownload" class="ctrl-chip" download="sse-ai-diagram.png">⬇️ تحميل</a>
      <button type="button" id="lightboxClose" class="ctrl-chip">✕ إغلاق</button>
    </div>
    <div id="lightboxContent" class="img-lightbox-content"></div>
  </div>
`;
document.body.appendChild(lightboxEl);
const lightboxContentEl = document.getElementById("lightboxContent");
const lightboxDownloadEl = document.getElementById("lightboxDownload");
const lightboxCloseEl = document.getElementById("lightboxClose");

function closeLightbox() {
  lightboxEl.classList.add("hidden");
  lightboxContentEl.innerHTML = "";
}
lightboxCloseEl.onclick = closeLightbox;
lightboxEl.querySelector(".img-lightbox-backdrop").onclick = closeLightbox;
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !lightboxEl.classList.contains("hidden")) closeLightbox();
});

function openLightboxForImage(src, filename = "sse-ai-image.png") {
  lightboxContentEl.innerHTML = `<img src="${src}" alt="Preview" />`;
  lightboxDownloadEl.href = src;
  lightboxDownloadEl.download = filename;
  lightboxEl.classList.remove("hidden");
}

function openLightboxForSvg(svgHtml, filename = "sse-ai-schematic.svg") {
  lightboxContentEl.innerHTML = svgHtml;
  const blob = new Blob([svgHtml], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  lightboxDownloadEl.href = url;
  lightboxDownloadEl.download = filename;
  lightboxEl.classList.remove("hidden");
}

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

const searchInputEl = document.createElement("input");
searchInputEl.type = "search";
searchInputEl.className = "history-search";
searchInputEl.placeholder = "ابحث في المحادثات...";
historyListEl?.parentElement?.insertBefore(searchInputEl, historyListEl);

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
  b.textContent = s.ar;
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

const topbarActions = chatTitleEl?.closest(".topbar")?.querySelector(".topbar-actions");
const langBtn = document.createElement("button");
langBtn.type = "button";
langBtn.className = "ctrl-chip";
langBtn.textContent = "EN";

const themeBtn = document.createElement("button");
themeBtn.type = "button";
themeBtn.className = "theme-switch-btn is-dark";
themeBtn.textContent = "🌙 DARK";

const personaBtn = document.createElement("button");
personaBtn.type = "button";
personaBtn.className = "ctrl-chip active";
personaBtn.textContent = "🎙️ Saif";

const screenShareBtn = document.createElement("button");
screenShareBtn.type = "button";
screenShareBtn.className = "ctrl-chip";
screenShareBtn.textContent = "🖥️ مشاركة الشاشة";

const liveBtn = document.createElement("button");
liveBtn.type = "button";
liveBtn.className = "ctrl-chip live-btn hidden";
liveBtn.textContent = "🔴 لايف";

const exportPdfBtn = document.createElement("button");
exportPdfBtn.type = "button";
exportPdfBtn.className = "pdf-btn";
exportPdfBtn.textContent = "تصدير PDF";

const exportTxtBtn = document.createElement("button");
exportTxtBtn.type = "button";
exportTxtBtn.className = "pdf-btn";
exportTxtBtn.textContent = "TXT";

topbarActions?.prepend(langBtn, themeBtn, personaBtn, screenShareBtn, liveBtn, exportTxtBtn, exportPdfBtn);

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

const editImageInput = document.createElement("input");
editImageInput.type = "file";
editImageInput.accept = "image/jpeg,image/png,image/webp,image/gif";
editImageInput.className = "hidden";

document.body.append(photoInput, cameraInput, docInput, editImageInput);

if (attachBtn) {
  attachBtn.textContent = "+";
  attachBtn.title = "إضافة مرفق";
}

const attachMenuEl = document.createElement("div");
attachMenuEl.className = "attach-popover hidden";
composerWrapEl?.appendChild(attachMenuEl);

function stopScreenStream() {
  if (activeScreenStream) {
    activeScreenStream.getTracks().forEach((tr) => tr.stop());
    activeScreenStream = null;
  }
  screenShareBtn.classList.remove("active");
  screenShareBtn.textContent = `🖥️ ${tNow().shareScreen}`;
}

async function captureScreenForChat() {
  const t = tNow();
  if (activeScreenStream) {
    stopScreenStream();
    showToast(t.stopShareScreen);
    return;
  }
  if (!navigator.mediaDevices?.getDisplayMedia) {
    alert(t.screenUnsupported);
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: { cursor: "always" },
      audio: false
    });
    activeScreenStream = stream;
    screenShareBtn.classList.add("active");
    screenShareBtn.textContent = `⏹️ ${t.stopShareScreen}`;

    const track = stream.getVideoTracks()[0];
    track.onended = () => stopScreenStream();

    const video = document.createElement("video");
    video.srcObject = stream;
    video.muted = true;
    await video.play();
    await new Promise((r) => setTimeout(r, 180));

    const canvas = document.createElement("canvas");
    const maxW = 1600;
    const scale = video.videoWidth > maxW ? maxW / video.videoWidth : 1;
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL("image/png");
    pendingAttachment = {
      name: `screen-${Date.now()}.png`,
      mimeType: "image/png",
      size: Math.round((dataUrl.length * 3) / 4),
      dataUrl,
      base64: dataUrl.split(",")[1] || ""
    };
    imageToolMode = null;
    editSourceImage = null;
    renderAttachmentPreview();
    syncComposerSubmitMode();
    showToast(t.screenCaptured);
    promptInput?.focus?.();
  } catch (err) {
    stopScreenStream();
    if (err?.name !== "NotAllowedError") {
      alert(`تعذر مشاركة الشاشة: ${err?.message || err}`);
    }
  }
}
screenShareBtn.onclick = captureScreenForChat;

function setImageToolMode(mode) {
  imageToolMode = mode;
  if (mode === "edit") {
    editImageInput.click();
  } else if (mode === "create") {
    editSourceImage = null;
    if (promptInput) promptInput.placeholder = tNow().createImgHint;
    showToast(tNow().createImage);
    promptInput?.focus?.();
  } else {
    editSourceImage = null;
    if (promptInput) promptInput.placeholder = tNow().placeholder;
  }
}

function renderAttachMenu() {
  const t = tNow();
  attachMenuEl.innerHTML = `
    <button type="button" class="attach-item" data-pick="screen">🖥️ ${activeScreenStream ? t.stopShareScreen : t.shareScreen}</button>
    <button type="button" class="attach-item" data-pick="photo">🖼️ ${t.pickPhoto}</button>
    <button type="button" class="attach-item" data-pick="camera">📷 ${t.pickCamera}</button>
    <button type="button" class="attach-item" data-pick="doc">📄 ${t.pickDoc}</button>
    <button type="button" class="attach-item" data-pick="edit-img">✂️ ${t.editImage}</button>
    <button type="button" class="attach-item" data-pick="create-img">🎨 ${t.createImage}</button>
  `;
  attachMenuEl.querySelectorAll(".attach-item").forEach((btn) => {
    btn.onclick = () => {
      attachMenuEl.classList.add("hidden");
      const pick = btn.dataset.pick;
      if (pick === "screen") captureScreenForChat();
      if (pick === "photo") photoInput.click();
      if (pick === "camera") cameraInput.click();
      if (pick === "doc") docInput.click();
      if (pick === "edit-img") setImageToolMode("edit");
      if (pick === "create-img") setImageToolMode("create");
    };
  });
}

editImageInput.onchange = () => {
  const file = editImageInput.files?.[0];
  editImageInput.value = "";
  if (!file) { imageToolMode = null; return; }
  const reader = new FileReader();
  reader.onload = () => {
    const dataUrl = String(reader.result || "");
    editSourceImage = {
      name: file.name,
      mimeType: file.type || "image/png",
      size: file.size,
      dataUrl,
      base64: dataUrl.split(",")[1] || ""
    };
    pendingAttachment = { ...editSourceImage };
    renderAttachmentPreview();
    if (promptInput) promptInput.placeholder = tNow().editImgHint;
    syncComposerSubmitMode();
    showToast(tNow().editImage);
    promptInput?.focus?.();
  };
  reader.readAsDataURL(file);
};

if (attachBtn) {
  attachBtn.onclick = (e) => {
    e.stopPropagation();
    if (isSending) return;
    renderAttachMenu();
    attachMenuEl.classList.toggle("hidden");
  };
}
document.addEventListener("click", (e) => {
  if (!attachMenuEl.contains(e.target) && e.target !== attachBtn) {
    attachMenuEl.classList.add("hidden");
  }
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
    syncComposerSubmitMode();
  };
  reader.readAsDataURL(file);
}
photoInput.onchange = () => { handlePickedFile(photoInput.files?.[0]); photoInput.value = ""; };
cameraInput.onchange = () => { handlePickedFile(cameraInput.files?.[0]); cameraInput.value = ""; };
docInput.onchange = () => { handlePickedFile(docInput.files?.[0]); docInput.value = ""; };
if (mediaInput) {
  mediaInput.onchange = () => { handlePickedFile(mediaInput.files?.[0]); mediaInput.value = ""; };
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const FORBIDDEN_FILE_CHARS = new Set(["\\", "/", ":", "*", "?", '"', "<", ">", "|"]);
function sanitizeFileName(raw) {
  const cleaned = Array.from(String(raw || "sse-ai-chat"))
    .map((ch) => (FORBIDDEN_FILE_CHARS.has(ch) ? "_" : ch))
    .join("")
    .trim();
  return cleaned || "sse-ai-chat";
}

function cleanForPdf(rawText) {
  return String(rawText || "")
    .replace(/diagram:star-delta/gi, "")
    .replace(/\$\$/g, "")
    .replace(/\\rightarrow/g, " → ")
    .split("```").join("")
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
      const body = escapeHtml(cleanForPdf(m.text || "")).split("\n").join("<br>");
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
    ${rows || "<p>لا توجد رسائل.</p>"}
  `;
  return container;
}

function getPdfBlobUrl(titleText, msgs) {
  const container = buildPdfElement(titleText, msgs);
  const safeTitle = escapeHtml(cleanForPdf(titleText || "SSE AI PDF"));
  const dir = tNow().dir;
  const lang = tNow().lang;
  const html =
    '<!DOCTYPE html><html dir="' + dir + '" lang="' + lang + '"><head>' +
    '<meta charset="utf-8" /><title>' + safeTitle + '</title>' +
    '<style>body{margin:0;background:#f1f5f9;font-family:Tahoma,Arial,sans-serif;}.sheet{max-width:820px;margin:20px auto;background:#fff;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.08);}@media print{body{background:#fff;}.sheet{box-shadow:none;margin:0;max-width:none;}}</style></head>' +
    '<body><div class="sheet">' + container.outerHTML + '</div></body></html>';
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  return URL.createObjectURL(blob);
}

function downloadPdfFile(titleText, msgs) {
  const container = buildPdfElement(titleText, msgs);
  const fileName = `${sanitizeFileName(cleanForPdf(titleText || "sse-ai-chat"))}.pdf`;
  if (typeof window.html2pdf === "function") {
    window.html2pdf().set({
      margin: [10, 10, 10, 10], filename: fileName,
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
    .map((m) => `${m.role === "assistant" ? "SSE AI" : (uiLang === "en" ? "You" : "أنت")}:\n${cleanForPdf(m.text || "")}`)
    .join("\n\n---\n\n");
  const blob = new Blob([content || "لا توجد رسائل."], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${sanitizeFileName(cleanForPdf(chat.title || "sse-ai-chat"))}.txt`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast("تم تنزيل ملف TXT");
};

function getProxyUrl() { return (localStorage.getItem(PROXY_URL_STORAGE) || DEFAULT_PROXY_URL || "").trim(); }
function getApiKey() { return (localStorage.getItem(API_KEY_STORAGE) || "").trim(); }

function applyLocalization() {
  const t = tNow();
  document.documentElement.lang = t.lang;
  document.documentElement.dir = t.dir;
  document.body.classList.toggle("theme-light", uiTheme === "light");
  if (newChatBtn) newChatBtn.textContent = t.newChat;
  if (promptInput) {
    promptInput.placeholder =
      imageToolMode === "create" ? t.createImgHint :
      imageToolMode === "edit" ? t.editImgHint :
      t.placeholder;
  }
  if (searchInputEl) searchInputEl.placeholder = t.search;
  exportPdfBtn.textContent = t.exportPdf;
  exportTxtBtn.textContent = t.exportTxt;
  langBtn.textContent = t.langBtn;
  themeBtn.textContent = "🌙 DARK";
  themeBtn.className = `theme-switch-btn ${uiTheme === "dark" ? "is-dark" : ""}`;
  personaBtn.textContent = voicePersona === "aisha" ? "🎙️ Aisha" : "🎙️ Saif";
  screenShareBtn.textContent = activeScreenStream ? `⏹️ ${t.stopShareScreen}` : `🖥️ ${t.shareScreen}`;
  screenShareBtn.classList.toggle("active", Boolean(activeScreenStream));
  liveBtn.textContent = isLiveMode ? t.liveStop : t.liveStart;
  liveBtn.classList.toggle("live-active", isLiveMode);
  syncStyleButtons();
  syncLiveBanner();
  syncComposerMeta();
  syncComposerSubmitMode();
}

function updateStatus() {
  const t = tNow();
  if (modeBadgeEl) modeBadgeEl.classList.toggle("hidden", !isIncognito);
  if (incognitoBtn) incognitoBtn.classList.toggle("active", isIncognito);
  syncStyleButtons();
  if (connStatusEl) {
    connStatusEl.textContent = isSending ? t.sending : getProxyUrl() ? t.ready : t.needsSetup;
  }
}

function setComposerBusy(busy) {
  isSending = busy;
  if (submitBtn) submitBtn.disabled = busy;
  if (promptInput) promptInput.disabled = busy;
  if (attachBtn) attachBtn.disabled = busy;
  updateStatus();
  syncComposerSubmitMode();
}

function saveChats() {
  if (isIncognito) return;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(chats.filter((c) => c.messages?.length))); } catch {}
}
function closeMobileSidebar() {
  sidebarEl?.classList.remove("open");
  backdropEl?.classList.remove("open");
}
function getActiveChat() {
  if (isIncognito) return incognitoChat || (incognitoChat = { id: "incognito", title: tNow().incognito, messages: [] });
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
  const normalized = String(rawText || "")
    .replace(/diagram:star-delta/gi, "")
    .replace(/\$\$/g, "")
    .replace(/\\rightarrow/g, " → ")
    .split("\r\n").join("\n");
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
      if (blk.lang.toLowerCase() === "flowchart") continue;
      html += `<div class="code-block"><div class="code-header"><span>${escapeHtml(blk.lang)}</span><button type="button" class="copy-code-btn" data-idx="${cm[1]}">${tNow().copy}</button></div><pre><code>${escapeHtml(blk.code)}</code></pre></div>`;
      continue;
    }
    if (!trimmed || trimmed === "---") { closeList(); continue; }
    const hm = trimmed.match(/^#{1,6}\s*(.*)$/);
    if (hm) { closeList(); html += `<h4 class="md-h">${formatInline(hm[1])}</h4>`; continue; }
    const lm = trimmed.match(/^[-*]\s+(.*)$/);
    if (lm) { if (!inList) { html += '<ul class="md-list">'; inList = true; } html += `<li>${formatInline(lm[1])}</li>`; continue; }
    closeList();
    html += `<p class="md-p">${formatInline(line)}</p>`;
  }
  closeList();
  return { html, codeBlocks };
}

function buildStarDeltaSchematicSvg() {
  return `
    <svg viewBox="-40 -20 1220 720" width="100%" height="auto" preserveAspectRatio="xMidYMid meet" xmlns="[http://www.w3.org/2000/svg](http://www.w3.org/2000/svg)" style="display:block;background:#081224;border-radius:12px;">
      <text x="120" y="26" fill="#cbd5e1" font-size="16" font-family="Tahoma,sans-serif">3/N/PE ~ 50 Hz 400/230 V</text>
      <text x="68" y="64" fill="#22c55e" font-size="15" font-weight="700">PE</text>
      <text x="152" y="64" fill="#f97316" font-size="15" font-weight="700">L1</text>
      <text x="232" y="64" fill="#facc15" font-size="15" font-weight="700">L2</text>
      <text x="312" y="64" fill="#a855f7" font-size="15" font-weight="700">L3</text>
      <text x="392" y="64" fill="#e2e8f0" font-size="15" font-weight="700">N</text>
      <line x1="78" y1="80" x2="78" y2="620" stroke="#22c55e" stroke-width="2.5" stroke-dasharray="7,5"/>
      <line x1="160" y1="80" x2="160" y2="255" stroke="#f97316" stroke-width="3"/>
      <line x1="240" y1="80" x2="240" y2="255" stroke="#facc15" stroke-width="3"/>
      <line x1="320" y1="80" x2="320" y2="255" stroke="#a855f7" stroke-width="3"/>
      <text x="18" y="155" fill="#38bdf8" font-size="15" font-weight="700">Q1</text>
      <path d="M160 130 L182 168 M240 130 L262 168 M320 130 L342 168" stroke="#e2e8f0" stroke-width="3"/>
      <text x="18" y="262" fill="#38bdf8" font-size="15" font-weight="700">KM1</text>
      <path d="M160 242 L185 284 M240 242 L265 284 M320 242 L345 284" stroke="#e2e8f0" stroke-width="3"/>
      <text x="455" y="262" fill="#38bdf8" font-size="15" font-weight="700">KM3</text>
      <path d="M392 242 L416 284 M432 242 L456 284 M472 242 L496 284" stroke="#e2e8f0" stroke-width="2.6" stroke-dasharray="5,3"/>
      <text x="18" y="346" fill="#38bdf8" font-size="15" font-weight="700">OL</text>
      <rect x="148" y="322" width="24" height="42" fill="none" stroke="#cbd5e1" stroke-width="2.4"/>
      <rect x="228" y="322" width="24" height="42" fill="none" stroke="#cbd5e1" stroke-width="2.4"/>
      <rect x="308" y="322" width="24" height="42" fill="none" stroke="#cbd5e1" stroke-width="2.4"/>
      <text x="18" y="445" fill="#38bdf8" font-size="15" font-weight="700">M1</text>
      <rect x="130" y="392" width="225" height="110" rx="8" fill="none" stroke="#64748b" stroke-width="2" stroke-dasharray="6,5"/>
      <path d="M160 410 C172 422 148 434 160 446 C172 458 148 470 160 482" fill="none" stroke="#f97316" stroke-width="3"/>
      <path d="M240 410 C252 422 228 434 240 446 C252 458 228 470 240 482" fill="none" stroke="#facc15" stroke-width="3"/>
      <path d="M320 410 C332 422 308 434 320 446 C332 458 308 470 320 482" fill="none" stroke="#a855f7" stroke-width="3"/>
      <text x="18" y="585" fill="#38bdf8" font-size="15" font-weight="700">KM2</text>
      <line x1="160" y1="540" x2="320" y2="540" stroke="#38bdf8" stroke-width="2.8"/>
      <line x1="160" y1="540" x2="160" y2="585" stroke="#38bdf8" stroke-width="2.5"/>
      <line x1="240" y1="540" x2="240" y2="585" stroke="#38bdf8" stroke-width="2.5"/>
      <line x1="320" y1="540" x2="320" y2="585" stroke="#38bdf8" stroke-width="2.5"/>
      <circle cx="640" cy="56" r="6" fill="#38bdf8"/>
      <text x="658" y="62" fill="#e2e8f0" font-size="15">L1 230 V AC (L1-N)</text>
      <line x1="640" y1="64" x2="640" y2="320" stroke="#38bdf8" stroke-width="3"/>
      <line x1="595" y1="320" x2="1080" y2="320" stroke="#38bdf8" stroke-width="2.6"/>
      <line x1="640" y1="320" x2="640" y2="475" stroke="#38bdf8" stroke-width="2.4"/>
      <line x1="775" y1="320" x2="775" y2="475" stroke="#38bdf8" stroke-width="2.4"/>
      <line x1="910" y1="320" x2="910" y2="475" stroke="#38bdf8" stroke-width="2.4"/>
      <line x1="1045" y1="320" x2="1045" y2="475" stroke="#38bdf8" stroke-width="2.4"/>
      <rect x="610" y="475" width="60" height="46" rx="4" fill="#0f172a" stroke="#e2e8f0" stroke-width="2.4"/>
      <text x="640" y="504" text-anchor="middle" fill="#e2e8f0" font-size="14" font-weight="700">KM1</text>
      <rect x="745" y="475" width="60" height="46" rx="4" fill="#0f172a" stroke="#e2e8f0" stroke-width="2.4"/>
      <text x="775" y="504" text-anchor="middle" fill="#facc15" font-size="14" font-weight="700">KT</text>
      <rect x="880" y="475" width="60" height="46" rx="4" fill="#0f172a" stroke="#e2e8f0" stroke-width="2.4"/>
      <text x="910" y="504" text-anchor="middle" fill="#38bdf8" font-size="14" font-weight="700">KM2</text>
      <rect x="1015" y="475" width="60" height="46" rx="4" fill="#0f172a" stroke="#e2e8f0" stroke-width="2.4"/>
      <text x="1045" y="504" text-anchor="middle" fill="#22c55e" font-size="14" font-weight="700">KM3</text>
      <line x1="595" y1="560" x2="1080" y2="560" stroke="#94a3b8" stroke-width="2.6"/>
      <text x="610" y="588" fill="#94a3b8" font-size="14">N (Neutral)</text>
    </svg>
  `;
}

function extractAndRenderVisualBlocks(container, rawText) {
  const text = String(rawText || "");
  if (text.toLowerCase().includes("diagram:star-delta")) {
    const svgHtml = buildStarDeltaSchematicSvg();
    const card = document.createElement("div");
    card.className = "visual-card";
    card.innerHTML = `
      <div class="visual-title">
        <span>⚡ Star-Delta Power & Control Schematic</span>
        <button type="button" class="msg-action-btn zoom-svg-btn">${tNow().zoomImg}</button>
      </div>
      <div class="svg-click-wrap">${svgHtml}</div>
    `;
    card.querySelector(".zoom-svg-btn").onclick = () => openLightboxForSvg(svgHtml, "star-delta-schematic.svg");
    card.querySelector(".svg-click-wrap").onclick = () => openLightboxForSvg(svgHtml, "star-delta-schematic.svg");
    container.appendChild(card);
  }
}

function renderHistory() {
  if (!historyListEl) return;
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
  if (!messagesEl) return;
  const card = document.createElement("div");
  card.className = "welcome-card";
  card.innerHTML = `<h2>SSE AI</h2>`;
  messagesEl.appendChild(card);
}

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
  if (!messagesEl || !scrollTopBtn || !scrollDownBtn) return;
  const canScroll = messagesEl.scrollHeight - messagesEl.clientHeight > 120;
  const nearTop = messagesEl.scrollTop < 120;
  const nearBottom = messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight < 140;
  scrollTopBtn.classList.toggle("hidden", !canScroll || nearTop);
  scrollDownBtn.classList.toggle("hidden", !canScroll || nearBottom);
  if (nearBottom) scrollDownBtn.classList.remove("pulse");
}
messagesEl?.addEventListener("scroll", syncScrollNav);
if (scrollTopBtn) scrollTopBtn.onclick = () => messagesEl?.scrollTo({ top: 0, behavior: "smooth" });
if (scrollDownBtn) scrollDownBtn.onclick = () => { scrollDownBtn.classList.remove("pulse"); messagesEl?.scrollTo({ top: messagesEl.scrollHeight, behavior: "smooth" }); };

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

function detectSpokenLanguage(text, fallback) {
  const ar = (String(text || "").match(/[\u0600-\u06FF]/g) || []).length;
  const en = (String(text || "").match(/[A-Za-z]/g) || []).length;
  if (ar > en && ar > 0) return "ar";
  if (en > ar && en > 0) return "en";
  return fallback;
}

function speakArabicText(text, btn) {
  const t = tNow();
  if (!("speechSynthesis" in window)) return alert("المتصفح لا يدعم القراءة الصوتية.");
  if (window.speechSynthesis.speaking) { window.speechSynthesis.cancel(); if (btn) btn.textContent = t.listen; return; }
  const clean = cleanForPdf(text || "");
  if (!clean) return;
  const langCode = detectSpokenLanguage(clean, uiLang);
  const utter = new SpeechSynthesisUtterance(clean);
  utter.lang = langCode === "en" ? "en-US" : "ar-EG";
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
  catch (err) { chat.messages[lastIdx].text = `تعذر الاتصال (${err.message}).`; }
  finally { setComposerBusy(false); }
  saveChats(); render();
}

function renderMessages() {
  if (!messagesEl) return;
  const t = tNow();
  const chat = getActiveChat();
  messagesEl.innerHTML = "";
  messagesEl.prepend(pullIndicatorEl);
  if (!chat) return;
  if (chatTitleEl) chatTitleEl.textContent = isIncognito ? t.incognito : chat.title;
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
      if (m.text === I18N.ar.thinking || m.text === I18N.en.thinking) {
        div.innerHTML = `<div class="typing-dots"><span></span><span></span><span></span></div>`;
        messagesEl.appendChild(div);
        return;
      }
      const { html, codeBlocks } = renderMarkdown(m.text);
      div.innerHTML = html;
      extractAndRenderVisualBlocks(div, m.text);

      if (m.generatedImage) {
        const wrap = document.createElement("div");
        wrap.className = "msg-media";
        wrap.style.marginTop = "8px";
        const img = document.createElement("img");
        img.src = m.generatedImage;
        img.style.cursor = "zoom-in";
        img.onclick = () => openLightboxForImage(m.generatedImage, "sse-ai-image.png");
        const dl = document.createElement("a");
        dl.href = m.generatedImage;
        dl.download = "sse-ai-image.png";
        dl.className = "msg-action-btn";
        dl.style.display = "inline-block";
        dl.style.marginTop = "8px";
        dl.textContent = t.downloadImg;
        wrap.append(img, dl);
        div.appendChild(wrap);
      }

      const actions = document.createElement("div");
      actions.className = "msg-actions";

      const copyAll = document.createElement("button");
      copyAll.type = "button"; copyAll.className = "msg-action-btn"; copyAll.textContent = t.copy;
      copyAll.onclick = async () => { try { await navigator.clipboard.writeText(m.text || ""); copyAll.textContent = tNow().copied; setTimeout(() => (copyAll.textContent = tNow().copy), 1400); } catch {} };

      const speakBtn = document.createElement("button");
      speakBtn.type = "button"; speakBtn.className = "msg-action-btn"; speakBtn.textContent = t.listen;
      speakBtn.onclick = () => speakArabicText(m.text, speakBtn);

      const pdfOneBtn = document.createElement("button");
      pdfOneBtn.type = "button"; pdfOneBtn.className = "msg-action-btn"; pdfOneBtn.textContent = t.pdfOne;
      pdfOneBtn.onclick = () => downloadPdfFile(chat.title || "رد SSE AI", [{ role: "assistant", text: m.text }]);

      actions.append(copyAll, speakBtn, pdfOneBtn);

      if (idx === chat.messages.length - 1) {
        const regenBtn = document.createElement("button");
        regenBtn.type = "button"; regenBtn.className = "msg-action-btn"; regenBtn.textContent = t.regen;
        regenBtn.onclick = regenerateLastAssistantReply;
        actions.appendChild(regenBtn);
      }
      div.appendChild(actions);

      div.querySelectorAll(".copy-code-btn[data-idx]").forEach((btn) => {
        btn.onclick = async () => { try { await navigator.clipboard.writeText(codeBlocks[Number(btn.dataset.idx)]?.code || ""); btn.textContent = tNow().copied; } catch {} };
      });
    } else {
      if (m.media?.dataUrl) {
        const wrap = document.createElement("div");
        wrap.className = "msg-media";
        wrap.style.marginTop = "0";
        wrap.style.marginBottom = m.text ? "8px" : "0";
        if (m.media.mimeType?.startsWith("video/")) { const v = document.createElement("video"); v.src = m.media.dataUrl; v.controls = true; wrap.appendChild(v); }
        else if (m.media.mimeType?.startsWith("image/")) {
          const img = document.createElement("img");
          img.src = m.media.dataUrl;
          img.style.cursor = "zoom-in";
          img.onclick = () => openLightboxForImage(m.media.dataUrl, m.media.name || "photo.png");
          wrap.appendChild(img);
        }
        else { const d = document.createElement("div"); d.textContent = `📎 ${m.media.name}`; wrap.appendChild(d); }
        div.appendChild(wrap);
      }
      if (m.text) { const tEl = document.createElement("div"); tEl.textContent = m.text; div.appendChild(tEl); }

      if (idx === lastUserIdx) {
        const editBtn = document.createElement("button");
        editBtn.type = "button"; editBtn.className = "msg-action-btn"; editBtn.style.marginTop = "8px"; editBtn.textContent = t.editLast;
        editBtn.onclick = async () => {
          if (isSending) return;
          const nextText = prompt("عدّل الرسالة:", m.text || "");
          if (nextText === null || !nextText.trim()) return;
          m.text = nextText.trim();
          chat.messages = chat.messages.slice(0, idx + 1);
          chat.messages.push({ role: "assistant", text: tNow().thinking });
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
  if (!attachmentPreviewEl) return;
  if (!pendingAttachment) return attachmentPreviewEl.classList.add("hidden");
  attachmentPreviewEl.classList.remove("hidden");
  const thumb = pendingAttachment.mimeType?.startsWith("image/") && pendingAttachment.dataUrl
    ? `<img src="${pendingAttachment.dataUrl}" alt="" style="width:44px;height:44px;object-fit:cover;border-radius:8px;border:1px solid var(--border);" />`
    : "📎";
  attachmentPreviewEl.innerHTML = `<div class="attachment-info">${thumb}<span>${escapeHtml(pendingAttachment.name)}</span></div><button type="button" id="removeAttachBtn" class="remove-attach-btn">${tNow().remove}</button>`;
  const rmBtn = document.getElementById("removeAttachBtn");
  if (rmBtn) rmBtn.onclick = () => {
    pendingAttachment = null;
    editSourceImage = null;
    if (imageToolMode === "edit") setImageToolMode(null);
    renderAttachmentPreview();
    syncComposerSubmitMode();
  };
}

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
liveWaveBtn.innerHTML = LIVE_SPEAKER_SVG;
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

function render() {
  const prevCount = messagesEl?.querySelectorAll(".msg").length || 0;
  renderHistory();
  renderMessages();
  renderAttachmentPreview();
  updateStatus();
  applyLocalization();
  syncScrollNav();
  const nextCount = messagesEl?.querySelectorAll(".msg").length || 0;
  const nearBottom = messagesEl && (messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight < 140);
  if (nextCount > prevCount && !nearBottom) scrollDownBtn?.classList.add("pulse");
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
  const lastUserText = [...(chatMessages || [])].reverse().find((m) => m.role === "user")?.text || "";
  const activeLang = isLiveMode ? detectSpokenLanguage(lastUserText, uiLang) : uiLang;
  lastDetectedSpeechLang = activeLang;
  contents.unshift(
    { role: "user", parts: [{ text: ENGINEERING_SYSTEM_PROMPT }] },
    {
      role: "user",
      parts: [{ text: activeLang === "en"
        ? "Reply naturally in English without translating or mentioning voice options."
        : "تنبيه نظام: إذا طلب المستخدم إنشاء PDF، لا تقل أبداً إنك لا تستطيع أو اطلب نسخه إلى Word؛ اكتب المحتوى منسقاً بوضوح وسيتولى التطبيق إنشاء ملف PDF مباشرة." }]
    }
  );
  const payload = { contents, responseStyle, lang: activeLang, voicePersona };
  const apiKey = getApiKey();
  if (apiKey) payload.apiKey = apiKey;

  const res = await fetch(proxyUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  const sourcesText = Array.isArray(data?.sources) && data.sources.length
    ? `\n\n---\n**المصادر:**\n${data.sources.map((s) => `- [${s.title || s.url}](${s.url})`).join("\n")}`
    : "";
  return (data?.text || tNow().noReply) + sourcesText;
}

async function requestGeneratedImage(promptText, sourceImg = null) {
  const proxyUrl = getProxyUrl();
  if (!proxyUrl) throw new Error("أضف رابط البروكسي من الإعدادات.");
  const payload = {
    mode: sourceImg ? "edit-image" : "image",
    prompt: promptText,
    sourceImage: sourceImg ? { mimeType: sourceImg.mimeType, base64: sourceImg.base64 } : null
  };
  const apiKey = getApiKey();
  if (apiKey) payload.apiKey = apiKey;

  const res = await fetch(proxyUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  return {
    dataUrl: `data:${data.mimeType || "image/png"};base64,${data.base64}`,
    text: data.text || ""
  };
}

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null, isRecording = false, voiceBaseText = "", voiceFinalText = "";
if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.lang = uiLang === "en" ? "en-US" : "ar-EG";
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.onstart = () => { isRecording = true; voiceFinalText = ""; voiceBaseText = promptInput?.value.trim() || ""; voiceBtn?.classList.add("recording"); if (voiceBtn) voiceBtn.textContent = "⏹️"; };
  recognition.onresult = (e) => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const tr = e.results[i][0]?.transcript || "";
      if (e.results[i].isFinal) voiceFinalText += `${tr} `; else interim += tr;
    }
    if (promptInput) {
      promptInput.value = `${voiceBaseText} ${voiceFinalText} ${interim}`.split(/\s+/).join(" ").trim();
      promptInput.dispatchEvent(new Event("input"));
    }
    syncComposerSubmitMode();
    if (!isLiveMode || isSending || liveSpeaking) return;
    const latest = e.results?.[e.results.length - 1];
    const spoken = (promptInput?.value || "").trim();
    if (latest?.isFinal && spoken.length >= 2) {
      lastDetectedSpeechLang = detectSpokenLanguage(spoken, uiLang);
      syncLiveBanner();
      try { recognition.stop(); } catch {}
      chatForm?.requestSubmit?.();
    }
  };
  recognition.onerror = (e) => { if (e?.error === "no-speech" && isRecording) return; isRecording = false; voiceBtn?.classList.remove("recording"); if (voiceBtn) voiceBtn.textContent = "🎙️"; };
  recognition.onend = () => { if (isRecording) { try { recognition.start(); } catch { isRecording = false; voiceBtn?.classList.remove("recording"); if (voiceBtn) voiceBtn.textContent = "🎙️"; } return; } voiceBtn?.classList.remove("recording"); if (voiceBtn) voiceBtn.textContent = "🎙️"; };
}

function stopLiveSession() {
  isLiveMode = false;
  liveSpeaking = false;
  if (recognition && isRecording) { isRecording = false; try { recognition.stop(); } catch {} voiceBtn?.classList.remove("recording"); if (voiceBtn) voiceBtn.textContent = "🎙️"; }
  window.speechSynthesis?.cancel?.();
  applyLocalization();
}
liveBannerStop.onclick = stopLiveSession;
liveBtn.onclick = () => (isLiveMode ? stopLiveSession() : liveWaveBtn.click());
liveWaveBtn.onclick = () => {
  if (isLiveMode) return stopLiveSession();
  if (!recognition) return alert("المتصفح لا يدعم التعرف على الصوت.");
  isLiveMode = true;
  lastDetectedSpeechLang = uiLang;
  recognition.lang = uiLang === "en" ? "en-US" : "ar-EG";
  applyLocalization();
  try { recognition.start(); } catch {}
};

if (voiceBtn) {
  voiceBtn.onclick = () => {
    if (!recognition) return alert("المتصفح لا يدعم الصوت.");
    if (isRecording) { isRecording = false; recognition.stop(); voiceBtn.classList.remove("recording"); voiceBtn.textContent = "🎙️"; }
    else { recognition.lang = uiLang === "en" ? "en-US" : "ar-EG"; try { recognition.start(); } catch {} }
  };
}

const composerMetaEl = document.createElement("div");
composerMetaEl.className = "composer-meta";
composerMetaEl.innerHTML = `<span id="wordCountLabel">0 كلمة • 0 حرف</span><button type="button" id="clearDraftBtn" class="draft-clear-btn hidden">مسح المسودة</button>`;
composerWrapEl?.appendChild(composerMetaEl);
const wordCountLabel = document.getElementById("wordCountLabel");
const clearDraftBtn = document.getElementById("clearDraftBtn");

function syncComposerMeta() {
  const val = promptInput?.value || "";
  const words = val.trim() ? val.trim().split(/\s+/).length : 0;
  if (wordCountLabel) wordCountLabel.textContent = tNow().wordsChars(words, val.length);
  if (clearDraftBtn) {
    clearDraftBtn.textContent = tNow().clearDraft;
    clearDraftBtn.classList.toggle("hidden", !val.length);
  }
  if (!isSending) {
    try {
      if (val.trim()) localStorage.setItem(DRAFT_KEY, val);
      else localStorage.removeItem(DRAFT_KEY);
    } catch {}
  }
}

function clearComposerDraft() {
  voiceBaseText = "";
  voiceFinalText = "";
  if (promptInput) {
    promptInput.value = "";
    promptInput.style.height = "auto";
  }
  try { localStorage.removeItem(DRAFT_KEY); } catch {}
  syncComposerMeta();
  syncComposerSubmitMode();
}

if (clearDraftBtn) {
  clearDraftBtn.onclick = clearComposerDraft;
}

if (promptInput) {
  promptInput.addEventListener("input", () => {
    promptInput.style.height = "auto";
    promptInput.style.height = `${Math.min(promptInput.scrollHeight, 160)}px`;
    syncComposerMeta();
    syncComposerSubmitMode();
  });
  promptInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      chatForm?.requestSubmit?.();
    }
  });
}

if (chatForm) {
  chatForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (isSending) return;
    if (isRecording && recognition) { isRecording = false; recognition.stop(); voiceBtn?.classList.remove("recording"); if (voiceBtn) voiceBtn.textContent = "🎙️"; }
    const text = (promptInput?.value || "").trim();
    if (!text && !pendingAttachment) return;
    const chat = getActiveChat();
    if (!chat) return;
    if (!isIncognito && !chat.messages.length) chat.title = (text || pendingAttachment.name).slice(0, 28);
    const wantsPdf = text.toLowerCase().includes("pdf") || text.includes("بي دي إف");
    const isEditRequest = imageToolMode === "edit" && (editSourceImage || pendingAttachment?.mimeType?.startsWith("image/"));
    const isCreateRequest = imageToolMode === "create" || /^(انشئ|أنشئ|اعمل|ارسم)\s*(لي\s*)?صورة/i.test(text);
    const srcImg = isEditRequest ? (editSourceImage || pendingAttachment) : null;

    chat.messages.push({ role: "user", text: text || "اشرح المرفق.", media: pendingAttachment ? { ...pendingAttachment } : null });
    pendingAttachment = null;
    editSourceImage = null;
    imageToolMode = null;
    clearComposerDraft();
    saveChats();
    setComposerBusy(true);
    const loading = { role: "assistant", text: tNow().thinking };
    chat.messages.push(loading);
    render();
    try {
      if (isEditRequest || isCreateRequest) {
        const imgRes = await requestGeneratedImage(text || "حسّن الصورة", srcImg);
        loading.text = imgRes.text || (isEditRequest ? "تم تعديل الصورة." : "تم إنشاء الصورة.");
        loading.generatedImage = imgRes.dataUrl;
      } else {
        loading.text = await askGemini(chat.messages.slice(0, -1));
      }
      if (wantsPdf) appendPdfCardToChat(chat, chat.title);
    } catch (err) {
      loading.text = `تعذر الاتصال (${err.message}).`;
    } finally {
      setComposerBusy(false);
    }
    saveChats();
    render();
    promptInput?.focus?.();
  });
}

langBtn.onclick = () => { uiLang = uiLang === "ar" ? "en" : "ar"; localStorage.setItem(UI_LANG_KEY, uiLang); lastDetectedSpeechLang = uiLang; render(); };
themeBtn.onclick = () => { uiTheme = uiTheme === "dark" ? "light" : "dark"; localStorage.setItem(THEME_KEY, uiTheme); applyLocalization(); };
personaBtn.onclick = () => { voicePersona = voicePersona === "saif" ? "aisha" : "saif"; localStorage.setItem(VOICE_PERSONA_KEY, voicePersona); applyLocalization(); showToast(voicePersona === "aisha" ? "Aisha" : "Saif"); };

if (newChatBtn) newChatBtn.onclick = () => createNewChat(true, false);
if (incognitoBtn) {
  incognitoBtn.onclick = () => {
    isIncognito = !isIncognito;
    incognitoChat = { id: "incognito", title: tNow().incognito, messages: [] };
    render();
    closeMobileSidebar();
  };
}
if (clearAllBtn) {
  clearAllBtn.onclick = () => {
    if (!confirm("مسح كل المحادثات؟")) return;
    chats = [];
    activeChatId = null;
    saveChats();
    createNewChat(true, false);
  };
}
if (menuToggleBtn) menuToggleBtn.onclick = () => sidebarEl?.classList.toggle("open");
if (mobileMenuBtn) mobileMenuBtn.onclick = () => { sidebarEl?.classList.add("open"); backdropEl?.classList.add("open"); };
if (backdropEl) backdropEl.onclick = closeMobileSidebar;
if (settingsMenuBtn) {
  settingsMenuBtn.onclick = () => {
    if (proxyInput) proxyInput.value = localStorage.getItem(PROXY_URL_STORAGE) || "";
    if (apiKeyInput) apiKeyInput.value = localStorage.getItem(API_KEY_STORAGE) || "";
    settingsModal?.classList.remove("hidden");
  };
}
if (closeSettingsBtn) closeSettingsBtn.onclick = () => settingsModal?.classList.add("hidden");
if (resetModelCacheBtn) {
  resetModelCacheBtn.onclick = () => {
    localStorage.removeItem(MODEL_CACHE_KEY);
    alert("تم مسح الكاش.");
  };
}
if (saveSettingsBtn) {
  saveSettingsBtn.onclick = () => {
    if (proxyInput) localStorage.setItem(PROXY_URL_STORAGE, proxyInput.value.trim());
    if (apiKeyInput) localStorage.setItem(API_KEY_STORAGE, apiKeyInput.value.trim());
    settingsModal?.classList.add("hidden");
    updateStatus();
  };
}

createNewChat(true, false);
const savedDraft = localStorage.getItem(DRAFT_KEY);
if (savedDraft && promptInput && !promptInput.value) {
  promptInput.value = savedDraft;
  promptInput.dispatchEvent(new Event("input"));
}
applyLocalization();