-- -----------------------------------------------------------------------------
-- 0055 — La conservation de l audio va jusqu a six mois, au choix de l artisan
--
-- Remplace la decision de l ADR-013 (30 jours pour tout le monde) par celle de
-- l ADR-062. Trois changements, et un refus.
--
-- 1. LE PLAFOND PASSE DE 30 A 180 JOURS.
--
--    Le calcul qui a leve l objection du cout : un artisan charge, quinze
--    appels par jour de trois minutes, represente environ onze gigaoctets
--    stockes en regime de croisiere sur six mois, soit environ vingt-cinq
--    centimes par mois. Le cout n etait donc pas l argument.
--
--    L argument qui reste est la proportionnalite : une duree ne se defend pas
--    par elle-meme, elle se defend par l usage annonce. « Verifier un
--    rendez-vous recent » ne justifie pas six mois ; « prouver ce qui a ete
--    convenu » les justifie. C est pourquoi la duree devient un CHOIX, avec son
--    usage ecrit a cote, au lieu d une valeur unique imposee a tous.
--
-- 2. LE DEFAUT RESTE 30 JOURS.
--
--    Une entreprise qui n a rien choisi ne doit pas se retrouver a garder six
--    mois d appels de tiers. Le defaut protege celui qui ne lit pas les
--    reglages ; le choix sert celui qui en a besoin.
--
-- 3. L ENREGISTREMENT EST ACTIF PAR DEFAUT POUR LES NOUVELLES ENTREPRISES.
--
--    Jusqu ici `recording_enabled` etait faux, et l artisan devait cocher une
--    case dans un ecran qu il ne trouvait pas. Resultat mesure le 10 decembre
--    2026 : cinquante appels en base, et `recording_status` a
--    NOT_APPLICABLE sur les cinquante. Le produit ne faisait pas ce pour quoi
--    il etait achete.
--
-- ET LE REFUS : AUCUNE MIGRATION NE REMPLIT `recording_policy_accepted_at`.
--
--    Cette colonne porte un fait — « cette entreprise a accepte, ce jour-la ».
--    Y ecrire une date par migration serait fabriquer une acceptation qui n a
--    pas eu lieu. Les entreprises deja creees passent donc par leur ecran ;
--    les nouvelles acceptent en creant leur entreprise, et c est
--    `create_organization` qui en date la trace.
-- -----------------------------------------------------------------------------

-- 1. Le plafond. Il reste une contrainte EN BASE : aucun chemin de code ne
--    peut le contourner, pas meme par erreur.
alter table public.organizations
  drop constraint if exists organizations_audio_retention_days_check;

alter table public.organizations
  add constraint organizations_audio_retention_days_check
    check (audio_retention_days between 1 and 180);

comment on column public.organizations.audio_retention_days is
  'Nombre de jours de conservation de l audio original. Plafonne a 180 par la contrainte, 30 par defaut. La transcription et le resume ne sont pas concernes.';

create or replace function public.max_audio_retention_days()
returns int
language sql
immutable
set search_path = public, pg_temp
as $$ select 180; $$;

comment on function public.max_audio_retention_days() is
  'Plafond de conservation de l audio original, en jours (ADR-062). Six mois, au choix de l entreprise ; 30 jours par defaut.';

-- 2. L enregistrement actif par defaut — mais PAS par un defaut de colonne.
--
--    Premiere tentative : `alter column recording_enabled set default true`.
--    La base l a refusee, et elle avait raison. La contrainte
--    `organizations_recording_requires_policy`, posee par la migration 0006,
--    interdit `recording_enabled = true` tant que
--    `recording_policy_accepted_at` est vide. Un defaut de colonne aurait
--    rendu invalide toute insertion sans acceptation.
--
--    C est une bonne contrainte, et on ne la touche pas : elle dit en base ce
--    que la loi dit, et aucun chemin de code ne peut la contourner.
--
--    Donc « actif par defaut » ne veut pas dire « vrai par defaut dans la
--    colonne ». Ca veut dire : toute entreprise creee par l inscription
--    normale a l enregistrement actif, parce que l inscription porte
--    l acceptation. Les deux sont ecrits ENSEMBLE, dans la meme ligne, par
--    `create_organization` ci-dessous. Ils ne peuvent pas diverger.
--
--    Le defaut de la colonne reste donc `false`, et c est voulu : une
--    entreprise inseree par un script, une restauration ou un futur import n a
--    accepte nulle part, et ne doit rien enregistrer.
comment on column public.organizations.recording_enabled is
  'Vrai si l entreprise veut conserver l audio. Mis a vrai par create_organization quand l artisan accepte les conditions a l inscription (ADR-062). Le defaut de colonne reste faux : la contrainte organizations_recording_requires_policy interdit vrai sans acceptation datee.';

-- 3. L acceptation se date a la creation de l entreprise.
--
--    La signature change, donc il faut supprimer avant de recreer — et un
--    `drop` efface les droits, qu il faut donc redonner dans la meme
--    migration. Lecon de la migration 0051.
drop function if exists public.create_organization(text, text, text, text, text);

create or replace function public.create_organization(
  org_name                 text,
  org_country_code         text default 'BE',
  org_country_calling_code text default '32',
  org_timezone             text default 'Europe/Brussels',
  org_locale               text default 'fr',
  org_accepte_conditions   boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  new_id      uuid;
  base_slug   text;
  final_slug  text;
  suffix      int := 0;
  caller      uuid := (select auth.uid());
begin
  if caller is null then
    raise exception 'Authentification requise.' using errcode = '42501';
  end if;

  base_slug := coalesce(public.slugify(org_name), 'entreprise');
  final_slug := base_slug;

  while exists (select 1 from public.organizations o where o.slug = final_slug) loop
    suffix := suffix + 1;
    final_slug := base_slug || '-' || suffix::text;
  end loop;

  insert into public.organizations (
    name, slug, country_code, country_calling_code, timezone, locale, created_by,
    -- L acceptation et l activation s ecrivent ENSEMBLE, sur la meme ligne.
    --
    -- La contrainte organizations_recording_requires_policy interdit
    -- l activation sans acceptation ; les ecrire ici dans un seul insert rend
    -- impossible l etat « enregistre sans avoir accepte », meme en cas
    -- d erreur dans un futur appelant.
    --
    -- Faux par defaut : une entreprise creee par un script d administration
    -- n a accepte nulle part, et ne doit rien enregistrer.
    recording_policy_accepted_at,
    recording_enabled
  )
  values (
    btrim(org_name), final_slug, org_country_code, org_country_calling_code,
    org_timezone, org_locale, caller,
    case when org_accepte_conditions then now() else null end,
    coalesce(org_accepte_conditions, false)
  )
  returning id into new_id;

  insert into public.organization_members (organization_id, user_id, role, status)
  values (new_id, caller, 'OWNER', 'ACTIVE');

  insert into public.activities (organization_id, actor_user_id, type, subject_type, subject_id, summary)
  values (new_id, caller, 'ORGANIZATION_CREATED', 'organization', new_id,
          'Entreprise creee : ' || btrim(org_name));

  return new_id;
end;
$$;

comment on function public.create_organization(text, text, text, text, text, boolean) is
  'Cree une entreprise et son premier membre OWNER. org_accepte_conditions date l acceptation des conditions d enregistrement : a ne passer vrai que si le texte a reellement ete montre.';

revoke all on function public.create_organization(text, text, text, text, text, boolean) from public;
revoke all on function public.create_organization(text, text, text, text, text, boolean) from anon;
grant execute on function public.create_organization(text, text, text, text, text, boolean) to authenticated;
