import { lookupReference } from './wine-kb.js';

const PROVIDER = (process.env.AI_PROVIDER || 'auto').toLowerCase();
const ANTHROPIC_KEY = process.env.ANTHROPIC_API_KEY || '';
const OPENAI_KEY = process.env.OPENAI_API_KEY || '';
const OPENAI_BASE = (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
const ANTHROPIC_VERSION = process.env.AI_API_VERSION || '2023-06-01';

const SYSTEM_PROMPT = `You are a master sommelier helping a private blind wine tasting club.
Reply with ONLY a JSON object, no prose and no code fences, in exactly this shape:
{"known": true|false, "varietals": "...", "region": "...", "notes": "..."}
- "varietals": the grape variety or blend, e.g. "Nebbiolo" or "Cabernet Sauvignon, Merlot".
- "region": appellation and country, e.g. "Barolo DOCG, Piedmont, Italy".
- "notes": two to four sentences of official-style tasting notes covering appearance, nose and palate.
- Set "known" to false if you are not confident you know this exact wine. Never invent a producer, vintage or appellation.`;

function resolveProvider() {
  if (PROVIDER === 'anthropic') return ANTHROPIC_KEY ? 'anthropic' : null;
  if (PROVIDER === 'openai') return OPENAI_KEY ? 'openai' : null;
  if (PROVIDER === 'none') return null;
  if (ANTHROPIC_KEY) return 'anthropic';
  if (OPENAI_KEY) return 'openai';
  return null;
}

function resolveModel(provider) {
  if (process.env.AI_MODEL) return process.env.AI_MODEL;
  return provider === 'anthropic' ? 'claude-sonnet-4-6' : null;
}

function extractJson(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

async function callAnthropic(model, prompt) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': ANTHROPIC_KEY,
      'anthropic-version': ANTHROPIC_VERSION,
    },
    body: JSON.stringify({
      model,
      max_tokens: 500,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: prompt }],
    }),
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) throw new Error(`Anthropic API responded ${res.status}`);
  const data = await res.json();
  return (data.content || [])
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('\n');
}

async function callOpenAi(model, prompt) {
  const res = await fetch(`${OPENAI_BASE}/chat/completions`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${OPENAI_KEY}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: prompt },
      ],
      response_format: { type: 'json_object' },
    }),
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) throw new Error(`AI provider responded ${res.status}`);
  const data = await res.json();
  return data.choices?.[0]?.message?.content || '';
}

export function aiStatus() {
  const provider = resolveProvider();
  return { provider, configured: Boolean(provider && resolveModel(provider)) };
}

export async function generateTastingNotes({ wineName, producer, vintage, category }) {
  const prompt = [
    `Wine: ${wineName || '(not given)'}`,
    `Producer: ${producer || '(not given)'}`,
    `Vintage: ${vintage || 'NV'}`,
    `Category: ${category}`,
  ].join('\n');

  const provider = resolveProvider();
  const model = provider ? resolveModel(provider) : null;

  if (provider && model) {
    try {
      const raw = provider === 'anthropic' ? await callAnthropic(model, prompt) : await callOpenAi(model, prompt);
      const parsed = extractJson(raw);
      if (parsed && parsed.known !== false && (parsed.notes || parsed.region || parsed.varietals)) {
        return {
          source: 'ai',
          verified: true,
          varietals: String(parsed.varietals || '').trim(),
          region: String(parsed.region || '').trim(),
          notes: String(parsed.notes || '').trim(),
          message: '',
        };
      }
    } catch (err) {
      console.error('[ai] provider call failed:', err.message);
    }
  }

  const reference = lookupReference({ wineName, producer, category });
  if (reference) {
    return {
      source: 'reference',
      verified: false,
      ...reference,
      message:
        'Matched our house reference list for this style. Check it against your bottle and edit anything that is off.',
    };
  }

  return {
    source: 'template',
    verified: false,
    varietals: '',
    region: '',
    notes: '',
    message:
      'We could not identify this bottle automatically. Write the tasting notes yourself — they are what the room will see at the reveal.',
  };
}
