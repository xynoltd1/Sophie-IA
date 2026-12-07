-- 0047 — Les fonctions de declencheur n ont besoin d aucun droit d execution
--
-- Le constat
-- ----------
-- Apres la migration 0046, le conseiller Supabase est passe de 89 a 45
-- avertissements. Les restants disent : « un utilisateur connecte peut
-- appeler cette fonction `security definer` ».
--
-- Le releve (scripts/base-locale/05_definer_connectes.sql) les classe :
--
--   31 fonctions appelables, chacune avec son propre controle d appartenance
--    2 fonctions du lien de rendez-vous, ou le jeton fait l authentification
--    8 fonctions de declencheur
--
-- Les 33 premieres sont l application elle-meme : les fermer la casserait.
-- Elles restent, et c est un etat voulu, pas un reste a traiter.
--
-- Les 8 dernieres, non. PostgreSQL ne verifie pas le droit EXECUTE quand un
-- declencheur se declenche : le droit controle est TRIGGER sur la table. Leur
-- accorder EXECUTE n apporte donc rien, et le leur laisser permet a un compte
-- connecte de les appeler directement. Elles ne feraient rien d utile hors
-- contexte de declencheur, mais un droit inutile se retire.
--
-- La preuve que les declencheurs continuent de fonctionner est dans
-- `scripts/base-locale/05_definer_connectes.sql` : une table d essai, un
-- declencheur, aucun droit EXECUTE, une insertion faite sous le role
-- `authenticated`, et le declencheur tourne quand meme.

do $$
declare
  f record;
  declencheurs text[] := array[
    'business_profiles_normalize_phone',
    'contacts_normalize_phone',
    'guard_test_organization_flag',
    'handle_new_user',
    'prevent_last_owner_removal',
    'quote_lines_figees',
    'quote_lines_touch',
    'sophie_normalize_transfer'
  ];
begin
  for f in
    select p.oid::regprocedure::text as signature, p.proname as nom
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = any (declencheurs)
      -- Garde-fou : si l une d elles cessait un jour d etre un declencheur,
      -- lui retirer ses droits casserait son appelant en silence.
      and p.prorettype = 'trigger'::regtype::oid
  loop
    execute format('revoke all on function %s from public', f.signature);
    execute format('revoke all on function %s from anon', f.signature);
    execute format('revoke all on function %s from authenticated', f.signature);
    -- `service_role` garde le droit : le serveur ne les appelle pas
    -- aujourd hui, mais lui retirer n apporterait rien et le ferait
    -- apparaitre dans le controle « fonction appelee et non executable ».
    execute format('grant execute on function %s to service_role', f.signature);
  end loop;
end
$$;
