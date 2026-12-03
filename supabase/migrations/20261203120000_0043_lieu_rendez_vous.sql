-- =============================================================================
-- 0043 — Où le rendez-vous a lieu
--
-- ## Ce qui manquait
--
-- Un modèle de métier décrit ses services, ses questions, ses urgences, ses
-- durées et son vocabulaire. Il ne disait pas **où l'on se voit**.
--
-- Le logiciel supposait donc que tout le monde se déplace, comme un plombier
-- ou un serrurier. Au premier appel d'un cabinet dentaire, Zeli a demandé à
-- l'appelant l'adresse où il se trouvait, pour y envoyer le dentiste.
--
-- C'est exactement le travers que le cahier des charges interdit : coder pour
-- un métier et le faire subir aux autres. Le défaut n'était pas dans Zeli, qui
-- a suivi ses instructions, mais dans le modèle qui ne portait pas la question.
--
-- ## Trois valeurs, pas deux
--
--   CHEZ_LE_CLIENT  le professionnel se déplace (plombier, serrurier)
--   AU_CABINET      le client vient (dentiste, coiffeur, garagiste)
--   LES_DEUX        les deux existent, et Zeli demande laquelle
--
-- « Les deux » n'est pas un confort : un vétérinaire reçoit et se déplace, un
-- garagiste répare à l'atelier et dépanne sur la route. Sans cette valeur, ces
-- métiers devraient choisir une moitié de leur activité.
--
-- ## Le modèle propose, l'entreprise décide
--
-- La colonne sur `profession_templates` porte la valeur par défaut du métier.
-- Celle sur `business_profiles` est nulle tant que l'entreprise n'a rien dit :
-- nul veut dire « comme mon métier », pas « inconnu ». Un garagiste qui ne
-- fait pas de dépannage le change pour lui seul, sans toucher au modèle.
-- =============================================================================

create type public.service_location as enum (
  'CHEZ_LE_CLIENT',
  'AU_CABINET',
  'LES_DEUX'
);

alter table public.profession_templates
  add column if not exists service_location public.service_location
    not null default 'CHEZ_LE_CLIENT';

comment on column public.profession_templates.service_location is
  'Où le rendez-vous a lieu, par défaut pour ce métier. L entreprise peut le '
  'surcharger dans business_profiles.service_location.';

alter table public.business_profiles
  add column if not exists service_location public.service_location;

comment on column public.business_profiles.service_location is
  'Surcharge de l entreprise. NULL signifie « comme mon métier », jamais '
  '« inconnu » : c est la différence qui permet à un modèle métier corrigé de '
  'profiter aux entreprises qui n ont rien décidé.';

-- Les douze métiers livrés sont tous des métiers de terrain, sauf deux qui
-- font les deux : un garagiste répare à l atelier et dépanne sur la route, un
-- technicien intervient sur site comme en atelier.
--
-- Aucun métier « au cabinet » n est livré pour l instant. Ils se créent depuis
-- la console plateforme, sans déploiement (section 37), et c est là que
-- « Dentiste » sera ajouté.
update public.profession_templates
set service_location = 'LES_DEUX'
where slug in ('garagiste', 'technicien');

-- « Autre métier » ne peut rien supposer : une entreprise qui a saisi son
-- métier à la main doit dire elle-même où elle reçoit. On garde la valeur de
-- terrain comme défaut — la plus courante chez les artisans — et l écran de
-- réglages permet d en changer en un clic.

-- =============================================================================
-- La fonction d'accueil rend le lieu et l'adresse du professionnel
--
-- Elle reste la seule requête du chemin d'appel entrant : le fournisseur
-- accorde 7,5 secondes, et un second aller-retour vers la base les dépense
-- sans rien apporter. Deux colonnes de plus coûtent moins qu'une requête.
--
-- `service_location` applique déjà l'arbitrage : la valeur de l'entreprise
-- quand elle existe, celle du métier sinon, et la valeur de terrain en dernier
-- recours. Le code n'a plus à refaire ce choix, il ne peut donc plus le faire
-- autrement qu'ici.
-- =============================================================================

-- PostgreSQL refuse de remplacer une fonction dont la forme du résultat
-- change. La supprimer efface aussi ses droits : le GRANT est donc réécrit
-- plus bas, et son oubli a déjà rendu Zeli muette une fois (0041).
drop function if exists public.sophie_runtime_for_number(text);

create function public.sophie_runtime_for_number(numero text)
returns table (
  organization_id        uuid,
  phone_number_id        uuid,
  is_test                boolean,
  assistant_external_id  text,
  organization_name      text,
  country_code           text,
  locale                 text,
  timezone               text,
  organization_active    boolean,
  assistant_name         text,
  spoken_name            text,
  language               text,
  voice_id               text,
  style                  text,
  greeting               text,
  greeting_morning       text,
  greeting_evening       text,
  greeting_closed        text,
  notice_position        text,
  behavior_notes         text,
  sophie_active          boolean,
  answer_mode            text,
  transfer_number_e164   text,
  profession_label       text,
  service_location       text,
  business_address       text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    n.organization_id,
    n.id,
    n.is_test,
    n.assistant_external_id,
    o.name,
    o.country_code,
    o.locale,
    o.timezone,
    (o.deleted_at is null),
    coalesce(c.assistant_name, 'Zeli'),
    c.spoken_name,
    coalesce(c.language, o.locale),
    c.voice_id,
    coalesce(c.style::text, 'CHALEUREUX'),
    c.greeting,
    c.greeting_morning,
    c.greeting_evening,
    c.greeting_closed,
    coalesce(c.notice_position, 'APRES_ACCUEIL'),
    c.behavior_notes,
    coalesce(c.is_active, false),
    coalesce(c.answer_mode::text, 'OFF'),
    c.transfer_number_e164,
    coalesce(t.label, b.custom_profession_label),
    coalesce(b.service_location, t.service_location, 'CHEZ_LE_CLIENT')::text,
    nullif(
      trim(both ' ,' from concat_ws(', ',
        nullif(trim(b.address_line1), ''),
        nullif(trim(b.postal_code), '') || ' ' || nullif(trim(b.city), '')
      )),
      ''
    )
  from public.phone_numbers n
  join public.organizations o on o.id = n.organization_id
  left join public.sophie_configurations c on c.organization_id = n.organization_id
  left join public.business_profiles b on b.organization_id = n.organization_id
  left join public.profession_templates t on t.id = b.profession_template_id
  where n.e164 = public.normalize_phone(numero)
    and n.is_active
  limit 1;
$$;

revoke all on function public.sophie_runtime_for_number(text) from public, anon, authenticated;
grant execute on function public.sophie_runtime_for_number(text) to service_role;
