-- 0050 — Compter les appels d un outil pendant une conversation
--
-- Le probleme corrige ici
-- ----------------------
-- Appel reel du 7 decembre 2026, 11h52. L appelant demande « neuf heures ».
-- La transcription le coupe en morceaux : « 91. », « 9. », « Heures. ».
-- Le modele appelle `check_availability`, recoit la liste, ne trouve pas son
-- compte, et rappelle. Sept fois de suite, en quatorze secondes, en disant a
-- chaque fois « Je consulte l agenda. Un instant. »
--
-- Le client entend la meme phrase sept fois. Chaque tour coute un aller-retour
-- serveur, un appel au modele et une synthese vocale. Rien ne l arretait.
--
-- Pourquoi le prompt ne suffit pas
-- --------------------------------
-- On peut ecrire dans le prompt « n appelle pas cet outil en boucle ». C est
-- une consigne, et une consigne se neglige — la 0.41.0 l a montre avec
-- `preferred_time`. Une boucle coute de l argent a chaque tour : elle doit
-- etre arretee par le serveur, pas demandee au modele.
--
-- L IA n est jamais le verrou (section 20). Ce principe valait pour la
-- double reservation ; il vaut aussi ici.
--
-- Le compteur
-- -----------
-- Une ligne par couple (conversation, outil). `on conflict` incremente et
-- rend la nouvelle valeur en une seule operation : deux appels simultanes ne
-- peuvent pas lire le meme chiffre.
--
-- La table se vide avec les appels auxquels elle se rattache : `on delete
-- cascade` depuis `calls`.

create table if not exists public.call_tool_counters (
  call_id     uuid not null references public.calls (id) on delete cascade,
  tool        text not null,
  n           int  not null default 0,
  first_at    timestamptz not null default now(),
  last_at     timestamptz not null default now(),
  primary key (call_id, tool)
);

comment on table public.call_tool_counters is
  'Combien de fois chaque outil a ete appele pendant une conversation. Sert a arreter une boucle cote serveur, sans dependre du modele.';

alter table public.call_tool_counters enable row level security;

-- Aucune politique : seul le serveur y touche, avec la cle de service. Un
-- navigateur n a aucune raison de lire ce compteur.

grant select, insert, update on public.call_tool_counters to service_role;

create or replace function public.compter_appel_outil(
  p_call_id uuid,
  p_tool    text
)
returns int
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  total int;
begin
  insert into public.call_tool_counters (call_id, tool, n)
  values (p_call_id, p_tool, 1)
  on conflict (call_id, tool) do update
    set n = public.call_tool_counters.n + 1,
        last_at = now()
  returning n into total;

  return total;
end;
$$;

comment on function public.compter_appel_outil(uuid, text) is
  'Incremente et rend le nombre d appels de cet outil pour cette conversation. Une seule operation : deux appels simultanes ne lisent pas le meme chiffre.';

-- Le serveur seul. Ni `anon` ni `authenticated` (migration 0046).
revoke all on function public.compter_appel_outil(uuid, text) from public;
revoke all on function public.compter_appel_outil(uuid, text) from anon;
revoke all on function public.compter_appel_outil(uuid, text) from authenticated;
grant execute on function public.compter_appel_outil(uuid, text) to service_role;
