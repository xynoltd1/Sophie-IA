-- 0045 — L activite de Zeli ne compte plus les appels d essai
--
-- Le probleme corrige ici
-- ----------------------
-- Le releve « Activite Zeli » de l accueil comptait trois choses sur sept
-- jours : appels, prospects, rendez-vous. Les appels excluaient deja les
-- appels d essai (section 45). Les prospects et les rendez-vous, non.
--
-- Une journee de tests produisait donc des prospects et des rendez-vous
-- comptes comme de vrais clients. Le professionnel lisait « 6 prospects »
-- alors que les six venaient de ses propres essais. Un chiffre faux sur
-- l ecran d accueil est pire qu une absence de chiffre : il se croit.
--
-- La regle
-- --------
-- Un prospect ou un rendez-vous nes d un appel d essai ne compte pas. Nes
-- d une saisie manuelle — sans appel — ils comptent : ce sont de vraies
-- donnees de l entreprise.
--
-- Pourquoi en base et pas dans le code
-- ------------------------------------
-- Le filtre demande une jointure sur `calls`, que le client ne peut pas
-- exprimer dans un comptage. `dashboard_counts` (0022) resout deja le meme
-- besoin de la meme facon ; on suit ce chemin plutot que d en inventer un
-- deuxieme.

create or replace function public.activite_zeli(org_id uuid)
returns table (appels int, prospects int, rendez_vous int)
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  depuis timestamptz := now() - interval '7 days';
begin
  return query
  select
    -- Appels reellement recus. Un appel supprime ne compte pas.
    (select count(*)::int from public.calls c
      where c.organization_id = org_id
        and c.started_at > depuis
        and c.is_test = false
        and c.deleted_at is null),

    -- Prospects. `not exists` plutot qu une jointure : un prospect sans
    -- appel est un prospect saisi a la main, et il compte.
    (select count(*)::int from public.leads l
      where l.organization_id = org_id
        and l.created_at > depuis
        and not exists (
          select 1 from public.calls c
          where c.id = l.call_id and c.is_test = true)),

    -- Rendez-vous. Un rendez-vous refuse n a jamais eu lieu.
    (select count(*)::int from public.appointments a
      where a.organization_id = org_id
        and a.created_at > depuis
        and a.status <> 'REJECTED'
        and not exists (
          select 1 from public.calls c
          where c.id = a.call_id and c.is_test = true));
end;
$$;

comment on function public.activite_zeli(uuid) is
  'Activite de Zeli sur sept jours, appels d essai exclus (section 45). Lue par l ecran d accueil.';

-- `security invoker` : la fonction voit ce que voit l appelant, donc les
-- politiques RLS de son organisation s appliquent telles quelles. Le droit
-- d execution ne suffit pas a lire les donnees d une autre entreprise.
grant execute on function public.activite_zeli(uuid) to authenticated;
grant execute on function public.activite_zeli(uuid) to service_role;
