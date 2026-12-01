-- =====================================================================
-- Migración 0035: tabla de "latidos" para /api/keepalive.
--
-- El plan gratuito de Supabase pausa proyectos con poca actividad. Una
-- consulta mínima diaria no bastó (aviso del 2026-12-01), así que cada
-- latido además ESCRIBE aquí. Una sola fila por origen (vercel-cron,
-- github-actions); sin datos personales.
--
-- RLS activado y sin políticas: sólo el service role (servidor) la usa.
-- =====================================================================

create table if not exists latidos (
  origen text primary key check (char_length(origen) <= 40),
  ultimo timestamptz not null default now(),
  total bigint not null default 0
);

alter table latidos enable row level security;
