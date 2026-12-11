// CS104 — owner read endpoint.
// Deploy with: supabase functions deploy admin-read --no-verify-jwt
// Secrets:  supabase secrets set CS104_ADMIN_TOKEN=<long random string>
// The service key stays in the function's environment (SUPABASE_SERVICE_ROLE_KEY is injected
// by Supabase). It never reaches the browser and never enters the public repo.
//
// The admin page sends the token in the x-cs104-admin header; this function compares it and
// only then calls cs104_admin_report() with the service role.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, x-cs104-admin',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);

  const expected = Deno.env.get('CS104_ADMIN_TOKEN') ?? '';
  const given = req.headers.get('x-cs104-admin') ?? '';
  if (!expected || given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return json({ error: 'unauthorized' }, 401);
  }

  const url = `${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/cs104_admin_report`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      apikey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''}`,
      'Content-Type': 'application/json',
    },
    body: '{}',
  });

  if (!res.ok) return json({ error: 'upstream', status: res.status }, 502);
  return json(await res.json(), 200);
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

function timingSafeEqual(a: string, b: string) {
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
