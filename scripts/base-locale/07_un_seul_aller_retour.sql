\set ON_ERROR_STOP on
begin;

-- Les deux fonctions qui remplacent sept allers-retours par trois.
--
-- Mesure du 8 decembre 2026 : check_availability prenait 1,9 seconde, dont
-- l essentiel en allers-retours vers la base. 0053 et 0054 les regroupent.
-- Ce parcours verifie que le regroupement ne change AUCUNE reponse.

insert into auth.users (id, email) values ('88888888-8888-8888-8888-888888888888', 'vitesse@test.be');

insert into public.organizations (id, name, slug, country_code, timezone, is_test_organization)
  values ('bbbbbbbb-8888-8888-8888-888888888888', 'Cabinet Vitesse', 'cabinet-vitesse', 'BE', 'Europe/Brussels', false);
insert into public.organization_members (organization_id, user_id, role, status)
  values ('bbbbbbbb-8888-8888-8888-888888888888', '88888888-8888-8888-8888-888888888888', 'OWNER', 'ACTIVE');

insert into public.organizations (id, name, slug, country_code, is_test_organization,
                                  test_mode_enabled_by, test_mode_enabled_at)
  values ('bbbbbbbb-9999-9999-9999-999999999999', 'Bac a sable', 'bac-a-sable', 'BE', true,
          '88888888-8888-8888-8888-888888888888', now());

insert into public.phone_numbers (organization_id, e164, is_active)
  values ('bbbbbbbb-8888-8888-8888-888888888888', '+32460236601', true);
insert into public.phone_numbers (organization_id, e164, is_active)
  values ('bbbbbbbb-9999-9999-9999-999999999999', '+32460236699', true);

insert into public.calls (id, organization_id, provider_call_id, status, started_at, direction, from_e164)
  values ('dddddddd-8888-8888-8888-888888888888', 'bbbbbbbb-8888-8888-8888-888888888888',
          'vitesse-1', 'ANSWERED', now(), 'INBOUND', '+32470111222');

insert into public.services (organization_id, name, duration_minutes, is_active)
  values ('bbbbbbbb-8888-8888-8888-888888888888', 'Detartrage', 45, true),
         ('bbbbbbbb-8888-8888-8888-888888888888', 'Urgence dentaire', 30, true),
         ('bbbbbbbb-8888-8888-8888-888888888888', 'Couronne', 60, true),
         ('bbbbbbbb-8888-8888-8888-888888888888', 'Service retire', 30, false);

\echo '--- contexte_appel : le numero appele donne tout en une fois'
select organization_id = 'bbbbbbbb-8888-8888-8888-888888888888' as bonne_org,
       is_test, call_id = 'dddddddd-8888-8888-8888-888888888888' as bon_appel,
       from_e164, source
from public.contexte_appel('+32460236601', 'vitesse-1');

\echo '--- le numero APPELE prime : meme avec un appel d une autre org, l org du numero gagne'
select organization_id = 'bbbbbbbb-9999-9999-9999-999999999999' as org_du_numero, source
from public.contexte_appel('+32460236699', 'vitesse-1');

\echo '--- sans numero, l appel enregistre suffit'
select organization_id = 'bbbbbbbb-8888-8888-8888-888888888888' as bonne_org, source
from public.contexte_appel(null, 'vitesse-1');

\echo '--- une organisation d essai est marquee essai, une vraie ne l est jamais'
select
  (select is_test from public.contexte_appel('+32460236699', null)) as essai_attendu_vrai,
  (select is_test from public.contexte_appel('+32460236601', null)) as essai_attendu_faux;

\echo '--- numero inconnu : aucune ligne, le serveur garde ses autres recours'
select count(*) as lignes from public.contexte_appel('+32499999999', 'inexistant');

-- prepare_agenda n est appelee que par notre serveur. On se presente donc
-- comme lui, exactement comme le fait la cle service_role en production.
set local request.jwt.claims = '{"role":"service_role"}';

\echo '--- prepare_agenda : fuseau, agenda, services et compteur en une fois'
select fuseau, agenda_connecte, agenda_frais, tours,
       jsonb_array_length(services) as nb_services
from public.prepare_agenda('bbbbbbbb-8888-8888-8888-888888888888',
                           'dddddddd-8888-8888-8888-888888888888');

\echo '--- les services inactifs sont ecartes (la duree est NOT NULL en base)'
select services from public.prepare_agenda('bbbbbbbb-8888-8888-8888-888888888888', null);

\echo '--- le compteur avance a chaque appel, comme avant'
select tours from public.prepare_agenda('bbbbbbbb-8888-8888-8888-888888888888',
                                        'dddddddd-8888-8888-8888-888888888888');
select tours from public.prepare_agenda('bbbbbbbb-8888-8888-8888-888888888888',
                                        'dddddddd-8888-8888-8888-888888888888');

\echo '--- sans agenda connecte : connecte faux, frais faux. Zeli ne doit rien inventer.'
select agenda_connecte, agenda_frais
from public.prepare_agenda('bbbbbbbb-8888-8888-8888-888888888888', null);

\echo '--- anon ne peut appeler ni l une ni l autre'
set role anon;
do $$
begin
  perform * from public.contexte_appel('+32460236601', 'vitesse-1');
  raise exception 'FAILLE : anon a pu resoudre une organisation par son numero';
exception
  when insufficient_privilege then raise notice 'correct : contexte_appel refuse a anon';
end
$$;
do $$
begin
  perform * from public.prepare_agenda('bbbbbbbb-8888-8888-8888-888888888888', null);
  raise exception 'FAILLE : anon a pu lire les services et le fuseau';
exception
  when insufficient_privilege then raise notice 'correct : prepare_agenda refuse a anon';
end
$$;
reset role;

\echo '--- authenticated non plus : ces deux fonctions contournent RLS'
set role authenticated;
do $$
begin
  perform * from public.contexte_appel('+32460236601', 'vitesse-1');
  raise exception 'FAILLE : authenticated a pu resoudre une organisation par son numero';
exception
  when insufficient_privilege then raise notice 'correct : contexte_appel refuse a authenticated';
end
$$;
do $$
begin
  perform * from public.prepare_agenda('bbbbbbbb-8888-8888-8888-888888888888', null);
  raise exception 'FAILLE : authenticated a pu lire les services et le fuseau';
exception
  when insufficient_privilege then raise notice 'correct : prepare_agenda refuse a authenticated';
end
$$;
reset role;

rollback;
