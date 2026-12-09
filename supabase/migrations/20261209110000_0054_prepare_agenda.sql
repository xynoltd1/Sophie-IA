-- -----------------------------------------------------------------------------
-- 0054 — Tout ce qu il faut savoir avant de consulter l agenda, en UN appel
--
-- Suite de 0053. `check_availability` faisait, l un apres l autre :
--
--   1. select organizations.timezone      -> le fuseau
--   2. calendar_sync_state()              -> l agenda est-il a jour
--   3. select services                    -> la duree du soin demande
--   4. compter_appel_outil()              -> garde-fou contre la boucle
--   5. available_slots()                  -> les creneaux
--
-- Les quatre premiers ne dependent pas l un de l autre. Les reunir fait
-- tomber quatre allers-retours a un seul, sans changer une regle.
--
-- Pourquoi la liste des services est rendue ICI plutot que filtree en SQL :
-- la correspondance entre ce que le client a dit (« un detartrage ») et le
-- nom exact du service est faite en TypeScript, avec ses tests. La recopier
-- en SQL creerait deux regles qui divergent le jour ou l une change. La base
-- rend les faits ; le serveur fait la correspondance.
--
-- La fonction est `volatile` et non `stable` : elle incremente le compteur de
-- boucle. Ce compteur doit etre tenu par la base et pas par le modele — une
-- boucle coute de l argent a chaque tour, et l IA n est jamais le verrou
-- (section 20 du cahier des charges).
-- -----------------------------------------------------------------------------
create or replace function public.prepare_agenda(
  p_org     uuid,
  p_call_id uuid default null,
  p_tool    text default 'check_availability'
)
returns table (
  fuseau          text,
  agenda_connecte boolean,
  agenda_frais    boolean,
  tours           int,
  services        jsonb
)
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_fuseau    text;
  v_connecte  boolean;
  v_frais     boolean;
  v_tours     int := 0;
  v_services  jsonb;
begin
  if not public.is_org_member(p_org) then
    raise exception 'Droits insuffisants.' using errcode = '42501';
  end if;

  select o.timezone into v_fuseau
  from public.organizations o
  where o.id = p_org;

  v_fuseau := coalesce(v_fuseau, 'Europe/Brussels');

  select s.connected, s.is_fresh
  into v_connecte, v_frais
  from public.calendar_sync_state(p_org) s;

  -- Les services actifs avec une duree utilisable. Sans duree, un service ne
  -- sert a rien ici : c est la duree qui decide si un creneau convient.
  select coalesce(
           jsonb_agg(
             jsonb_build_object('name', sv.name, 'duration_minutes', sv.duration_minutes)
             order by sv.name
           ),
           '[]'::jsonb
         )
  into v_services
  from public.services sv
  where sv.organization_id = p_org
    and sv.is_active
    and sv.duration_minutes is not null
    and sv.duration_minutes > 0;

  -- Le compteur n est touche que si l appel est identifie. Un essai au
  -- navigateur n a pas d appel enregistre, et n a pas besoin du garde-fou.
  if p_call_id is not null then
    v_tours := public.compter_appel_outil(p_call_id, p_tool);
  end if;

  return query select v_fuseau, coalesce(v_connecte, false), coalesce(v_frais, false), v_tours, v_services;
end;
$$;

comment on function public.prepare_agenda(uuid, uuid, text) is
  'Fuseau, etat de synchronisation de l agenda, services actifs avec leur duree, et compteur de boucle : en une seule requete, avant available_slots(). Incremente le compteur, donc volatile.';

-- Le serveur seul. Ni `anon` ni `authenticated` (migration 0046).
revoke all on function public.prepare_agenda(uuid, uuid, text) from public;
revoke all on function public.prepare_agenda(uuid, uuid, text) from anon;
revoke all on function public.prepare_agenda(uuid, uuid, text) from authenticated;
grant execute on function public.prepare_agenda(uuid, uuid, text) to service_role;
