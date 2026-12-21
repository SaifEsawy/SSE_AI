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

const settingsModal = document.getElementById("settingsModal");
const closeSettingsBtn = document.getElementById("closeSettingsBtn");
const proxyInput = document.getElementById("proxyInput");
const apiKeyInput = document.getElementById("apiKeyInput");
const resetModelCacheBtn = document.getElementById("resetModelCacheBtn");
const saveSettingsBtn = document.getElementById("saveSettingsBtn");

// --- عناصر إضافية: خيارات الأسلوب + قائمة (+) + تصدير PDF ---
const topbarEl = chatTitleEl?.closest(".topbar");
const styleBarEl = document.createElement("div");
styleBarEl.className = "style-bar";
styleBarEl.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;padding:6px 12px;border-bottom:1px solid var(--border,#333);";
const STYLES = [
  { id: "adaptive", label: "متكيف" },
  { id: "short", label: "مختصر" },
  { id: "detailed", label: "مفصل" },
  { id: "deep", label: "شرح عميق" }
];
STYLES.forEach((s) => {
  const b = document.createElement("button");
  b.type = "button";
  b.dataset.style = s.id;
  b.textContent = s.label;
  b.style.cssText = "padding:4px 10px;border-radius:999px;border:1px solid #444;background:transparent;color:inherit;cursor:pointer;font-size:12px;";
  b.onclick = () => {
    responseStyle = s.id;
    localStorage.setItem(STYLE_STORAGE, responseStyle);
    syncStyleButtons();
  };
  styleBarEl.appendChild(b);
});
messagesEl?.parentElement?.insertBefore(styleBarEl, messagesEl);

function syncStyleButtons() {
  styleBarEl.querySelectorAll("button").forEach((btn) => {
    const active = btn.dataset.style === responseStyle;
    btn.style.background = active ? "#2563eb" : "transparent";
    btn.style.borderColor = active ? "#2563eb" : "#444";
    btn.style.color = active ? "#fff" : "inherit";
  });
}

const exportPdfBtn = document.createElement("button");
exportPdfBtn.type = "button";
exportPdfBtn.textContent = "PDF";
exportPdfBtn.title = "تصدير المحادثة PDF";
exportPdfBtn.style.cssText = "padding:4px 10px;border-radius:8px;border:1px solid #444;background:transparent;color:inherit;cursor:pointer;margin-inline-start:8px;";
topbarEl?.querySelector(".topbar-actions")?.prepend(exportPdfBtn);

// مدخلات منفصلة للصور والكاميرا والملفات
const photoInput = document.createElement("input");
photoInput.type = "file";
photoInput.accept = "image/*";
photoInput.className = "hidden";

const cameraInput = document.createElement("input");
cameraInput.type = "file";
cameraInput.accept = "image/*";
cameraInput.capture = "environment";
cameraInput.className = "hidden";

const docInput = document.createElement("input");
docInput.type = "file";
docInput.accept = ".pdf,.txt,.md,.csv,.json,.doc,.docx,application/pdf,text/*";
docInput.className = "hidden";
document.body.append(photoInput, cameraInput, docInput);

attachBtn.textContent = "+";
attachBtn.title = "إضافة مرفق";

const attachMenuEl = document.createElement("div");
attachMenuEl.className = "hidden";
attachMenuEl.style.cssText =
  "position:fixed;bottom:76px;inset-inline-start:16px;z-index:50;display:flex;flex-direction:column;gap:6px;background:#18181b;border:1px solid #3f3f46;border-radius:12px;padding:8px;box-shadow:0 8px 24px rgba(0,0,0,.4);";
attachMenuEl.innerHTML = `
  <button type="button" data-pick="photo" style="text-align:right;padding:8px 12px;border:0;background:transparent;color:#fff;cursor:pointer;border-radius:8px;">🖼️ رفع صورة</button>
  <button type="button" data-pick="camera" style="text-align:right;padding:8px 12px;border:0;background:transparent;color:#fff;cursor:pointer;border-radius:8px;">📷 تصوير من الكاميرا</button>
  <button type="button" data-pick="doc" style="text-align:right;padding:8px 12px;border:0;background:transparent;color:#fff;cursor:pointer;border-radius:8px;">📄 رفع ملف</button>
`;
document.body.appendChild(attachMenuEl);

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
attachMenuEl.querySelectorAll("button").forEach((btn) => {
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
    window
      .html2pdf()
      .set({
        margin: [10, 10, 10, 10],
        filename: fileName,
        image: { type: "jpeg", quality: 0.96 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: "mm", format: "a4", orientation: "portrait" }
      })
      .from(container)
      .save();
    return;
  }

  const win = window.open("", "_blank");
  if (!win) {
    alert("اسمح بفتح النوافذ المنبثقة لتصدير PDF.");
    return;
  }
  win.document.write(
    `<html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>${safeTitle}</title><style>body{font-family:Tahoma,Arial,sans-serif;padding:24px;color:#111;}h1{font-size:20px;margin-bottom:16px;}</style></head><body>${container.outerHTML}<script>window.onload=()=>window.print();</script></body></html>`
  );
  win.document.close();
}

exportPdfBtn.onclick = () => {
  const chat = getActiveChat();
  exportChatToPdf(chat?.title || "محادثة SSE AI", chat?.messages || []);
};

function getProxyUrl() {
  return (localStorage.getItem(PROXY_URL_STORAGE) || DEFAULT_PROXY_URL || "").trim();
}

function updateStatus() {
  modeBadgeEl.classList.toggle("hidden", !isIncognito);
  incognitoBtn.classList.toggle("active", isIncognito);
  syncStyleButtons();

  if (isSending) connStatusEl.textContent = "جاري الإرسال...";
  else if (getProxyUrl()) connStatusEl.textContent = "جاهز تلقائياً";
  else if ((localStorage.getItem(API_KEY_STORAGE) || "").trim()) connStatusEl.textContent = "مفتاح محلي";
  else connStatusEl.textContent = "يحتاج إعداد";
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
  try {
    const nonEmptyChats = chats.filter((c) => Array.isArray(c.messages) && c.messages.length > 0);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nonEmptyChats));
  } catch {}
}

