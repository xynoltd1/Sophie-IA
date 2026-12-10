\set ON_ERROR_STOP on
begin;

-- my_organizations() doit rendre la politique d enregistrement.
--
-- Bug du 10 decembre 2026 : l artisan coche « conserver l enregistrement »,
-- clique, le message dit que c est enregistre, et les cases reviennent
-- decochees. L ecriture marchait ; c est la lecture qui etait fausse.
--
-- La fonction rendait six colonnes, le type TypeScript en declarait dix-sept.
-- Les onze autres valaient `undefined`. Et `undefined !== null` vaut VRAI,
-- donc l application croyait la charte acceptee partout.

insert into auth.users (id, email) values ('66666666-6666-6666-6666-666666666666', 'colonnes@test.be');

insert into public.organizations (
  id, name, slug, country_code,
  recording_enabled, recording_policy_accepted_at, audio_retention_days
) values (
  'aaaaaaaa-6666-6666-6666-666666666666', 'Avec Enregistrement', 'avec-enregistrement', 'BE',
  true, '2026-12-10T09:00:00Z', 90
);
insert into public.organization_members (organization_id, user_id, role, status)
  values ('aaaaaaaa-6666-6666-6666-666666666666', '66666666-6666-6666-6666-666666666666', 'OWNER', 'ACTIVE');

insert into public.organizations (id, name, slug, country_code)
  values ('aaaaaaaa-5555-5555-5555-555555555555', 'Sans Enregistrement', 'sans-enregistrement', 'BE');
insert into public.organization_members (organization_id, user_id, role, status)
  values ('aaaaaaaa-5555-5555-5555-555555555555', '66666666-6666-6666-6666-666666666666', 'OWNER', 'ACTIVE');

set local request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';
set local request.jwt.claim.role = 'authenticated';

\echo '--- la politique d enregistrement est rendue, et elle est JUSTE'
select name, recording_enabled, audio_retention_days,
       recording_policy_accepted_at is not null as acceptee,
       is_test_organization
from public.my_organizations()
order by name;

\echo '--- une entreprise sans acceptation rend bien NULL, pas une colonne absente'
-- C est le coeur du bug : une colonne absente devient `undefined` en
-- JavaScript, et `undefined !== null` est VRAI. L application croyait donc la
-- charte acceptee. NULL, lui, se compare correctement.
select recording_policy_accepted_at is null as vraiment_null
from public.my_organizations()
where name = 'Sans Enregistrement';

\echo '--- les quatorze colonnes rendues, telles que PostgreSQL les declare'
select pg_get_function_result(p.oid) as signature_de_retour
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'my_organizations';

\echo '--- anon ne peut pas appeler la fonction'
reset role;
set local request.jwt.claim.role = 'anon';
set role anon;
do $$
begin
  perform * from public.my_organizations();
  raise exception 'FAILLE : anon a pu lister des entreprises';
exception
  when insufficient_privilege then raise notice 'correct : my_organizations refuse a anon';
end
$$;
reset role;

rollback;
