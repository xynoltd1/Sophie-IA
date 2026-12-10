-- -----------------------------------------------------------------------------
-- 0056 — my_organizations() rend enfin les colonnes que le code lui reclame
--
-- ## Le bug, signale le 10 decembre 2026
--
-- L artisan coche « conserver l enregistrement », choisit une duree, clique.
-- Le message dit « Les appels seront conserves chez vous pendant 30 jours ».
-- Les cases reviennent decochees. Il actualise : toujours decochees.
--
-- L ecriture en base, elle, marchait. C est la LECTURE qui etait fausse.
--
-- `my_organizations()` rendait six colonnes :
--   organization_id, name, slug, role, onboarding_step, onboarding_completed_at
--
-- Le type TypeScript `MyOrganizationRow` en declarait dix-sept, dont
-- `recording_enabled`, `audio_retention_days`, `recording_policy_accepted_at`
-- et `is_test_organization`. Les onze autres valaient `undefined` depuis le
-- premier jour.
--
-- ## Pourquoi personne ne l a vu
--
-- Le resultat de l appel est converti avec `as MyOrganizationRow[]`. Une
-- conversion de ce genre n est pas une verification : c est une affirmation.
-- Le compilateur a cru le developpeur sur parole, et il n y avait rien a
-- compiler qui puisse le contredire.
--
-- Pire : `undefined !== null` vaut VRAI. Donc
-- `canEnableRecording()` repondait « la charte est acceptee » pour toutes les
-- entreprises, y compris celles qui n avaient jamais rien accepte. L ecran
-- affichait une case cochee en lisant une valeur qui n existait pas.
--
-- ## La regle qui en sort
--
-- Une fonction SQL et le type qui la lit doivent etre verifies l un contre
-- l autre, par un test, et pas par la bonne volonte. Voir
-- tests/my-organizations.test.ts, qui compare les deux listes de colonnes et
-- tombe des qu elles divergent.
-- -----------------------------------------------------------------------------
-- Le type de retour change, donc PostgreSQL exige un drop : `create or
-- replace` refuse (« cannot change return type of existing function »). Et un
-- drop efface les droits, qu il faut redonner plus bas. Lecon de la migration
-- 0051, re-apprise ici par la vraie base.
drop function if exists public.my_organizations();

create function public.my_organizations()
returns table (
  organization_id              uuid,
  name                         text,
  slug                         citext,
  role                         public.member_role,
  onboarding_step              public.onboarding_step,
  onboarding_completed_at      timestamptz,
  recording_enabled            boolean,
  audio_retention_days         int,
  recording_notice_required    boolean,
  recording_notice_text        text,
  recording_policy_accepted_at timestamptz,
  is_test_organization         boolean,
  test_mode_enabled_by         uuid,
  test_mode_enabled_at         timestamptz
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select o.id, o.name, o.slug, m.role, o.onboarding_step, o.onboarding_completed_at,
         o.recording_enabled, o.audio_retention_days, o.recording_notice_required,
         o.recording_notice_text, o.recording_policy_accepted_at,
         o.is_test_organization, o.test_mode_enabled_by, o.test_mode_enabled_at
  from public.organizations o
  join public.organization_members m on m.organization_id = o.id
  where m.user_id = (select auth.uid())
    and m.status  = 'ACTIVE'
    and o.deleted_at is null
  order by o.created_at asc;
$$;

comment on function public.my_organizations() is
  'Les entreprises de l utilisateur connecte, avec leur politique d enregistrement. Les colonnes doivent correspondre au type MyOrganizationRow : un test les compare (ADR-063).';

-- Le drop ci-dessus a efface les droits. Les redonner n est pas une
-- precaution : sans ce bloc, la fonction existe et personne ne peut l appeler,
-- et l application se vide sans message d erreur.
revoke all on function public.my_organizations() from public;
revoke all on function public.my_organizations() from anon;
grant execute on function public.my_organizations() to authenticated;
