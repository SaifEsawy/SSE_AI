const DEFAULT_TEXT_MODELS = [
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite",
  "gemini-2.5-flash"
];

const DEFAULT_IMAGE_MODELS = [
  "gemini-2.5-flash-image"
];

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, x-goog-api-key"
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...CORS_HEADERS
    }
  });
}

function needsWebSearch(contents = [], explicitFlag = false) {
  if (explicitFlag === true) return true;
  if (explicitFlag === false) return false;

  const lastUser = [...contents].reverse().find((m) => m?.role === "user");
  const text = (lastUser?.parts || [])
    .map((p) => p?.text || "")
    .join(" ")
    .toLowerCase();

  const keywords = [
    "سعر", "اسعار", "أسعار", "بكام", "مصر", "جنيه", "دولار", "ذهب", "سوق",
    "مقارنة", "مراجعة", "مراجعات", "أخبار", "اخبار", "اليوم", "2026",
    "price", "prices", "cost", "review", "reviews", "vs", "latest", "news", "today"
  ];
  return keywords.some((k) => text.includes(k));
}

function extractSources(candidate) {
  const chunks = candidate?.groundingMetadata?.groundingChunks || [];
  const seen = new Set();
  const sources = [];

  for (const ch of chunks) {
    const uri = ch?.web?.uri || ch?.retrievedContext?.uri || "";
    const title = ch?.web?.title || ch?.retrievedContext?.title || uri;
    if (!uri || seen.has(uri)) continue;
    seen.add(uri);
    sources.push({ title, url: uri });
  }
  return sources;
}

function extractTextFromGeminiResponse(data) {
  const parts = data?.candidates?.[0]?.content?.parts || [];
  return parts
    .map((p) => (typeof p?.text === "string" ? p.text : ""))
    .filter(Boolean)
    .join("\n")
    .trim();
}

function extractImageFromGeminiResponse(data) {
  const parts = data?.candidates?.[0]?.content?.parts || [];
  let text = "";
  let base64 = "";
  let mimeType = "image/png";

  for (const p of parts) {
    if (typeof p?.text === "string" && p.text.trim()) {
      text += (text ? "\n" : "") + p.text.trim();
    }
    const inline = p?.inlineData || p?.inline_data;
    if (inline?.data) {
      base64 = inline.data;
      mimeType = inline.mimeType || inline.mime_type || "image/png";
    }
  }
  return { text, base64, mimeType };
}

function buildStyleInstruction(responseStyle, lang) {
  const isEn = lang === "en";
  switch (responseStyle) {
    case "short":
      return isEn
        ? "Be concise and direct. Use short bullets."
        : "كن مختصراً ومباشراً جداً، واكتب نقاطاً قصيرة بدون حشو.";
    case "detailed":
      return isEn
        ? "Provide a structured, thorough answer with examples."
        : "قدّم شرحاً منظماً ومفصلاً مع أمثلة عملية.";
    case "deep":
      return isEn
        ? "Provide an engineering-grade deep explanation with formulas, trade-offs, and edge cases."
        : "قدّم شرحاً هندسياً عميقاً يشمل القوانين، البدائل، والحالات الحدية.";
    default:
      return isEn
        ? "Adapt depth to the question clearly."
        : "كيّف مستوى التفاصيل حسب طبيعة السؤال بوضوح.";
  }
}

async function callGeminiGenerateContent({ apiKey, model, contents, useSearch, generationConfig }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const body = {
    contents,
    generationConfig: generationConfig || {
      temperature: 0.5,
      maxOutputTokens: 4096
    }
  };

  if (useSearch) {
    body.tools = [{ google_search: {} }];
  }

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `Gemini HTTP ${res.status}`;
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return data;
}

