// Función de Supabase (Edge Function) que envía los emails del concurso.
//
// Usos:
//   { tipo: "confirmacion", id }                       → la llama la web al registrar un plato
//   { tipo: "ver", token }                             → la web, para cambiar una candidatura con su enlace
//   { tipo: "editado", token }                         → la web, después de guardar los cambios
//   { tipo: "enlace", email }                          → la web, para volver a pedir el enlace de cambios
//   { tipo: "personalizado", ids, asunto, cuerpo }     → la llama el panel; solo organizadores
//
// Envía por una de estas dos vías, según los secretos definidos en Supabase
// (Edge Functions → Secrets):
//
//   A) Cuenta de Gmail, gratis y sin dominio (ver apps-script/Codigo.gs):
//        CORREO_URL     dirección de la aplicación web de Apps Script
//        CORREO_CLAVE   la misma clave guardada en el script como CLAVE
//
//   B) Resend, con dominio propio:
//        RESEND_API_KEY clave de Resend
//        EMAIL_FROM     remitente, p. ej.  Concurso de Miniplatos UFV <concurso@tudominio.com>
//
// En las candidaturas en pareja, cada email se envía a las dos personas, cada una con su nombre.
//
// SUPABASE_URL, SUPABASE_ANON_KEY y SUPABASE_SERVICE_ROLE_KEY los pone Supabase.
// Con las claves nuevas de Supabase (sb_publishable_…) hay que desactivar
// "Verify JWT" en esta función: los permisos se comprueban aquí dentro.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Web del concurso y email de contacto (las respuestas a los emails llegan a la cuenta que los envía)
const WEB = (Deno.env.get("WEB_URL") ?? "https://investingufvx80.github.io").replace(/\/$/, "");
const CONTACTO = Deno.env.get("EMAIL_CONTACTO") ?? "cocurso80xinvesting@gmail.com";
const enlaceEdicion = (token: string) => `${WEB}/#editar=${token}`;

// Las direcciones web del texto se convierten en enlaces
const enlazar = (html: string) =>
  html.replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)»]/g, (u) => `<a href="${u}" style="color:#e51937;word-break:break-all">${u}</a>`);

// Plantilla común: blanca, con el punto coral
const plantilla = (texto: string) => `<!doctype html><html lang="es"><body style="margin:0;background:#f7f5f1;padding:32px 16px;font-family:Helvetica,Arial,sans-serif;color:#10294d">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" style="max-width:520px;background:#ffffff;border-radius:24px" cellpadding="0" cellspacing="0"><tr><td style="padding:36px 32px">
<div style="width:18px;height:18px;border-radius:50%;background:#e51937;margin-bottom:24px"></div>
<div style="font-size:16px;line-height:1.6">${enlazar(esc(texto)).replace(/\n/g, "<br>")}</div>
</td></tr></table>
<p style="font-size:12px;line-height:1.6;color:#5e6a80;margin:20px 0 0">Concurso de Miniplatos UFV · Investing UFV × 80 Grados<br><a href="${WEB}" style="color:#5e6a80">${WEB.replace(/^https?:\/\//, "")}</a> · ${CONTACTO}</p>
</td></tr></table></body></html>`;

const porGmail = () => !!(Deno.env.get("CORREO_URL") && Deno.env.get("CORREO_CLAVE"));
const porResend = () => !!(Deno.env.get("RESEND_API_KEY") && Deno.env.get("EMAIL_FROM"));

async function enviar(to: string, subject: string, texto: string) {
  if (porGmail()) {
    try {
      const r = await fetch(Deno.env.get("CORREO_URL")!, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ clave: Deno.env.get("CORREO_CLAVE"), para: to, asunto: subject, texto, html: plantilla(texto) }),
      });
      const res = await r.json();
      return res.ok ? { ok: true, detalle: "" } : { ok: false, detalle: String(res.error ?? "error").slice(0, 300) };
    } catch (e) {
      return { ok: false, detalle: String(e).slice(0, 300) };
    }
  }
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: Deno.env.get("EMAIL_FROM"), to: [to], subject, html: plantilla(texto), text: texto }),
  });
  return r.ok ? { ok: true, detalle: "" } : { ok: false, detalle: (await r.text()).slice(0, 300) };
}

