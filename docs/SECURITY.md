# Sécurité

## Modèle de menace

| Menace | Barrière |
|---|---|
| Une entreprise lit les données d'une autre | RLS PostgreSQL (ADR-003) |
| Un membre agit au-delà de son rôle | policies par rôle + RBAC applicatif |
| Un utilisateur se promeut administrateur plateforme | policy UPDATE sur `profiles` qui fige `is_platform_admin` |
| Cookie d'organisation falsifié | valeur toujours confrontée à `my_organizations()` |
| Webhook falsifié (téléphonie, voix) | signature vérifiée avant tout traitement (Phase 4) |
| Fuite d'un enregistrement audio | bucket privé, URL signées courtes, accès journalisé (Phase 5) |
| Secret exposé au navigateur | `service_role` derrière `server-only`, jamais préfixée `NEXT_PUBLIC_` |
| Redirection ouverte après connexion | seules les destinations commençant par `/` sont acceptées |

## Règles non négociables

1. **Aucun secret dans Git.** `.env*` est ignoré ; `.env.example` ne contient que des noms
   de variables.
2. **`SUPABASE_SERVICE_ROLE_KEY` est serveur uniquement.** Le module qui la lit importe
   `server-only` : la compilation échoue s'il est atteint depuis le navigateur.
3. **Toute utilisation du client d'administration** est précédée d'un contrôle
   d'autorisation explicite et suivie d'une écriture dans `audit_logs`.
4. **`getUser()`, jamais `getSession()`** pour une décision d'autorisation :
   `getUser()` valide le jeton auprès de Supabase.
5. **Message d'erreur identique** pour un e-mail inconnu et un mot de passe faux : ne pas
   révéler quels comptes existent.
6. **Toute nouvelle table avec `organization_id`** reçoit RLS et ses policies dans la même
   migration.

## En-têtes HTTP

Définis dans `next.config.ts` : `X-Content-Type-Options`, `Referrer-Policy`,
`X-Frame-Options`, `Permissions-Policy` (caméra et micro refusés).

## Ce qui n'est pas encore fait

À traiter dans les phases indiquées, et à ne pas oublier :

- **Phase 4** — vérification de signature des webhooks ; limitation de débit sur les
  endpoints publics ; protection contre le rejeu.
- **Phase 5** — accès audio : vérification d'organisation, URL signée de courte durée,
  écriture dans `audit_logs` à chaque écoute.
- **Phase 7** — la console plateforme ne donne **pas** un accès libre aux audios clients :
  accès motivé, limité dans le temps, systématiquement journalisé.
- **Phase 8** — Content-Security-Policy stricte, protection CSRF sur les Route Handlers
  mutatifs, revue de dépendances, procédure de sauvegarde et de restauration testée,
  export et effacement des données à la demande.

## Réponse à incident

En cas de fuite de clé : régénérer la clé dans Supabase, mettre à jour les variables
Vercel, redéployer, puis consulter `audit_logs` sur la période concernée. La rotation de
`service_role` invalide immédiatement tous les usages.

---

## Enregistrement des appels — France et Belgique

> Cette section décrit ce qui est **implémenté** et ce qui reste **à faire valider par un
> juriste**. Elle n'est pas un avis juridique et ne remplace pas une validation
> professionnelle avant commercialisation.

### Ce que le produit fait

- L'enregistrement est **désactivé par défaut**. C'est un choix explicite de l'entreprise
  cliente, jamais un réglage hérité.
- Il ne peut être activé qu'après acceptation d'une charte de traitement
  (`recording_policy_accepted_at`), garantie par une contrainte en base.
- L'audio original est conservé **30 jours au maximum**, plafond appliqué par une
  contrainte `check` en base, pas par le code applicatif.
- Une annonce à l'appelant est requise par défaut (`recording_notice_required = true`) et
  son texte est personnalisable.
- Chaque purge laisse une trace dans `audio_retention_events` : on peut prouver la
  suppression sans conserver ce qui a été supprimé.
- La transcription et le résumé survivent à la purge de l'audio : ils ont leur propre durée,
  réglable par l'entreprise (ADR-036). Un échec de transcription ne supprime jamais l'audio,
  et une purge d'audio ne supprime jamais la transcription.

### Vérification du 2026-11-04

L'isolation multi-tenant a été exercée contre une vraie base de données, pas
seulement raisonnée : 17 contrôles passés contre le projet de préproduction,
dans une suite de 356 tests sans aucun test ignoré.

