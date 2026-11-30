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
const normalize = (value: unknown) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const referenceFor = (name: string) => {
  if (/\bpress\b.*\b(pecho|banca)\b|\bbench press\b/.test(name)) return { key: "pressMaxKg", label: "press banca" };
  if (/\bremo inclinado\b|\bremo con barra\b|\bbarbell row\b/.test(name)) return { key: "rowMaxKg", label: "remo inclinado" };
  if (/\bsentadilla\b|\bsquat\b/.test(name)) return { key: "squatMaxKg", label: "sentadilla" };
  if (/\bpeso muerto\b|\bdeadlift\b/.test(name)) return { key: "deadliftMaxKg", label: "peso muerto" };
  return null;
};
const withIndividualLoads = (routine: any, maxes: Record<string, unknown>) => {
  const output = routine && typeof routine === "object" ? JSON.parse(JSON.stringify(routine)) : {};
  for (const block of ["warm", "main"]) {
    if (!Array.isArray(output[block])) continue;
    output[block] = output[block].map((exercise: any) => {
      const percentageText = `${exercise?.name ?? ""} ${exercise?.kg ?? ""}`;
      const match = percentageText.match(/(\d{1,3}(?:[.,]\d+)?)\s*%/);
      if (!match) return exercise;
      const percentage = Number(match[1].replace(",", "."));
      if (!Number.isFinite(percentage) || percentage <= 0 || percentage > 100) return exercise;
      const reference = referenceFor(normalize(exercise?.name));
      if (!reference) return { ...exercise, percentage, calculation_missing: true };
      const base = Number(maxes?.[reference.key]);
      if (!Number.isFinite(base) || base <= 0) {
        return { ...exercise, percentage, base_label: reference.label, calculation_missing: true };
      }
      const prescribed = Math.round((base * percentage / 100) * 2) / 2;
      return { ...exercise, percentage, base_kg: base, base_label: reference.label, calculated_kg: prescribed };
    });
  }
  return output;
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
      select: "id,training_maxes",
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
    const maxes = roster[0].training_maxes && typeof roster[0].training_maxes === "object" ? roster[0].training_maxes : {};
    const tailored = Array.isArray(publications) ? publications.map((publication: any) => ({
      ...publication,
      routine: withIndividualLoads(publication.routine, maxes)
    })) : [];
    return json({ publications: tailored }, 200, origin);
  } catch {
    return json({ error: "No se pudo conectar con el servicio" }, 502, origin);
  }
});