const rellenar = (t: string, c: { nombre: string; plato: string }) =>
  t.replace(/\{\{\s*nombre\s*\}\}/g, c.nombre).replace(/\{\{\s*plato\s*\}\}/g, c.plato);

type Pareja = { nombre: string; apellidos: string; email: string } | null;
type Fila = { id: string; nombre: string; apellidos?: string; plato: string; email: string; modalidad?: string; pareja?: Pareja };

// Las personas de una candidatura: quien la registra y, si es en pareja, su compañero o compañera
const personas = (c: Fila) => {
  const lista = [{ nombre: c.nombre, email: c.email, otra: c.pareja?.nombre ?? "" }];
  if (c.modalidad === "pareja" && c.pareja?.email) lista.push({ nombre: c.pareja.nombre, email: c.pareja.email, otra: c.nombre });
  return lista;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!porGmail() && !porResend()) return json({ error: "EMAIL_SIN_CONFIGURAR" }, 503);

  let body: { tipo?: string; id?: string; ids?: string[]; asunto?: string; cuerpo?: string; etiqueta?: string; token?: string; email?: string };
  try { body = await req.json(); } catch { return json({ error: "PETICION_INVALIDA" }, 400); }

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const registrar = (candidatura_id: string, tipo: string, destinatario: string, asunto: string, r: { ok: boolean; detalle: string }) =>
    db.from("emails").insert({ candidatura_id, tipo, destinatario, asunto, estado: r.ok ? "enviado" : "error", detalle: r.detalle });

  // ---------- Confirmación al registrar un plato ----------
  if (body.tipo === "confirmacion") {
    if (!body.id) return json({ error: "PETICION_INVALIDA" }, 400);
    const { data: c } = await db.from("candidaturas").select("id, numero, estado, nombre, plato, email, creado, modalidad, pareja, token_edicion").eq("id", body.id).maybeSingle();
    if (!c) return json({ error: "NO_ENCONTRADA" }, 404);
    // Solo una vez, y solo justo después del registro
    const { count } = await db.from("emails").select("id", { count: "exact", head: true }).eq("candidatura_id", c.id).eq("tipo", "confirmacion");
    if ((count ?? 0) > 0 || Date.now() - new Date(c.creado).getTime() > 30 * 60 * 1000) return json({ ok: true, repetido: true });

    const enEspera = c.estado === "lista_espera";
    const enPareja = c.modalidad === "pareja";
    const tu = enPareja ? "vuestro" : "tu", te = enPareja ? "os" : "te";
    const asunto = enEspera
      ? `${enPareja ? "Vuestro" : "Tu"} miniplato está en lista de espera`
      : `Hemos recibido ${tu} miniplato (n.º ${c.numero})`;
    let todoOk = true;
    const cambiar = enPareja
      ? `Hasta el 15 de enero a las 23:59 podéis cambiar lo que queráis de la candidatura (textos, receta, fotos o vídeo) desde este enlace personal. No lo compartas:\n${enlaceEdicion(c.token_edicion)}`
      : `Hasta el 15 de enero a las 23:59 puedes cambiar lo que quieras de tu candidatura (textos, receta, fotos o vídeo) desde este enlace personal. No lo compartas:\n${enlaceEdicion(c.token_edicion)}`;
    const pie = `Bases del concurso: ${WEB}/bases.html\n¿Dudas? Responde a este email o escríbenos a ${CONTACTO}.`;
    for (const p of personas(c as Fila)) {
      const conQuien = enPareja ? `, que presentas en pareja con ${p.otra}` : "";
      const texto = enEspera
        ? `Hola ${p.nombre}:\n\nHemos guardado «${c.plato}»${conQuien}, pero las plazas del concurso ya están ocupadas. Está en lista de espera y ${te} avisaremos si queda una libre.\n\n${cambiar}\n\n${pie}\n\nInvesting UFV × 80 Grados`
        : `Hola ${p.nombre}:\n\nHemos recibido «${c.plato}»${conQuien}. Es el plato n.º ${c.numero} del Concurso de Miniplatos UFV.\n\n${cambiar}\n\nEl plazo cierra el 15 de enero. Después, el jurado de 80 Grados elegirá los 8 finalistas y ${te} escribiremos con el resultado. La final será el martes 2 de febrero a las 11:30.\n\n${pie}\n\nSuerte,\nInvesting UFV × 80 Grados`;
      const r = await enviar(p.email, asunto, texto);
      await registrar(c.id, "confirmacion", p.email, asunto, r);
      todoOk &&= r.ok;
    }
    return json({ ok: todoOk });
  }

  const esUuid = (s: unknown) => typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
  const cierre = async () => {
    const { data } = await db.from("ajustes").select("cierra").eq("id", 1).single();
    return new Date(data?.cierra ?? 0).getTime();
  };
  const haceMinutos = (min: number) => new Date(Date.now() - min * 60 * 1000).toISOString();
  const CAMPOS = "id, numero, estado, nombre, apellidos, email, telefono, grado, curso, modalidad, pareja, plato, resumen, concepto, ingredientes, elaboracion, alergenos, foto, fotos, video, editado, token_edicion";

  // ---------- Ver una candidatura con su enlace de cambios ----------
  if (body.tipo === "ver") {
    if (!esUuid(body.token)) return json({ error: "ENLACE_INVALIDO" });
    const { data: c } = await db.from("candidaturas").select(CAMPOS).eq("token_edicion", body.token).maybeSingle();
    if (!c) return json({ error: "ENLACE_INVALIDO" });
    const editable = c.estado !== "descartada" && Date.now() <= await cierre();
    const rutas = [c.foto, ...(c.fotos ?? []), c.video].filter(Boolean) as string[];
    const { data: firmadas } = rutas.length ? await db.storage.from("candidaturas").createSignedUrls(rutas, 3600) : { data: [] };
    const urls = Object.fromEntries((firmadas ?? []).filter((f) => f.signedUrl).map((f) => [f.path, f.signedUrl]));
    const { token_edicion: _t, ...datos } = c;
    return json({ ok: true, editable, descartada: c.estado === "descartada", candidatura: datos, urls });
  }

  // ---------- Después de guardar cambios: limpia archivos viejos y avisa por email ----------
  if (body.tipo === "editado") {
    if (!esUuid(body.token)) return json({ error: "ENLACE_INVALIDO" });
    const { data: c } = await db.from("candidaturas").select(CAMPOS).eq("token_edicion", body.token).maybeSingle();
    if (!c || !c.editado || Date.now() - new Date(c.editado).getTime() > 10 * 60 * 1000) return json({ ok: true, nada: true });

    // Fotos y vídeos sustituidos: se borran del almacén
    const usados = new Set([c.foto, ...(c.fotos ?? []), c.video].filter(Boolean));
    const { data: archivos } = await db.storage.from("candidaturas").list(c.id, { limit: 100 });
    const sobran = (archivos ?? []).map((f) => `${c.id}/${f.name}`).filter((ruta) => !usados.has(ruta));
    if (sobran.length) await db.storage.from("candidaturas").remove(sobran);

    // Un aviso como mucho cada 15 minutos, aunque se guarde varias veces seguidas
    const { count } = await db.from("emails").select("id", { count: "exact", head: true })
      .eq("candidatura_id", c.id).eq("tipo", "edicion").gte("creado", haceMinutos(15));
    if ((count ?? 0) === 0) {
      const asunto = `Hemos guardado los cambios de «${c.plato}»`;
      for (const p of personas(c as Fila)) {
        const texto = `Hola ${p.nombre}:\n\nHemos guardado los cambios del plato n.º ${c.numero}, «${c.plato}».\n\nSi quieres cambiar algo más, usa el mismo enlace hasta el 15 de enero a las 23:59:\n${enlaceEdicion(body.token as string)}\n\nSi no has hecho tú estos cambios, escríbenos a ${CONTACTO}.\n\nInvesting UFV × 80 Grados`;
        const r = await enviar(p.email, asunto, texto);
        await registrar(c.id, "edicion", p.email, asunto, r);
      }
    }
    return json({ ok: true });
  }

  // ---------- Volver a pedir el enlace de cambios ----------
  // Responde siempre lo mismo, haya o no candidatura con ese email.
  if (body.tipo === "enlace") {
    const email = String(body.email ?? "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) return json({ error: "EMAIL_INVALIDO" });
    if (Date.now() > await cierre()) return json({ ok: true, cerrado: true });
    const [{ data: suyas }, { data: dePareja }] = await Promise.all([
      db.from("candidaturas").select(CAMPOS).neq("estado", "descartada").eq("email", email).limit(1),
      db.from("candidaturas").select(CAMPOS).neq("estado", "descartada").eq("pareja->>email", email).limit(1),
    ]);
    const c = (suyas ?? [])[0] ?? (dePareja ?? [])[0];
    if (c) {
      const { count } = await db.from("emails").select("id", { count: "exact", head: true })
        .eq("candidatura_id", c.id).eq("tipo", "enlace").eq("destinatario", email).gte("creado", haceMinutos(10));
      const p = personas(c as Fila).find((x) => x.email.toLowerCase() === email);
      if ((count ?? 0) === 0 && p) {
        const asunto = `Tu enlace para cambiar «${c.plato}»`;
        const texto = `Hola ${p.nombre}:\n\nAquí tienes el enlace para cambiar el plato n.º ${c.numero}, «${c.plato}». Funciona hasta el 15 de enero a las 23:59:\n${enlaceEdicion(c.token_edicion)}\n\nSi no has pedido este enlace, puedes ignorar este email.\n\nInvesting UFV × 80 Grados`;
        const r = await enviar(p.email, asunto, texto);
        await registrar(c.id, "enlace", p.email, asunto, r);
      }
    }
    return json({ ok: true });
  }

  // ---------- Email del panel: solo organizadores ----------
  if (body.tipo === "personalizado") {
    const auth = req.headers.get("Authorization") ?? "";
    const comoUsuario = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: esAdmin } = await comoUsuario.rpc("es_admin");
    if (esAdmin !== true) return json({ error: "SIN_ACCESO" }, 403);

    const ids = (body.ids ?? []).slice(0, 200);
    const asunto = (body.asunto ?? "").trim();
    const cuerpo = (body.cuerpo ?? "").trim();
    if (!ids.length || !asunto || !cuerpo) return json({ error: "PETICION_INVALIDA" }, 400);

    const { data: lista } = await db.from("candidaturas").select("id, nombre, plato, email, modalidad, pareja").in("id", ids);
    const envios = (lista ?? []).flatMap((c) => personas(c as Fila).map((p) => ({ c, p })));
    let enviados = 0, errores = 0;
    for (const { c, p } of envios) {
      const datos = { nombre: p.nombre, plato: c.plato };
      const a = rellenar(asunto, datos);
      const r = await enviar(p.email, a, rellenar(cuerpo, datos));
      await registrar(c.id, body.etiqueta === "finalista" ? "finalista" : "personalizado", p.email, a, r);
      r.ok ? enviados++ : errores++;
      if (r.detalle === "LIMITE_DIARIO") { errores = envios.length - enviados; break; } // Gmail: 100 al día
      await new Promise((ok) => setTimeout(ok, 600)); // los servicios limitan los envíos por segundo
    }
    return json({ enviados, errores });
  }

  return json({ error: "PETICION_INVALIDA" }, 400);
});