Ce qui est vérifié en conditions réelles : lecture croisée entre deux
organisations, écriture croisée, auto-ajout comme membre d'une autre
organisation, auto-promotion comme administrateur de la plateforme,
illisibilité du journal d'audit par un client, RLS active sur toutes les tables
de `public`, et absence du droit de vider une table.

Ce qui n'est pas vérifié par cette suite : les volumes, la téléphonie, et tout
ce qui dépend d'un fournisseur externe.

## Les secrets des fournisseurs (0.18.0)

Les clés d'API se saisissent depuis la console et vivent en base, chiffrées en
AES-256-GCM par le module qui protège déjà les jetons d'agenda.

**Ce qui ne sort jamais.** `provider_credentials` n'a aucune policy de lecture et aucun
GRANT. Une table sans policy est invisible : même le super administrateur ne lit jamais
une valeur. L'écran affiche une empreinte salée par la clé maîtresse et les quatre
derniers caractères — assez pour reconnaître la bonne clé, inutile pour s'en servir. Le
sel compte : une empreinte nue d'une clé courte se retrouve par force brute.

**Ce qui reste hors de la base.** `SUPABASE_SERVICE_ROLE_KEY`, `SECRETS_ENCRYPTION_KEY`,
`CRON_SECRET`, `VOICE_WEBHOOK_SECRET`. La raison est mécanique : la clé qui déchiffre
cette table ne peut pas y être rangée, et la clé qui lit la base ne peut pas être lue
depuis la base. Un test refuse qu'elles apparaissent dans le catalogue des champs
saisissables.

**Ce qui est journalisé.** Qui a changé quoi, quand, et l'empreinte du nouveau secret.
Jamais la valeur.

**Le changement de mot de passe administrateur** redemande l'ancien et le vérifie.
Supabase ne l'exige pas : une session valide suffit à son API. Mais une session valide,
c'est un écran resté ouvert dans un bureau — et ce compte ouvre les données de toutes les
entreprises.

**Les tests de connexion** sont des lectures. Aucun n'envoie de SMS, ne passe d'appel ni
ne crée quoi que ce soit chez un fournisseur. Celui de l'IA utilise une fausse
transcription écrite dans le code, jamais celle d'un client.

## Le droit qui traverse RLS

`TRUNCATE` ignore la sécurité au niveau ligne. RLS filtre des lignes ; TRUNCATE
supprime la table entière sans les lire. C'est le seul privilège du catalogue
qui passe au travers de toute l'architecture d'isolation de ce produit.

Il était accordé à `authenticated` sur les trente-quatre tables de la production
— hérité d'un privilège par défaut posé par Supabase à la création du projet, et
non de notre code. Retiré par la migration 0031, sur les tables existantes comme
sur les privilèges par défaut.

**La règle qui en découle** : accorder un droit table par table ne suffit pas, il
faut aussi savoir ce que la plateforme accorde toute seule. Un contrôle de la
suite d'isolation relit désormais les droits réels de la base ; il échoue si
`anon` ou `authenticated` récupère `TRUNCATE`, `REFERENCES` ou `TRIGGER` sur une
table de `public`.

**Comment c'est arrivé jusqu'à nous** : ni le typecheck, ni le lint, ni les 338
tests, ni le build ne l'ont vu. C'est la création d'une seconde base et la
comparaison de ses réglages avec la première qui l'a montré.

## Ce qui reste à faire

**Phase 5** — le job de purge lui-même, la suppression effective dans Supabase Storage, et
la journalisation de chaque écoute dans `audit_logs`.

**Avant les premiers clients réels** — quatre chantiers non techniques :

1. **Rôles RGPD.** L'entreprise cliente est responsable de traitement, Sophie IA est
   sous-traitant. Il faut un contrat de sous-traitance type, signé à l'inscription.
2. **Sous-traitants ultérieurs.** Les fournisseurs de voix, de transcription et d'IA
   traitent des conversations de tiers. Chacun demande un contrat, et leur localisation
   (hébergement hors UE) doit être vérifiée.
3. **Annonce à l'appelant.** L'information doit précéder l'enregistrement, indiquer la
   finalité et la possibilité de s'y opposer. Le texte par défaut de
   `src/lib/org/recording.ts` est une base de travail, pas un texte validé.
4. **Droits des personnes.** L'appelant peut demander l'accès à son enregistrement ou son
   effacement avant les 30 jours. Une procédure doit exister — le champ `reason` de
   `audio_retention_events` prévoit déjà `USER_REQUEST`.

### Points de vigilance propres à chaque pays

