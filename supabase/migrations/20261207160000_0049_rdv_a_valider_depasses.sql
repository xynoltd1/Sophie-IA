-- 0049 — L accueil ne compte que les rendez-vous encore honorables
--
-- Le probleme corrige ici
-- ----------------------
-- L accueil annonce « 1 rendez-vous a valider ». On clique, on arrive sur
-- l agenda, et il dit « aucun rendez-vous a venir ». Constate le 2026-12-07.
--
-- Les deux ecrans avaient raison, et ils ne parlaient pas de la meme chose :
--
--   `dashboard_counts` comptait TOUS les rendez-vous en attente d accord,
--   quelle que soit leur date.
--
--   L agenda n affiche que ceux dont l heure est encore devant nous
--   (`starts_at >= now()`).
--
-- Un rendez-vous demande pour une heure deja passee etait donc compte sans
-- etre montrable. Le professionnel voit un travail a faire et ne le trouve
-- nulle part.
--
-- La regle
-- --------
-- L accueil repond a « qu est-ce qui demande mon attention maintenant ? »
-- (section 61). Accorder un rendez-vous dont l heure est passee n a pas de
-- sens : le client n a pas ete recu. Ce n est plus un accord a donner, c est
-- un client a rappeler.
--
-- Le compte ne retient donc que les rendez-vous qui ne sont pas encore
-- termines. Les autres ne disparaissent pas : l agenda les affiche a part,
-- sous « Dépassés, jamais traités », parce qu un client oublie est pire
-- qu un chiffre faux.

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

    -- Seuls les rendez-vous encore honorables. `ends_at` et non `starts_at` :
    -- un rendez-vous commence a l instant est encore a accorder.
    (select count(*)::int from public.appointments a
      where a.organization_id = org_id
        and a.status = 'PENDING_APPROVAL'
        and a.ends_at > now()),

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
