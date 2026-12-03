-- =============================================================================
-- 0044 — Le fournisseur de la voix, et plus seulement son identifiant
--
-- ## Ce qui ne marchait pas
--
-- La réponse envoyée au fournisseur vocal forçait `provider: "azure"`. Seule
-- la voix changeait d'une entreprise à l'autre, jamais la maison qui la
-- fabrique.
--
-- Une voix clonée chez un autre fournisseur était donc inutilisable : son
-- identifiant partait chez Azure, qui ne le connaît pas.
--
-- ## Pourquoi un texte libre plutôt qu'une liste fermée
--
-- Le fournisseur vocal en accepte une vingtaine, et la liste bouge plus vite
-- que nos migrations. Une contrainte fermée obligerait à livrer une migration
-- pour essayer une nouvelle voix — exactement le genre de verrou que ce projet
-- évite ailleurs (voir les modèles de métier, créés sans déploiement).
--
-- La valeur est écrite par la console, jamais par un appelant, et elle n'est
-- lue que pour être recopiée dans la réponse au fournisseur.
-- =============================================================================

alter table public.sophie_configurations
  add column if not exists voice_provider text not null default 'azure';

comment on column public.sophie_configurations.voice_provider is
  'La maison qui fabrique la voix, telle que le fournisseur vocal la nomme : '
  '« azure », « 11labs », « openai »… Doit aller de pair avec voice_id, qui '
  'n a de sens que chez ce fournisseur-là.';

-- La fonction d'accueil rend le fournisseur avec la voix. Les deux ne se
-- séparent pas : un identifiant de voix sans sa maison ne veut rien dire.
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
  voice_provider         text,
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
    coalesce(nullif(trim(c.voice_provider), ''), 'azure'),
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

-- Supprimer une fonction efface ses droits. L'oubli a déjà rendu Zeli muette
-- une fois (0041) : sans ce GRANT, elle ne décroche plus du tout.
revoke all on function public.sophie_runtime_for_number(text) from public, anon, authenticated;
grant execute on function public.sophie_runtime_for_number(text) to service_role;
