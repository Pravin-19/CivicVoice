'use strict';
// Optional AI refinement. Off unless LLM_API_KEY, LLM_BASE_URL and LLM_MODEL are all set.
// Anything the model returns is checked against the user's own words before it is used.
const { normalize } = require('./extract');

const enabled = () => Boolean(process.env.LLM_API_KEY && process.env.LLM_BASE_URL && process.env.LLM_MODEL);

function grounded(value, text) {
  const hay = new Set(normalize(text).split(' '));
  const toks = normalize(value).split(' ').filter(Boolean);
  return toks.length > 0 && toks.every((t) => hay.has(t));
}

async function refine(text, cfg, fetchImpl = fetch) {
  if (!enabled()) return null;
  const types = Object.keys(cfg.issue_types || {});
  const system =
    'You extract fields from a citizen\'s civic complaint. Use ONLY facts stated in the text. ' +
    'If a field is not stated, return null. Never guess a place, department, number or date. ' +
    'Reply with JSON only: {"issue_type": one of ' + JSON.stringify(types) + ', "urgency": "low"|"medium"|"high", "landmark": string|null}. ' +
    'The landmark must be words copied from the text.';
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 8000);
    const res = await fetchImpl(process.env.LLM_BASE_URL.replace(/\/$/, '') + '/chat/completions', {
      method: 'POST',
      signal: ctl.signal,
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + process.env.LLM_API_KEY },
      body: JSON.stringify({
        model: process.env.LLM_MODEL,
        temperature: 0,
        messages: [{ role: 'system', content: system }, { role: 'user', content: text }],
      }),
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    const raw = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    const m = typeof raw === 'string' && raw.match(/\{[\s\S]*\}/);
    if (!m) return null;
    const j = JSON.parse(m[0]);
    const out = {};
    if (typeof j.issue_type === 'string' && j.issue_type !== 'other' && types.includes(j.issue_type)) out.issue_type = j.issue_type;
    if (['low', 'medium', 'high'].includes(j.urgency)) out.urgency = j.urgency;
    if (typeof j.landmark === 'string' && grounded(j.landmark, text)) out.landmark = normalize(j.landmark);
    return Object.keys(out).length ? out : null;
  } catch {
    return null;
  }
}

module.exports = { enabled, refine, grounded };
