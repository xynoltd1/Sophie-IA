\set ON_ERROR_STOP on

-- Un visiteur non connecte ne peut pas appeler les fonctions du serveur.
--
-- Le conseiller Supabase avait releve trente-quatre fonctions `security
-- definer` executables par `anon`. Quatre d entre elles prenaient un
-- identifiant d organisation sans verifier l appelant, dont une qui ECRIT
-- (release_expired_holds). La migration 0046 les a refermees ; ce scenario le
-- prouve au lieu de le supposer.

\echo '--- anon ne peut PAS liberer les creneaux d une entreprise (ecriture)'
set role anon;
do $$
begin
  perform public.release_expired_holds('00000000-0000-0000-0000-000000000000');
  raise exception 'FAILLE : anon a pu appeler release_expired_holds';
exception
  when insufficient_privilege then
    raise notice 'correct : droit refuse a anon';
end
$$;
reset role;

\echo '--- anon ne peut PAS lire la politique d enregistrement'
set role anon;
do $$
begin
  perform public.recording_allowed('00000000-0000-0000-0000-000000000000', false);
  raise exception 'FAILLE : anon a pu appeler recording_allowed';
exception
  when insufficient_privilege then
    raise notice 'correct : droit refuse a anon';
end
$$;
reset role;

\echo '--- anon ne peut PAS savoir si un appel est un essai'
set role anon;
do $$
begin
  perform public.call_is_test('00000000-0000-0000-0000-000000000000');
  raise exception 'FAILLE : anon a pu appeler call_is_test';
exception
  when insufficient_privilege then
    raise notice 'correct : droit refuse a anon';
end
$$;
reset role;

\echo '--- un utilisateur connecte non plus : ces fonctions sont du serveur'
set role authenticated;
do $$
begin
  perform public.release_expired_holds('00000000-0000-0000-0000-000000000000');
  raise exception 'FAILLE : authenticated a pu appeler release_expired_holds';
exception
  when insufficient_privilege then
    raise notice 'correct : droit refuse a authenticated';
end
$$;
reset role;

\echo '--- en revanche, le lien de rendez-vous doit rester ouvert a anon'
set role anon;
select public.proposal_by_token('jeton-inexistant') is null as jeton_inconnu_rend_null;
reset role;

\echo '--- et le serveur garde tous ses droits'
set role service_role;
select public.recording_allowed('00000000-0000-0000-0000-000000000000', false) is not null as serveur_peut_lire;
reset role;

\echo '--- plus aucune fonction publique sans chemin de recherche fixe'
select count(*) as fonctions_sans_search_path
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.prokind = 'f'
  and not exists (
    select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) c
    where c like 'search_path=%'
  );

\echo '--- aucune fonction SECURITY DEFINER ouverte a anon, hors les deux du jeton'
-- C est la propriete qui compte. Une fonction `security invoker` ouverte a
-- `anon` est sans danger : elle s execute avec les droits de l appelant, donc
-- RLS s applique. Une fonction `security definer` ouverte a `anon` contourne
-- RLS pour un visiteur sans compte : c est la faille du 2026-12-04.
-- Attendu : zero ligne.
select p.proname
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.prosecdef
  and has_function_privilege('anon', p.oid, 'execute')
  and p.proname not in ('proposal_by_token', 'respond_to_proposal')
order by 1;

\echo '--- et aucune fonction SECURITY DEFINER sans chemin de recherche fixe'
select p.proname
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.prosecdef
  and not exists (
    select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) c
    where c like 'search_path=%'
  )
order by 1;