function closeMobileSidebar() {
  sidebarEl.classList.remove("open");
  backdropEl.classList.remove("open");
}

function getActiveChat() {
  if (isIncognito) {
    if (!incognitoChat) incognitoChat = { id: "incognito", title: "محادثة مخفية", messages: [] };
    return incognitoChat;
  }
  return chats.find((c) => c.id === activeChatId) || null;
}

function createNewChat(forceNormal = true, shouldSave = true) {
  if (forceNormal) isIncognito = false;
  const chat = { id: Date.now().toString(), title: "محادثة جديدة", messages: [] };
  chats.unshift(chat);
  activeChatId = chat.id;
  if (shouldSave) saveChats();
  render();
  closeMobileSidebar();
}

function formatInline(text) {
  return text
    .split(/(`[^`\n]+`)/g)
    .map((part) => {
      if (part.startsWith("`") && part.endsWith("`")) {
        return `<code class="inline-code">${escapeHtml(part.slice(1, -1))}</code>`;
      }
      return escapeHtml(part).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    })
    .join("");
}

function renderMarkdown(rawText) {
  const normalized = String(rawText || "").replace(/\r\n/g, "\n");
  const codeBlocks = [];
  const placeholderText = normalized.replace(/```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push({ lang: (lang || "code").trim(), code: code.replace(/\n$/, "") });
    return `@@CODE_${idx}@@`;
  });

  let html = "";
  let inList = false;
  const closeList = () => {
    if (inList) {
      html += "</ul>";
      inList = false;
    }
  };

  for (const line of placeholderText.split("\n")) {
    const trimmed = line.trim();
    const codeMatch = trimmed.match(/^@@CODE_(\d+)@@$/);
    if (codeMatch) {
      closeList();
      const blk = codeBlocks[Number(codeMatch[1])];
      html += `
        <div class="code-block">
          <div class="code-header">
            <span>${escapeHtml(blk.lang)}</span>
            <button type="button" class="copy-code-btn" data-idx="${codeMatch[1]}">نسخ</button>
          </div>
          <pre><code>${escapeHtml(blk.code)}</code></pre>
        </div>`;
      continue;
    }
    if (!trimmed) {
      closeList();
      continue;
    }
    const hMatch = trimmed.match(/^(#{1,3})\s+(.*)$/);
    if (hMatch) {
      closeList();
      html += `<div class="md-h">${formatInline(hMatch[2])}</div>`;
      continue;
    }
    const liMatch = trimmed.match(/^[-*]\s+(.*)$/);
    if (liMatch) {
      if (!inList) {
        html += '<ul class="md-list">';
        inList = true;
      }
      html += `<li>${formatInline(liMatch[1])}</li>`;
      continue;
    }
    closeList();
    html += `<p class="md-p">${formatInline(line)}</p>`;
  }
  closeList();
  return { html, codeBlocks };
}

function renderHistory() {
  historyListEl.innerHTML = "";
  chats
    .filter((chat) => chat.id === activeChatId || (Array.isArray(chat.messages) && chat.messages.length > 0))
    .forEach((chat) => {
      const row = document.createElement("div");
      row.className = `history-row ${!isIncognito && chat.id === activeChatId ? "active" : ""}`;
      const title = document.createElement("span");
      title.className = "history-title";
      title.textContent = chat.title;
      title.onclick = () => {
        isIncognito = false;
        activeChatId = chat.id;
        render();
        closeMobileSidebar();
      };
      const actions = document.createElement("div");
      actions.className = "history-actions";
      const renameBtn = document.createElement("button");
      renameBtn.type = "button";
      renameBtn.className = "mini-btn";
      renameBtn.textContent = "✏️";
      renameBtn.onclick = (e) => {
        e.stopPropagation();
        const next = prompt("اسم المحادثة الجديد:", chat.title);
        if (next && next.trim()) {
          chat.title = next.trim();
          saveChats();
          renderHistory();
          if (!isIncognito && chat.id === activeChatId) chatTitleEl.textContent = chat.title;
        }
      };
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "mini-btn";
      delBtn.textContent = "🗑️";
      delBtn.onclick = (e) => {
        e.stopPropagation();
        chats = chats.filter((c) => c.id !== chat.id);
        if (activeChatId === chat.id) activeChatId = null;
        saveChats();
        if (!activeChatId && !isIncognito) createNewChat(true, false);
        else render();
      };
      actions.append(renameBtn, delBtn);
      row.append(title, actions);
      historyListEl.appendChild(row);
    });
}

function renderWelcome() {
  const card = document.createElement("div");
  card.className = "welcome-card";
  card.innerHTML = `
    <h2>مرحباً بك في SSE AI</h2>
    <p style="color:var(--muted)">اختر أسلوب الرد بالأعلى، اضغط + لرفع صورة/كاميرا/ملف، أو 🎙️ للصوت.</p>
    <div class="chips">
      <button type="button" class="chip" data-q="من هو كريستيانو رونالدو">كريستيانو رونالدو</button>
      <button type="button" class="chip" data-q="من هو مروان سري">مروان سري</button>
      <button type="button" class="chip" data-q="لخص لي قوانين نيوتن في نقاط">ملخص فيزياء</button>
    </div>
  `;
  card.querySelectorAll(".chip").forEach((chip) => {
    chip.onclick = () => {
      if (isSending) return;
      promptInput.value = chip.getAttribute("data-q");
      promptInput.dispatchEvent(new Event("input"));
      chatForm.requestSubmit();
    };
  });
  messagesEl.appendChild(card);
}

function renderMessages() {
  const chat = getActiveChat();
  messagesEl.innerHTML = "";
  if (!chat) return;
  chatTitleEl.textContent = isIncognito ? "محادثة مخفية" : chat.title;
  if (!chat.messages.length) {
    renderWelcome();
    return;
  }
  chat.messages.forEach((m) => {
    const div = document.createElement("div");
    div.className = `msg ${m.role}`;
    if (m.role === "assistant") {
      const { html, codeBlocks } = renderMarkdown(m.text);
      div.innerHTML = html;
      div.querySelectorAll(".copy-code-btn").forEach((btn) => {
        btn.onclick = async () => {
          const code = codeBlocks[Number(btn.dataset.idx)]?.code || "";
          try {
            await navigator.clipboard.writeText(code);
            btn.textContent = "تم النسخ";
            setTimeout(() => (btn.textContent = "نسخ"), 1400);
          } catch {
            btn.textContent = "تعذر النسخ";
          }
        };
      });
    } else {
      if (m.text) {
        const t = document.createElement("div");
        t.textContent = m.text;
        div.appendChild(t);
      }
      if (m.media?.dataUrl) {
        const wrap = document.createElement("div");
        wrap.className = "msg-media";
        if (m.media.mimeType.startsWith("video/")) {
          const v = document.createElement("video");
          v.src = m.media.dataUrl;
          v.controls = true;
          wrap.appendChild(v);
        } else if (m.media.mimeType.startsWith("image/")) {
          const img = document.createElement("img");
          img.src = m.media.dataUrl;
          wrap.appendChild(img);
        } else {
          const d = document.createElement("div");
          d.textContent = `📎 ${m.media.name}`;
          wrap.appendChild(d);
        }
        div.appendChild(wrap);
      }
    }
    messagesEl.appendChild(div);
  });
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function renderAttachmentPreview() {
  if (!pendingAttachment) {
    attachmentPreviewEl.classList.add("hidden");
    attachmentPreviewEl.innerHTML = "";
    return;
  }
  attachmentPreviewEl.classList.remove("hidden");
  const isVideo = pendingAttachment.mimeType.startsWith("video/");
  const isImage = pendingAttachment.mimeType.startsWith("image/");
  const tag = isVideo
    ? `<video src="${pendingAttachment.dataUrl}" muted></video>`
    : isImage
      ? `<img src="${pendingAttachment.dataUrl}" alt="معاينة" />`
      : `<span>📄</span>`;
  attachmentPreviewEl.innerHTML = `
    <div class="attachment-info">${tag}<span>${escapeHtml(pendingAttachment.name)}</span></div>
    <button type="button" id="removeAttachBtn" class="remove-attach-btn">إزالة</button>
  `;
  document.getElementById("removeAttachBtn").onclick = () => {
    pendingAttachment = null;
    renderAttachmentPreview();
  };
}

function render() {
  renderHistory();
  renderMessages();
  renderAttachmentPreview();
  updateStatus();
}

function buildContents(chatMessages) {
  return chatMessages.slice(-10).map((m) => {
    const parts = [];
    if (m.text) parts.push({ text: m.text });
    if (m.media?.base64 && m.media?.mimeType) {
      parts.push({ inlineData: { mimeType: m.media.mimeType, data: m.media.base64 } });
    }
    return {
      role: m.role === "assistant" ? "model" : "user",
      parts: parts.length ? parts : [{ text: "حلل المرفق." }]
    };
  });
}

async function resolveModel(apiKey, forceRefresh = false) {
  if (!forceRefresh) {
    const cached = localStorage.getItem(MODEL_CACHE_KEY);
    if (cached) return cached;
  }
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const supported = (data?.models || [])
    .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
    .map((m) => (m.name || "").replace(/^models\//, ""));
  if (!supported.length) throw new Error("لا يوجد موديل متاح.");
  const preferred = ["gemini-3.5-flash-lite", "gemini-3-flash-preview", "gemini-2.5-flash-lite", "gemini-2.0-flash-lite"];
  const chosen = preferred.find((p) => supported.includes(p)) || supported.find((n) => n.includes("flash-lite")) || supported[0];
  localStorage.setItem(MODEL_CACHE_KEY, chosen);
  return chosen;
}

async function askGemini(chatMessages) {
  const contents = buildContents(chatMessages);
  const proxyUrl = getProxyUrl();

  if (proxyUrl) {
    const res = await fetch(proxyUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents, responseStyle })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
    return data?.text || data?.candidates?.[0]?.content?.parts?.[0]?.text || "لم أتمكن من استخراج رد.";
  }

  const apiKey = (localStorage.getItem(API_KEY_STORAGE) || "").trim();
  if (!apiKey) {
    return "افتح (الإعدادات) من القائمة الجانبية لإضافة رابط البروكسي السري أو مفتاح Gemini API للتجربة المحلية.";
  }

  let model = await resolveModel(apiKey, false);
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents })
      }
    );
    const data = await res.json().catch(() => ({}));
    if (res.ok) return data?.candidates?.[0]?.content?.parts?.[0]?.text || "لم أتمكن من استخراج رد.";
    if (res.status === 404 && attempt === 0) {
      localStorage.removeItem(MODEL_CACHE_KEY);
      model = await resolveModel(apiKey, true);
      continue;
    }
    throw new Error(data?.error?.message || `HTTP ${res.status}`);
  }
}

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;
let isRecording = false;
if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.lang = "ar-EG";
  recognition.onstart = () => {
    isRecording = true;
    voiceBtn.classList.add("recording");
    voiceBtn.textContent = "⏹️";
  };
  recognition.onresult = (e) => {
    const t = e.results?.[0]?.[0]?.transcript || "";
    if (t) {
      promptInput.value = promptInput.value ? `${promptInput.value} ${t}` : t;
      promptInput.dispatchEvent(new Event("input"));
    }
  };
  recognition.onerror = () => alert("تعذر الوصول للميكروفون.");
  recognition.onend = () => {
    isRecording = false;
    voiceBtn.classList.remove("recording");
    voiceBtn.textContent = "🎙️";
  };
}
voiceBtn.onclick = () => {
  if (!recognition) return alert("المتصفح لا يدعم الصوت المباشر.");
  isRecording ? recognition.stop() : recognition.start();
};

