// Reads the text of a lab manual with AI and returns draft experiments.
// Tries Groq first (fast, open models, free plan), then Google Gemini (free tier) if Groq is
// missing, busy, out of quota or the manual is too long for it.
// The API keys live only in Supabase secrets (GROQ_API_KEY, GEMINI_API_KEY); the browser never sees them.
// Only signed-in teachers and admins can call it. Nothing is stored.
import { createClient } from 'jsr:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const MAX_CHARS = 150_000 // about 40k tokens: a whole semester manual, well inside the free tier
// Tried in order. A busy (503) or retired (404) model falls through to the next one.
const MODELS = [Deno.env.get('GEMINI_MODEL'), 'gemini-flash-latest', 'gemini-2.5-flash', 'gemini-flash-lite-latest', 'gemini-2.5-flash-lite'].filter(
  Boolean,
) as string[]
// Groq's free plan allows about 8k tokens a minute per model, so long manuals go straight to Gemini.
const GROQ_MAX_CHARS = 20_000
const GROQ_MODELS = [Deno.env.get('GROQ_MODEL'), 'openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'llama-3.3-70b-versatile'].filter(Boolean) as string[]
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const INSTRUCTIONS = `You read the text of a school laboratory manual and list its experiments.
For each experiment give:
- number: the experiment number, or null
- title: the experiment's title only (no "Experiment No." prefix), in normal capitalization
- objectives: the objectives as written, one per line
- materials: every apparatus, equipment, component, tool and material a group must borrow or use, with quantity.
  "2 - 250 mL beakers" means quantity 2, name "250 mL beaker". "100 mL beaker" is one beaker, not 100.
  Chemicals with amounts ("0.5 g of table salt") keep the amount in the name with quantity 1.
  Merge duplicates. Do not include data sheet fields, procedure steps, questions, headers or footers.
- groups_choose_materials: true when the manual says parts depend on the group's own design.
Ignore the table of contents. Use only what the text says; do not invent materials.`

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    experiments: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          number: { type: 'INTEGER', nullable: true },
          title: { type: 'STRING' },
          objectives: { type: 'STRING' },
          materials: {
            type: 'ARRAY',
            items: { type: 'OBJECT', properties: { name: { type: 'STRING' }, quantity: { type: 'INTEGER' } }, required: ['name', 'quantity'] },
          },
          groups_choose_materials: { type: 'BOOLEAN' },
        },
        required: ['title', 'objectives', 'materials', 'groups_choose_materials'],
      },
    },
  },
  required: ['experiments'],
}

// The same shape as SCHEMA, in the JSON Schema form Groq's structured outputs use.
const GROQ_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['experiments'],
  properties: {
    experiments: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['number', 'title', 'objectives', 'materials', 'groups_choose_materials'],
        properties: {
          number: { type: ['integer', 'null'] },
          title: { type: 'string' },
          objectives: { type: 'string' },
          materials: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['name', 'quantity'],
              properties: { name: { type: 'string' }, quantity: { type: 'integer' } },
            },
          },
          groups_choose_materials: { type: 'boolean' },
        },
      },
    },
  },
}