**France.** La CNIL attend que l'enregistrement soit justifié par une finalité précise,
proportionné, annoncé, et conservé une durée courte. Un enregistrement systématique et
conservé longtemps est le cas typiquement contesté ; une durée de 30 jours avec purge
automatique va dans le sens attendu. À faire vérifier : la formulation de l'annonce et la
tenue du registre des traitements de l'entreprise cliente.

**Belgique.** L'enregistrement d'une conversation à laquelle on participe ne constitue pas
en soi une infraction pénale, mais le RGPD s'applique intégralement, sous le contrôle de
l'Autorité de protection des données. Les obligations pratiques sont donc très proches de
celles applicables en France.

Dans les deux cas : ne pas ouvrir un troisième pays sans refaire cette vérification.

## Surfaces publiques ajoutées en 0.13.0

Trois chemins sont accessibles sans session. Chacun existe pour une raison précise, et
chacun est réduit au strict nécessaire.

### `/rdv/<jeton>` — réponse du client à une proposition d'horaire

Le client n'a pas de compte et n'en aura jamais. Le jeton fait 64 caractères aléatoires,
expire en sept jours, et ne vaut que pour un rendez-vous.

La page n'affiche que le nom de l'entreprise, l'objet, l'ancien et le nouvel horaire. La
fonction SQL qui l'alimente ne renvoie **ni téléphone, ni adresse, ni notes** : un test
échoue si l'un de ces mots apparaît dans son corps. Un lien reçu par SMS peut être
transféré ou lu sur un écran verrouillé ; il ne doit jamais devenir une fiche client.

La page porte `robots: index: false`.

### `/invitation/<jeton>` — rejoindre une entreprise

Rien n'est fait au chargement : l'adhésion passe par un bouton. Un aperçu de messagerie qui
visite le lien ne doit faire entrer personne.

Le contrôle qui compte est le dernier de la chaîne : **l'adresse du compte connecté doit
être celle de l'invitation**. Sans lui, un lien transféré ferait entrer n'importe qui.

### Webhooks (`/api/voice`, `/api/messaging`, `/api/jobs`)

Ils s'authentifient par signature ou par secret partagé, jamais par session. Les exclure du
contrôle de session est délibéré : une redirection HTML renvoyée à un webhook serait lue
comme un succès par l'émetteur, qui n'essaierait plus.

Les travaux planifiés acceptent deux secrets, comparés à temps constant : celui de
l'hébergeur et un secret de déclenchement manuel.

## Espace d'administration de la plateforme

Deux chemins d'autorisation séparés de bout en bout : `is_platform_admin()` (colonne du
profil) et `is_org_member()` (appartenance à une organisation). Aucune policy ne mélange les
deux, pour qu'une faille dans l'un n'ouvre pas l'autre.

Deux pages d'administration utilisent la clé de service, parce que le super administrateur
n'est membre d'aucune organisation et que RLS les lui cacherait toutes. **La garde
applicative est alors la seule protection** : elle est donc la première instruction de
chaque page, et un test le vérifie.

Aucun accès aux enregistrements ni aux transcriptions depuis cet espace (ADR-033). Un test
parcourt tout le code de `/admin` et échoue s'il y trouve `recording_path` ou le nom du
bucket audio.

Toute écriture de la plateforme est journalisée dans `audit_logs`, qui n'est jamais exposé
aux entreprises.

## Données personnelles ajoutées en 0.13.0

| Donnée | Où | Rétention |
|---|---|---|
| Transcription | `call_transcript_segments` | `transcript_retention_days`, réglable 30 j – 5 ans, défaut 1 an |
| Résumé et données extraites | `calls.summary`, `calls.structured_data` | `summary_retention_days`, mêmes bornes |
| Rapport brut du fournisseur | `call_events` | 30 jours, purge par travail planifié |
| Enregistrement audio | bucket privé | selon le réglage de l'entreprise, 30 jours au plus |
| Corps des SMS | `outbound_messages`, `conversation_messages` | `message_retention_days`, mêmes bornes |
| Appel mis à la corbeille | `calls.deleted_at` | 30 jours, puis suppression définitive avec l'audio |

Chaque passe écrit dans `retention_runs` — genre, nombre de lignes, issue, message d'erreur
— et ce journal n'est lisible que du super administrateur. Une purge sans trace ne peut ni
se prouver à un client qui demande l'effacement de ses données, ni se diagnostiquer quand
elle échoue depuis trois semaines.

