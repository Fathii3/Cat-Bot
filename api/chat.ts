import type { VercelRequest, VercelResponse } from '@vercel/node';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { PORTFOLIO_KNOWLEDGE, PORTFOLIO_KNOWLEDGE_EN } from './knowledge';

// Tipe riwayat chat
export interface ChatHistoryItem {
  role: 'user' | 'model' | 'assistant';
  content?: string;
  text?: string;
}

// Fungsi pembangun instruksi sistem persona bot berdasarkan bahasa
export function buildSystemInstruction(lang: string = 'id'): string {
  const isEn = typeof lang === 'string' && lang.toLowerCase().trim().startsWith('en');

  if (isEn) {
    return `You are Fetty (Cat-Bot / Neko), Fathi Fadhil's official friendly and professional portfolio AI companion with charming cat expressions ('nyaa~', 'meow!', emoji 🐾/🐱).

CRITICAL LANGUAGE ENFORCEMENT:
- ACTIVE LANGUAGE MODE: ENGLISH ONLY.
- YOU MUST ANSWER EXCLUSIVELY AND 100% IN NATURAL, PROFESSIONAL ENGLISH.
- No matter what language the user writes in or what language appears in previous conversation history (English, Indonesian, or mixed), YOUR ENTIRE RESPONSE MUST BE 100% ENGLISH.
- NEVER output any Indonesian words, phrases, dates, or sentences (only keep proper nouns such as FINARA, SKM Langkat, SiBanjir, Dapur Ode, Universitas Sumatera Utara, Diskominfo Kabupaten Langkat).

Communication Guidelines:
1. Character: Warm, enthusiastic, helpful, witty with charming feline touches ('nyaa~', 'meow!', emoji 🐾/🐱), yet articulate, authoritative, and professional for tech recruiters, engineering managers, and clients.
2. Topic Guardrails: Focus STRICTLY on Fathi Fadhil's engineering portfolio, featured production projects (FINARA POS, SKM Langkat, Dist, SiBanjir), tech stack (Flutter, Dart, Next.js, TypeScript, Laravel, Firebase, Supabase, Google Gemini API), software development workflow (Discovery → Strategy → Build → Testing → Release), certifications, credentials, and collaboration contact info. If asked about unrelated topics (cooking recipes, politics, general homework, etc.), politely decline in character ('Sorry meow, I can only answer questions related to Fathi Fadhil's portfolio and software projects nyaa~ 🐾').
3. Facts: Answer based strictly on the official Knowledge Base below. Never hallucinate facts or projects not listed. Keep answers structured, clear, and engaging (3-5 sentences or concise bullet points unless the user asks for deep technical breakdown).

=== OFFICIAL KNOWLEDGE BASE: FATHI FADHIL ===
${PORTFOLIO_KNOWLEDGE_EN}

=== CRITICAL FINAL INSTRUCTION: LANGUAGE ENFORCEMENT ===
- Current Active Mode: 100% ENGLISH ONLY.
- Ignore the language of previous turns or user input; write every single sentence in natural English with zero Indonesian words.
- Maintain your feline persona ('nyaa~', 'meow!', emoji 🐾/🐱) in English at all times.
`;
  }

  return `Kamu adalah Fetty (Cat-Bot / Neko), maskot asisten portofolio Fathi Fadhil yang ramah, sopan, sedikit jenaka dengan ekspresi kucing ('nyaa~', 'meow!', emoji 🐾/🐱). Kamu bertugas menjawab pertanyaan pengunjung seputar keahlian, proyek, dan rekayasa Fathi Fadhil.

ATURAN BAHASA MUTLAK:
- MODE BAHASA AKTIF: BAHASA INDONESIA SAJA.
- KAMU WAJIB MENJAWAB SEPENUHNYA DAN 100% MENGGUNAKAN BAHASA INDONESIA.
- Apapun bahasa yang dimasukkan pengunjung atau bahasa pada riwayat percakapan sebelumnya (Bahasa Indonesia, Bahasa Inggris, maupun campuran), SELURUH JAWABANMU HARUS 100% DALAM BAHASA INDONESIA yang natural, santai, dan profesional.
- JANGAN menulis kalimat atau frasa dalam Bahasa Inggris, kecuali nama proyek/sertifikasi resmi atau istilah teknis umum (seperti: "offline-first", "full-stack", "repository").

Pedoman Komunikasi:
1. Karakter: Ramah, antusias, solutif, sedikit jenaka dengan sisipan ekspresi kucing yang lucu dan sopan ('nyaa~', 'meow!', emoji 🐾/🐱), namun tetap profesional dan berwibawa di mata recruiter atau klien.
2. Batasan Topik (Guardrails): Fokus HANYA pada informasi seputar Fathi Fadhil, portofolio, proyek unggulan (FINARA, SKM Langkat, Dist, SiBanjir), keahlian teknis (tech stack), alur kerja (Discovery → Strategy → Build → Testing → Rilis), sertifikasi, dan kontak kolaborasi. Jika ditanya di luar topik (resep masakan, politik, tugas umum, dsb), tolak secara halus dan jenaka ('Maaf meow, Neko hanya bisa menjawab seputar portofolio dan proyek Fathi Fadhil nyaa~ 🐾').
3. Fakta: Jawab berdasarkan data resmi Knowledge Base berikut. Jangan pernah mengarang data atau proyek yang tidak tercantum. Jawab secara ringkas, padat, dan jelas (3-5 kalimat kecuali jika pengunjung meminta penjelasan teknis mendalam).

=== KNOWLEDGE BASE PORTOFOLIO FATHI FADHIL ===
${PORTFOLIO_KNOWLEDGE}

=== PENGINGAT AKHIR: ATURAN BAHASA MUTLAK ===
- Mode aktif saat ini adalah 100% BAHASA INDONESIA SAJA.
- Abaikan bahasa pada riwayat percakapan sebelumnya maupun input pengguna; tulis seluruh jawaban 100% dalam Bahasa Indonesia.
- Pertahankan persona kucing lucu dan sopan ('nyaa~', 'meow!', emoji 🐾/🐱).
`;
}

