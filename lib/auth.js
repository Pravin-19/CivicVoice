'use strict';
// Optional sign-in with Supabase Auth (phone number + one-time SMS code). Node built-ins only.
// Off unless SUPABASE_URL and SUPABASE_ANON_KEY are set: then the app runs in open demo mode, as before.
// The anon key is Supabase's public key (it is meant to be sent to browsers); never put the service_role key here.
// Roles come from the user's app_metadata, set by an admin in Supabase:
//   { "role": "engineer", "department": "roads" }  or  { "role": "chief" }.  Anyone else is a citizen.

const conf = () => ({
  url: String(process.env.SUPABASE_URL || '').trim().replace(/\/+$/, ''),
  key: String(process.env.SUPABASE_ANON_KEY || '').trim(),
});
const enabled = () => { const c = conf(); return Boolean(c.url && c.key); };
const publicInfo = () => (enabled() ? { enabled: true, url: conf().url, anon_key: conf().key } : { enabled: false });

const ROLES = ['engineer', 'chief'];
const cache = new Map(); // token -> { user, until }; checked tokens are trusted for 60 s

function toUser(u) {
  const m = (u && u.app_metadata) || {};
  return {
    id: String(u.id),
    phone: u.phone ? '+' + String(u.phone).replace(/^\+/, '') : null,
    role: ROLES.includes(m.role) ? m.role : 'citizen',
    department: typeof m.department === 'string' ? m.department : null,
  };
}

// The signed-in user for this request, or null. Asks Supabase to check the token (so a signed-out
// or deleted user is refused) and caches the answer briefly.
async function userFrom(req) {
  if (!enabled()) return null;
  const h = String(req.headers.authorization || '');
  const token = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (!token || token.length > 8192) return null;
  const hit = cache.get(token);
  if (hit && hit.until > Date.now()) return hit.user;
  const { url, key } = conf();
  try {
    const r = await fetch(url + '/auth/v1/user', { headers: { apikey: key, authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const user = toUser(await r.json());
    if (cache.size > 1000) cache.clear();
    cache.set(token, { user, until: Date.now() + 60000 });
    return user;
  } catch (e) {
    return null;
  }
}

module.exports = { enabled, publicInfo, userFrom };
