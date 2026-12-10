\set ON_ERROR_STOP on
begin;

-- Le plafond de conservation, l acceptation datee, et le refus de la fabriquer.
--
-- ADR-062 remplace l ADR-013. Trois choses a prouver sur une vraie base :
-- le plafond tient a 180, le defaut reste 30, et une acceptation ne s ecrit
-- que si on l affirme explicitement.

insert into auth.users (id, email) values ('77777777-7777-7777-7777-777777777777', 'conservation@test.be');

\echo '--- le plafond est bien 180 jours'
select public.max_audio_retention_days() = 180 as plafond_six_mois;

\echo '--- une entreprise creee SANS acceptation n a pas de date'
set local request.jwt.claim.sub = '77777777-7777-7777-7777-777777777777';
set local request.jwt.claim.role = 'authenticated';
select public.create_organization('Sans Accord', 'BE', '32', 'Europe/Brussels', 'fr') as id \gset
select
  recording_policy_accepted_at is null as pas_d_acceptation,
  recording_enabled              as enregistrement_actif_par_defaut,
  audio_retention_days           as defaut_jours
from public.organizations where id = :'id';

\echo '--- une entreprise creee AVEC acceptation porte la date du jour'
select public.create_organization('Avec Accord', 'BE', '32', 'Europe/Brussels', 'fr', true) as id2 \gset
select
  recording_policy_accepted_at is not null                     as acceptation_datee,
  recording_policy_accepted_at::date = current_date            as datee_aujourd_hui,
  recording_enabled                                            as enregistrement_actif,
  audio_retention_days                                         as defaut_jours
from public.organizations where id = :'id2';

\echo '--- 180 jours est accepte'
update public.organizations set audio_retention_days = 180 where id = :'id2';
select audio_retention_days from public.organizations where id = :'id2';

\echo '--- 90 jours est accepte'
update public.organizations set audio_retention_days = 90 where id = :'id2';
select audio_retention_days from public.organizations where id = :'id2';

\echo '--- 181 jours est REFUSE par la base, pas par le code'
do $$
begin
  update public.organizations set audio_retention_days = 181
  where name = 'Avec Accord';
  raise exception 'FAILLE : la base a accepte plus de six mois de conservation';
exception
  when check_violation then raise notice 'correct : 181 jours refuse par la contrainte';
end
$$;

\echo '--- zero jour est REFUSE aussi'
do $$
begin
  update public.organizations set audio_retention_days = 0
  where name = 'Avec Accord';
  raise exception 'FAILLE : la base a accepte une conservation de zero jour';
exception
  when check_violation then raise notice 'correct : 0 jour refuse par la contrainte';
end
$$;

\echo '--- sans acceptation, recording_allowed refuse meme si l enregistrement est actif'
select public.recording_allowed(:'id', false)  as appel_reel_refuse,
       public.recording_allowed(:'id', true)   as essai_refuse_aussi;

\echo '--- acceptee mais PAS organisation d essai : le drapeau d essai est ignore (ADR-019)'
-- Attendu FAUX. L annonce applicable n est pas validee juridiquement, et le
-- drapeau d essai ne cree pas de dispense dans une organisation reelle. Mon
-- premier test attendait VRAI ici : c etait le test qui avait tort, pas le
-- code.
select public.recording_allowed(:'id2', true) as doit_etre_faux;

\echo '--- organisation d essai acceptee : la, l essai est autorise'
-- Le mode essai ne se pose pas par un UPDATE : un declencheur le reserve a
-- l administration de la plateforme. On insere donc directement, ce qui est
-- exactement ce que fait le Super Admin.
insert into public.organizations (
  id, name, slug, country_code, is_test_organization,
  test_mode_enabled_by, test_mode_enabled_at,
  recording_enabled, recording_policy_accepted_at
) values (
  'cccccccc-7777-7777-7777-777777777777', 'Bac Essai', 'bac-essai', 'BE', true,
  '77777777-7777-7777-7777-777777777777', now(),
  true, now()
);

select public.recording_allowed('cccccccc-7777-7777-7777-777777777777', true)  as essai_autorise,
       public.recording_allowed('cccccccc-7777-7777-7777-777777777777', false) as appel_reel_toujours_refuse;

\echo '--- anon ne peut pas creer d entreprise'
set local request.jwt.claim.role = 'anon';
set role anon;
do $$
begin
  perform public.create_organization('Pirate', 'BE', '32', 'Europe/Brussels', 'fr', true);
  raise exception 'FAILLE : anon a pu creer une entreprise';
exception
  when insufficient_privilege then raise notice 'correct : create_organization refuse a anon';
end
$$;
reset role;

rollback;
