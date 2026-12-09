-- -----------------------------------------------------------------------------
-- 0053 — Le contexte d un appel en UN SEUL aller-retour
--
-- Mesure du 8 decembre 2026, sur un vrai appel telephonique (journal Vapi,
-- appel 01a254e5-d8fa-7001-b271-df32ce8540cd) :
--
--   identify_caller ............. 1,46 s
--   get_business_information .... 0,85 s
--   check_availability .......... 1,95 s / 1,76 s / 1,86 s
--
-- Pendant ces secondes, l appelant entend le silence. La cause n etait pas
-- une requete lente : c etait leur NOMBRE. Un seul `check_availability`
-- faisait sept allers-retours vers la base, l un apres l autre. Le serveur
-- est a Francfort, la base ailleurs : chaque aller-retour coute environ
-- 270 ms, et sept fois 270 ms font les 1,9 seconde mesurees.
--
-- Cette fonction remplace les trois premiers :
--
--   organization_for_number()  -> l organisation du numero appele
--   call_is_test()             -> l appel compte-t-il comme un essai
--   select sur `calls`         -> l identifiant et le numero de l appelant
--
-- Les trois lisaient des tables voisines. Les reunir ne change aucune regle :
-- la resolution reste fondee sur le numero APPELE d abord, puis sur l appel
-- deja ouvert chez nous. Le modele ne decide toujours pas chez qui il
-- travaille (ADR-021).
--
-- `source` est rendu pour que le serveur sache sur quoi il s est appuye, et
-- puisse le consigner. Une resolution par le numero et une resolution par
-- l appel n ont pas la meme force.
-- -----------------------------------------------------------------------------
create or replace function public.contexte_appel(
  p_numero_appele    text default null,
  p_provider_call_id text default null
)
returns table (
  organization_id uuid,
  is_test         boolean,
  call_id         uuid,
  from_e164       text,
  source          text
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_org       uuid;
  v_org_appel uuid;
  v_source    text;
  v_call_id   uuid;
  v_from      text;
begin
  -- 1. Le numero APPELE. Source de reference : la table `phone_numbers` est
  --    ecrite par nous, jamais par le modele ni par le navigateur.
  if p_numero_appele is not null and btrim(p_numero_appele) <> '' then
    select n.organization_id
    into v_org
    from public.phone_numbers n
    where n.e164 = public.normalize_phone(p_numero_appele)
      and n.is_active
    limit 1;

    if v_org is not null then
      v_source := 'NUMERO';
    end if;
  end if;

  -- 2. L appel deja enregistre chez nous. Il fournit toujours l identifiant
  --    et le numero de l appelant ; il ne fournit l organisation que si le
  --    numero appele n a rien donne.
  if p_provider_call_id is not null and btrim(p_provider_call_id) <> '' then
    select c.id, c.from_e164, c.organization_id
    into v_call_id, v_from, v_org_appel
    from public.calls c
    where c.provider_call_id = p_provider_call_id
    limit 1;

    if v_org is null and v_org_appel is not null then
      v_org    := v_org_appel;
      v_source := 'APPEL';
    end if;
  end if;

  -- Rien trouve : on ne rend aucune ligne. Le serveur garde ses autres
  -- recours (session d essai, metadonnees), qui sont plus lents mais plus
  -- rares.
  if v_org is null then
    return;
  end if;

  return query
  select
    v_org,
    -- Meme regle que call_is_test : un appel n est un essai que dans une
    -- organisation d essai. Un compte reel ne peut pas etre marque essai.
    coalesce(
      (select o.is_test_organization from public.organizations o where o.id = v_org),
      false
    ),
    v_call_id,
    v_from,
    v_source;
end;
$$;

comment on function public.contexte_appel(text, text) is
  'Organisation, mode essai, identifiant d appel et numero appelant en une seule requete. Remplace organization_for_number + call_is_test + select calls dans la route des outils vocaux. Le numero APPELE prime toujours sur l appel enregistre.';

-- Le serveur seul. Ni `anon` ni `authenticated` (migration 0046) : cette
-- fonction contourne RLS pour resoudre une organisation a partir d un numero.
revoke all on function public.contexte_appel(text, text) from public;
revoke all on function public.contexte_appel(text, text) from anon;
revoke all on function public.contexte_appel(text, text) from authenticated;
grant execute on function public.contexte_appel(text, text) to service_role;
