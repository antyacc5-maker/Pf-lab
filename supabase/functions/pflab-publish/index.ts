const allowedOrigins = new Set([
  "https://muay-thai-rutina-antony-2026.anty-acc5.chatgpt.site",
  "https://antyacc5-maker.github.io"
]);
const corsHeaders = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : "null",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "apikey, authorization, content-type, x-client-info",
  "Vary": "Origin"
});
const json = (body: unknown, status = 200, origin: string | null = null) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store, max-age=0" }
  });
const sha256 = async (value: string) => {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
};
Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(origin) });
  if (req.method !== "GET") return json({ error: "Método no permitido" }, 405, origin);
  if (origin && !allowedOrigins.has(origin)) return json({ error: "Origen no permitido" }, 403, origin);
  const profilePath = new URL(req.url).searchParams.get("profile_path") || "";
  if (!/^atleta-[A-Za-z0-9_-]+\.html$/.test(profilePath)) return json({ error: "Perfil no válido" }, 400, origin);
  const baseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!baseUrl || !serviceKey) return json({ error: "Servicio no disponible" }, 503, origin);
  const headers = { apikey: serviceKey, Authorization: "Bearer " + serviceKey };
  try {
    const rosterUrl = new URL("/rest/v1/pflab_athletes", baseUrl);
    rosterUrl.search = new URLSearchParams({
      select: "id",
      profile_key_hash: "eq." + await sha256(profilePath),
      is_active: "eq.true",
      limit: "1"
    }).toString();
    const rosterResponse = await fetch(rosterUrl, { headers });
    if (!rosterResponse.ok) return json({ error: "No se pudo cargar la rutina" }, 502, origin);
    const roster = await rosterResponse.json();
    if (!Array.isArray(roster) || !roster.length) return json({ publications: [] }, 200, origin);
    const routinesUrl = new URL("/rest/v1/pflab_publications", baseUrl);
    routinesUrl.search = new URLSearchParams({
      select: "published_at,week_start,day_index,day_date,routine",
      athlete_id: "eq." + roster[0].id,
      order: "week_start.desc,day_index.asc,published_at.desc",
      limit: "1000"
    }).toString();
    const routinesResponse = await fetch(routinesUrl, { headers });
    if (!routinesResponse.ok) return json({ error: "No se pudo cargar la rutina" }, 502, origin);
    const publications = await routinesResponse.json();
    return json({ publications: Array.isArray(publications) ? publications : [] }, 200, origin);
  } catch {
    return json({ error: "No se pudo conectar con el servicio" }, 502, origin);
  }
});