promptInput.addEventListener("input", () => {
  promptInput.style.height = "auto";
  promptInput.style.height = `${Math.min(promptInput.scrollHeight, 160)}px`;
});
promptInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    chatForm.requestSubmit();
  }
});

chatForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (isSending) return;
  const text = promptInput.value.trim();
  if (!text && !pendingAttachment) return;

  const chat = getActiveChat();
  if (!chat) return;

  if (!isIncognito && chat.messages.length === 0 && chat.title === "محادثة جديدة") {
    chat.title = (text || pendingAttachment.name).slice(0, 28);
  }

  const wantsPdf = /بي\s*دي\s*إف|pdf/i.test(text);

  chat.messages.push({
    role: "user",
    text: text || (pendingAttachment.mimeType.startsWith("video/") ? "اشرح الفيديو ده." : "اشرح المرفق ده."),
    media: pendingAttachment ? { ...pendingAttachment } : null
  });

  promptInput.value = "";
  promptInput.style.height = "auto";
  pendingAttachment = null;
  saveChats();
  setComposerBusy(true);
  render();

  const loadingMsg = { role: "assistant", text: "جاري التفكير..." };
  chat.messages.push(loadingMsg);
  render();

  try {
    loadingMsg.text = await askGemini(chat.messages.slice(0, -1));
    if (wantsPdf) {
      exportChatToPdf(chat.title, chat.messages);
    }
  } catch (err) {
    loadingMsg.text = `تعذر الاتصال (${err.message}).`;
  } finally {
    setComposerBusy(false);
  }
  saveChats();
  render();
});

