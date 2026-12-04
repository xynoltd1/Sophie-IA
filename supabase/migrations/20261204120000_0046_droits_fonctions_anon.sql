-- 0046 — Fermer l execution des fonctions aux visiteurs non connectes
--
-- Le probleme corrige ici
-- ----------------------
-- Le conseiller de securite Supabase a releve, le 2026-12-04, quatre-vingt-neuf
-- avertissements. Le plus grave : trente-quatre fonctions `security definer`
-- executables par le role `anon`, c est-a-dire par n importe qui, sans compte.
--
-- PostgreSQL accorde EXECUTE a PUBLIC a la creation d une fonction. PUBLIC
-- contient `anon` et `authenticated`. Chaque fonction livree etait donc
-- ouverte par defaut, et seules les quatorze de la migration 0041 avaient ete
-- refermees. C est le troisieme verrou de la doctrine du projet (droit sur la
-- table, politique RLS, droit d execution de la fonction) et il manquait.
--
-- `security definer` signifie que la fonction s execute avec les droits de son
-- proprietaire : les politiques RLS ne s appliquent pas a l interieur. Une
-- fonction qui prend un identifiant d organisation en parametre, sans verifier
-- l appartenance de l appelant, rend donc les donnees d une entreprise a qui
-- sait son identifiant.
--
-- Quatre fonctions etaient dans ce cas :
--
--   call_is_test              lit un appel
--   recording_allowed         lit la politique d enregistrement
--   resolve_recording_notice  lit le texte de l annonce legale
--   release_expired_holds     ECRIT : libere les creneaux retenus
--
-- La derniere est la plus grave. Un visiteur non connecte pouvait liberer les
-- creneaux retenus d une entreprise qu il ne connaissait pas, en passant son
-- identifiant. Aucune de ces quatre n est appelee par le navigateur : elles le
-- sont uniquement par le serveur, avec la cle de service.
--
-- La regle appliquee
-- ------------------
--   1. EXECUTE est retire a PUBLIC **et** a `anon` et `authenticated`, un par
--      un. Les deux retraits sont necessaires et aucun ne remplace l autre :
--      un droit detenu via PUBLIC ne se retire pas role par role, et un droit
--      accorde directement a un role ne se retire pas en retirant PUBLIC.
--      Omettre le second laissait `authenticated` appeler
--      `release_expired_holds`, car une migration anterieure lui avait accorde
--      ce droit en propre. Verifie sur une vraie base, pas suppose.
--   2. `service_role` recoit EXECUTE : c est le serveur, et lui seul.
--   3. `authenticated` recoit EXECUTE, sauf pour les quatre fonctions
--      ci-dessus. Les utilisateurs connectes l avaient deja via PUBLIC : rien
--      ne change pour eux, et les fonctions qui portent leur propre controle
--      d appartenance continuent de le porter.
--   4. `anon` ne recoit rien, sauf les deux fonctions du lien de rendez-vous.
--
-- Pourquoi `anon` garde deux fonctions
-- ------------------------------------
-- `proposal_by_token` et `respond_to_proposal` servent la page /rdv/[token] :
-- le client clique le lien recu par SMS et repond a une proposition d horaire
-- sans avoir de compte. Le jeton EST l authentification. Leur retirer `anon`
-- casserait la confirmation de rendez-vous.
--
-- Ce qui reste ouvert a `anon`, et pourquoi c est correct
-- -------------------------------------------------------
-- Huit fonctions utilitaires restent executables par tous : `slugify`,
-- `normalize_phone`, `unaccent_fallback`, `set_updated_at`,
-- `leads_stamp_closure`, `tasks_stamp_completion`, `max_audio_retention_days`,
-- `is_server_context`.
--
-- Elles sont `security invoker` : elles s executent avec les droits de
-- l appelant, donc les politiques RLS s appliquent a l interieur. Il n y a
-- aucune escalade possible. Leur seul defaut etait l absence de chemin de
-- recherche fixe, corrige plus bas.
--
-- Leur retirer EXECUTE serait meme dangereux : certaines sont evaluees dans
-- des politiques RLS et des contraintes, c est-a-dire avec les droits du role
-- qui ecrit. Un retrait casserait l ecriture pour les utilisateurs connectes.
--
-- Pourquoi une boucle et non quarante-six instructions
-- ----------------------------------------------------
-- `revoke` et `grant` exigent la signature exacte, types des arguments
-- compris. Une signature recopiee a la main est une erreur silencieuse : la
-- surcharge oubliee reste ouverte. La boucle lit `pg_proc` et traite toutes
-- les surcharges de chaque nom.

do $$
declare
  f record;
  -- Appelees par le serveur uniquement, avec la cle de service.
  serveur_seulement text[] := array[
    'call_is_test',
    'recording_allowed',
    'resolve_recording_notice',
    'release_expired_holds'
  ];
  -- Le jeton fait office d authentification (page /rdv/[token]).
  ouvertes_au_public text[] := array[
    'proposal_by_token',
    'respond_to_proposal'
  ];
  concernees text[] := array[
    'activite_zeli',
    'apply_profession_template', 'appointments_for_day', 'available_slots',
    'book_appointment', 'business_profiles_normalize_phone', 'calendar_sync_state',
    'call_is_test', 'contacts_normalize_phone', 'create_organization',
    'credentials_state', 'dashboard_counts', 'find_contact_by_phone',
    'guard_test_organization_flag', 'handle_new_user', 'has_org_role',
    'integration_health', 'is_org_member', 'is_platform_admin', 'my_organizations',
    'org_role', 'platform_overview', 'platform_series', 'platform_stats',
    'prevent_last_owner_removal', 'proposal_by_token', 'quote_lines_figees',
    'quote_lines_touch', 'recording_allowed', 'release_expired_holds',
    'resolve_recording_notice', 'respond_to_proposal', 'restore_calls',
    'rls_auto_enable', 'search_calls', 'search_console_state', 'search_crm',
    'set_appointment_status', 'set_onboarding_step', 'site_pages', 'site_series',
    'site_sources', 'site_traffic', 'sophie_normalize_transfer', 'trash_calls',
    'usage_summary', 'usage_totals'
  ];
begin
  for f in
    select p.oid::regprocedure::text as signature, p.proname as nom
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = any (concernees)
  loop
    execute format('revoke all on function %s from public', f.signature);
    execute format('revoke all on function %s from anon', f.signature);
    execute format('revoke all on function %s from authenticated', f.signature);
    execute format('grant execute on function %s to service_role', f.signature);

    if not (f.nom = any (serveur_seulement)) then
      execute format('grant execute on function %s to authenticated', f.signature);
    end if;

    if f.nom = any (ouvertes_au_public) then
      execute format('grant execute on function %s to anon', f.signature);
    end if;
  end loop;
end
$$;

-- -----------------------------------------------------------------------------
-- Un chemin de recherche fixe pour les huit fonctions qui n en avaient pas
-- -----------------------------------------------------------------------------
-- Une fonction `security definer` sans `search_path` fixe resout ses noms de
-- tables selon le chemin de l appelant. Un objet cree dans un autre schema
-- peut alors prendre la place de celui attendu, et le code s execute avec les
-- droits du proprietaire : c est la voie classique d escalade de privileges.
--
-- `alter function` suffit : le corps n est pas reecrit, donc aucun risque de
-- le recopier de travers, et les droits ne sont pas effaces comme ils le
-- seraient par un `drop`.

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure::text as signature
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prokind = 'f'
      and not exists (
        select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) c
        where c like 'search_path=%'
      )
  loop
    execute format('alter function %s set search_path = public, pg_temp', f.signature);
  end loop;
end
$$;
