(() => {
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

  const safeParse = (raw, fallback) => {
    try { return JSON.parse(raw); } catch { return fallback; }
  };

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

  const FULL_I18N = {
    ar: {
      dir: "rtl", lang: "ar", newChat: "✎ محادثة جديدة", incognito: "محادثة مخفية (بدون حفظ)",
      chatsLabel: "المحادثات", settings: "⚙️ الإعدادات", clearAll: "🗑️ مسح الكل",
      searchPlaceholder: "ابحث في المحادثات...", placeholder: "اسأل SSE AI...", send: "↑",
      exportPdf: "تصدير PDF", exportTxt: "TXT", darkLabel: "🌙 دارك", langBtn: "EN",
      ready: "جاهز تلقائياً", sending: "جاري الإرسال...", hiddenBadge: "مخفي",
      copy: "نسخ", copied: "تم النسخ", listen: "🔊 استماع", stopListen: "⏹️ إيقاف",
      pdfOne: "📄 PDF", regen: "🔄 إعادة توليد", editLast: "✏️ تعديل وإعادة إرسال",
      removeAttach: "إزالة", clearDraft: "مسح المسودة",
      wordsChars: (w, c) => `${w} كلمة • ${c} حرف`,
      attachPhoto: "🖼️ رفع صورة", attachCamera: "📷 تصوير بالكاميرا", attachDoc: "📄 رفع ملف",
      modalTitle: "إعدادات SSE AI",
      proxyLabel: "رابط البروكسي السري (للدخول المباشر للجميع بدون مفتاح)",
      apiKeyLabel: "مفتاح Gemini API (للتجربة المحلية فقط)",
      resetCache: "إعادة فحص الموديل", saveSettings: "حفظ الإعدادات",
      welcomeDesc: "اختر الأسلوب بالأعلى، اضغط + لإرفاق صورة/كاميرا/ملف، أو صدّر المحادثة PDF.",
      liveStart: "🔴 لايف", liveStop: "⏹️ إيقاف اللايف",
      liveStatus: (persona, langCode) =>
        `وضع مباشر نشط • الصوت: ${persona === "aisha" ? "Aisha" : "Saif"} (${langCode === "en" ? "EN" : "AR"})`,
      stopBtn: "إيقاف", newChatToast: "تم فتح محادثة جديدة", pinnedToast: "تم تثبيت المحادثة",
      unpinnedToast: "تم إلغاء التثبيت", txtToast: "تم تنزيل ملف TXT",
      thinking: "جاري التفكير...", noReply: "لم أتمكن من استخراج رد.",
      defaultAttachPrompt: "اشرح المرفق ده.", pdfCardTitle: "محادثة SSE AI.pdf",
      openPdf: "فتح PDF", downloadPdf: "تحميل PDF"
    },
    en: {
      dir: "ltr", lang: "en", newChat: "✎ New chat", incognito: "Incognito (no save)",
      chatsLabel: "Chats", settings: "⚙️ Settings", clearAll: "🗑️ Clear all",
      searchPlaceholder: "Search chats...", placeholder: "Ask SSE AI...", send: "↑",
      exportPdf: "Export PDF", exportTxt: "TXT", darkLabel: "🌙 Dark", langBtn: "عربي",
      ready: "Ready", sending: "Sending...", hiddenBadge: "Incognito",
      copy: "Copy", copied: "Copied", listen: "🔊 Listen", stopListen: "⏹️ Stop",
      pdfOne: "📄 PDF", regen: "🔄 Regenerate", editLast: "✏️ Edit & resend",
      removeAttach: "Remove", clearDraft: "Clear draft",
      wordsChars: (w, c) => `${w} words • ${c} chars`,
      attachPhoto: "🖼️ Upload photo", attachCamera: "📷 Camera", attachDoc: "📄 Upload file",
      modalTitle: "SSE AI Settings", proxyLabel: "Proxy URL (direct access without API key)",
      apiKeyLabel: "Gemini API Key (local testing only)", resetCache: "Reset model cache",
      saveSettings: "Save settings", welcomeDesc: "Pick a style above, tap + to attach photos/files, or export as PDF.",
      liveStart: "🔴 Live", liveStop: "⏹️ Stop Live",
      liveStatus: (persona, langCode) =>
        `Live active • Voice: ${persona === "aisha" ? "Aisha" : "Saif"} (${langCode === "ar" ? "AR" : "EN"})`,
      stopBtn: "Stop", newChatToast: "New chat opened", pinnedToast: "Chat pinned",
      unpinnedToast: "Chat unpinned", txtToast: "TXT downloaded",
      thinking: "Thinking...", noReply: "Could not extract a reply.",
      defaultAttachPrompt: "Explain this attachment.", pdfCardTitle: "SSE AI Chat.pdf",
      openPdf: "Open PDF", downloadPdf: "Download PDF"
    }
  };
  const tNow = () => FULL_I18N[uiLang] || FULL_I18N.ar;

  const $ = (id) => document.getElementById(id);
  const sidebarEl = $("sidebar"), backdropEl = $("sidebarBackdrop"), menuToggleBtn = $("menuToggleBtn"),
    mobileMenuBtn = $("mobileMenuBtn"), newChatBtn = $("newChatBtn"), incognitoBtn = $("incognitoBtn"),
    historyListEl = $("historyList"), settingsMenuBtn = $("settingsMenuBtn"), clearAllBtn = $("clearAllBtn"),
    chatTitleEl = $("chatTitle"), modeBadgeEl = $("modeBadge"), connStatusEl = $("connStatus"),
    messagesEl = $("messages"), attachmentPreviewEl = $("attachmentPreview"), chatForm = $("chatForm"),
    mediaInput = $("mediaInput"), attachBtn = $("attachBtn"), voiceBtn = $("voiceBtn"),
    promptInput = $("promptInput"), settingsModal = $("settingsModal"), closeSettingsBtn = $("closeSettingsBtn"),
    proxyInput = $("proxyInput"), apiKeyInput = $("apiKeyInput"), resetModelCacheBtn = $("resetModelCacheBtn"),
    saveSettingsBtn = $("saveSettingsBtn");

  const submitBtn = chatForm?.querySelector('button[type="submit"]') || $("sendBtn");
  const composerWrapEl = chatForm?.closest(".composer-wrap");

  const toastEl = document.createElement("div");
  toastEl.className = "toast-banner";
  document.body.appendChild(toastEl);
  let toastTimer = null;
  const showToast = (msg) => {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 1800);
  };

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
    b.type = "button"; b.className = "style-chip"; b.dataset.style = s.id;
    b.onclick = () => { responseStyle = s.id; localStorage.setItem(STYLE_STORAGE, responseStyle); syncStyleButtons(); };
    styleBarEl.appendChild(b);
  });
  messagesEl?.parentElement?.insertBefore(styleBarEl, messagesEl);
  const syncStyleButtons = () => styleBarEl.querySelectorAll(".style-chip").forEach((btn) => {
    const def = STYLES.find((x) => x.id === btn.dataset.style);
    if (def) btn.textContent = def[uiLang] || def.ar;
    btn.classList.toggle("active", btn.dataset.style === responseStyle);
  });

  const topbarActionsEl = chatTitleEl?.closest(".topbar")?.querySelector(".topbar-actions");
  const controlsWrap = document.createElement("div");
  controlsWrap.className = "topbar-controls";
  const langBtn = Object.assign(document.createElement("button"), { type: "button", className: "ctrl-chip" });
  const themeBtn = Object.assign(document.createElement("button"), { type: "button" });
  const personaBtn = Object.assign(document.createElement("button"), { type: "button", className: "ctrl-chip" });
  const liveBtn = Object.assign(document.createElement("button"), { type: "button", className: "ctrl-chip live-btn hidden" });
  const exportPdfBtn = Object.assign(document.createElement("button"), { type: "button", className: "pdf-btn" });
  const exportTxtBtn = Object.assign(document.createElement("button"), { type: "button", className: "pdf-btn" });
  controlsWrap.append(langBtn, themeBtn, personaBtn, liveBtn, exportTxtBtn, exportPdfBtn);
  topbarActionsEl?.prepend(controlsWrap);

  const makeInput = (accept, capture) => {
    const inp = document.createElement("input");
    inp.type = "file"; inp.accept = accept; inp.className = "hidden";
    if (capture) inp.setAttribute("capture", capture);
    return inp;
  };
  const photoInput = makeInput("image/jpeg,image/png,image/webp,image/gif");
  const cameraInput = makeInput("image/*", "environment");
  const docInput = makeInput(".pdf,.txt,.md,.csv,.json,application/pdf,text/plain");
  document.body.append(photoInput, cameraInput, docInput);

  if (attachBtn) { attachBtn.textContent = "+"; attachBtn.title = "Attach"; }
  const attachMenuEl = document.createElement("div");
  attachMenuEl.className = "attach-popover hidden";
  attachMenuEl.innerHTML = `
    <button type="button" class="attach-item" data-pick="photo"></button>
    <button type="button" class="attach-item" data-pick="camera"></button>
    <button type="button" class="attach-item" data-pick="doc"></button>
  `;
  composerWrapEl?.appendChild(attachMenuEl);
  attachBtn?.addEventListener("click", (e) => { e.stopPropagation(); if (!isSending) attachMenuEl.classList.toggle("hidden"); });
  document.addEventListener("click", (e) => { if (!attachMenuEl.contains(e.target) && e.target !== attachBtn) attachMenuEl.classList.add("hidden"); });
  attachMenuEl.querySelectorAll(".attach-item").forEach((btn) => btn.addEventListener("click", () => {
    attachMenuEl.classList.add("hidden");
    if (btn.dataset.pick === "photo") photoInput.click();
    if (btn.dataset.pick === "camera") cameraInput.click();
    if (btn.dataset.pick === "doc") docInput.click();
  }));

  function handlePickedFile(file) {
    if (!file) return;
    if (file.size > MAX_MEDIA_BYTES) return alert(uiLang === "en" ? "File exceeds 50MB." : "الملف أكبر من 50MB.");
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      pendingAttachment = { name: file.name, mimeType: file.type || "application/octet-stream", size: file.size, dataUrl, base64: dataUrl.split(",")[1] || "" };
      renderAttachmentPreview(); syncComposerSubmitMode();
    };
    reader.readAsDataURL(file);
  }
  [photoInput, cameraInput, docInput, mediaInput].forEach((inp) => inp?.addEventListener("change", () => { handlePickedFile(inp.files?.[0]); inp.value = ""; }));

  const escapeHtml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const cleanForPdf = (raw) => String(raw || "").replace(/```[a-zA-Z0-9_+-]*\n?|```/g, "").replace(/^#{1,6}\s*/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\*([^*]+)\*/g, "$1").replace(/__([^_]+)__/g, "$1")
    .replace(/_([^_]+)_/g, "$1").replace(/`([^`]+)`/g, "$1").replace(/^\s*[-*•]\s+/gm, "• ").replace(/\n{3,}/g, "\n\n").trim();

  function buildPdfElement(titleText, msgs) {
    const t = tNow();
    const rows = (msgs || []).filter((m) => m.type !== "pdf").map((m) =>
      `<div style="margin-bottom:12px;padding:12px;border:1px solid #d4d4d8;border-radius:10px;page-break-inside:avoid;">
        <div style="font-weight:700;margin-bottom:6px;color:#1d4ed8;">${m.role === "assistant" ? "SSE AI" : (uiLang === "en" ? "You" : "أنت")}</div>
        <div style="color:#111827;line-height:1.75;font-size:14px;">${escapeHtml(cleanForPdf(m.text || "")).replace(/\n/g, "<br>")}</div>
      </div>`).join("");
    const el = document.createElement("div");
    el.dir = t.dir;
    el.style.cssText = "font-family:Tahoma,Arial,sans-serif;padding:22px;color:#111827;background:#ffffff;";
    el.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #2563eb;padding-bottom:8px;margin-bottom:16px;"><h2 style="margin:0;font-size:19px;">${escapeHtml(cleanForPdf(titleText || "SSE AI"))}</h2><span style="font-size:12px;color:#64748b;">SSE AI</span></div>${rows || "<p>-</p>"}`;
    return el;
  }

  function downloadPdfFile(titleText, msgs) {
    const el = buildPdfElement(titleText, msgs);
    const fileName = `${cleanForPdf(titleText || "sse-ai-chat").replace(/[\\/:*?"<>|]+/g, "_")}.pdf`;
    if (typeof window.html2pdf === "function") {
      window.html2pdf().set({ margin: [10, 10, 10, 10], filename: fileName, image: { type: "jpeg", quality: 0.96 }, html2canvas: { scale: 2, useCORS: true, backgroundColor: "#fff" }, jsPDF: { unit: "mm", format: "a4", orientation: "portrait" } }).from(el).save();
      return;
    }
    const win = window.open("", "_blank");
    if (win) { win.document.write(`<html dir="${tNow().dir}"><body>${el.outerHTML}</body></html>`); win.document.close(); win.print(); }
  }

  function openPdfPreview(titleText, msgs) {
    const el = buildPdfElement(titleText, msgs);
    const win = window.open("", "_blank");
    if (!win) return alert(uiLang === "en" ? "Allow pop-ups." : "اسمح بفتح النوافذ المنبثقة.");
    win.document.write(`<html dir="${tNow().dir}"><body>${el.outerHTML}</body></html>`);
    win.document.close();
  }

  const appendPdfCardToChat = (chat, titleText) => chat && chat.messages.push({
    type: "pdf", role: "assistant", title: `${cleanForPdf(titleText || "SSE AI")}.pdf`,
    snapshot: chat.messages.filter((m) => m.type !== "pdf").map((m) => ({ role: m.role, text: m.text || "" }))
  });

  exportPdfBtn.onclick = () => { const c = getActiveChat(); if (c) { appendPdfCardToChat(c, c.title); saveChats(); render(); } };
  exportTxtBtn.onclick = () => {
    const c = getActiveChat(); if (!c) return;
    const content = (c.messages || []).filter((m) => m.type !== "pdf").map((m) => `${m.role === "assistant" ? "SSE AI" : (uiLang === "en" ? "You" : "أنت")}:\n${cleanForPdf(m.text || "")}`).join("\n\n---\n\n");
    const url = URL.createObjectURL(new Blob([content || "-"], { type: "text/plain;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `${cleanForPdf(c.title || "sse-ai-chat").replace(/[\\/:*?"<>|]+/g, "_")}.txt` });
    a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); showToast(tNow().txtToast);
  };

  const getProxyUrl = () => (localStorage.getItem(PROXY_URL_STORAGE) || DEFAULT_PROXY_URL || "").trim();
  const saveChats = () => { if (!isIncognito) try { localStorage.setItem(STORAGE_KEY, JSON.stringify(chats.filter((c) => c.messages?.length))); } catch {} };
  const closeMobileSidebar = () => { sidebarEl?.classList.remove("open"); backdropEl?.classList.remove("open"); };
  const getActiveChat = () => isIncognito ? (incognitoChat || (incognitoChat = { id: "incognito", title: tNow().hiddenBadge, messages: [] })) : (chats.find((c) => c.id === activeChatId) || null);

  function createNewChat(forceNormal = true, shouldSave = false) {
    if (forceNormal) isIncognito = false;
    const chat = { id: Date.now().toString(), title: uiLang === "en" ? "New chat" : "محادثة جديدة", messages: [] };
    chats.unshift(chat); activeChatId = chat.id;
    if (shouldSave) saveChats();
    render(); closeMobileSidebar();
  }

  function updateStatus() {
    const t = tNow();
    modeBadgeEl?.classList.toggle("hidden", !isIncognito);
    incognitoBtn?.classList.toggle("active", isIncognito);
    syncStyleButtons();
    if (connStatusEl) connStatusEl.textContent = isSending ? t.sending : getProxyUrl() ? t.ready : (uiLang === "en" ? "Setup needed" : "يحتاج إعداد");
  }

  function setComposerBusy(busy) {
    isSending = busy;
    if (submitBtn) submitBtn.disabled = busy;
    if (promptInput) promptInput.disabled = busy;
    if (attachBtn) attachBtn.disabled = busy;
    updateStatus(); syncComposerSubmitMode();
  }

  const formatInline = (text) => text.split(/(`[^`\n]+`)/g).map((p) =>
    p.startsWith("`") && p.endsWith("`") ? `<code class="inline-code">${escapeHtml(p.slice(1, -1))}</code>`
      : escapeHtml(p).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
  ).join("");

  function renderMarkdown(rawText) {
    const codeBlocks = [];
    const text = String(rawText || "").replace(/\r\n/g, "\n").replace(/```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
      const i = codeBlocks.length; codeBlocks.push({ lang: (lang || "code").trim(), code: code.replace(/\n$/, "") });
      return `@@CODE_${i}@@`;
    });
    let html = "", inList = false;
    const closeList = () => { if (inList) { html += "</ul>"; inList = false; } };
    for (const line of text.split("\n")) {
      const trimmed = line.trim();
      const cm = trimmed.match(/^@@CODE_(\d+)@@$/);
      if (cm) { closeList(); const b = codeBlocks[Number(cm[1])]; html += `<div class="code-block"><div class="code-header"><span>${escapeHtml(b.lang)}</span><button type="button" class="copy-code-btn" data-idx="${cm[1]}">${tNow().copy}</button></div><pre><code>${escapeHtml(b.code)}</code></pre></div>`; continue; }
      if (!trimmed) { closeList(); continue; }
      const lm = trimmed.match(/^[-*]\s+(.*)$/);
      if (lm) { if (!inList) { html += '<ul class="md-list">'; inList = true; } html += `<li>${formatInline(lm[1])}</li>`; continue; }
      closeList(); html += `<p class="md-p">${formatInline(line)}</p>`;
    }
    closeList();
    return { html, codeBlocks };
  }

  const searchInputEl = Object.assign(document.createElement("input"), { type: "search", className: "history-search" });
  historyListEl?.parentElement?.insertBefore(searchInputEl, historyListEl);

  function renderHistory() {
    if (!historyListEl) return;
    historyListEl.innerHTML = "";
    const q = (searchInputEl.value || "").trim().toLowerCase();
    const sorted = [...chats].sort((a, b) => (pinnedIds.has(b.id) ? 1 : 0) - (pinnedIds.has(a.id) ? 1 : 0))
      .filter((c) => c.id === activeChatId || c.messages?.length)
      .filter((c) => !q || (c.title || "").toLowerCase().includes(q));
    sorted.forEach((chat) => {
      const row = document.createElement("div");
      row.className = `history-row ${!isIncognito && chat.id === activeChatId ? "active" : ""}`;
      const title = Object.assign(document.createElement("span"), { className: "history-title", textContent: chat.title });
      title.onclick = () => { isIncognito = false; activeChatId = chat.id; render(); closeMobileSidebar(); };
      const actions = Object.assign(document.createElement("div"), { className: "history-actions" });
      const pinBtn = Object.assign(document.createElement("button"), { type: "button", className: `pin-btn ${pinnedIds.has(chat.id) ? "pinned" : ""}`, textContent: "📌" });
      pinBtn.onclick = (e) => { e.stopPropagation(); pinnedIds.has(chat.id) ? pinnedIds.delete(chat.id) : pinnedIds.add(chat.id); localStorage.setItem(PIN_KEY, JSON.stringify([...pinnedIds])); renderHistory(); showToast(pinnedIds.has(chat.id) ? tNow().pinnedToast : tNow().unpinnedToast); };
      const delBtn = Object.assign(document.createElement("button"), { type: "button", className: "mini-btn", textContent: "🗑️" });
      delBtn.onclick = (e) => { e.stopPropagation(); chats = chats.filter((c) => c.id !== chat.id); if (activeChatId === chat.id) activeChatId = null; saveChats(); if (!activeChatId && !isIncognito) createNewChat(true, false); else render(); };
      actions.append(pinBtn, delBtn); row.append(title, actions); historyListEl.appendChild(row);
    });
  }
  searchInputEl.addEventListener("input", renderHistory);

  const pullIndicatorEl = Object.assign(document.createElement("div"), { className: "pull-new-chat-indicator" });
  const navGroupEl = Object.assign(document.createElement("div"), { className: "scroll-nav-group" });
  navGroupEl.innerHTML = `<button type="button" class="scroll-nav-btn hidden" id="scrollTopBtn">↑</button><button type="button" class="scroll-nav-btn hidden" id="scrollDownBtn">↓</button>`;
  document.querySelector(".chat-area")?.appendChild(navGroupEl);
  const scrollTopBtn = $("scrollTopBtn"), scrollDownBtn = $("scrollDownBtn");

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
  scrollTopBtn?.addEventListener("click", () => messagesEl.scrollTo({ top: 0, behavior: "smooth" }));
  scrollDownBtn?.addEventListener("click", () => { scrollDownBtn.classList.remove("pulse"); messagesEl.scrollTo({ top: messagesEl.scrollHeight, behavior: "smooth" }); });

  let touchStartY = 0, pullDistance = 0;
  messagesEl?.addEventListener("touchstart", (e) => { touchStartY = messagesEl.scrollTop <= 2 ? e.touches[0].clientY : 0; pullDistance = 0; }, { passive: true });
  messagesEl?.addEventListener("touchmove", (e) => {
    if (!touchStartY || messagesEl.scrollTop > 2) return;
    pullDistance = Math.max(0, e.touches[0].clientY - touchStartY);
    if (pullDistance > 16) { pullIndicatorEl.classList.add("visible"); pullIndicatorEl.textContent = pullDistance >= 95 ? (uiLang === "en" ? "Release for new chat" : "اترك الآن لفتح محادثة جديدة") : (uiLang === "en" ? "Pull for new chat" : "اسحب لفتح محادثة جديدة"); }
  }, { passive: true });
  const resetPull = () => { if (pullDistance >= 95 && !isSending) { createNewChat(true, false); showToast(tNow().newChatToast); } touchStartY = 0; pullDistance = 0; pullIndicatorEl.classList.remove("visible"); };
  messagesEl?.addEventListener("touchend", resetPull); messagesEl?.addEventListener("touchcancel", resetPull);

  const detectSpokenLanguage = (text, fallback) => {
    const ar = (String(text || "").match(/[\u0600-\u06FF]/g) || []).length;
    const en = (String(text || "").match(/[A-Za-z]/g) || []).length;
    return ar > en && ar > 0 ? "ar" : (en > ar && en > 0 ? "en" : fallback);
  };

  const pickBrowserVoice = (persona, langCode) => {
    const voices = window.speechSynthesis?.getVoices?.() || [];
    const pool = voices.filter((v) => (v.lang || "").toLowerCase().startsWith(langCode === "en" ? "en" : "ar"));
    const list = pool.length ? pool : voices;
    const hints = persona === "aisha" ? ["female", "woman", "zira", "samantha", "victoria", "salma", "hoda", "aria", "jenny"] : ["male", "man", "david", "daniel", "mark", "tarik", "hamed", "guy"];
    return list.find((v) => hints.some((h) => (v.name || "").toLowerCase().includes(h))) || list[0] || null;
  };

  function speakWithPersona(text, langCode, onDone) {
    if (!("speechSynthesis" in window)) return onDone?.();
    window.speechSynthesis.cancel();
    const clean = cleanForPdf(text || "");
    if (!clean) return onDone?.();
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = langCode === "en" ? "en-US" : "ar-EG";
    const chosen = pickBrowserVoice(voicePersona, langCode);
    if (chosen) u.voice = chosen;
    u.rate = voicePersona === "aisha" ? 1.03 : 0.98;
    u.pitch = voicePersona === "aisha" ? 1.16 : 0.9;
    liveSpeaking = true;
    u.onend = () => { liveSpeaking = false; onDone?.(); };
    u.onerror = () => { liveSpeaking = false; onDone?.(); };
    window.speechSynthesis.speak(u);
  }

  function speakText(text, btn) {
    const t = tNow();
    if (!("speechSynthesis" in window)) return alert(uiLang === "en" ? "Speech synthesis not supported." : "المتصفح لا يدعم القراءة الصوتية.");
    if (window.speechSynthesis.speaking) { window.speechSynthesis.cancel(); if (btn) btn.textContent = t.listen; return; }
    const clean = cleanForPdf(text || ""); if (!clean) return;
    const langCode = detectSpokenLanguage(clean, uiLang);
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = langCode === "en" ? "en-US" : "ar-EG";
    const chosen = pickBrowserVoice(voicePersona, langCode);
    if (chosen) u.voice = chosen;
    u.onend = () => { if (btn) btn.textContent = t.listen; };
    u.onerror = () => { if (btn) btn.textContent = t.listen; };
    if (btn) btn.textContent = t.stopListen;
    window.speechSynthesis.speak(u);
  }

  async function regenerateLastAssistantReply() {
    if (isSending) return;
    const chat = getActiveChat(); if (!chat?.messages?.length) return;
    const lastIdx = chat.messages.length - 1;
    if (chat.messages[lastIdx].role !== "assistant" || chat.messages[lastIdx].type === "pdf") return;
    chat.messages[lastIdx].text = tNow().thinking;
    setComposerBusy(true); render();
    try { chat.messages[lastIdx].text = await askGemini(chat.messages.slice(0, lastIdx)); }
    catch (err) { chat.messages[lastIdx].text = `(${err.message})`; }
    finally { setComposerBusy(false); }
    saveChats(); render();
  }

  function renderWelcome() {
    const t = tNow();
    const card = Object.assign(document.createElement("div"), { className: "welcome-card" });
    card.innerHTML = `<h2>SSE AI</h2><p>${t.welcomeDesc}</p><div class="chips"><button type="button" class="chip" data-q="${uiLang === "en" ? "Who is Cristiano Ronaldo" : "من هو كريستيانو رونالدو"}">${uiLang === "en" ? "Cristiano Ronaldo" : "كريستيانو رونالدو"}</button><button type="button" class="chip" data-q="${uiLang === "en" ? "Who is Marwan Serry" : "من هو مروان سري"}">${uiLang === "en" ? "Marwan Serry" : "مروان سري"}</button></div>`;
    card.querySelectorAll(".chip").forEach((chip) => chip.addEventListener("click", () => { if (!isSending && promptInput) { promptInput.value = chip.dataset.q; chatForm?.requestSubmit?.(); } }));
    messagesEl?.appendChild(card);
  }

  function renderMessages() {
    if (!messagesEl) return;
    const t = tNow(), chat = getActiveChat();
    messagesEl.innerHTML = ""; messagesEl.prepend(pullIndicatorEl);
    if (!chat) return;
    if (chatTitleEl) chatTitleEl.textContent = isIncognito ? t.hiddenBadge : chat.title;
    if (!chat.messages.length) return renderWelcome();

    let lastUserIdx = -1;
    for (let i = chat.messages.length - 1; i >= 0; i--) if (chat.messages[i].role === "user" && chat.messages[i].type !== "pdf") { lastUserIdx = i; break; }

    chat.messages.forEach((m, idx) => {
      const div = Object.assign(document.createElement("div"), { className: `msg ${m.role}` });
      if (m.type === "pdf") {
        div.className = "msg assistant pdf-card";
        div.innerHTML = `<div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;"><span style="font-size:22px;">📕</span><div style="font-weight:700;font-size:14px;">${escapeHtml(m.title || t.pdfCardTitle)}</div></div><div style="display:flex;gap:8px;flex-wrap:wrap;"><button type="button" class="copy-code-btn pdf-open-btn">${t.openPdf}</button><button type="button" class="copy-code-btn pdf-dl-btn">${t.downloadPdf}</button></div>`;
        const snap = m.snapshot || chat.messages;
        div.querySelector(".pdf-open-btn").onclick = () => openPdfPreview(chat.title, snap);
        div.querySelector(".pdf-dl-btn").onclick = () => downloadPdfFile(chat.title, snap);
        messagesEl.appendChild(div); return;
      }
      if (m.role === "assistant") {
        if (m.text === FULL_I18N.ar.thinking || m.text === FULL_I18N.en.thinking) { div.innerHTML = `<div class="typing-dots"><span></span><span></span><span></span></div>`; messagesEl.appendChild(div); return; }
        const { html, codeBlocks } = renderMarkdown(m.text);
        div.innerHTML = html;
        const actions = Object.assign(document.createElement("div"), { className: "msg-actions" });
        const copyAll = Object.assign(document.createElement("button"), { type: "button", className: "msg-action-btn", textContent: t.copy });
        copyAll.onclick = async () => { try { await navigator.clipboard.writeText(m.text || ""); copyAll.textContent = tNow().copied; setTimeout(() => (copyAll.textContent = tNow().copy), 1400); } catch {} };
        const speakBtn = Object.assign(document.createElement("button"), { type: "button", className: "msg-action-btn", textContent: t.listen });
        speakBtn.onclick = () => speakText(m.text, speakBtn);
        const pdfOneBtn = Object.assign(document.createElement("button"), { type: "button", className: "msg-action-btn", textContent: t.pdfOne });
        pdfOneBtn.onclick = () => downloadPdfFile(chat.title || "SSE AI", [{ role: "assistant", text: m.text }]);
        actions.append(copyAll, speakBtn, pdfOneBtn);
        if (idx === chat.messages.length - 1) {
          const regenBtn = Object.assign(document.createElement("button"), { type: "button", className: "msg-action-btn", textContent: t.regen });
          regenBtn.onclick = regenerateLastAssistantReply; actions.appendChild(regenBtn);
        }
        div.appendChild(actions);
        div.querySelectorAll(".copy-code-btn[data-idx]").forEach((btn) => { btn.onclick = async () => { try { await navigator.clipboard.writeText(codeBlocks[Number(btn.dataset.idx)]?.code || ""); btn.textContent = tNow().copied; } catch {} }; });
      } else {
        if (m.media?.dataUrl) {
          const wrap = Object.assign(document.createElement("div"), { className: "msg-media" });
          wrap.style.marginTop = "0"; wrap.style.marginBottom = m.text ? "8px" : "0";
          if (m.media.mimeType?.startsWith("video/")) { const v = document.createElement("video"); v.src = m.media.dataUrl; v.controls = true; wrap.appendChild(v); }
          else if (m.media.mimeType?.startsWith("image/")) { const img = document.createElement("img"); img.src = m.media.dataUrl; wrap.appendChild(img); }
          else { const d = document.createElement("div"); d.textContent = `📎 ${m.media.name}`; wrap.appendChild(d); }
          div.appendChild(wrap);
        }
        if (m.text) { const tEl = document.createElement("div"); tEl.textContent = m.text; div.appendChild(tEl); }
        if (idx === lastUserIdx) {
          const editBtn = Object.assign(document.createElement("button"), { type: "button", className: "msg-action-btn", textContent: t.editLast });
          editBtn.style.marginTop = "8px";
          editBtn.onclick = async () => {
            if (isSending) return;
            const nextText = prompt(uiLang === "en" ? "Edit message:" : "عدّل الرسالة:", m.text || "");
            if (nextText === null || !nextText.trim()) return;
            m.text = nextText.trim(); chat.messages = chat.messages.slice(0, idx + 1);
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
    if (!attachmentPreviewEl) return;
    if (!pendingAttachment) return attachmentPreviewEl.classList.add("hidden");
    attachmentPreviewEl.classList.remove("hidden");
    attachmentPreviewEl.innerHTML = `<div class="attachment-info"><span>📎 ${escapeHtml(pendingAttachment.name)}</span></div><button type="button" id="removeAttachBtn" class="remove-attach-btn">${tNow().removeAttach}</button>`;
    $("removeAttachBtn")?.addEventListener("click", () => { pendingAttachment = null; renderAttachmentPreview(); syncComposerSubmitMode(); });
  }

  const liveBannerEl = Object.assign(document.createElement("div"), { className: "live-banner hidden" });
  const liveBannerText = document.createElement("span");
  const liveBannerStop = Object.assign(document.createElement("button"), { type: "button", className: "ctrl-chip" });
  liveBannerEl.append(liveBannerText, liveBannerStop);
  composerWrapEl?.insertBefore(liveBannerEl, composerWrapEl.firstChild);

  const liveWaveBtn = Object.assign(document.createElement("button"), { type: "button", className: "live-wave-btn", title: "Live", textContent: "〰️" });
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
      submitBtn.textContent = "↑"; submitBtn.classList.add("arrow-up");
      submitBtn.classList.toggle("hidden", !hasText && !isSending);
    }
    liveWaveBtn.classList.toggle("hidden", hasText || isSending);
    liveWaveBtn.classList.toggle("active", Boolean(isLiveMode));
  }

  const quickPromptsEl = Object.assign(document.createElement("div"), { className: "quick-prompts" });
  [
    { label: "لخّص", prefix: "لخّص الكلام ده في نقاط واضحة:\n" },
    { label: "صحّح الكود", prefix: "راجع الكود ده وصحّح أي أخطاء مع الشرح:\n" },
    { label: "حوّل لجدول", prefix: "رتّب المعلومات دي في جدول منظم:\n" },
    { label: "اشرح ببساطة", prefix: "اشرح ده بأسلوب بسيط ومباشر:\n" }
  ].forEach((act) => {
    const b = Object.assign(document.createElement("button"), { type: "button", className: "quick-prompt-btn", textContent: act.label });
    b.onclick = () => { if (!promptInput) return; const cur = promptInput.value.trim(); promptInput.value = cur ? `${act.prefix}${cur}` : act.prefix; promptInput.dispatchEvent(new Event("input")); promptInput.focus(); };
    quickPromptsEl.appendChild(b);
  });
  composerWrapEl?.insertBefore(quickPromptsEl, chatForm);

  const composerMetaEl = Object.assign(document.createElement("div"), { className: "composer-meta" });
  composerMetaEl.innerHTML = `<span id="wordCountLabel"></span><button type="button" id="clearDraftBtn" class="draft-clear-btn hidden"></button>`;
  composerWrapEl?.appendChild(composerMetaEl);
  const wordCountLabel = $("wordCountLabel"), clearDraftBtn = $("clearDraftBtn");

  function syncComposerMeta() {
    const val = promptInput?.value || "";
    const words = val.trim() ? val.trim().split(/\s+/).length : 0;
    if (wordCountLabel) wordCountLabel.textContent = tNow().wordsChars(words, val.length);
    if (clearDraftBtn) { clearDraftBtn.textContent = tNow().clearDraft; clearDraftBtn.classList.toggle("hidden", !val.length); }
    try { localStorage.setItem(DRAFT_KEY, val); } catch {}
  }
  clearDraftBtn?.addEventListener("click", () => { if (!promptInput) return; promptInput.value = ""; promptInput.style.height = "auto"; syncComposerMeta(); syncComposerSubmitMode(); });

  function applyFullLocalization() {
    const t = tNow();
    document.documentElement.lang = t.lang; document.documentElement.dir = t.dir;
    document.body.classList.toggle("theme-light", uiTheme === "light");
    if (newChatBtn) newChatBtn.textContent = t.newChat;
    const incLabel = incognitoBtn?.querySelectorAll("span")?.[1]; if (incLabel) incLabel.textContent = t.incognito;
    const secLabel = document.querySelector(".section-label"); if (secLabel) secLabel.textContent = t.chatsLabel;
    if (settingsMenuBtn) settingsMenuBtn.textContent = t.settings;
    if (clearAllBtn) clearAllBtn.textContent = t.clearAll;
    if (searchInputEl) searchInputEl.placeholder = t.searchPlaceholder;
    if (promptInput) promptInput.placeholder = t.placeholder;
    exportPdfBtn.textContent = t.exportPdf; exportTxtBtn.textContent = t.exportTxt;
    if (modeBadgeEl) modeBadgeEl.textContent = t.hiddenBadge;
    if (connStatusEl) connStatusEl.textContent = isSending ? t.sending : t.ready;
    const menuItems = attachMenuEl.querySelectorAll(".attach-item");
    if (menuItems[0]) menuItems[0].textContent = t.attachPhoto;
    if (menuItems[1]) menuItems[1].textContent = t.attachCamera;
    if (menuItems[2]) menuItems[2].textContent = t.attachDoc;
    const modalTitle = $("settingsModalTitle"); if (modalTitle) modalTitle.textContent = t.modalTitle;
    const fieldSpans = settingsModal?.querySelectorAll(".field span");
    if (fieldSpans?.[0]) fieldSpans[0].textContent = t.proxyLabel;
    if (fieldSpans?.[1]) fieldSpans[1].textContent = t.apiKeyLabel;
    if (resetModelCacheBtn) resetModelCacheBtn.textContent = t.resetCache;
    if (saveSettingsBtn) saveSettingsBtn.textContent = t.saveSettings;
    langBtn.textContent = t.langBtn;
    themeBtn.textContent = t.darkLabel; themeBtn.className = `theme-switch-btn ${uiTheme === "dark" ? "is-dark" : ""}`;
    personaBtn.textContent = voicePersona === "aisha" ? "🎙️ Aisha" : "🎙️ Saif"; personaBtn.classList.toggle("active", true);
    liveBtn.textContent = isLiveMode ? t.liveStop : t.liveStart; liveBtn.classList.toggle("live-active", isLiveMode);
    syncStyleButtons(); syncLiveBanner(); syncComposerSubmitMode(); syncComposerMeta();
  }

  function render() {
    const prevCount = messagesEl?.querySelectorAll(".msg").length || 0;
    renderHistory(); renderMessages(); renderAttachmentPreview(); updateStatus(); applyFullLocalization(); syncScrollNav();
    const nextCount = messagesEl?.querySelectorAll(".msg").length || 0;
    const nearBottom = messagesEl && (messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight < 140);
    if (nextCount > prevCount && !nearBottom) scrollDownBtn?.classList.add("pulse");
  }

  function buildContents(chatMessages) {
    return chatMessages.filter((m) => m.type !== "pdf").slice(-10).map((m) => {
      const parts = [];
      if (m.text) parts.push({ text: m.text });
      const isOversizedPdf = m.media?.mimeType === "application/pdf" && (m.media?.size || 0) > INLINE_PDF_SAFE_BYTES;
      if (m.media?.base64 && m.media?.mimeType && !isOversizedPdf) parts.push({ inlineData: { mimeType: m.media.mimeType, data: m.media.base64 } });
      else if (isOversizedPdf) parts.push({ text: `[تنبيه: الملف ${m.media.name} كبير جداً للإرسال المباشر.]` });
      return { role: m.role === "assistant" ? "model" : "user", parts: parts.length ? parts : [{ text: "حلل المرفق." }] };
    });
  }

  async function askGemini(chatMessages) {
    const proxyUrl = getProxyUrl();
    if (!proxyUrl) return uiLang === "en" ? "Add proxy URL in Settings." : "أضف رابط البروكسي من الإعدادات.";
    const contents = buildContents(chatMessages);
    const lastUserText = [...(chatMessages || [])].reverse().find((m) => m.role === "user")?.text || "";
    const activeLang = isLiveMode ? detectSpokenLanguage(lastUserText, uiLang) : uiLang;
    lastDetectedSpeechLang = activeLang;
    contents.unshift({ role: "user", parts: [{ text: activeLang === "en" ? "Reply naturally in English without translating or mentioning voice options." : "أجب طبيعياً بالعربية بدون ترجمة أو ذكر خيارات الأصوات." }] });
    const res = await fetch(proxyUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contents, responseStyle, lang: activeLang, voicePersona }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
    const reply = data?.text || "";
    if (isLiveMode && reply) speakWithPersona(reply, detectSpokenLanguage(reply, activeLang), () => { if (isLiveMode && recognition && !isSending) { recognition.lang = lastDetectedSpeechLang === "en" ? "en-US" : "ar-EG"; try { recognition.start(); } catch {} } });
    return reply || tNow().noReply;
  }

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null, isRecording = false, voiceBaseText = "", voiceFinalText = "";
  if (SpeechRecognition) {
    recognition = new SpeechRecognition();
    recognition.lang = uiLang === "en" ? "en-US" : "ar-EG";
    recognition.continuous = true; recognition.interimResults = true;
    recognition.onstart = () => { isRecording = true; voiceFinalText = ""; voiceBaseText = promptInput?.value.trim() || ""; voiceBtn?.classList.add("recording"); if (voiceBtn) voiceBtn.textContent = "⏹️"; };
    recognition.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) { const tr = e.results[i][0]?.transcript || ""; if (e.results[i].isFinal) voiceFinalText += `${tr} `; else interim += tr; }
      if (promptInput) { promptInput.value = `${voiceBaseText} ${voiceFinalText} ${interim}`.replace(/\s+/g, " ").trim(); promptInput.dispatchEvent(new Event("input")); }
      syncComposerSubmitMode();
      if (!isLiveMode || isSending || liveSpeaking) return;
      const latest = e.results?.[e.results.length - 1];
      const spoken = (promptInput?.value || "").trim();
      if (latest?.isFinal && spoken.length >= 2) { lastDetectedSpeechLang = detectSpokenLanguage(spoken, uiLang); syncLiveBanner(); try { recognition.stop(); } catch {} chatForm?.requestSubmit?.(); }
    };
    recognition.onerror = (e) => { if (e?.error === "no-speech" && isRecording) return; isRecording = false; voiceBtn?.classList.remove("recording"); if (voiceBtn) voiceBtn.textContent = "🎙️"; };
    recognition.onend = () => { if (isRecording) { try { recognition.start(); } catch { isRecording = false; voiceBtn?.classList.remove("recording"); if (voiceBtn) voiceBtn.textContent = "🎙️"; } return; } voiceBtn?.classList.remove("recording"); if (voiceBtn) voiceBtn.textContent = "🎙️"; };
  }

  function stopLiveSession() {
    isLiveMode = false; liveSpeaking = false;
    if (recognition && isRecording) { isRecording = false; try { recognition.stop(); } catch {} voiceBtn?.classList.remove("recording"); if (voiceBtn) voiceBtn.textContent = "🎙️"; }
    window.speechSynthesis?.cancel?.(); applyFullLocalization();
  }
  liveBannerStop.onclick = stopLiveSession;
  liveWaveBtn.onclick = () => {
    if (isLiveMode) return stopLiveSession();
    if (!recognition) return alert(uiLang === "en" ? "Speech recognition not supported." : "المتصفح لا يدعم التعرف على الصوت.");
    isLiveMode = true; lastDetectedSpeechLang = uiLang; recognition.lang = uiLang === "en" ? "en-US" : "ar-EG";
    applyFullLocalization(); try { recognition.start(); } catch {}
  };
  voiceBtn?.addEventListener("click", () => {
    if (!recognition) return alert(uiLang === "en" ? "Voice not supported." : "المتصفح لا يدعم الصوت.");
    if (isRecording) { isRecording = false; recognition.stop(); voiceBtn.classList.remove("recording"); voiceBtn.textContent = "🎙️"; }
    else { recognition.lang = uiLang === "en" ? "en-US" : "ar-EG"; try { recognition.start(); } catch {} }
  });

  function jumpToBottomWithFade() {
    if (!messagesEl) return;
    messagesEl.classList.remove("jump-fade"); void messagesEl.offsetWidth; messagesEl.classList.add("jump-fade");
    messagesEl.scrollTo({ top: messagesEl.scrollHeight, behavior: "smooth" });
  }

  promptInput?.addEventListener("input", () => {
    promptInput.style.height = "auto"; promptInput.style.height = `${Math.min(promptInput.scrollHeight, 160)}px`;
    syncComposerMeta(); syncComposerSubmitMode();
    if (messagesEl && messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight > 220) jumpToBottomWithFade();
  });
  promptInput?.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); chatForm?.requestSubmit?.(); } });

  chatForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (isSending) return;
    if (isRecording && recognition) { isRecording = false; recognition.stop(); voiceBtn?.classList.remove("recording"); if (voiceBtn) voiceBtn.textContent = "🎙️"; }
    const text = (promptInput?.value || "").trim();
    if (!text && !pendingAttachment) return;
    const chat = getActiveChat(); if (!chat) return;
    if (!isIncognito && !chat.messages.length) chat.title = (text || pendingAttachment.name).slice(0, 28);
    const wantsPdf = /بي\s*دي\s*إف|pdf/i.test(text);
    chat.messages.push({ role: "user", text: text || tNow().defaultAttachPrompt, media: pendingAttachment ? { ...pendingAttachment } : null });
    if (promptInput) { promptInput.value = ""; promptInput.style.height = "auto"; }
    pendingAttachment = null;
    try { localStorage.removeItem(DRAFT_KEY); } catch {}
    syncComposerMeta(); syncComposerSubmitMode(); saveChats(); setComposerBusy(true);
    const loadingMsg = { role: "assistant", text: tNow().thinking };
    chat.messages.push(loadingMsg); render(); jumpToBottomWithFade();
    try { loadingMsg.text = await askGemini(chat.messages.slice(0, -1)); if (wantsPdf) appendPdfCardToChat(chat, chat.title); }
    catch (err) { loadingMsg.text = `(${err.message})`; }
    finally { setComposerBusy(false); }
    saveChats(); render();
    setTimeout(() => { jumpToBottomWithFade(); promptInput?.focus?.(); }, 60);
  });

  langBtn.onclick = () => { uiLang = uiLang === "ar" ? "en" : "ar"; localStorage.setItem(UI_LANG_KEY, uiLang); lastDetectedSpeechLang = uiLang; render(); };
  themeBtn.onclick = () => { uiTheme = uiTheme === "dark" ? "light" : "dark"; localStorage.setItem(THEME_KEY, uiTheme); applyFullLocalization(); };
  personaBtn.onclick = () => { voicePersona = voicePersona === "saif" ? "aisha" : "saif"; localStorage.setItem(VOICE_PERSONA_KEY, voicePersona); applyFullLocalization(); showToast(voicePersona === "aisha" ? "Aisha" : "Saif"); };

  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); sidebarEl?.classList.remove("collapsed"); searchInputEl.focus(); }
    else if (e.altKey && e.key.toLowerCase() === "n") { e.preventDefault(); createNewChat(true, false); showToast(tNow().newChatToast); }
    else if (e.key === "Escape") { attachMenuEl.classList.add("hidden"); settingsModal?.classList.add("hidden"); closeMobileSidebar(); window.speechSynthesis?.cancel?.(); }
  });

  newChatBtn?.addEventListener("click", () => createNewChat(true, false));
  incognitoBtn?.addEventListener("click", () => { isIncognito = !isIncognito; incognitoChat = { id: "incognito", title: tNow().hiddenBadge, messages: [] }; render(); closeMobileSidebar(); });
  clearAllBtn?.addEventListener("click", () => { if (confirm(uiLang === "en" ? "Clear all chats?" : "مسح كل المحادثات؟")) { chats = []; activeChatId = null; saveChats(); createNewChat(true, false); } });
  menuToggleBtn?.addEventListener("click", () => sidebarEl?.classList.toggle("collapsed"));
  mobileMenuBtn?.addEventListener("click", () => { sidebarEl?.classList.add("open"); backdropEl?.classList.add("open"); });
  backdropEl?.addEventListener("click", closeMobileSidebar);
  settingsMenuBtn?.addEventListener("click", () => { if (proxyInput) proxyInput.value = localStorage.getItem(PROXY_URL_STORAGE) || ""; if (apiKeyInput) apiKeyInput.value = localStorage.getItem(API_KEY_STORAGE) || ""; settingsModal?.classList.remove("hidden"); });
  closeSettingsBtn?.addEventListener("click", () => settingsModal?.classList.add("hidden"));
  resetModelCacheBtn?.addEventListener("click", () => { localStorage.removeItem(MODEL_CACHE_KEY); alert(uiLang === "en" ? "Cache cleared." : "تم مسح الكاش."); });
  saveSettingsBtn?.addEventListener("click", () => { localStorage.setItem(PROXY_URL_STORAGE, (proxyInput?.value || "").trim()); localStorage.setItem(API_KEY_STORAGE, (apiKeyInput?.value || "").trim()); settingsModal?.classList.add("hidden"); updateStatus(); });

  createNewChat(true, false);
  const savedDraft = localStorage.getItem(DRAFT_KEY);
  if (savedDraft && promptInput && !promptInput.value) { promptInput.value = savedDraft; promptInput.dispatchEvent(new Event("input")); }
  applyFullLocalization();
})();