newChatBtn.onclick = () => createNewChat(true, false);
incognitoBtn.onclick = () => {
  isIncognito = !isIncognito;
  incognitoChat = { id: "incognito", title: "محادثة مخفية", messages: [] };
  render();
  closeMobileSidebar();
};
clearAllBtn.onclick = () => {
  if (!confirm("مسح كل المحادثات المحفوظة؟")) return;
  chats = [];
  activeChatId = null;
  saveChats();
  createNewChat(true, false);
};

menuToggleBtn.onclick = () => sidebarEl.classList.toggle("collapsed");
mobileMenuBtn.onclick = () => {
  sidebarEl.classList.add("open");
  backdropEl.classList.add("open");
};
backdropEl.onclick = closeMobileSidebar;

settingsMenuBtn.onclick = () => {
  proxyInput.value = localStorage.getItem(PROXY_URL_STORAGE) || "";
  apiKeyInput.value = localStorage.getItem(API_KEY_STORAGE) || "";
  settingsModal.classList.remove("hidden");
};
closeSettingsBtn.onclick = () => settingsModal.classList.add("hidden");
resetModelCacheBtn.onclick = () => {
  localStorage.removeItem(MODEL_CACHE_KEY);
  alert("تم مسح كاش الموديل.");
};
saveSettingsBtn.onclick = () => {
  localStorage.setItem(PROXY_URL_STORAGE, proxyInput.value.trim());
  localStorage.setItem(API_KEY_STORAGE, apiKeyInput.value.trim());
  localStorage.removeItem(MODEL_CACHE_KEY);
  settingsModal.classList.add("hidden");
  updateStatus();
};

createNewChat(true, false);