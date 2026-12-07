-- 0048 — Une entreprise en mode essai voit ses propres essais
--
-- Le probleme corrige ici
-- ----------------------
-- La section 45 demande que les appels d essai ne polluent pas les vrais
-- prospects ni les statistiques. C est ce que font `dashboard_counts` (0029)
-- et `activite_zeli` (0045) : ils excluent `is_test = true`.
--
-- Mais une entreprise **en mode essai** n a que des appels d essai. Son ecran
-- d accueil reste donc vide quoi qu elle fasse : elle teste toute la journee
-- et ne voit jamais rien. Constate le 7 decembre 2026 : « je n ai pas vu
-- l appel que je viens de tester, ni dans les appels ni dans l accueil ».
--
-- La regle n etait pas fausse, elle etait incomplete. Elle visait a proteger
-- les vrais chiffres d une vraie entreprise. Une entreprise en mode essai n a
-- pas de vrais chiffres a proteger : ses essais SONT son activite.
--
-- La regle corrigee
-- -----------------
--   Une organisation en mode essai compte ses appels d essai.
--   Une organisation reelle ne les compte jamais.
--
-- Le jour ou elle quitte le mode essai, ses chiffres redeviennent ceux des
-- vrais clients, sans rien effacer.
--
-- Pourquoi `create or replace` et non `drop`
-- ------------------------------------------
-- La signature ne change pas, donc les droits d execution poses par les
-- migrations 0041 et 0046 sont conserves. Un `drop` les effacerait, et la
-- fonction deviendrait inappelable sans que rien ne le signale (lecon de la
-- 0.21.0).

create or replace function public.dashboard_counts(org_id uuid)
returns table (
  urgent_leads       int,
  new_leads          int,
  overdue_tasks      int,
  tasks_today        int,
  open_leads         int,
  contacts_total     int,
  pending_appointments int,
  calls_no_followup  int,
  calls_failed       int
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  fuseau text;
  mode_essai boolean;
begin
  if not public.is_org_member(org_id) then
    raise exception 'Droits insuffisants.' using errcode = '42501';
  end if;

  select o.timezone, o.is_test_organization
    into fuseau, mode_essai
    from public.organizations o where o.id = org_id;

  fuseau := coalesce(fuseau, 'Europe/Brussels');
  mode_essai := coalesce(mode_essai, false);

  return query
  select
    (select count(*)::int from public.leads l
      where l.organization_id = org_id
        and l.priority = 'URGENT'
        and l.status not in ('WON', 'LOST')),
    (select count(*)::int from public.leads l
      where l.organization_id = org_id and l.status = 'NEW'),
    (select count(*)::int from public.tasks t
      where t.organization_id = org_id
        and t.status = 'OPEN'
        and t.due_at is not null
        and t.due_at < now()),
    (select count(*)::int from public.tasks t
      where t.organization_id = org_id
        and t.status = 'OPEN'
        and t.due_at is not null
        and (t.due_at at time zone fuseau)::date = (now() at time zone fuseau)::date),
    (select count(*)::int from public.leads l
      where l.organization_id = org_id and l.status not in ('WON', 'LOST')),
    (select count(*)::int from public.contacts c
      where c.organization_id = org_id),
    (select count(*)::int from public.appointments a
      where a.organization_id = org_id
        and a.status = 'PENDING_APPROVAL'),
    (select count(*)::int from public.calls c
      where c.organization_id = org_id
        and c.deleted_at is null
        and c.status = 'COMPLETED'
        and (mode_essai or c.is_test = false)
        and (c.duration_seconds is null or c.duration_seconds >= 15)
        and c.started_at > now() - interval '7 days'
        and not exists (select 1 from public.leads        x where x.call_id = c.id)
        and not exists (select 1 from public.appointments x where x.call_id = c.id)
        and not exists (select 1 from public.tasks        x where x.call_id = c.id)),
    (select count(*)::int from public.calls c
      where c.organization_id = org_id
        and c.deleted_at is null
        and c.status in ('MISSED', 'FAILED')
        and (mode_essai or c.is_test = false)
        and c.started_at > now() - interval '7 days');
end;
$$;

create or replace function public.activite_zeli(org_id uuid)
returns table (appels int, prospects int, rendez_vous int)
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  depuis timestamptz := now() - interval '7 days';
  mode_essai boolean;
begin
  select coalesce(o.is_test_organization, false) into mode_essai
    from public.organizations o where o.id = org_id;
  mode_essai := coalesce(mode_essai, false);

  return query
  select
    (select count(*)::int from public.calls c
      where c.organization_id = org_id
        and c.started_at > depuis
        and (mode_essai or c.is_test = false)
        and c.deleted_at is null),

    (select count(*)::int from public.leads l
      where l.organization_id = org_id
        and l.created_at > depuis
        and (mode_essai or not exists (
          select 1 from public.calls c
          where c.id = l.call_id and c.is_test = true))),

    (select count(*)::int from public.appointments a
      where a.organization_id = org_id
        and a.created_at > depuis
        and a.status <> 'REJECTED'
        and (mode_essai or not exists (
          select 1 from public.calls c
          where c.id = a.call_id and c.is_test = true)));
end;
$$;

comment on function public.activite_zeli(uuid) is
  'Activite de Zeli sur sept jours. Une organisation reelle exclut les appels d essai (section 45) ; une organisation en mode essai les compte, sinon son accueil reste vide.';