// Returns the experiments, or null when Groq can't answer (the caller then tries Gemini).
async function readWithGroq(key: string, text: string): Promise<{ experiments: unknown[]; model: string } | null> {
  for (const model of GROQ_MODELS) {
    // Llama has no strict schema mode: ask for plain JSON and describe the shape in the instructions.
    const strict = model.startsWith('openai/')
    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(25_000), // Groq answers in seconds; a hang falls through to the next model
      body: JSON.stringify({
        model,
        temperature: 0,
        messages: [
          {
            role: 'system',
            content: strict ? INSTRUCTIONS : `${INSTRUCTIONS}\nAnswer with JSON only, in this shape: ${JSON.stringify(GROQ_SCHEMA)}`,
          },
          { role: 'user', content: text },
        ],
        response_format: strict ? { type: 'json_schema', json_schema: { name: 'lab_manual', strict: true, schema: GROQ_SCHEMA } } : { type: 'json_object' },
      }),
    }).catch((e) => {
      console.error('groq', model, String(e))
      return null
    })
    if (!r) continue
    if (!r.ok) {
      console.error('groq', model, r.status, (await r.text()).slice(0, 500))
      if (r.status === 401 || r.status === 403) return null // bad key: no use trying other models
      continue // busy, limit reached, model retired or schema refused: next model
    }
    try {
      const out = await r.json()
      const parsed = JSON.parse(out.choices?.[0]?.message?.content ?? '')
      if (Array.isArray(parsed.experiments)) return { experiments: parsed.experiments, model }
    } catch (e) {
      console.error('groq', model, 'bad answer', String(e))
    }
  }
  return null
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const key = Deno.env.get('GEMINI_API_KEY')
  const groqKey = Deno.env.get('GROQ_API_KEY')

  // GET: is the AI set up? Answers only yes/no, so it's safe without sign-in.
  if (req.method === 'GET') {
    let groq: unknown = { configured: false }
    if (groqKey) {
      const g = await fetch('https://api.groq.com/openai/v1/models', { headers: { Authorization: `Bearer ${groqKey}` } }).catch(() => null)
      groq = { configured: true, key_works: !!g?.ok, status: g?.status ?? null }
    }
    if (!key) return json({ configured: false, groq })
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': key } })
    if (!r.ok) return json({ configured: true, key_works: false, status: r.status, groq })
    const names = ((await r.json()).models ?? []).map((m: { name: string }) => m.name.replace('models/', ''))
    return json({ configured: true, key_works: true, model: MODELS.find((m) => names.includes(m)) ?? null, groq })
  }
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  if (!key && !groqKey) return json({ error: 'AI reading is not set up yet.' }, 503)

  // Teachers and admins only.
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: u } = await admin.auth.getUser(token)
  if (!u?.user) return json({ error: 'Please sign in again.' }, 401)
  const { data: p } = await admin.from('profiles').select('role').eq('id', u.user.id).maybeSingle()
  if (!p || !['faculty', 'admin'].includes(p.role)) return json({ error: 'Only teachers can use AI reading.' }, 403)

  let text = ''
  try {
    text = String((await req.json()).text ?? '')
  } catch {
    return json({ error: 'Bad request' }, 400)
  }
  if (text.trim().length < 50) return json({ error: 'There is no text to read in this PDF.' }, 400)
  text = text.slice(0, MAX_CHARS)

  if (groqKey && text.length <= GROQ_MAX_CHARS) {
    const fast = await readWithGroq(groqKey, text)
    if (fast) return json(fast)
  }
  if (!key) return json({ error: 'The AI is busy right now. Wait a minute and try again.' }, 503)

  let lastStatus = 0
  let busy = false
  for (const model of MODELS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt) await sleep(2500)
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: INSTRUCTIONS }] },
          contents: [{ role: 'user', parts: [{ text }] }],
          generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: SCHEMA },
        }),
      })
      lastStatus = r.status
      if (!r.ok) console.error(model, r.status, (await r.text()).slice(0, 500))
      if (r.status === 404) break // model name retired: next model
      if (r.status === 503 || r.status === 500 || r.status === 504) {
        busy = true
        continue // Google is overloaded: wait and retry, then try the next model
      }
      if (r.status === 429) break // this model's free quota is used up: next model has its own
      if (!r.ok) return json({ error: `The AI could not read this manual (error ${r.status}).` }, 502)
      const out = await r.json()
      const raw = out.candidates?.[0]?.content?.parts?.map((x: { text?: string }) => x.text ?? '').join('') ?? ''
      try {
        const parsed = JSON.parse(raw)
        return json({ experiments: Array.isArray(parsed.experiments) ? parsed.experiments : [], model })
      } catch {
        return json({ error: 'The AI gave an answer LabTrack could not understand. Try again.' }, 502)
      }
    }
  }
  if (busy) return json({ error: "The AI is busy right now. Wait a minute and try again." }, 503)
  if (lastStatus === 429) return json({ error: "The AI limit for today is used up. Try again tomorrow." }, 429)
  return json({ error: 'No Gemini model is available for this key.' }, 502)
})
