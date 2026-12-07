\set ON_ERROR_STOP on
begin;

-- Le compteur d appels d outil arrete une boucle.
--
-- Appel reel du 7 decembre 2026 : sept appels a check_availability en
-- quatorze secondes. Le compteur doit rendre 1, 2, 3... sans jamais sauter ni
-- repartir de zero.

insert into auth.users (id, email) values ('77777777-7777-7777-7777-777777777777', 'boucle@test.be');
insert into public.organizations (id, name, slug, country_code)
  values ('bbbbbbbb-7777-7777-7777-777777777777', 'Plomberie Boucle', 'plomberie-boucle', 'BE');
insert into public.organization_members (organization_id, user_id, role, status)
  values ('bbbbbbbb-7777-7777-7777-777777777777', '77777777-7777-7777-7777-777777777777', 'OWNER', 'ACTIVE');
insert into public.calls (id, organization_id, provider_call_id, status, started_at, direction)
  values ('dddddddd-7777-7777-7777-777777777777', 'bbbbbbbb-7777-7777-7777-777777777777', 'boucle-1', 'ANSWERED', now(), 'INBOUND');

\echo '--- sept appels de suite : le compteur doit aller de 1 a 7'
select public.compter_appel_outil('dddddddd-7777-7777-7777-777777777777', 'check_availability') as tour
from generate_series(1, 7);

\echo '--- un autre outil a son propre compteur, il repart a 1'
select public.compter_appel_outil('dddddddd-7777-7777-7777-777777777777', 'create_lead') as tour;

\echo '--- et une autre conversation aussi'
insert into public.calls (id, organization_id, provider_call_id, status, started_at, direction)
  values ('eeeeeeee-7777-7777-7777-777777777777', 'bbbbbbbb-7777-7777-7777-777777777777', 'boucle-2', 'ANSWERED', now(), 'INBOUND');
select public.compter_appel_outil('eeeeeeee-7777-7777-7777-777777777777', 'check_availability') as tour;

\echo '--- anon et authenticated ne peuvent pas toucher au compteur'
set role anon;
do $$
begin
  perform public.compter_appel_outil('dddddddd-7777-7777-7777-777777777777', 'check_availability');
  raise exception 'FAILLE : anon a pu incrementer le compteur';
exception
  when insufficient_privilege then raise notice 'correct : droit refuse a anon';
end
$$;
reset role;

\echo '--- le compteur disparait avec la conversation'
delete from public.calls where id = 'dddddddd-7777-7777-7777-777777777777';
select count(*) as lignes_restantes from public.call_tool_counters
where call_id = 'dddddddd-7777-7777-7777-777777777777';

rollback;
