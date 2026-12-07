\set ON_ERROR_STOP on

-- Qui reste appelable par un utilisateur connecte, et avec quelle protection ?
--
-- Le conseiller Supabase signale toute fonction `security definer` appelable
-- par un compte connecte. Ce n est pas une faille en soi : c est ainsi que
-- l application lit ses propres donnees. Ce qui compte est que chacune
-- verifie elle-meme l appartenance de l appelant, puisque RLS ne s applique
-- pas a l interieur d une fonction `security definer`.
--
-- Ce releve classe ce qui reste. Une fonction `appelable` sans garde serait
-- une fuite : un utilisateur de l entreprise A lirait l entreprise B en
-- passant son identifiant.

\echo '--- fonctions SECURITY DEFINER appelables par un compte connecte'
select
  p.proname as fonction,
  case when p.prorettype = 'trigger'::regtype::oid then 'declencheur' else 'appelable' end as genre,
  case
    when pg_get_functiondef(p.oid) ~* 'is_org_member|has_org_role|is_platform_admin|auth\.uid\(\)'
    then 'garde'
    else 'AUCUNE GARDE'
  end as protection
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.prosecdef
  and has_function_privilege('authenticated', p.oid, 'execute')
order by 2, 3 desc, 1;

\echo '--- combien, par genre'
select
  case when p.prorettype = 'trigger'::regtype::oid then 'declencheur' else 'appelable' end as genre,
  count(*)
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prosecdef
  and has_function_privilege('authenticated', p.oid, 'execute')
group by 1;

-- -----------------------------------------------------------------------------
-- Preuve : un declencheur tourne sans aucun droit d execution
-- -----------------------------------------------------------------------------
-- C est l hypothese sur laquelle repose la migration 0047. Une hypothese se
-- verifie : PostgreSQL controle le droit TRIGGER sur la table, pas le droit
-- EXECUTE sur la fonction.

create table public.essai_declencheur (id int primary key, marque text);

create function public.essai_marquer()
returns trigger language plpgsql security definer
set search_path = public, pg_temp as $$
begin
  new.marque := 'le declencheur a tourne';
  return new;
end
$$;

create trigger essai_avant_insertion
  before insert on public.essai_declencheur
  for each row execute function public.essai_marquer();

-- Aucun droit d execution pour personne, pas meme le proprietaire implicite.
revoke all on function public.essai_marquer() from public;
revoke all on function public.essai_marquer() from anon;
revoke all on function public.essai_marquer() from authenticated;

grant insert, select on public.essai_declencheur to authenticated;

\echo '--- un compte connecte insere, sans aucun droit sur la fonction'
set role authenticated;
insert into public.essai_declencheur (id) values (1);
reset role;

\echo '--- attendu : le declencheur a tourne'
select marque from public.essai_declencheur where id = 1;

\echo '--- et un appel DIRECT reste bien refuse'
set role authenticated;
do $$
begin
  perform public.essai_marquer();
  raise exception 'FAILLE : authenticated a pu appeler la fonction directement';
exception
  when insufficient_privilege then raise notice 'correct : appel direct refuse';
  when feature_not_supported then raise notice 'correct : appel direct impossible hors declencheur';
end
$$;
reset role;

drop trigger essai_avant_insertion on public.essai_declencheur;
drop table public.essai_declencheur;
drop function public.essai_marquer();
