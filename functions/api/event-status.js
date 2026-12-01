import { registrationEvents } from '../../public/register/events.js';

function response(status, data) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  });
}

export async function onRequestGet({ request, env }) {
  const requestedEvent = new URL(request.url).searchParams.get('event');
  const event = requestedEvent === 'street-play-state' ? 'street-play' : requestedEvent;
  if (event !== null && !registrationEvents.includes(event)) return response(400, { error: 'Select an event.' });
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) {
    console.error('Registration availability is not configured.');
    return response(503, { error: 'Registration availability is temporarily unavailable. Please try again.' });
  }

  let result;
  try {
    const url = new URL(`${env.SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/cm_trophy_event_settings`);
    url.searchParams.set('select', 'event,registration_open,registration_deadline');
    url.searchParams.set('event', event ? `eq.${event}` : `in.(${registrationEvents.join(',')})`);
    const databaseResponse = await fetch(url.toString(), { cache: 'no-store', headers: { apikey: env.SUPABASE_SECRET_KEY } });
    if (!databaseResponse.ok) throw new Error(`Database returned status ${databaseResponse.status}.`);
    result = await databaseResponse.json();
  } catch (error) {
    console.error('Registration availability could not be checked.');
    return response(503, { error: 'Registration availability is temporarily unavailable. Please try again.' });
  }
  const expected = event ? [event] : registrationEvents;
  const rows = new Map();
  if (Array.isArray(result)) {
    for (const row of result) {
      if (!row || !expected.includes(row.event) || rows.has(row.event) ||
          typeof row.registration_open !== 'boolean' ||
          (row.registration_deadline !== null &&
            (typeof row.registration_deadline !== 'string' ||
             !/(?:Z|[+-]\d{2}:\d{2})$/i.test(row.registration_deadline) ||
             !Number.isFinite(Date.parse(row.registration_deadline))))) break;
      rows.set(row.event, row);
    }
  }
  if (!Array.isArray(result) || result.length !== expected.length || rows.size !== expected.length) {
    console.error('Registration availability is missing or invalid.');
    return response(503, { error: 'Registration availability is temporarily unavailable. Please try again.' });
  }
  const now = Date.now();
  const serverTime = new Date(now).toISOString();
  const status = (row) => ({
    open: row.registration_open && (row.registration_deadline === null || now < Date.parse(row.registration_deadline)),
    closesAt: row.registration_deadline === null ? null : new Date(row.registration_deadline).toISOString()
  });
  if (event) return response(200, { ...status(rows.get(event)), serverTime });
  const statuses = [...rows.values()].map(status);
  const deadlines = statuses.filter((item) => item.open && item.closesAt).map((item) => item.closesAt).sort();
  return response(200, { open: statuses.some((item) => item.open), nextChangeAt: deadlines[0] || null, serverTime });
}
