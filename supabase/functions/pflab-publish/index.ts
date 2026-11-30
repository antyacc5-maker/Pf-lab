const allowedOrigins = new Set([
  "https://muay-thai-rutina-antony-2026.anty-acc5.chatgpt.site",
  "https://antyacc5-maker.github.io"
]);
const corsHeaders = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : "null",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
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
  for (const block of ["preventive", "warm", "main"]) {
    if (!Array.isArray(output[block])) continue;
    output[block] = output[block].map((exercise: any) => {
      const percentageText = `${exercise?.name ?? ""} ${exercise?.kg ?? ""}`;
      const match = percentageText.match(/(\d{1,3}(?:[.,]\d+)?)\s*%/);
      if (!match) return exercise;
      const percentage = Number(match[1].replace(",", "."));
      if (!Number.isFinite(percentage) || percentage <= 0 || percentage > 100) return exercise;
      const reference = referenceFor(normalize(exercise?.name));
      if (!reference) return { ...exercise, percentage, calculation_missing: true };
      const raw = maxes?.[reference.key];
      const base = raw && typeof raw === "object" ? raw as Record<string, unknown> : null;
      const kind = String(base?.kind ?? "");
      const baseKg = Number(base?.kg);
      if (!base || !["1RM", "e1RM"].includes(kind) || !Number.isFinite(baseKg) || baseKg <= 0) {
        return { ...exercise, percentage, base_label: reference.label, calculation_missing: true };
      }
      const prescribed = Math.round((baseKg * percentage / 100) * 2) / 2;
      return {
        ...exercise,
        percentage,
        base_kg: baseKg,
        base_kind: kind,
        base_source_date: String(base.source_date ?? ""),
        base_label: reference.label,
        calculated_kg: prescribed
      };
    });
  }
  return output;
};
const restUrl = (baseUrl: string, path: string, params: Record<string, string>) => {
  const url = new URL(path, baseUrl);
  url.search = new URLSearchParams(params).toString();
  return url;
};
Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(origin) });
  if (!["GET", "POST"].includes(req.method)) return json({ error: "Método no permitido" }, 405, origin);
  if (origin && !allowedOrigins.has(origin)) return json({ error: "Origen no permitido" }, 403, origin);
  const baseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!baseUrl || !serviceKey) return json({ error: "Servicio no disponible" }, 503, origin);
  let payload: any = null;
  if (req.method === "POST") {
    try { payload = await req.json(); } catch { return json({ error: "Solicitud no válida" }, 400, origin); }
  }
  const profilePath = new URL(req.url).searchParams.get("profile_path") || String(payload?.profile_path ?? "");
  if (!/^atleta-[A-Za-z0-9_-]+\.html$/.test(profilePath)) return json({ error: "Perfil no válido" }, 400, origin);
  const headers = { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json" };
  try {
    const rosterUrl = restUrl(baseUrl, "/rest/v1/pflab_athletes", {
      select: "id,training_maxes",
      profile_key_hash: "eq." + await sha256(profilePath),
      is_active: "eq.true",
      limit: "1"
    });
    const rosterResponse = await fetch(rosterUrl, { headers });
    if (!rosterResponse.ok) return json({ error: "No se pudo cargar la rutina" }, 502, origin);
    const roster = await rosterResponse.json();
    if (!Array.isArray(roster) || !roster.length) return req.method === "GET" ? json({ publications: [], completed: [] }, 200, origin) : json({ error: "Perfil no disponible" }, 404, origin);
    const athleteId = String(roster[0].id);
    if (req.method === "POST") {
      const publicationId = String(payload?.publication_id ?? "");
      const block = String(payload?.block ?? "");
      const exerciseIndex = Number(payload?.exercise_index);
      const completed = payload?.completed;
      if (!/^[0-9a-f-]{36}$/i.test(publicationId) || !["preventive", "warm", "main"].includes(block) || !Number.isInteger(exerciseIndex) || exerciseIndex < 0 || exerciseIndex >= 60 || typeof completed !== "boolean") {
        return json({ error: "Registro de cumplimiento no válido" }, 400, origin);
      }
      const ownsPublication = await fetch(restUrl(baseUrl, "/rest/v1/pflab_publications", {
        select: "id", id: "eq." + publicationId, athlete_id: "eq." + athleteId, limit: "1"
      }), { headers });
      if (!ownsPublication.ok) return json({ error: "No se pudo validar la publicación" }, 502, origin);
      const owned = await ownsPublication.json();
      if (!Array.isArray(owned) || !owned.length) return json({ error: "Publicación no disponible para este perfil" }, 403, origin);
      const completionUrl = restUrl(baseUrl, "/rest/v1/pflab_exercise_completions", {
        athlete_id: "eq." + athleteId,
        publication_id: "eq." + publicationId,
        block: "eq." + block,
        exercise_index: "eq." + exerciseIndex
      });
      const saved = completed
        ? await fetch(restUrl(baseUrl, "/rest/v1/pflab_exercise_completions", { on_conflict: "athlete_id,publication_id,block,exercise_index" }), {
            method: "POST",
            headers: { ...headers, Prefer: "resolution=merge-duplicates,return=minimal" },
            body: JSON.stringify({ athlete_id: athleteId, publication_id: publicationId, block, exercise_index: exerciseIndex, completed: true, updated_at: new Date().toISOString() })
          })
        : await fetch(completionUrl, { method: "DELETE", headers: { ...headers, Prefer: "return=minimal" } });
      if (!saved.ok) return json({ error: "No se pudo guardar el cumplimiento" }, 502, origin);
      return json({ ok: true, completed }, 200, origin);
    }
    const routinesResponse = await fetch(restUrl(baseUrl, "/rest/v1/pflab_publications", {
      select: "id,published_at,week_start,day_index,day_date,routine",
      athlete_id: "eq." + athleteId,
      order: "week_start.desc,day_index.asc,published_at.desc",
      limit: "1000"
    }), { headers });
    if (!routinesResponse.ok) return json({ error: "No se pudo cargar la rutina" }, 502, origin);
    const completionResponse = await fetch(restUrl(baseUrl, "/rest/v1/pflab_exercise_completions", {
      select: "publication_id,block,exercise_index",
      athlete_id: "eq." + athleteId,
      completed: "eq.true",
      limit: "2000"
    }), { headers });
    if (!completionResponse.ok) return json({ error: "No se pudo cargar el cumplimiento" }, 502, origin);
    const publications = await routinesResponse.json();
    const completionRows = await completionResponse.json();
    const maxes = roster[0].training_maxes && typeof roster[0].training_maxes === "object" ? roster[0].training_maxes : {};
    const tailored = Array.isArray(publications) ? publications.map((publication: any) => ({
      ...publication,
      routine: withIndividualLoads(publication.routine, maxes)
    })) : [];
    const completed = Array.isArray(completionRows)
      ? completionRows.map((row: any) => `${row.publication_id}:${row.block}:${row.exercise_index}`)
      : [];
    return json({ publications: tailored, completed }, 200, origin);
  } catch {
    return json({ error: "No se pudo conectar con el servicio" }, 502, origin);
  }
});
