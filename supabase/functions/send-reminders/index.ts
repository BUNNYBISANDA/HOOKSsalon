// Supabase Edge Function (Deno) — STUB. Scheduled every 5 minutes by pg_cron (see supabase/schema.sql).
// Sends the 24h and 2h reminders, and is where the real LINE / SMS providers get connected.
// Secrets to set:  supabase secrets set LINE_CHANNEL_ACCESS_TOKEN=... SMS_API_KEY=...
import { createClient } from 'npm:@supabase/supabase-js@2';

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const HOUR = 3600_000;

async function sendSms(to: string, text: string) {
  // TODO: call your Thai SMS gateway's HTTP API with Deno.env.get('SMS_API_KEY')
  console.log('[sms stub]', to, text);
}

Deno.serve(async () => {
  const now = Date.now();
  const { data: rows, error } = await supabase
    .from('bookings')
    .select('id, code, phone, customer_name, starts_at, station_id, reminder_24h_sent_at, reminder_2h_sent_at')
    .eq('status', 'confirmed')
    .gt('starts_at', new Date(now).toISOString())
    .lt('starts_at', new Date(now + 24 * HOUR).toISOString());
  if (error) return new Response(error.message, { status: 500 });

  let sent = 0;
  for (const b of rows ?? []) {
    if (!b.phone) continue;
    const start = new Date(b.starts_at).getTime();
    // nearest due reminder only (same rule as src/automation/reminders.ts)
    const kind = !b.reminder_2h_sent_at && now >= start - 2 * HOUR ? '2h'
      : !b.reminder_24h_sent_at && !b.reminder_2h_sent_at && now >= start - 24 * HOUR ? '24h' : null;
    if (!kind) continue;
    await sendSms(b.phone, `Hook Menclub: appointment reminder ${b.code} (${kind})`); // TODO: reuse templates from src/automation/messages.ts
    const patch = kind === '2h'
      ? { reminder_2h_sent_at: new Date().toISOString(), reminder_24h_sent_at: new Date().toISOString() }
      : { reminder_24h_sent_at: new Date().toISOString() };
    await supabase.from('bookings').update(patch).eq('id', b.id);
    sent++;
  }
  return new Response(JSON.stringify({ sent }), { headers: { 'content-type': 'application/json' } });
});

// New-booking alert to the owner's LINE: add a Database Webhook on INSERT into public.bookings that calls
// a second function, which POSTs https://api.line.me/v2/bot/message/push with the owner's userId.
