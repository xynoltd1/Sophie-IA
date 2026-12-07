\set ON_ERROR_STOP on
begin;

-- L activite de Zeli ne compte pas les essais (migration 0045).
--
-- Ce scenario reproduit une journee de tests : un appel d essai qui produit un
-- prospect et un rendez-vous, et un vrai appel qui produit les memes. Le
-- releve doit afficher 1, pas 2.

insert into auth.users (id, email) values ('99999999-9999-9999-9999-999999999999', 'activite@test.be');
-- Le mode essai doit etre tracable (contrainte de la migration 0008) : qui l a
-- active, et quand. Une organisation d essai anonyme serait une porte ouverte.
insert into public.organizations (id, name, slug, country_code, is_test_organization, test_mode_enabled_by, test_mode_enabled_at)
  values ('aaaaaaaa-9999-9999-9999-999999999999', 'Plomberie Essai', 'plomberie-essai', 'BE', true, '99999999-9999-9999-9999-999999999999', now());
insert into public.organization_members (organization_id, user_id, role, status)
  values ('aaaaaaaa-9999-9999-9999-999999999999', '99999999-9999-9999-9999-999999999999', 'OWNER', 'ACTIVE');

insert into public.contacts (id, organization_id, phone_e164, full_name)
  values ('cccccccc-9999-9999-9999-999999999999', 'aaaaaaaa-9999-9999-9999-999999999999', '+32470000001', 'Jean Dupont');

-- Un appel d essai, et un vrai appel.
insert into public.calls (id, organization_id, provider_call_id, status, is_test, started_at, ended_at, direction)
  values ('11111111-9999-9999-9999-999999999999', 'aaaaaaaa-9999-9999-9999-999999999999', 'essai-1', 'COMPLETED', true,  now() - interval '1 hour', now() - interval '55 minutes', 'INBOUND'),
         ('22222222-9999-9999-9999-999999999999', 'aaaaaaaa-9999-9999-9999-999999999999', 'reel-1',  'COMPLETED', false, now() - interval '2 hour', now() - interval '115 minutes', 'INBOUND');

-- Chacun produit un prospect et un rendez-vous.
insert into public.leads (organization_id, contact_id, call_id, title, status)
  values ('aaaaaaaa-9999-9999-9999-999999999999', 'cccccccc-9999-9999-9999-999999999999', '11111111-9999-9999-9999-999999999999', 'Fuite (essai)', 'NEW'),
         ('aaaaaaaa-9999-9999-9999-999999999999', 'cccccccc-9999-9999-9999-999999999999', '22222222-9999-9999-9999-999999999999', 'Fuite (vrai client)', 'NEW');

insert into public.appointments (organization_id, contact_id, call_id, title, status, starts_at, ends_at)
  values ('aaaaaaaa-9999-9999-9999-999999999999', 'cccccccc-9999-9999-9999-999999999999', '11111111-9999-9999-9999-999999999999', 'Intervention (essai)', 'PENDING_APPROVAL', now() + interval '1 day', now() + interval '1 day 1 hour'),
         ('aaaaaaaa-9999-9999-9999-999999999999', 'cccccccc-9999-9999-9999-999999999999', '22222222-9999-9999-9999-999999999999', 'Intervention (vrai client)', 'PENDING_APPROVAL', now() + interval '2 day', now() + interval '2 day 1 hour');

\echo '--- attendu : 1 appel, 1 prospect, 1 rendez-vous (les essais sont exclus)'
select * from public.activite_zeli('aaaaaaaa-9999-9999-9999-999999999999');

\echo '--- un prospect saisi a la main, sans appel, compte quand meme'
insert into public.leads (organization_id, contact_id, title, status)
  values ('aaaaaaaa-9999-9999-9999-999999999999', 'cccccccc-9999-9999-9999-999999999999', 'Devis demande au comptoir', 'NEW');
select prospects from public.activite_zeli('aaaaaaaa-9999-9999-9999-999999999999');

-- Le declencheur `organizations_guard_test_flag` reserve ce changement a
-- l administration de la plateforme, et c est bien ainsi. Le scenario le
-- suspend le temps de verifier les deux cas, puis le remet. Tout est dans une
-- transaction annulee a la fin.
alter table public.organizations disable trigger organizations_guard_test_flag;

\echo '--- une organisation REELLE ne compte jamais les essais'
update public.organizations set is_test_organization = false,
  test_mode_enabled_by = null, test_mode_enabled_at = null
  where id = 'aaaaaaaa-9999-9999-9999-999999999999';
select * from public.activite_zeli('aaaaaaaa-9999-9999-9999-999999999999');

\echo '--- en mode essai, elle compte les siens : sinon son accueil reste vide'
update public.organizations set is_test_organization = true,
  test_mode_enabled_by = '99999999-9999-9999-9999-999999999999',
  test_mode_enabled_at = now()
  where id = 'aaaaaaaa-9999-9999-9999-999999999999';
select * from public.activite_zeli('aaaaaaaa-9999-9999-9999-999999999999');

alter table public.organizations enable trigger organizations_guard_test_flag;

rollback;