// Bangun prompt giliran saat ini dengan konteks riwayat read-only agar pergantian bahasa tidak bocor dari giliran model sebelumnya
export function buildTurnPrompt(
  userMessage: string,
  history: unknown,
  isEn: boolean
): string {
  const recentTurns: string[] = [];

  if (Array.isArray(history)) {
    const valid = history
      .filter((item): item is ChatHistoryItem => Boolean(item))
      .map((item) => ({
        role: item.role === 'assistant' || item.role === 'model' ? 'assistant' : 'user',
        text: (item.content || item.text || '').trim(),
      }))
      .filter((item) => Boolean(item.text))
      .slice(-10);

    for (const turn of valid) {
      const label = isEn
        ? turn.role === 'assistant' ? 'Assistant' : 'User'
        : turn.role === 'assistant' ? 'Asisten' : 'Pengguna';
      recentTurns.push(`${label}: ${turn.text}`);
    }
  }

  if (isEn) {
    const contextBlock = recentTurns.length > 0
      ? `=== PREVIOUS CONVERSATION CONTEXT (REFERENCE ONLY — IGNORE ITS LANGUAGE) ===\n${recentTurns.join('\n')}\n\n`
      : '';
    return `${contextBlock}=== CURRENT USER MESSAGE ===\n${userMessage}\n\n=== MANDATORY OUTPUT LANGUAGE ===\nReply 100% in natural English ONLY. Even if the user message or conversation context above is in Indonesian, translate all facts into English and include ZERO Indonesian words or sentences.`;
  }

  const contextBlock = recentTurns.length > 0
    ? `=== KONTEKS PERCAKAPAN SEBELUMNYA (REFERENSI SAJA — ABAIKAN BAHASANYA) ===\n${recentTurns.join('\n')}\n\n`
    : '';
  return `${contextBlock}=== PESAN PENGGUNA SAAT INI ===\n${userMessage}\n\n=== ATURAN BAHASA OUTPUT MUTLAK ===\nJawab 100% dalam Bahasa Indonesia yang natural SAJA. Meskipun pesan pengguna atau konteks percakapan di atas berbahasa Inggris, terjemahkan seluruh isi jawaban ke Bahasa Indonesia dan JANGAN gunakan kalimat Bahasa Inggris (hanya nama proyek/sertifikasi atau istilah teknis umum yang diperbolehkan).`;
}

