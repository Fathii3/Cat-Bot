import assert from 'node:assert/strict';
import handler, { buildSystemInstruction, buildTurnPrompt } from '../api/chat';

// 1. English system prompt must use English KB (no Indonesian headings/prose)
const enSys = buildSystemInstruction('en');
assert.match(enSys, /ACTIVE LANGUAGE MODE: ENGLISH ONLY/);
assert.match(enSys, /=== FATHI FADHIL COMPLETE PROFILE ===/);
assert.doesNotMatch(enSys, /=== PROFIL LENGKAP FATHI FADHIL ===/);
assert.doesNotMatch(enSys, /Fitur Unggulan|Proyek Mandiri|Praktik Kerja Lapangan/);

// 2. Indonesian system prompt must use Indonesian KB
const idSys = buildSystemInstruction('id');
assert.match(idSys, /MODE BAHASA AKTIF: BAHASA INDONESIA SAJA/);
assert.match(idSys, /=== PROFIL LENGKAP FATHI FADHIL ===/);
assert.doesNotMatch(idSys, /=== FATHI FADHIL COMPLETE PROFILE ===/);

// 3. ID -> EN switch with Indonesian history keeps context as read-only reference + enforces English
const idToEnPrompt = buildTurnPrompt(
  'What tech stack does it use?',
  [
    { role: 'user', content: 'Jelaskan tentang FINARA' },
    { role: 'model', content: 'Halo meow! FINARA adalah aplikasi mobile POS offline-first.' },
  ],
  true
);
assert.match(idToEnPrompt, /IGNORE ITS LANGUAGE/);
assert.match(idToEnPrompt, /User: Jelaskan tentang FINARA/);
assert.match(idToEnPrompt, /Assistant: Halo meow! FINARA adalah aplikasi mobile POS offline-first\./);
assert.match(idToEnPrompt, /Reply 100% in natural English ONLY/);

// 4. EN -> ID switch with English history keeps context as read-only reference + enforces Indonesian
const enToIdPrompt = buildTurnPrompt(
  'Jelaskan lebih lanjut',
  [
    { role: 'user', content: 'Tell me about FINARA' },
    { role: 'assistant', content: 'Meow! FINARA is an offline-first POS app.' },
  ],
  false
);
assert.match(enToIdPrompt, /ABAIKAN BAHASANYA/);
assert.match(enToIdPrompt, /Pengguna: Tell me about FINARA/);
assert.match(enToIdPrompt, /Asisten: Meow! FINARA is an offline-first POS app\./);
assert.match(enToIdPrompt, /Jawab 100% dalam Bahasa Indonesia yang natural SAJA/);

// 5. Empty history omits context block and trims history to last 10 turns
const emptyPrompt = buildTurnPrompt('Hello', [], true);
assert.doesNotMatch(emptyPrompt, /PREVIOUS CONVERSATION CONTEXT/);

const longHistory = Array.from({ length: 14 }, (_, i) => ({
  role: i % 2 === 0 ? 'user' : 'model',
  content: `turn-${i}`,
}));
const trimmedPrompt = buildTurnPrompt('Next', longHistory, true);
assert.doesNotMatch(trimmedPrompt, /turn-0\b/);
assert.doesNotMatch(trimmedPrompt, /turn-3\b/);
assert.match(trimmedPrompt, /turn-4\b/);
assert.match(trimmedPrompt, /turn-13\b/);

// 6. Localized validation errors (no Indonesian leak in EN mode, no English leak in ID mode)
async function checkValidationError(lang: string, expectedRegex: RegExp) {
  let statusCode = 0;
  let body: any = null;
  const req: any = { method: 'POST', headers: {}, body: { message: '   ', lang }, query: {} };
  const res: any = {
    setHeader() {},
    status(code: number) { statusCode = code; return this; },
    json(data: any) { body = data; return this; },
    end() { return this; },
  };
  process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'dummy-test-key';
  await handler(req, res);
  assert.equal(statusCode, 400);
  assert.match(body.message, expectedRegex);
}

(async () => {
  await checkValidationError('en', /must be a non-empty string/);
  await checkValidationError('id', /wajib diisi dengan string non-kosong/);
  console.log('ALL LANGUAGE CHECKS PASSED');
})();
