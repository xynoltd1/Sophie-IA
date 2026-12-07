-- 0051 — Zeli peut enfin nommer le professionnel
--
-- Le probleme corrige ici
-- ----------------------
-- Zeli disait « le professionnel vous rappellera », « le professionnel
-- etablira un devis ». Jamais un nom.
--
-- Ce n etait pas un choix de style : **rien dans la base ne portait ce nom.**
-- La fonction d accueil rendait le nom de l entreprise, celui de l assistante,
-- le metier — jamais celui de la personne. Zeli disait donc le seul mot
-- qu on lui avait donne.
--
-- Au telephone, la difference est grande. « Le docteur Dizer vous rappellera »
-- rassure un patient ; « le professionnel vous rappellera » sonne comme un
-- serveur vocal.
--
-- Pourquoi un champ a part, et non le nom du proprietaire
-- ------------------------------------------------------
-- Le compte appartient a une personne, mais ce n est pas forcement elle qu on
-- nomme au telephone. Un cabinet dit « le docteur Dizer », un garage dit
-- « Marc », une entreprise de nettoyage dit « notre equipe ». Deduire ce mot
-- du nom du compte donnerait « Zehra Dizer vous rappellera » a des patients.
--
-- L entreprise ecrit donc ce qu elle veut entendre, et rien n est devine. Le
-- champ vide garde l ancien comportement : « le professionnel ».

alter table public.business_profiles
  add column if not exists professional_label text;

comment on column public.business_profiles.professional_label is
  'Comment Zeli designe le professionnel a l oral : « le docteur Dizer », « Marc », « notre equipe ». Vide = « le professionnel ».';

-- `create or replace` ne peut pas changer le type de retour : il faut
-- supprimer d abord. Et supprimer efface les droits — l oubli a deja rendu
-- Zeli muette une fois (0041).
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
  business_address       text,
  professional_label     text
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
    ),
    nullif(trim(b.professional_label), '')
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