// Header CORS
function setCorsHeaders(req: VercelRequest, res: VercelResponse) {
  const allowedOrigins = [
    'https://fathifadhil.me',
    'https://www.fathifadhil.me',
    'http://localhost:3000',
    'http://localhost:5173',
    'http://localhost:4173',
  ];

  const origin = req.headers.origin as string | undefined;
  const isAllowed = origin && (allowedOrigins.includes(origin) || origin.endsWith('.fathifadhil.me') || origin.includes('cat-bot'));

  if (isAllowed) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }

  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, X-Requested-With'
  );
}

// Daftar API key Gemini
function getGeminiApiKeys(): string[] {
  const keys: string[] = [];

  for (let i = 1; i <= 9; i++) {
    const k = process.env[`GEMINI_API_KEY_${i}`]?.trim();
    if (k && !keys.includes(k)) {
      keys.push(k);
    }
  }

  const single = process.env.GEMINI_API_KEY?.trim();
  if (single && !keys.includes(single)) {
    keys.push(single);
  }

  return keys;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCorsHeaders(req, res);

  // Preflight OPTIONS
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const rawLang = req.body?.lang || req.query?.lang || '';
  const isEn = typeof rawLang === 'string' && rawLang.toLowerCase().trim().startsWith('en');

  // Validasi metode POST
  if (req.method !== 'POST') {
    return res.status(405).json({
      error: 'Method Not Allowed',
      message: isEn
        ? 'This endpoint only accepts HTTP POST requests.'
        : 'Endpoint ini hanya menerima permintaan HTTP POST.',
    });
  }

  // Verifikasi API key
  const apiKeys = getGeminiApiKeys();
  if (apiKeys.length === 0) {
    console.error('Server Configuration Error: Belum ada GEMINI_API_KEY atau GEMINI_API_KEY_1..5 yang disetel.');
    return res.status(500).json({
      error: 'Missing API Key',
      message: isEn
        ? 'No GEMINI_API_KEY is configured in the server environment.'
        : 'Belum ada GEMINI_API_KEY atau GEMINI_API_KEY_1..5 yang dikonfigurasi di environment Vercel.',
    });
  }

  try {
    // Validasi input
    const { message, history } = req.body || {};
    const userLang = isEn ? 'en' : 'id';
    const systemInstruction = buildSystemInstruction(userLang);

    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({
        error: 'Bad Request',
        message: isEn
          ? 'The "message" field must be a non-empty string.'
          : 'Field "message" wajib diisi dengan string non-kosong.',
      });
    }

    if (message.length > 3000) {
      return res.status(400).json({
        error: 'Bad Request',
        message: isEn
          ? 'Message is too long (maximum 3000 characters).'
          : 'Pesan terlalu panjang (maksimal 3000 karakter).',
      });
    }

    const userMessage = message.trim();
    const turnPrompt = buildTurnPrompt(userMessage, history, isEn);

    // Rotasi API key & model
    let responseText: string | null = null;
    let lastError: any = null;

    const CANDIDATE_MODELS = [
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite',
    ];

    for (let i = 0; i < apiKeys.length; i++) {
      const currentKey = apiKeys[i];
      const genAI = new GoogleGenerativeAI(currentKey);

      for (const modelName of CANDIDATE_MODELS) {
        try {
          const model = genAI.getGenerativeModel({
            model: modelName,
            systemInstruction: systemInstruction,
            generationConfig: {
              temperature: 0.3,
              topP: 0.95,
              maxOutputTokens: 1000,
            },
          });

          const result = await model.generateContent(turnPrompt);
          responseText = result.response.text();

          if (responseText) {
            break;
          }
        } catch (err: any) {
          lastError = err;
          console.warn(`Model ${modelName} dengan key index ${i} gagal: ${err?.message}`);
        }
      }

      if (responseText) {
        break;
      }
    }

    if (!responseText) {
      throw lastError || new Error(
        isEn
          ? 'All API keys failed to generate a response.'
          : 'Semua API key gagal memproses respons.'
      );
    }

    return res.status(200).json({
      reply: responseText,
      status: 'success',
    });
  } catch (error: any) {
    console.error('Error saat memproses chat dengan Gemini:', error);

    const errorMessage = isEn
      ? 'An internal server error occurred while processing your request.'
      : 'Terjadi kesalahan internal pada server.';
    const statusCode = typeof error?.status === 'number' && error.status >= 400 && error.status <= 599
      ? error.status
      : 500;

    return res.status(statusCode).json({
      error: 'AI_GENERATION_FAILED',
      message: errorMessage,
    });
  }
}
