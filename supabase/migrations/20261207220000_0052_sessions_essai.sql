-- 0052 — Essayer Zeli depuis l application, avec les vraies donnees
--
-- Le probleme corrige ici
-- ----------------------
-- Un essai lance depuis la console du fournisseur vocal ne passe par aucun
-- numero. Zeli n a donc ni le nom du cabinet, ni celui du professionnel, ni la
-- date, ni l agenda : toutes ces informations sont attachees au numero appele.
--
-- Le 7 decembre 2026, la proprietaire a passe une journee a essayer au
-- navigateur et a conclu, a chaque fois, que les corrections ne marchaient
-- pas. Elles marchaient. L essai ne pouvait simplement rien prouver.
--
-- Le recours `?org=` dans l adresse des outils servait de rustine. Il a coute
-- cher : oublie sur une autre entreprise, il a fait repondre Zeli avec les
-- services d un plombier au numero d un dentiste (0.47.0).
--
-- Pourquoi une table, et non un identifiant passe par le navigateur
-- ----------------------------------------------------------------
-- Un appel web est cree par le navigateur. Tout ce qu il envoie au fournisseur
-- vocal — y compris les metadonnees — peut etre modifie par qui regarde la
-- page. Laisser le navigateur annoncer « je suis l organisation X » rendrait
-- les donnees de n importe quelle entreprise lisibles par n importe qui.
--
-- Le serveur cree donc la session apres avoir verifie la session utilisateur
-- et le role. Le navigateur ne recoit qu un identifiant opaque, valable
-- quelques minutes, qui ne designe rien par lui-meme : c est la table qui dit
-- a quelle organisation il correspond.
--
-- C est le meme principe que partout ailleurs dans ce projet : ce qui vient du
-- client est une demande, jamais une autorite.

create table if not exists public.voice_test_sessions (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  created_by      uuid not null references auth.users (id) on delete cascade,
  created_at      timestamptz not null default now(),
  -- Au-dela, l identifiant ne vaut plus rien. Un essai dure quelques minutes ;
  -- un jeton qui traine n a aucune raison de rester valable.
  expires_at      timestamptz not null default now() + interval '30 minutes',
  -- L appel reellement ouvert, quand le fournisseur l annonce.
  provider_call_id text
);

comment on table public.voice_test_sessions is
  'Essais de Zeli lances depuis l application. Le navigateur ne recoit qu un identifiant opaque et de courte duree ; c est cette table qui dit quelle organisation il designe.';

create index if not exists voice_test_sessions_org_idx
  on public.voice_test_sessions (organization_id, created_at desc);

alter table public.voice_test_sessions enable row level security;

-- Aucune politique : seul le serveur y touche, avec la cle de service. Le
-- navigateur n a pas a lire cette table — il ne doit meme pas pouvoir
-- enumerer les identifiants des autres.
grant select, insert, update on public.voice_test_sessions to service_role;

-- -----------------------------------------------------------------------------
-- Resoudre une session d essai
-- -----------------------------------------------------------------------------
-- Rend l organisation si l identifiant existe et n a pas expire. Rien sinon.
-- Un seul aller-retour : cette fonction est appelee pendant un appel, et
-- chaque aller-retour s entend au telephone.

create or replace function public.organisation_de_l_essai(p_session uuid)
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select s.organization_id
  from public.voice_test_sessions s
  where s.id = p_session
    and s.expires_at > now()
  limit 1;
$$;

comment on function public.organisation_de_l_essai(uuid) is
  'Organisation d une session d essai encore valable, ou NULL. Lue pendant un appel : un seul aller-retour.';

revoke all on function public.organisation_de_l_essai(uuid) from public;
revoke all on function public.organisation_de_l_essai(uuid) from anon;
revoke all on function public.organisation_de_l_essai(uuid) from authenticated;
grant execute on function public.organisation_de_l_essai(uuid) to service_role;