**Écart restant, de nature juridique et non technique** : les durées par défaut sont un
choix technique d'un an. Personne n'a validé qu'un an est correct pour une transcription
d'appel en France ou en Belgique. Voir `LEGAL_COMPLIANCE.md`, point L5, et ADR-036.

## Les droits d execution des fonctions (2026-12-04)

Le conseiller de securite Supabase a releve quatre-vingt-neuf avertissements le
4 decembre 2026. Resultat de l examen :

| Constat | Nombre | Verdict |
|---|---|---|
| Fonction `security definer` executable par `anon` | 34 | **faille reelle**, corrigee par la migration 0046 |
| Fonction `security definer` executable par `authenticated` | 46 | la plupart portent leur propre controle d appartenance ; quatre non, corrigees |
| Fonction sans `search_path` fixe | 8 | corrigees par `alter function` |
| Protection des mots de passe divulgues desactivee | 1 | reglage du tableau de bord Supabase, action de la proprietaire |
| RLS active sans politique | 3 | **volontaire**, voir plus bas |

### La cause

PostgreSQL accorde EXECUTE a PUBLIC a la creation d une fonction, et PUBLIC
contient `anon` et `authenticated`. Chaque fonction livree etait donc ouverte
par defaut. Seules les quatorze de la migration 0041 avaient ete refermees.

`security definer` fait tomber les politiques RLS a l interieur de la fonction.
Une fonction qui recoit un identifiant d organisation sans verifier l appelant
rend donc les donnees de n importe quelle entreprise a qui connait cet
identifiant. Quatre fonctions etaient dans ce cas, dont `release_expired_holds`
qui **ecrit** : un visiteur sans compte pouvait liberer les creneaux retenus
d une entreprise.

### Les deux retraits necessaires

Retirer PUBLIC ne retire pas un droit accorde directement a un role, et
retirer un role ne retire pas un droit detenu via PUBLIC. Les deux retraits
sont donc faits, un par un. L oubli du second laissait `authenticated` appeler
`release_expired_holds` — constate sur une vraie base, pas suppose.

### Ce qui reste ouvert, et pourquoi

- `proposal_by_token` et `respond_to_proposal` restent ouvertes a `anon`. Elles
  servent la page `/rdv/[token]` : le client repond a une proposition d horaire
  sans compte, et le jeton EST l authentification.
- Huit fonctions utilitaires (`slugify`, `normalize_phone`, `set_updated_at`…)
  restent executables par tous. Elles sont `security invoker` : elles tournent
  avec les droits de l appelant, donc RLS s applique. Leur retirer EXECUTE
  casserait les ecritures, car certaines sont evaluees dans des contraintes et
  des politiques.

### Les trois tables sans politique sont voulues

`provider_credentials`, `audit_logs` et `search_console_connection` ont RLS
active et aucune politique : elles sont donc fermees a tout le monde, et seul
le serveur les atteint avec la cle de service. C est le reglage correct pour
des secrets chiffres, un journal d audit et une connexion de plateforme. Une
politique de lecture y serait une fuite.

Le controle n°11 de `scripts/audit.mjs` interdit qu un ecran les lise avec une
session utilisateur : une telle lecture ne leve pas d erreur, elle rend zero
ligne, et l ecran dirait « aucune donnee » au lieu de dire la verite.

### La preuve

`scripts/base-locale/04_droits_anon.sql`, sur une vraie base PostgreSQL :
`anon` et `authenticated` recoivent une erreur de droits sur les quatre
fonctions du serveur, le serveur passe, le lien de rendez-vous reste ouvert, et
deux requetes sur `pg_proc` rendent zero ligne — aucune fonction
`security definer` ouverte a `anon`, aucune sans chemin de recherche fixe.

---

## Ce qui reste au conseiller Supabase, et pourquoi (2026-12-07)

Apres les migrations 0046 et 0047, le conseiller signale encore une trentaine
de fonctions `security definer` appelables par un compte connecte. C est
normal et voulu.

| Genre | Nombre | Verdict |
|---|---|---|
| Appelable avec controle d appartenance interne | 31 | l application elle-meme |
| Appelable, protegee par le jeton du lien de rendez-vous | 2 | voulu |
| Declencheur | 0 | droits retires par la 0047 |

Le compteur n ira pas a zero. La propriete a tenir n est pas « zero
avertissement » mais « aucune fonction `security definer` appelable sans
qu un controle verifie l appelant ». `scripts/base-locale/05_definer_connectes.sql`
le verifie sur une vraie base a chaque execution.
