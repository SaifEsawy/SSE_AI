const STORAGE_KEY = "sse_ai_chats_v1";
const API_KEY_STORAGE = "sse_ai_gemini_key_v1";
const MODEL_CACHE_KEY = "sse_ai_gemini_model_v2";

let chats = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
let activeChatId = chats[0]?.id || null;

const messagesEl = document.getElementById("messages");
const historyListEl = document.getElementById("historyList");
const chatTitleEl = document.getElementById("chatTitle");
const chatForm = document.getElementById("chatForm");
const promptInput = document.getElementById("promptInput");
const newChatBtn = document.getElementById("newChatBtn");
const clearAllBtn = document.getElementById("clearAllBtn");
const apiSettingsBtn = document.getElementById("apiSettingsBtn");

function saveChats() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(chats));
}

function createNewChat() {
  const id = Date.now().toString();
  const chat = {
    id,
    title: "محادثة جديدة",
    messages: [
      {
        role: "assistant",
        text: "أهلاً بك يا سيف في SSE AI. اكتب سؤالك أو اضغط (إعداد API Key) لربط الذكاء الاصطناعي الحقيقي."
      }
    ]
  };
  chats.unshift(chat);
  activeChatId = id;
  saveChats();
  render();
}

function getActiveChat() {
  return chats.find((c) => c.id === activeChatId) || null;
}

function renderHistory() {
  historyListEl.innerHTML = "";
  chats.forEach((chat) => {
    const div = document.createElement("div");
    div.className = `history-item ${chat.id === activeChatId ? "active" : ""}`;
    div.textContent = chat.title;
    div.onclick = () => {
      activeChatId = chat.id;
      render();
    };
    historyListEl.appendChild(div);
  });
}

function renderMessages() {
  const chat = getActiveChat();
  messagesEl.innerHTML = "";
  if (!chat) return;
  chatTitleEl.textContent = chat.title;

  chat.messages.forEach((m) => {
    const div = document.createElement("div");
    div.className = `msg ${m.role}`;
    div.textContent = m.text;
    messagesEl.appendChild(div);
  });
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function render() {
  renderHistory();
  renderMessages();
}

function buildContents(chatMessages) {
  return chatMessages
    .filter((m, idx) => !(idx === 0 && m.role === "assistant"))
    .slice(-12)
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.text }]
    }));
}

async function resolveModel(apiKey, forceRefresh = false) {
  if (!forceRefresh) {
    const cached = localStorage.getItem(MODEL_CACHE_KEY);
    if (cached) return cached;
  }

  const listUrl = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(listUrl);
  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(`HTTP ${res.status}: ${errJson?.error?.message || "تعذر جلب قائمة الموديلات"}`);
  }

  const data = await res.json();
  const models = Array.isArray(data?.models) ? data.models : [];
  const supported = models
    .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes("generateContent"))
    .map((m) => (m.name || "").replace(/^models\//, ""));

  if (!supported.length) {
    throw new Error("لا يوجد موديل متاح لهذا المفتاح يدعم generateContent.");
  }

  const preferred = [
    "gemini-3.5-flash-lite",
    "gemini-3-flash-preview",
    "gemini-2.5-flash-lite",
    "gemini-2.0-flash-lite"
  ];

  const chosen =
    preferred.find((p) => supported.includes(p)) ||
    supported.find((name) => name.includes("flash-lite")) ||
    supported.find((name) => name.includes("flash")) ||
    supported[0];

  localStorage.setItem(MODEL_CACHE_KEY, chosen);
  return chosen;
}

async function askGemini(chatMessages) {
  const apiKey = (localStorage.getItem(API_KEY_STORAGE) || "").trim();
  if (!apiKey) {
    return "الواجهة شغالة تمام! لسه ما أضفتش Gemini API Key. اضغط على (إعداد API Key) فوق عشان أرد عليك فعلياً.";
  }

  const contents = buildContents(chatMessages);
  let model = await resolveModel(apiKey, false);

  for (let attempt = 0; attempt < 2; attempt++) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents })
    });

    if (res.ok) {
      const data = await res.json();
      return (
        data?.candidates?.[0]?.content?.parts?.[0]?.text ||
        "لم أتمكن من استخراج رد واضح."
      );
    }

    const errJson = await res.json().catch(() => ({}));
    const detail = errJson?.error?.message || "";

    if (res.status === 404 && attempt === 0) {
      localStorage.removeItem(MODEL_CACHE_KEY);
      model = await resolveModel(apiKey, true);
      continue;
    }

    throw new Error(`HTTP ${res.status}${detail ? `: ${detail}` : ""}`);
  }
}

chatForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = promptInput.value.trim();
  if (!text) return;

  const chat = getActiveChat();
  if (!chat) return;

  if (chat.messages.length === 1 && chat.title === "محادثة جديدة") {
    chat.title = text.slice(0, 28);
  }

  chat.messages.push({ role: "user", text });
  promptInput.value = "";
  saveChats();
  render();

  const loadingMsg = { role: "assistant", text: "جاري التفكير..." };
  chat.messages.push(loadingMsg);
  render();

  try {
    const reply = await askGemini(chat.messages.slice(0, -1));
    loadingMsg.text = reply;
  } catch (err) {
    loadingMsg.text = `حصل خطأ في الاتصال بالـ API (${err.message}). تأكد من صحة المفتاح.`;
  }

  saveChats();
  render();
});

newChatBtn.onclick = createNewChat;

clearAllBtn.onclick = () => {
  chats = [];
  activeChatId = null;
  saveChats();
  createNewChat();
};

apiSettingsBtn.onclick = () => {
  const current = localStorage.getItem(API_KEY_STORAGE) || "";
  const next = prompt("أدخل Gemini API Key (سيُحفظ محلياً في متصفحك فقط):", current);
  if (next !== null) {
    localStorage.setItem(API_KEY_STORAGE, next.trim());
    localStorage.removeItem(MODEL_CACHE_KEY);
    alert("تم حفظ المفتاح.");
  }
};

if (!activeChatId) {
  createNewChat();
} else {
  render();
}