async function handleTextRequest(body, apiKey) {
  const rawContents = Array.isArray(body?.contents) ? body.contents : [];
  if (!rawContents.length) {
    return jsonResponse({ error: "contents مطلوب." }, 400);
  }

  const lang = body?.lang === "en" ? "en" : "ar";
  const styleHint = buildStyleInstruction(body?.responseStyle, lang);
  const contents = [
    { role: "user", parts: [{ text: styleHint }] },
    ...rawContents
  ];

  const wantSearch = needsWebSearch(rawContents, body?.enableSearch);
  const models = DEFAULT_TEXT_MODELS;

  let lastError = null;
  let usedFallbackWithoutSearch = false;

  for (const model of models) {
    if (wantSearch) {
      try {
        const data = await callGeminiGenerateContent({
          apiKey,
          model,
          contents,
          useSearch: true
        });
        const candidate = data?.candidates?.[0];
        const text = extractTextFromGeminiResponse(data);
        const sources = extractSources(candidate);
        if (text || sources.length) {
          return jsonResponse({
            text,
            sources,
            model,
            grounded: true
          });
        }
      } catch (err) {
        lastError = err;
        usedFallbackWithoutSearch = true;
      }
    }

    try {
      const data = await callGeminiGenerateContent({
        apiKey,
        model,
        contents,
        useSearch: false
      });
      const text = extractTextFromGeminiResponse(data);
      if (text) {
        const note = wantSearch && usedFallbackWithoutSearch
          ? (lang === "en"
            ? "\n\n*(Note: Live web search quota was hit; answer generated without live grounding.)*"
            : "\n\n*(تنبيه: كوتة البحث الحي وصلت للحد الأقصى؛ تم توليد الرد بدون بحث مباشر.)*")
          : "";
        return jsonResponse({
          text: text + note,
          sources: [],
          model,
          grounded: false,
          searchFallback: Boolean(wantSearch && usedFallbackWithoutSearch)
        });
      }
    } catch (err) {
      lastError = err;
    }
  }

  return jsonResponse(
    {
      error: lastError?.message || "تعذر الحصول على رد من Gemini.",
      status: lastError?.status || 500
    },
    lastError?.status || 500
  );
}

async function handleImageRequest(body, apiKey) {
  const prompt = String(body?.prompt || "").trim();
  if (!prompt && !body?.sourceImage?.base64) {
    return jsonResponse({ error: "اكتب وصف الصورة أو أرفق صورة." }, 400);
  }

  const parts = [];
  if (body?.sourceImage?.base64) {
    parts.push({
      inlineData: {
        mimeType: body.sourceImage.mimeType || "image/png",
        data: body.sourceImage.base64
      }
    });
  }
  parts.push({ text: prompt || "حسّن الصورة" });

  const contents = [{ role: "user", parts }];
  let lastError = null;

  for (const model of DEFAULT_IMAGE_MODELS) {
    try {
      const data = await callGeminiGenerateContent({
        apiKey,
        model,
        contents,
        useSearch: false,
        generationConfig: {
          responseModalities: ["TEXT", "IMAGE"]
        }
      });
      const img = extractImageFromGeminiResponse(data);
      if (img.base64) {
        return jsonResponse({
          text: img.text,
          base64: img.base64,
          mimeType: img.mimeType,
          model
        });
      }
    } catch (err) {
      lastError = err;
    }
  }

  return jsonResponse(
    { error: lastError?.message || "تعذر توليد أو تعديل الصورة." },
    lastError?.status || 500
  );
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (request.method === "GET") {
      return jsonResponse({ ok: true, service: "sse-ai-proxy" });
    }

    if (request.method !== "POST") {
      return jsonResponse({ error: "Method not allowed" }, 405);
    }

    let body = {};
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: "Invalid JSON body" }, 400);
    }

    const apiKey = (body?.apiKey || env?.GEMINI_API_KEY || "").trim();
    if (!apiKey) {
      return jsonResponse({ error: "GEMINI_API_KEY غير مضبوط في الـ Worker." }, 500);
    }

    const mode = String(body?.mode || "chat").toLowerCase();
    if (mode === "image" || mode === "edit-image") {
      return handleImageRequest(body, apiKey);
    }

    return handleTextRequest(body, apiKey);
  }
};