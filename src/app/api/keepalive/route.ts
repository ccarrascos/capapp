import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const ORIGENES = ["vercel-cron", "github-actions", "manual"] as const;
type Origen = (typeof ORIGENES)[number];

/**
 * Latido para que Supabase (plan gratuito) no pause el proyecto por
 * inactividad. Lo llaman el cron diario de Vercel (vercel.json) y GitHub
 * Actions cada 6 horas (.github/workflows/keepalive.yml).
 *
 * Una consulta mínima al día no bastó (aviso de pausa del 2026-12-01), así
 * que cada latido hace lo mismo que un uso real: consulta Auth, busca en la
 * matriz y en organizaciones, lee Storage y escribe en `latidos`. No usa
 * ninguna contraseña y sólo devuelve si cada paso funcionó, nunca datos.
 *
 * Falla cerrado: sin CRON_SECRET definido en Vercel el endpoint rechaza todo.
 * Se envía como "Authorization: Bearer <CRON_SECRET>".
 */
export async function GET(request: Request) {
  const secreto = process.env.CRON_SECRET;
  if (!secreto || request.headers.get("authorization") !== `Bearer ${secreto}`) {
    return new Response("No autorizado", { status: 401 });
  }

  const param = new URL(request.url).searchParams.get("origen");
  const origen: Origen = ORIGENES.includes(param as Origen)
    ? (param as Origen)
    : request.headers.get("user-agent")?.startsWith("vercel-cron")
      ? "vercel-cron"
      : "manual";

  const admin = createAdminClient();

  const [auth, matriz, organizaciones, storage] = await Promise.all([
    admin.auth.admin.listUsers({ page: 1, perPage: 1 }),
    admin.from("matriz_vigencia_capacitacion").select("estado_vigencia").limit(20),
    admin.from("organizaciones").select("id, razon_social").eq("activo", true).limit(5),
    admin.storage.from("logos").list("", { limit: 1 }),
  ]);

  const { data: previo } = await admin.from("latidos").select("total").eq("origen", origen).maybeSingle();
  const escritura = await admin
    .from("latidos")
    .upsert({ origen, ultimo: new Date().toISOString(), total: (previo?.total ?? 0) + 1 });

  const pasos = {
    auth: !auth.error,
    matriz: !matriz.error,
    organizaciones: !organizaciones.error,
    storage: !storage.error,
    escritura: !escritura.error,
  };
  const ok = Object.values(pasos).every(Boolean);
  if (!ok) console.error("[keepalive]", origen, pasos);

  return Response.json({ ok, origen, pasos }, { status: ok ? 200 : 503 });
}
