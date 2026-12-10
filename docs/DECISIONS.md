# Décisions d'architecture

Une décision par entrée. On n'efface jamais une décision : on la remplace par une
nouvelle qui indique laquelle elle supersède.

---

## ADR-001 — Next.js App Router, sans back-end séparé
**Date** 2026-09-07 · **Statut** acceptée

Le cahier des charges impose Next.js et Vercel. Un back-end distinct ajouterait un
déploiement, une authentification inter-services et une latence, sans bénéfice à ce
stade. Les Route Handlers et les Server Actions couvrent tous les besoins, y compris les
webhooks entrants.

*Conséquence* : la logique métier vit dans `src/lib`, jamais dans les composants, pour
rester extractible si un service dédié devenait nécessaire.

---

## ADR-002 — La conversation vocale ne transite pas par Vercel
**Date** 2026-09-07 · **Statut** acceptée

Une fonction serverless ne peut pas maintenir un flux média temps réel. Le média est donc
échangé directement entre le fournisseur de téléphonie et le fournisseur Voice IA. Notre
application n'expose que des **outils métier** en HTTP, appelés pendant la conversation.

C'est la décision la plus structurante du projet. Elle contraint le choix du fournisseur
Voice : il doit pouvoir appeler des outils HTTP externes pendant l'appel.

*Conséquence* : `SophieEngine` est un ensemble d'endpoints courts, authentifiés et
idempotents, pas un processus.

---

## ADR-003 — Isolation par RLS PostgreSQL, pas par filtre applicatif
**Date** 2026-09-07 · **Statut** acceptée

Un filtre `where organization_id = …` oublié une seule fois expose les données d'un
client à un autre. RLS place la barrière dans la base : l'oubli devient impossible.

*Coût accepté* : chaque nouvelle table demande une migration de policies, et le débogage
d'une policy est moins immédiat qu'un filtre en TypeScript.

---

## ADR-004 — Fonctions d'autorisation en `SECURITY DEFINER`
**Date** 2026-09-07 · **Statut** acceptée

Les policies de `organization_members` doivent lire `organization_members`, ce qui crée
une récursion RLS infinie. Les fonctions `is_org_member` et `org_role` contournent RLS.

*Garde-fous* : `search_path` figé, filtrage systématique sur `auth.uid()`, retour limité à
un booléen ou un rôle.

---

## ADR-005 — Création d'organisation via une fonction SQL
**Date** 2026-09-07 · **Statut** acceptée

Problème d'amorçage : on ne peut pas être membre d'une organisation inexistante. Deux
options : ouvrir une policy INSERT permissive sur `organizations`, ou passer par une
fonction. La fonction est retenue — elle crée l'organisation, l'appartenance `OWNER` et
l'activité dans une seule transaction, et laisse `organizations` sans aucune policy
INSERT.

---

## ADR-006 — Organisation active en cookie, jamais comme autorisation
**Date** 2026-09-07 · **Statut** acceptée

Le cookie `sophie_org` est un confort de navigation. Sa valeur est toujours confrontée à
`my_organizations()`. Un cookie falsifié ne donne accès à rien.

---

## ADR-007 — Suppression logique pour les entités métier
**Date** 2026-09-07 · **Statut** acceptée

Un rendez-vous annulé, une organisation fermée, un lead perdu restent en base
(`deleted_at`, ou un état dédié). Le produit repose sur l'historique : « qui a dit quoi,
quand ». Le droit à l'effacement (RGPD) est traité par une procédure d'effacement
explicite, distincte de l'annulation métier.

---

## ADR-008 — Polices auto-hébergées via npm
**Date** 2026-09-07 · **Statut** acceptée

`next/font/google` télécharge les polices au moment du build. Les paquets
`@fontsource-variable/*` les embarquent dans `node_modules`. Le build devient hermétique,
donc reproductible en CI et hors ligne, et aucune requête utilisateur ne part vers Google
(un point RGPD réel).

---

## ADR-009 — Deux familles typographiques
**Date** 2026-09-07 · **Statut** acceptée

Bricolage Grotesque pour les titres et les chiffres, Inter pour l'interface. La distinction
est nette, ce qui aide un utilisateur pressé à repérer la hiérarchie d'un écran. La couleur
est réservée au statut (urgent, à valider, fait) et n'est jamais décorative.

---

## ADR-010 — Tests d'isolation contre une vraie base
**Date** 2026-09-07 · **Statut** acceptée

Ce qu'on teste, ce sont les policies PostgreSQL : un mock ne prouverait rien. La suite
`tests/multi-tenant-isolation.test.ts` s'exécute contre un projet Supabase de
développement, et se marque **ignorée** — jamais verte — quand les variables
`SUPABASE_TEST_*` sont absentes.

---

## ADR-011 — Pays configurable dès l'origine
**Date** 2026-09-07 · **Statut** acceptée

Indicatif téléphonique, fuseau horaire, devise et surtout **droit applicable à
l'enregistrement des appels** varient. Ces valeurs sont des colonnes de `organizations`,
jamais des constantes. Cinq pays sont proposés au départ ; en ajouter un est une donnée,
pas du code.

---

## ADR-012 — Types de base maintenus à la main en Phase 0
**Date** 2026-09-07 · **Statut** acceptée, à revoir en Phase 1

`supabase gen types` nécessite un projet Supabase existant. Tant qu'il n'y en a pas,
`src/types/database.ts` est écrit à la main pour que `npm run typecheck` reste utile.

*À faire dès que le projet Supabase existe* : régénérer et remplacer.

---

## ADR-013 — Enregistrement audio conservé 30 jours maximum
**Date** 2026-09-07 · **Statut** REMPLACÉE par l'ADR-062 le 2026-12-10 · **Décidée par** le porteur du projet

> Le plafond de 30 jours est devenu un choix de l'entreprise, jusqu'à six mois.
> Ce qui reste de cette décision : le défaut à 30 jours, la suppression
> automatique, et le plafond écrit en base plutôt que dans le code.

L'audio original des appels est conservé **30 jours au maximum**, puis supprimé
automatiquement. La transcription, le résumé et l'extraction structurée survivent à cette
suppression.

*Pourquoi conserver l'audio du tout* : un artisan qui accepte un rendez-vous pris par une
IA a besoin, au moins une fois, de pouvoir vérifier ce que le client a réellement dit.
Sans lecteur audio, une erreur de transcription sur une adresse ou un numéro devient
invérifiable, et la confiance dans le produit ne s'installe pas.

*Pourquoi seulement 30 jours* : au-delà, l'audio ne sert plus à vérifier un rendez-vous
récent ; il ne fait qu'accumuler des données personnelles de tiers — les clients de nos
clients — qui n'ont pas choisi ce produit. Une durée courte et automatique est la posture
la plus défendable devant une autorité de contrôle.

*Mise en œuvre* :
- `organizations.audio_retention_days`, plafonné à 30 par une contrainte **en base** :
  aucun chemin de code ne peut le contourner ;
- `recording_enabled` est `false` par défaut, et ne peut passer à `true` qu'après
  acceptation d'une charte (`recording_policy_accepted_at`), garantie par une contrainte ;
- `audio_retention_events` conserve la trace des purges, pour pouvoir prouver la
  suppression sans conserver ce qui a été supprimé ;
- la purge elle-même est un job planifié de la Phase 5.

*Ce que cette décision ne change pas* : la transcription reste une donnée personnelle. Le
passage à une rétention courte réduit le risque, il ne supprime ni l'obligation d'informer
l'appelant, ni la limitation de durée sur la transcription, ni les contrats de
sous-traitance.

---

## ADR-014 — Lancement limité à la France et à la Belgique
**Date** 2026-09-07 · **Statut** acceptée · **Décidée par** le porteur du projet

L'onboarding ne propose que deux pays. La liste n'est pas une contrainte technique — le
pays est une donnée (ADR-011) — mais une contrainte de conformité : on n'ouvre un pays
qu'après avoir vérifié ce qui y est exigé pour l'enregistrement des appels.

*Conséquence opérationnelle* : ajouter un pays est une décision juridique avant d'être une
ligne de code. Voir `docs/SECURITY.md`, section « Enregistrement des appels ».

---

## ADR-015 — Le texte d'annonce téléphonique est une donnée, pas du code
**Date** 2026-09-07 · **Statut** acceptée

Le texte lu à l'appelant avant l'enregistrement varie selon le pays, la langue et
l'entreprise, et il sera corrigé par un juriste — pas par un développeur. Il est donc
stocké dans `recording_notice_templates` et résolu au moment de l'appel par
`resolve_recording_notice()`.

Chaque modèle porte `is_legally_validated`, **faux par défaut**, et ne peut passer à vrai
sans indiquer qui l'a validé et quand (contrainte en base).

*Garde-fou* : `recording_allowed(org_id, is_test)` refuse l'enregistrement d'un appel réel
si le modèle applicable n'est pas validé. Les appels marqués `is_test = true` restent
autorisés — ils n'engagent aucun tiers réel, ce qui permet au développement de continuer.

*Pourquoi en base et pas dans le code* : un contrôle applicatif peut être contourné par un
oubli lors d'un refactoring. Ici, le pire scénario — enregistrer un vrai client sans
annonce valide — est rendu impossible par PostgreSQL.

---

## ADR-016 — Trois états de maturité distincts
**Date** 2026-09-07 · **Statut** acceptée · **Décidée par** le porteur du projet

Le projet distingue `TECHNICALLY READY`, `LEGAL REVIEW REQUIRED` et `PRODUCTION READY`.
Voir `docs/LEGAL_COMPLIANCE.md` pour les définitions.

Une version peut être irréprochable techniquement et rester interdite de production. Le
développement des phases 1 à 8 n'est pas bloqué par la conformité ; c'est la mise en
service avec de vrais clients, de vrais appels et de vrais enregistrements qui l'est.

*Conséquence sur la procédure de fin de phase* : chaque livraison annonce explicitement
son état. Aucune ne peut être déclarée `PRODUCTION READY` sur la seule foi des tests.

---

## ADR-017 — Registre des sous-traitants tenu avant l'intégration
**Date** 2026-09-07 · **Statut** acceptée

Toute nouvelle intégration traitant des données de tiers est ajoutée au registre de
`docs/LEGAL_COMPLIANCE.md` (point L2) **avant** d'être branchée. Une intégration absente du
registre ne doit pas atteindre la production.

*Décisions ouvertes à ce jour* : la région d'hébergement du fournisseur de téléphonie, du
fournisseur Voice et du fournisseur IA post-appel est inconnue tant que ces prestataires
ne sont pas choisis. Ce n'est pas un oubli à combler par une hypothèse : c'est une
question ouverte, documentée comme telle, à trancher pendant la Phase 3.

---

## ADR-018 — Durées de conservation autres que l'audio : décision ouverte
**Date** 2026-09-07 · **Statut** ouverte

Seule la durée de l'audio est fixée (30 jours, ADR-013). Les durées applicables à la
transcription, au résumé, aux contacts, aux journaux d'audit et aux comptes résiliés ne
sont **pas** décidées.

Une durée non fixée n'est pas une durée illimitée : c'est un point bloquant de la
checklist (L5). Aucune valeur ne sera inventée par l'équipe technique. En attendant, les
migrations prévoient les colonnes nécessaires sans imposer de valeur par défaut autre que
« conservation jusqu'à décision ».

---

## ADR-019 — Le mode test est une propriété de l'organisation, pas de l'appel
**Date** 2026-09-07 · **Statut** acceptée · **Décidée par** le porteur du projet

Jusqu'ici, `is_test` était déclaratif : n'importe quel appel pouvait être marqué « test »
et échapper ainsi à l'exigence d'annonce validée (ADR-015). Le scénario redouté était
banal — « on laisse tourner deux jours sur le vrai numéro, juste pour voir » — et suffisait
à enregistrer un vrai client sans annonce valide.

Désormais, seule une organisation portant `is_test_organization = true` peut produire des
appels de test. Ailleurs, le drapeau est **ignoré** : l'appel est traité comme réel et
l'annonce validée redevient obligatoire.

*Mise en œuvre* :
- `organizations.is_test_organization`, faux par défaut ;
- un trigger réserve la bascule à l'administration de la plateforme — sans lui, un
  propriétaire pourrait cocher la case lui-même, la policy UPDATE l'autorisant à modifier
  son organisation ;
- une contrainte impose de savoir qui a activé le mode test et quand ;
- `call_is_test(org_id, requested_test)` est la seule qualification qui fasse foi ;
- `recording_allowed()` s'appuie dessus.

*Ce que cela transforme* : une convention d'équipe devient une garantie de la base. Une
erreur de configuration ne peut plus produire l'enregistrement d'un tiers réel sans annonce.

*Ce que cela ne fait pas* : rien n'empêche techniquement quelqu'un d'appeler le numéro
d'une organisation d'essai. La règle reste humaine — une organisation de test ne reçoit
que des appels de personnes prévenues — mais elle n'est plus la seule barrière.

---

## ADR-020 — Fournisseur de voix : Vapi en région européenne, avec trunk SIP apporté
**Date** 2026-09-24 · **Statut** acceptée, sous réserve de validation par le spike

### Le choix

Architecture retenue : **opérateur téléphonique (Twilio) → trunk SIP → Vapi région UE →
outils HTTP vers notre backend**, le tout derrière l'abstraction `VoiceAIProvider`.

Deux architectures ont été comparées, conformément à la demande :

- **A** — opérateur/SIP + Vapi + outils HTTP vers notre backend
- **B** — opérateur/SIP + OpenAI Realtime directement + function calling

### Ce qui tranche, et ce n'est pas la quantité de code

**L'option B est incompatible avec notre contrainte d'hébergement.** L'API Realtime
d'OpenAI en mode SIP exige qu'un de nos processus maintienne une connexion WebSocket
ouverte **pendant toute la durée de l'appel**. Les fonctions Vercel s'arrêtent à 300
secondes par défaut, 800 au maximum en offre Pro. Un appel d'artisan de plus de cinq
minutes est banal.

L'option B imposerait donc un second hébergeur avec un processus permanent — exactement
ce que le cahier des charges écarte (« Ne suppose pas qu'un processus Node permanent
tourne en arrière-plan ») et ce que l'ADR-002 a acté dès le premier jour.

Avec Vapi, notre backend ne reçoit que des requêtes HTTP courtes, avec un délai
d'attente de 20 secondes par défaut. C'est le modèle serverless sans compromis.

### Comparaison détaillée

| Critère | A — Vapi | B — OpenAI Realtime |
|---|---|---|
| Compatible Vercel serverless | oui, HTTP court | **non, WebSocket persistante** |
| Simplicité d'intégration | assistant en JSON + endpoints | orchestration complète à écrire |
| Latence mesurée (tiers) | 720 ms médiane, 1 050 ms P95 | aucune mesure SIP publiée |
| Voix française | multi-fournisseur, substituable | voix OpenAI imposée, qualité fr non vérifiée |
| Tool calling | délai 20 s, politique de reprise, contrat d'erreur documenté | délai et concurrence non documentés |
| Appels entrants multi-tenant | un numéro = un assistant | un seul projet, routage à écrire |
| Transfert vers un humain | sept modes, dont transfert avec résumé | transfert aveugle seulement |
| Enregistrement | activable, **bucket Supabase supporté nativement** | à capturer soi-même |
| Sécurité des appels d'outils | HMAC + horodatage + liste d'IP autorisées | à construire |
| Observabilité | tableau de bord + traçage | à construire |
| Dépendance fournisseur | moyenne, atténuée (SIP, clés et stockage apportés) | élevée (modèle **et** voix) |
| Coût estimé par minute | 0,12 à 0,25 $ | 0,06 à 0,20 $ **plus** un runtime externe |
| Résidence des données | région UE complète ; sous-traitants à auditer | traitement UE confirmé sur l'endpoint Realtime |

### Ce que le choix coûte, dit franchement

L'option B serait moins chère sur le papier : environ 0,08 $ de moins par minute, soit
près de 16 $ par mois pour un artisan à 200 minutes. Cet écart est réel.

Il est absorbé par le coût du second hébergeur, par les semaines de développement de
l'orchestration (interruptions, détection de fin de phrase, messages d'attente,
reprises), et par la maintenance permanente de cette couche. À l'échelle d'un produit qui
n'a pas encore de client, ce n'est pas un arbitrage économique, c'est un arbitrage de
risque.

### Ce que Vapi livre et que nous n'aurons pas à écrire

Quatre exigences du cahier des charges sont satisfaites par configuration plutôt que par
développement : l'enregistrement vers notre propre bucket Supabase privé (sections 13 et
40), le transfert avec résumé pour les urgences (section 27), l'authentification des
appels d'outils par HMAC avec protection contre le rejeu (section 41), et le traçage
(section 54).

### Garde-fous

1. `VoiceAIProvider` est écrit avant toute ligne de code Vapi. Nos outils métier sont des
   endpoints HTTP neutres : c'est l'actif qui survivra à un changement de fournisseur.
2. Trunk SIP apporté par nous : le numéro et l'opérateur nous appartiennent, une
   migration n'oblige pas à porter les numéros.
3. Clés des fournisseurs de transcription et de voix apportées par nous quand c'est
   possible.
4. Enregistrements et transcriptions écrits dans **notre** bucket Supabase, jamais
   laissés chez le fournisseur — dont la rétention par défaut est de 14 à 180 jours selon
   l'offre, ce qui ne correspond pas à notre politique de 30 jours (ADR-013).

### Plan de repli

Si Vapi déçoit, l'ordre de préférence est : **LiveKit Agents** auto-hébergé en UE
(contrôle total, mais infrastructure à exploiter), puis **Telnyx AI Voice Agents** (un
seul fournisseur pour les numéros et l'agent, meilleure latence réseau mesurée, mais
résidence UE et qualité française non documentées).

### Ce qui reste à vérifier avant engagement

- **Quels fournisseurs de transcription, de modèle et de voix traitent réellement en
  UE chez Vapi.** La documentation de la région européenne ne le précise pas. Router par
  Vapi UE ne garantit pas que la chaîne complète reste en Europe. À auditer fournisseur
  par fournisseur et à inscrire au registre des sous-traitants (L2).
- **La qualité de la prosodie française.** Aucune source ne permet d'en juger. Cinq à dix
  appels d'écoute réels avant de figer la voix.
- **Le spike technique** décrit ci-dessous.

---

## ADR-021 — Les jetons d'agenda sont chiffrés par l'application
**Date** 2026-09-24 · **Statut** acceptée

Un jeton de rafraîchissement Google donne un accès durable à l'agenda d'un client. Trois
mesures, dans cet ordre d'importance :

1. **Privilèges au niveau colonne.** La migration 0016 accordait `select` sur toute la
   table `calendar_connections` à `authenticated`, avec une policy ouverte à tous les
   membres — un membre connecté pouvait donc lire les jetons de son organisation. Le
   commentaire du fichier affirmait l'inverse. La migration 0017 révoque ce privilège et
   ne réaccorde que les colonnes non sensibles.
2. **Chiffrement applicatif** en AES-256-GCM, clé dans `SECRETS_ENCRYPTION_KEY`, hors de
   la base. Une copie de la base, une sauvegarde égarée ou une clé `service_role`
   compromise ne suffisent plus à obtenir les jetons.
3. **Journalisation** de chaque connexion, déconnexion et révocation dans `audit_logs`.

*Leçon générale* : un commentaire qui affirme une propriété de sécurité ne la garantit
pas. Cette faille est passée à travers une relecture parce que l'intention était écrite
juste à côté du code qui la contredisait.

---

## ADR-022 — Acquisition des numéros de téléphone : le client garde son numéro
**Date** 2026-09-24, **tranchée le 2026-10-19** · **Statut** acceptée

La recherche a mis au jour une contrainte réglementaire qui touche le modèle commercial,
indépendamment du fournisseur de voix retenu.

**France** : un numéro géographique ou mobile exige une adresse en France, un extrait
K-bis, un SIREN/SIRET et l'identité d'un représentant.

**Belgique** : plus strict encore — l'adresse doit se situer **dans la zone couverte par
l'indicatif du numéro**, avec extrait BCE et numéro de TVA belge.

Deux modèles possibles, et ils ne se valent pas :

- **Numéros détenus par Sophie IA**, l'artisan renvoyant sa ligne existante vers le
  numéro fourni. Onboarding simple, mais exige une entité par pays et transfère la charge
  réglementaire sur nous.
- **Un dossier réglementaire par client.** Juridiquement plus propre, mais demande à un
  plombier de fournir un K-bis avant d'essayer le produit — ce qui tue l'inscription.

### Décision

**Le professionnel garde son propre numéro et le renvoie vers Sophie.** Nous ne détenons
aucun numéro pour le compte d'un client et ne devenons pas son intermédiaire téléphonique.

Raisons retenues :

- Le numéro imprimé sur une camionnette ou gravé sur une plaque ne se change pas. Demander
  à un artisan d'adopter un numéro qui ne lui appartient pas est l'objection la plus
  coûteuse à lever ; « gardez votre numéro » la supprime.
- Aucune avance de trésorerie sur des abonnements de lignes, aucune entité par pays,
  aucun dossier réglementaire à monter pour chaque client.
- Le client coupe le renvoi quand il veut. Essayer le produit devient réversible, ce qui
  abaisse la barrière à l'essai et, accessoirement, à la résiliation — assumé.

Contreparties assumées :

- L'inscription demande une manipulation chez l'opérateur du client, que tous ne feront pas
  seuls. Il faudra une aide au renvoi, opérateur par opérateur. C'est un coût de support,
  pas un coût technique.
- Nous dépendons d'un réglage que nous ne contrôlons pas. Un renvoi désactivé par erreur
  se traduit par « Sophie ne reçoit plus rien », et c'est nous qu'on appellera. Il faudra
  donc détecter l'absence d'appels et savoir la distinguer d'un creux d'activité.

### Ce que cela ne décide pas

Le numéro vers lequel le renvoi pointe doit bien exister quelque part. Pour l'essai
technique, un numéro d'essai fourni par le fournisseur de voix suffit et ne demande aucun
document. Le statut réglementaire de ce numéro de destination en production reste à
trancher, et dépend du fournisseur retenu — voir ADR-020 et le point L8 de
`LEGAL_COMPLIANCE.md`.

### L'architecture ne se ferme pas

`TelephonyProvider` reste une abstraction. Si un client exige un jour un numéro fourni par
nous, rien dans le code n'y fait obstacle ; c'est une décision commerciale, pas un
chantier technique.

---

## ADR-023 — Domaine de production : zelicall.com
**Date** 2026-10-13 · **Statut** acceptée

Le domaine **zelicall.com** a été acheté et devient l'adresse de production.

*Aucun changement de code.* Toutes les adresses étaient déjà lues depuis des variables
d'environnement ; l'ancienne adresse n'apparaissait que dans la documentation. C'est ce
qui rend ce changement gratuit, et c'est la raison pour laquelle aucune URL ne doit jamais
être écrite en dur dans le code.

L'adresse d'origine de Vercel reste active et sert de secours. Les deux sont déclarées
chez Google, ce qui permet de continuer à tester si le domaine n'est pas encore propagé.

*Trois endroits à mettre à jour hors du code*, et les oublier casse la connexion :
`NEXT_PUBLIC_APP_URL` sur Vercel, les URL de redirection dans Supabase Auth, et les URI
autorisés dans Google Cloud.

**Question ouverte** : zelicall.com est-il le nom commercial du produit, Sophie restant le
prénom de l'assistante ? Le code, les documents et l'interface disent aujourd'hui
« Sophie IA » partout. Un changement de nom est une décision produit, pas une correction
technique : il n'a pas été fait.

---

## ADR-024 — La fraîcheur de l'agenda vient de la demande, pas de la tâche planifiée

**Date** 2026-10-14 · **Statut** acceptée

### Ce qui s'est passé

La version 0.5.1 déclarait une tâche planifiée de synchronisation d'agenda toutes les
quinze minutes. Le déploiement a été **refusé par Vercel**, avec ce motif :

> Hobby accounts are limited to daily cron jobs. This cron expression would run more than
> once per day.

`typecheck`, `lint`, `test` et `build` étaient tous verts en local. Aucun d'eux ne pouvait
voir le problème : il ne s'agit pas de code, mais d'une règle du compte, appliquée avant
la compilation. La conséquence a été qu'une version livrée comme terminée n'a jamais pu
être mise en ligne, et que la fonctionnalité Google Calendar a semblé absente du produit
alors qu'elle était écrite.

### Pourquoi ralentir la tâche ne suffisait pas

`calendar_sync_state` (migration 0017) ne considère un agenda comme fiable que s'il a été
relu il y a moins de trente minutes. Au-delà, l'application se déclare incapable de
garantir un créneau et Sophie refuse d'en proposer — c'est voulu (sections 19 et 43).

Une synchronisation quotidienne aurait donc laissé l'agenda « périmé » environ
vingt-trois heures sur vingt-quatre. Sophie aurait refusé presque tous les rendez-vous,
sans que rien n'ait l'air cassé. L'erreur se serait déplacée d'un échec visible vers une
dégradation silencieuse, ce qui est pire.

### Décision

La synchronisation a lieu **au moment où une réponse en dépend** :

- à l'ouverture de la page Agenda ;
- avant tout `check_availability` appelé par Sophie pendant un appel.

`ensureCalendarFresh()` ne synchronise que si les données sont réellement périmées,
abandonne au bout de six secondes, ignore une connexion qui échoue en boucle, et ne lève
jamais. Un échec se traduit par un agenda marqué périmé — une situation déjà prévue.

La tâche planifiée reste, à raison d'une fois par jour. Elle ne garantit plus la fraîcheur :
elle rattrape les connexions que personne n'a consultées.

### Conséquences

Cette architecture ne dépend plus du plan Vercel. Passer en Pro permettrait de resserrer la
tâche, mais ne changerait rien au fonctionnement. Elle consomme aussi moins : on
synchronise quand quelqu'un regarde, pas toutes les quinze minutes pour rien.

Contrepartie assumée : la première ouverture de l'agenda après une longue absence peut
attendre jusqu'à six secondes. Pendant un appel, le délai joue contre nous — d'où
l'abandon, qui fait basculer Sophie sur « le professionnel vous confirmera ».

### Garde-fou

`tests/vercel-config.test.ts` échoue si `vercel.json` déclare une tâche plus fréquente que
quotidienne. C'est le seul contrôle local capable d'attraper cette classe d'erreur. La
constante `PLAN` en tête du fichier est à changer le jour où le compte passe en Pro.

### Leçon

Une suite de tests verte ne dit rien des règles de la plateforme d'hébergement. Les limites
du plan (fréquence des tâches, régions, durée d'exécution) appartiennent à la configuration
de déploiement et doivent être vérifiées explicitement, comme n'importe quelle autre
contrainte.


---

## ADR-025 — Une contrainte d'unicité destinée à un upsert porte sur des colonnes, jamais sur une expression

**Date** 2026-10-14 · **Statut** acceptée

### Ce qui s'est passé

La connexion d'un agenda Google échouait à la toute dernière étape. Google acceptait, les
jetons étaient en main, et l'enregistrement en base était rejeté :

> there is no unique or exclusion constraint matching the ON CONFLICT specification

La migration 0016 garantissait l'unicité par un index sur **expression** :

```sql
create unique index calendar_connections_unique_idx
  on calendar_connections (
    organization_id,
    coalesce(member_id, '000...'::uuid),
    provider
  );
```

Le `coalesce` était là pour une bonne raison : en SQL deux `NULL` ne sont pas égaux, donc
un index unique ordinaire aurait laissé passer plusieurs connexions « sans intervenant
désigné » dans une même organisation.

Mais PostgreSQL ne déduit un index que si l'expression passée à `ON CONFLICT` correspond
exactement à celle de l'index. Le code écrivait trois noms de colonnes nus. L'index
existait, il garantissait bien l'unicité voulue, et il était inutilisable pour un upsert.

### Décision

`nulls not distinct` (PostgreSQL 15+) donne la même sémantique — deux `NULL` comptent
comme égaux — avec un index sur colonnes simples, donc déductible (migration 0018).

Règle générale : **une contrainte d'unicité qui sert de cible à un upsert porte sur des
colonnes.** Si une expression est indispensable, le code lit puis écrit, il ne fait pas
d'upsert.

### Garde-fou

`tests/upsert-constraints.test.ts` relie le code aux migrations : pour chaque `onConflict`
trouvé dans `src/`, il exige une contrainte unique sur colonnes simples dans
`supabase/migrations/`. Un index contenant une parenthèse — donc un appel de fonction —
est rejeté. Ce test a été vérifié dans les deux sens : il échoue sur l'état d'avant la
migration 0018, il passe après.

### La seconde erreur, et sa correction

L'interface affichait « La connexion a échoué. Réessayez. » alors que le code connaissait
le motif exact. Comprendre a demandé d'ouvrir `audit_logs` à la main. `connectCalendar`
renvoie désormais un motif (`ECHANGE_REFUSE`, `SANS_RENOUVELLEMENT`, `ENREGISTREMENT`) et
l'écran dit quoi faire — recommencer, révoquer l'accès chez Google, ou constater que le
problème vient de nous. Le cas « pas de jeton de rafraîchissement » n'était en outre pas
journalisé du tout : il l'est maintenant.

### Leçon

Ces deux erreurs partagent une cause. Un contrôle qui n'est jamais exécuté contre la
réalité ne prouve rien : ni l'index, ni le message d'erreur ne pouvaient échouer avant
qu'un vrai agenda soit connecté. Les chemins qui ne s'exécutent qu'en présence d'un service
externe doivent être couverts par un contrôle statique quand un test réel est impossible.


---

## ADR-026 — La region europeenne de Vapi n'est pas accessible en libre-service

**Date** 2026-10-19 · **Statut** constat — remet ADR-020 en question

### Le fait

`dashboard.eu.vapi.ai` ne propose aucune inscription. La page offre « Sign in »,
« Sign in with SSO » et « Contact sales », rien d'autre. La documentation de Vapi indique
que la region europeenne est reservee au « Premier Success Package » et renvoie au service
commercial. Verifie le 2026-10-19.

Un fil du support de Vapi affirme l'inverse (« creez simplement un compte sur
dashboard.eu.vapi.ai »). Il est faux ou perime. L'essai reel tranche : pas d'inscription.

Une inscription en libre-service sur `dashboard.vapi.ai` fonctionne, mais cree un compte
en region **americaine**. Les deux regions sont des environnements isoles : ni les comptes,
ni les cles, ni les agents, ni les numeros ne traversent.

### Pourquoi cela compte

ADR-020 retenait Vapi **parce que** la region europeenne existait. Un enregistrement
d'appel contient une voix, un nom, souvent une adresse. Pour des clients francais et
belges, faire transiter ces donnees par les Etats-Unis ajoute des obligations listees dans
`LEGAL_COMPLIANCE.md`. Le motif principal du choix tombe donc, ou devient payant à un
niveau inconnu.

### Ce qui n'est pas remis en cause

L'architecture. `VoiceAIProvider`, `/api/voice/tools` et les outils de `SophieEngine` sont
neutres vis-a-vis du fournisseur — c'etait l'objet d'ADR-002 et d'ADR-020. La partie
specifique a Vapi tient dans un seul fichier (`src/lib/providers/voice/vapi.ts`) :
verification de signature et lecture de la charge utile. Changer de fournisseur coute un
adaptateur, pas une reecriture.

C'est ce qui rend un essai technique en region americaine defendable : il valide une chaine
qui ne depend pas du fournisseur.

### Decision

**Ouverte.** Elle engage un cout et le traitement de donnees personnelles ; elle n'est pas
prise sans l'utilisatrice. Trois voies identifiees :

1. Demander un devis a Vapi pour la region europeenne.
2. Faire l'essai technique en region americaine, **avec de fausses donnees uniquement**,
   enregistrement desactive, et trancher la production ensuite.
3. Comparer d'autres fournisseurs de voix heberges en Europe avant d'ecrire la Phase 4.

Aucun appel reel, aucun client reel et aucun enregistrement tant que la question de la
region n'est pas tranchee.

---

## ADR-027 — Le serveur n'est pas un utilisateur, et les fonctions metier doivent le savoir

**Date** 2026-10-20 · **Statut** acceptee

### Le bug

`is_org_member()` repondait a la question « l utilisateur connecte est-il membre de cette
organisation ? », en lisant `auth.uid()`. Correct pour une requete venue du navigateur.

Mais pendant un appel telephonique, **il n y a aucun utilisateur connecte**. C est notre
serveur qui agit, avec la cle `service_role`, apres avoir verifie la signature du
fournisseur de voix. `auth.uid()` est nul, la garde renvoie faux, et la fonction leve
« Droits insuffisants ».

Consequence : `check_availability` aurait repondu « impossible de consulter l agenda »
pendant chaque appel, alors que l agenda etait parfaitement accessible. Le meme probleme
touchait `appointments_for_day()`, `calendar_sync_state()` et `find_contact_by_phone()`.

Trouve avant le premier essai telephonique, en relisant les signatures pour ecrire les
outils suivants — pas par un test.

### Decision

Une fonction `is_server_context()` detecte le role porte par le jeton, et `is_org_member()`
l accepte desormais en plus de l appartenance personnelle.

La correction est faite **dans `is_org_member()` et nulle part ailleurs**. Toutes les
fonctions qui l appellent en beneficient sans etre reecrites. Une correction repetee quatre
fois est une correction qu on oubliera la cinquieme.

`org_role()` et `has_org_role()` ne sont **pas** modifiees. Un role appartient a une
personne ; le serveur n en a pas. Une action reservee au proprietaire ne doit pas devenir
declenchable par n importe quel chemin serveur.

### Pourquoi cela n ouvre rien

`service_role` ne passe pas par les policies RLS : Postgres les ignore pour lui. Les
policies sont donc inchangees.

Et a l interieur des fonctions SECURITY DEFINER, la garde ne protegeait rien : `service_role`
a deja un acces direct et complet aux tables sous-jacentes. Elle l empechait seulement
d emprunter le chemin le plus sur, celui des fonctions metier.

Ce qui protege reellement l organisation sur ce chemin est ailleurs : la verification de
signature du webhook, et le fait que l `organizationId` soit lu dans une configuration que
nous avons ecrite — jamais dans ce que le modele raconte.

### Garde-fou

`tests/server-rpc.test.ts` releve chaque fonction SQL appelee avec le client
d administration et verifie qu aucune n exige un role personnel. Verifie dans les deux sens :
il echoue sur l etat d avant la migration 0020.

### La lecon, pour la troisieme fois

ADR-024 (frequence de tache refusee par Vercel), ADR-025 (contrainte non deductible par
ON CONFLICT) et celle-ci partagent une cause unique : **un chemin qui ne s execute que
lorsqu un service externe appelle n est atteint par aucun controle local**. Typecheck, lint,
tests et build etaient verts les trois fois.

La seule parade trouvee jusqu ici est de faire porter un test sur l artefact lui-meme — le
`vercel.json`, le SQL des migrations — plutot que sur le code TypeScript. Ces trois tests
existent maintenant. Ils ne couvrent pas la categorie entiere.


---

## ADR-028 — Une application Google en mode Test perd ses autorisations tous les sept jours

**Date** 2026-10-22 · **Statut** constat · **Prerequis de mise en production**

### L incident

L agenda Google a ete connecte le 15 octobre et fonctionnait. Le 22 octobre, Sophie
repondait « les disponibilites ne sont pas verifiables » a chaque appel. En base :

```
consecutive_failures : 5
last_error : invalid_grant — Token has been expired or revoked
```

Sept jours, jour pour jour.

### La cause

Google revoque les jetons de rafraichissement des applications dont l etat de publication
est **Test** au bout de **sept jours**. Ce n est pas une panne : c est le comportement
documente et voulu de Google pour les applications non validees.

### Ce que l application faisait de travers

Trois defauts en chaine, tous de notre cote.

`invalid_grant` arrive avec un code HTTP **400**, pas 401. Il etait donc classe comme une
simple requete invalide, et reessaye indefiniment alors qu aucune tentative ne peut
aboutir : l autorisation est morte, seul le professionnel peut en redonner une.

La connexion restait marquee **active**, alors que le code prevoyait de la desactiver — la
desactivation ne se declenchait que sur un 401.

L interface annoncait « synchronisation en retard », ce qui laisse croire que ca reviendra
tout seul. Rien ne revient tout seul.

### Corrections apportees

`invalid_grant` est reconnu avant les codes HTTP et classe comme autorisation morte. Un
etat `EXPIRED` distinct de `STALE` existe cote interface, avec un message qui dit de
reconnecter et un lien pour le faire.

### Ce qui n est PAS corrige, et ne peut pas l etre par du code

**Le probleme se reproduira chez chaque client, une semaine apres chaque connexion**, tant
que l application Google reste en mode Test. Aucune astuce technique ne contourne cela.

La seule issue est de publier l application et d obtenir sa validation par Google, ce qui
exige une politique de confidentialite en ligne, des conditions d utilisation, un domaine
verifie, et un examen qui prend plusieurs semaines pour les acces sensibles — l agenda en
est un.

C est donc un **prerequis de mise en production**, au meme titre que la checklist juridique,
et il doit etre lance tot : le delai de validation ne se rattrape pas.

### Lecon

Un comportement documente d un fournisseur n est pas une panne, mais il devient une panne
si le produit ne le prevoit pas. La question a se poser pour chaque integration est : que
se passe-t-il au bout d une semaine, d un mois, de six mois, si personne ne touche a rien ?

---

## ADR-029 — Toute heure dictee au telephone est une heure murale

**Date** 2026-10-22 · **Statut** decide

### Le probleme, vu une premiere fois sur les rendez-vous

Un client a demande 8 heures. L application a enregistre 10 heures. Les deux valeurs sont
des heures valides, aucune erreur n a ete levee, et rien n etait anormal dans les journaux.
Seul un humain qui compare ce qu il a dit et ce qu il voit s en apercoit.

La cause : `new Date("2026-10-23T08:00:00")` est interprete dans le fuseau de la machine, et
sur Vercel cette machine est en temps universel. Ecrire `"...T08:00:00Z"` a la main a le
meme defaut en sens inverse : cela declare que 8 heures est une heure universelle.

### La regle

Ce qu un client prononce au telephone est l heure de sa pendule. Elle n a de sens que
rapportee au fuseau de l entreprise, et la conversion passe par
`instantDepuisHeureLocale(date, heure, fuseau)` — jamais par une chaine de caracteres.

Cela vaut pour **toutes** les heures que Sophie entend, pas seulement les rendez-vous. La
meme faute decalait l echeance des rappels : « demandez-lui de me rappeler demain a 8 h »
creait une tache a 9 ou 10 heures selon la saison. Corrige en 0.10.0.

### Ce qui empeche la recidive

`tests/call-followup.test.ts` interdit l assemblage manuel d une date et d une heure dans
`src/lib/sophie/` : toute expression de la forme `${date}T${heure}` fait echouer la suite de
tests. La regle n est plus seulement ecrite, elle est verifiee.

### Portee

La fonction `fuseauDeLOrganisation()` lit le fuseau de l organisation et retombe sur
`Europe/Brussels` si la lecture echoue. Ce defaut est volontaire : les deux marches de
lancement, la France et la Belgique, partagent le meme fuseau. Il devra etre revu au
premier client hors de cette zone.

---

## ADR-030 — Le lien appel -> lead, rendez-vous et tache est une colonne, pas une deduction

**Date** 2026-10-22 · **Statut** decide

### La question a laquelle le produit ne savait pas repondre

« Ce client a appele. Est-ce que quelque chose en est sorti ? »

Un appel ou Sophie n a rien enregistre — le client a raccroche, n a pas explique son
probleme, n a pas pris de rendez-vous — n apparaissait nulle part ailleurs que dans
l onglet Appels. Personne ne rappelait ce client. C est la seule perte totalement invisible
du produit : le client a appele, il a parle, et son appel figure dans une liste que
l artisan n ouvre pas.

### Pourquoi l ancienne methode ne pouvait pas y repondre

La fiche appel retrouvait « le rendez-vous issu de cet appel » par deduction : meme contact,
cree apres le debut de l appel. Cette heuristique a deux limites. Elle se trompe des que le
meme client rappelle dans la journee. Et surtout, elle ne sait pas conclure a l absence :
ne rien trouver pouvait aussi bien vouloir dire « rien n a ete cree » que « le lien n a pas
ete reconstitue ».

### La decision

Migration 0022 : `leads.call_id`, `appointments.call_id`, `tasks.call_id`, en
`on delete set null`. Supprimer un appel au titre de la retention audio (section 42) ne
doit jamais supprimer le rendez-vous qui en est issu.

`book_appointment` n a pas recu de parametre supplementaire. Sa signature est utilisee
ailleurs, et la modifier aurait touche le chemin de reservation — contrainte d exclusion,
holds, double reservation — qui est le plus sensible du produit. Le rattachement est une
ecriture separee, juste apres la reservation. Si elle echoue, le rendez-vous existe quand
meme : seule la tracabilite est incomplete, et c est le bon ordre de priorites.

### Les seuils, et pourquoi ils existent

Un appel est dit **sans suite** s il est termine, n est pas un essai, dure au moins
**15 secondes**, a eu lieu depuis moins de **7 jours**, et n a produit ni demande, ni
rendez-vous, ni tache.

Les 15 secondes ecartent les faux numeros et les raccrochages immediats, qui ne sont pas
des clients a rappeler. Les 7 jours evitent une liste qui ne se vide jamais : une liste qui
ne se vide jamais finit par etre ignoree, et un signal ignore ne vaut pas mieux qu une
absence de signal.

Une duree **inconnue** n est pas traitee comme une duree courte. Un appel termine dont le
fournisseur n a pas rendu la duree est une anomalie, et la masquer reviendrait a perdre le
client une seconde fois.

### La duplication assumee

Le compteur de l accueil est calcule en base par `dashboard_counts()`, la liste est filtree
dans l application par `sansSuite()`. La meme regle vit donc a deux endroits. Deux tests
relient les deux : l un verifie que les seuils SQL et TypeScript sont identiques, l autre
que les colonnes renvoyees par la fonction correspondent exactement au type
`DashboardCounts`. Sans eux, l accueil annoncerait « 3 appels » et la liste en montrerait 5,
ou un compteur vaudrait silencieusement zero.

### Reprise de l historique

La migration applique une derniere fois l ancienne heuristique — meme contact, dans les
deux heures suivant le debut de l appel — pour rattacher les lignes existantes, puis ne s en
sert plus jamais. Sans cette reprise, tous les appels deja passes seraient apparus comme
« sans suite » des le deploiement, y compris ceux qui avaient produit un rendez-vous.

---

## ADR-031 — Le resume et l extraction sont produits par nous, pas par le fournisseur de voix

**Date** 2026-11-02 · **Statut** decide · **Remplace** la dependance au plan d analyse du fournisseur

### Ce qui s est passe

Le fournisseur de voix sait produire un resume d appel. Le 23 octobre, nous avons pousse
notre plan d analyse par son interface de programmation. Il l a accepte. Il l a stocke. Il
l a renvoye tel quel quand on l interrogeait — `summaryPlan.enabled: true`.

Et les appels se sont executes avec `summaryPlan.enabled: false`.

Trois corrections successives n y ont rien change. La derniere version envoyee a ete
acceptee, relue, confirmee active, puis utilisee desactivee pendant l appel qui a suivi
quatre minutes plus tard.

### La decision

Le resume et l extraction structuree sont produits par l application, a partir de la
transcription deja conservee en base (migration 0023).

`AIProvider` est une abstraction compatible avec les interfaces de type OpenAI, ce qui
couvre avec le meme code OpenAI, Mistral, Groq et la plupart des serveurs auto-heberges.
L URL de base et le modele sont des variables d environnement : changer de fournisseur ne
demande pas de modifier une ligne.

### Pourquoi c est meilleur, au-dela de l incident

Trois proprietes qu on n avait pas, et qu on ne pouvait pas avoir :

- **Reessayer.** Un resume rate se relance, depuis l ecran ou depuis le travail planifie.
  Le plan du fournisseur ne laissait aucune prise.
- **Corriger.** Le prompt vit dans `src/lib/sophie/analysis.ts`, versionne, teste.
- **Choisir ou partent les donnees.** Une transcription d appel contient le nom, l adresse
  et le probleme d un client. Le jour ou cette question sera tranchee, il suffira de
  pointer `AI_BASE_URL` vers un fournisseur europeen.

### Le cout

Un appel de modele par appel telephonique, a notre charge. C est le prix de la fiabilite,
et il est modeste au regard du cout d une minute de voix.

### Ce qui reste du fournisseur

S il renvoie un resume un jour, on le garde : c est gratuit. Le notre ne se declenche que
lorsqu il n en donne pas, ce qui est le cas aujourd hui a chaque appel.

---

## ADR-032 — Un message sortant est une entite, pas un effet de bord

**Date** 2026-11-02 · **Statut** decide

### Le probleme

« Envoyer un SMS de confirmation » peut s ecrire en trois lignes dans l action qui confirme
le rendez-vous. Cette version marche tant que l operateur repond. Le jour ou il ne repond
pas, le professionnel croit son client prevenu, et le client attend un artisan dont il n a
jamais eu confirmation.

### La decision

Table `outbound_messages` (migration 0026). On met en file, puis on envoie. Le message
existe avant la tentative et lui survit.

Il en decoule trois choses que le cahier des charges demande et qu on ne pouvait pas offrir
autrement : afficher « SMS non envoye — Reessayer » (section 26), reprendre les envois
rates par le travail planifie, et lire l historique des messages d un client.

### La cle d idempotence

`idempotency_key` vaut, par exemple, `APPOINTMENT_CONFIRMED:<id du rendez-vous>`. Deux clics
sur « Accepter » ne produisent qu un message. Confirmer puis annuler en produit deux, parce
que la cle change. L operateur recoit la meme cle et refuse lui aussi le doublon.

### Ce qui ne doit jamais arriver

Un echec d envoi n annule pas le rendez-vous. Le rendez-vous est la realite ; le SMS n en
est que l annonce. L ordre des operations dans `deciderEtPrevenir` applique cette regle, et
un test verifie que l ordre ne s inverse pas.

---

## ADR-033 — L administration de la plateforme n a pas acces aux enregistrements

**Date** 2026-11-02 · **Statut** decide · **Engagement de confidentialite**

### La decision

L espace `/admin` permet de gerer les entreprises, les metiers, les offres, les
abonnements, la consommation et la sante du systeme. Il ne donne acces ni aux
enregistrements audio, ni aux transcriptions, ni aux contacts des clients des entreprises.

### Pourquoi

Un enregistrement est la voix d une personne qui a appele un plombier. Elle a ete informee
que son appel etait enregistre par ce plombier. Elle n a consenti a rien d autre, et
surement pas a ce que l editeur du logiciel l ecoute.

Le cahier des charges le formule a sa maniere (section 37) : « ne donne pas automatiquement
au Super Admin un acces libre et non audite aux audios clients ». Nous allons plus loin :
pas d acces du tout par l interface. Une demande judiciaire se traite hors application, et
se journalise.

### Comment c est tenu

Deux chemins d autorisation separes de bout en bout. `is_platform_admin()` lit une colonne
du profil ; `is_org_member()` lit l appartenance a une organisation. Aucune policy de la
migration 0027 ne melange les deux. Un test parcourt tout le code de `/admin` et echoue s il
y trouve une reference a `recording_path` ou au bucket audio.

### La limite connue

Le client d administration (cle de service) contourne RLS par construction, et deux pages
de `/admin` s en servent pour lister les entreprises — sans quoi elles seraient vides. La
garde applicative est alors la seule protection, d ou sa place en premiere ligne de chaque
page et un test qui le verifie.

---

## ADR-034 — Le client repond sans compte, par un lien a jeton

**Date** 2026-11-02 · **Statut** decide

### Le probleme

La section 23 demande qu un nouvel horaire propose ne devienne confirme qu apres accord du
client. Or le client n a pas de compte, et n en aura jamais : c est quelqu un qui a appele
un plombier une fois.

### La decision

Un jeton imprevisible, valable sept jours, une page publique minimale, deux boutons.

La page ne montre que l entreprise, l objet, l ancien et le nouvel horaire. Ni telephone,
ni adresse, ni notes, ni historique. Un lien recu par SMS peut etre transfere, lu sur un
ecran verrouille, retrouve dans une sauvegarde : il ne doit jamais devenir une fiche client.
Un test verifie que la fonction SQL publique ne renvoie aucun de ces champs.

### La partie difficile

Accepter deplace le rendez-vous sur le creneau propose. Entre l envoi du SMS et le clic du
client, ce creneau a pu etre pris. La fonction `respond_to_proposal` passe donc par la meme
contrainte d exclusion que tout le reste et, en cas de collision, renvoie `CRENEAU_PRIS` au
lieu de confirmer un rendez-vous impossible.

Le creneau d origine, lui, reste bloque tant que le client n a pas repondu. Le liberer
exposerait a perdre les deux.

---

## ADR-035 — Supprimer un appel, c est le mettre a la corbeille

**Date** 2026-11-02 · **Statut** decide

### Le probleme

Un appel porte une transcription, un enregistrement, et sert de preuve a un rendez-vous.
Un `delete` immediat sur une liste de cinquante lignes, avec des cases a cocher et un pouce
sur un ecran de telephone, produira tot ou tard une suppression non voulue — et il n y
aura rien a faire.

### La decision

Suppression logique. `calls.deleted_at` marque la ligne, qui disparait des listes et des
compteurs. Trente jours plus tard, le travail planifie supprime le fichier audio puis la
ligne. Ce delai s aligne sur la retention audio : rien ne survit plus longtemps que ce que
la politique de conservation autorise.

### Ce que la suppression n emporte pas

Ni rendez-vous, ni contact, ni demande, ni tache. Un rendez-vous confirme existe
independamment de la trace de l appel qui l a produit : le client viendra, que l appel soit
archive ou non. Les liens `call_id` se videront d eux-memes a la purge definitive
(`on delete set null`), sans toucher aux lignes elles-memes.

Un test parcourt la fonction `trash_calls` et echoue si elle mentionne l une de ces quatre
tables.

### Qui peut le faire

OWNER et ADMIN. Un appel est une trace, et sa disparition doit etre une decision de
responsable. Le controle est fait en base, dans la fonction : celui de l interface ne fait
que cacher le bouton.

Chaque suppression et chaque restauration ecrit dans `audit_logs`.

### L ordre de la purge

Le fichier audio part AVANT la ligne. Dans l ordre inverse, un echec de suppression du
fichier laisserait un objet dans le stockage que plus rien ne reference — donc que plus
rien ne supprimera jamais, et qui continuerait a contenir la voix d un client.

---

## ADR-036 — Chaque entreprise choisit ses durees de conservation, dans des bornes

**2026-11-02** · Accepte

### Le probleme

L audio avait sa politique depuis la Phase 5 : trente jours au plus, purge prouvee
(ADR-013). La transcription, le resume, les donnees extraites et les messages n en avaient
aucune. Ils restaient.

Garder indefiniment n est pas une absence de decision, c est une decision prise par
omission. Et c est celle qu un controle reproche, parce qu une transcription contient le
nom du client, son adresse et son probleme.

### Trois durees, pas une

Une duree unique aurait ete plus simple a ecrire et fausse a l usage. Les trois objets ne
portent pas le meme risque ni la meme utilite :

- la **transcription** est la plus sensible et la moins consultee ;
- le **resume** est le plus utile longtemps apres, et le moins bavard ;
- les **messages** suivent une logique commerciale, pas une logique d appel.

Un artisan qui veut garder trace de ses echanges deux ans sans conserver la voix et le mot
a mot de ses clients doit pouvoir le faire. Une duree unique le lui interdirait.

### Par entreprise, jamais globalement

Les fonctions de purge lisent la duree **de chaque organisation** :

```sql
where c.started_at < now() - make_interval(days => o.transcript_retention_days)
```

La tentation etait d ecrire une constante dans la fonction. Une entreprise qui a choisi
quatre-vingt-dix jours subirait alors le defaut d une autre, et le reglage de l interface
serait decoratif. Un test interdit cette constante.

### Les bornes : trente jours a cinq ans

Le plancher protege le professionnel : en dessous de trente jours, il perdrait l historique
d un chantier avant la fin du chantier. Le plafond correspond a la prescription commerciale
usuelle en France et en Belgique.

Les bornes sont ecrites en base, pas seulement dans le formulaire : un appel direct a l API
REST contourne le formulaire, jamais la contrainte.

### Ce que cette decision ne tranche pas

**La valeur correcte.** Le defaut est un an, choisi techniquement, et l ecran le dit au
professionnel au lieu de laisser croire que quelqu un l a validee. La duree legalement juste
depend du pays et du metier : voir `LEGAL_COMPLIANCE.md`, point L5.

### Le journal

Chaque passe ecrit dans `retention_runs` : genre, debut, fin, nombre de lignes, issue,
message d erreur. Une purge sans trace ne peut ni se prouver a un client qui demande
l effacement de ses donnees, ni se diagnostiquer quand elle echoue depuis trois semaines.

Le journal est lisible du seul super administrateur. C est une information d exploitation.

### Six purges independantes

Chacune a son try/catch et son enregistrement. Une purge bloquee retarde les autres d une
journee ; elle ne doit jamais les empecher. Les fichiers partent avant les lignes qui les
designent, pour la raison deja donnee en ADR-035.

---

## ADR-037 — La ligne se declare dans l application, mais c est l appel qui la valide

**2026-11-02** · Accepte

### Le probleme

`phone_numbers` s ecrivait en SQL a la main. La table etait donc vide, et comme
`openCall()` ne trouvait aucun proprietaire pour le numero appele, **chaque appel tombait
dans le repli « essai »**. Tous les appels reels etaient marques comme des tests, donc
exclus des vrais prospects et des statistiques. Le symptome visible — « tous mes appels
sont des essais » — avait pour cause une table vide, pas un bug de classification.

### Ce que l ecran declare

Un numero, son fournisseur, son etat, et son **mode de raccordement** :

| Mode | Ce que c est |
|---|---|
| `FORWARD` | renvoi depuis la ligne que le professionnel possede deja (ADR-022) |
| `DIRECT` | numero dedie fourni par l operateur programmable |
| `PORTED` | portabilite du numero existant vers l operateur programmable |

Les trois existent dans le modele des maintenant, parce que le choix depend du client et
non du produit : un artisan qui tient a son numero imprime sur sa camionnette ne portera
pas sa ligne, et un nouveau venu ne demandera pas de renvoi.

Pour le mode renvoi, l ecran donne les codes GSM a composer — `**61*<numero>*11*20#` pour
« apres vingt secondes sans reponse ». Ce sont des codes standards, pas une integration : ils
se composent sur le telephone et ne passent par aucune API.

### Ce que l ecran ne fait pas

Il ne fabrique pas de numero. Sans fournisseur configure, il le dit. Declarer dans la base
un numero que personne n a achete produirait exactement l inverse de ce qu on veut : des
appels attendus qui n arrivent jamais, et un ecran qui affirme que tout va bien.

### `verified_at` est ecrit par le webhook, pas par le formulaire

Un formulaire enregistre une **intention**. Il ne prouve rien : ni que le numero est
attribue, ni que le renvoi est actif, ni que l operateur route vers nous.

La date de premier appel recu est donc posee par `openCall()`, au moment ou un appel arrive
reellement sur cette ligne. C est la seule preuve disponible, et elle vaut tous les tests de
configuration qu on pourrait ecrire.

Tant qu elle est nulle, l ecran dit que la ligne n a jamais recu d appel. Il ne dit pas
qu elle ne fonctionne pas : il dit qu on ne sait pas.

---

## ADR-038 — La sante d une integration se lit au present, jamais au passe

**2026-11-04** · Accepte

### Le symptome

L ecran de sante affichait, sur la meme carte :

> Sophie Voice (conversation temps reel) — **Teste en conditions reelles**
> Variables manquantes : VOICE_PROVIDER

Les deux affirmations etaient exactes. La premiere venait d un registre ecrit a la main
dans `src/lib/providers/status.ts`, mis a jour le jour ou un humain avait reussi un
appel. La seconde venait de `process.env`, lu au moment de l affichage.

### Le vrai defaut

Pas l affichage : le modele. **Un seul mot — le statut — portait trois questions
differentes**, qui ne changent ni au meme rythme ni pour les memes raisons.

1. Le code sait-il le faire ? Ne change qu avec une livraison.
2. La configuration le permet-elle ? Change des qu on touche Vercel.
3. Un echange reel a-t-il reussi, et quand ? Ne se sait qu apres coup.

Les fusionner obligeait a mentir sur deux des trois.

### La decision

Trois sources, quatre etats derives.

| Source | Question |
|---|---|
| `providers/status.ts` | ce que le code sait faire |
| `process.env` | ce que la configuration permet maintenant |
| `integration_checks` | quand un echange reel a reussi pour la derniere fois |

Etats : `OPERATIONNEL`, `EN_PANNE`, `NON_CONFIGURE`, `JAMAIS_EXERCE`.

### La regle d arbitrage

**Le present l emporte.** Une integration dont la configuration est incomplete est
`NON_CONFIGURE`, meme si elle a fonctionne pendant six mois. Un test reussi le 23 octobre
ne prouve rien sur aujourd hui ; il reste affiche comme contexte, jamais comme preuve.

### Qui remplit la preuve

Personne a la main. Chaque echange reel reussi ecrit `OK` depuis le code serveur, chaque
panne consignee ecrit `FAIL`. **Les operations simulees n ecrivent rien** : un resume
simule ne prouve pas qu un modele repond, et un SMS simule ne prouve pas qu un operateur
existe.

---

## ADR-039 — La frequentation se mesure chez nous, sans cookie et avec trois verdicts

**2026-11-04** · Accepte

### Pourquoi pas un outil tiers

Un outil d analyse tiers pose un cookie. Un cookie demande un consentement. Un
consentement demande une banniere, une politique, et une validation juridique — avant
meme le premier client. Et les refus faussent la mesure que la banniere sert a autoriser.

### Ce qui est stocke, et ce qui ne l est pas

Stocke : horodatage, evenement, chemin, **domaine** du referent, parametres de campagne,
empreinte de session, classification, raison, environnement.

Jamais stocke : adresse IP, agent utilisateur, adresse de provenance complete. Les deux
premiers servent a classer puis disparaissent dans un hachage. La troisieme peut contenir
une requete de recherche, donc des donnees personnelles.

### L empreinte tourne chaque jour

`sha256(jour + graine + IP + agent + langue)`. Elle regroupe les pages d une meme visite
et rien de plus.

**Ce que cela coute, et c est assume** : le visiteur unique sur plusieurs jours n existe
pas. Quelqu un qui revient trois jours compte trois fois. L ecran le dit, parce qu un
chiffre dont on ignore le biais est pire qu un chiffre absent.

### Trois verdicts, pas deux

`HUMAN`, `BOT`, `UNKNOWN`.

Aucune detection de robots n est sure : un robot bien ecrit envoie exactement les memes
requetes qu un navigateur. Ne proposer que deux cases obligerait a ranger l incertain
dans l un des deux, et personne ne saurait lequel.

`UNKNOWN` est donc un verdict a part entiere, compte et affiche separement. Un chiffre de
visiteurs qui aurait absorbe l incertitude serait faux sans qu on puisse le savoir.

### Aucun robot n est bloque

Les exclure du comptage est une decision de mesure, pas de securite. Googlebot doit
parcourir le site : c est l objet meme du referencement. Confondre les deux couterait le
referencement pour ameliorer une statistique.

---

## ADR-040 — Le site public ne promet que ce qui existe

**2026-11-04** · Accepte

### La situation

Le site n avait aucune page publique : `/` redirigeait vers la connexion. Il a donc fallu
en ecrire une, et decider ce qu elle dit.

### Ce qu elle ne dit pas

Aucun chiffre d adoption, aucun temoignage, aucun logo de client, aucune note. Le produit
n a pas encore de client : l ecrire serait un mensonge, et un mensonge verifiable. Aucun
prix non plus — ils ne sont pas fixes (section 38).

Les donnees structurees suivent la meme regle : `SoftwareApplication` sans `offers` ni
`aggregateRating`. Un test refuse qu on les ajoute.

### Ce qu elle dit a la place

Les limites. La section « ce que Sophie ne fera jamais » — elle n invente pas de tarif,
pas de disponibilite, ne confirme rien seule, ne donne pas de conseil technique.

C est un choix commercial autant qu honnete : un artisan mefiant des outils automatiques
cherche exactement cette information, et aucun concurrent ne l ecrit. La contrainte
d honnetete produit ici le meilleur argument disponible.

### La consequence pour la suite

Le jour ou il y aura des clients, des prix et des avis, ils pourront etre affiches — parce
qu ils existeront. Rien dans le code ne les bloque ; les tests bloquent seulement de les
declarer avant.

---

## ADR-041 — Les cles des fournisseurs vivent en base, trois exceptions mises a part

**2026-11-05** · Accepte

### Le probleme

Chaque cle d API vivait dans les variables d environnement de Vercel. Changer de modele
d IA demandait : ouvrir Vercel, editer une variable, relancer un deploiement, attendre.
La proprietaire du produit n ecrit pas de code. Pour elle, cela revenait a ne pas pouvoir
administrer sa plateforme.

### La decision

Les identifiants se saisissent depuis la console, chiffres en AES-256-GCM par le meme
module qui protege deja les jetons d agenda (ADR-021), et ranges dans
`provider_credentials`.

### L ordre de priorite

1. la base, si une valeur y est enregistree ;
2. l environnement, sinon.

**La base l emporte**, parce que c est la seule des deux qu on peut changer sans
redeployer. L inverse donnerait une interface dont les reglages seraient silencieusement
ignores — exactement le formulaire decoratif qu on cherchait a eviter.

L environnement reste comme filet : il porte les valeurs d aujourd hui, il fonctionne
avant que la table existe, et il permet de reprendre la main depuis Vercel si la console
devient inaccessible.

### Les trois exceptions, et pourquoi elles ne sont pas negociables

`SUPABASE_SERVICE_ROLE_KEY`, `SECRETS_ENCRYPTION_KEY`, `CRON_SECRET`.

La raison n est pas prudentielle, elle est mecanique : **la cle qui dechiffre cette table
ne peut pas etre rangee dedans, et la cle qui lit la base ne peut pas etre lue depuis la
base**. Un test refuse qu elles apparaissent dans le catalogue des champs saisissables.

`VOICE_WEBHOOK_SECRET` les rejoint pour une raison voisine : il protege l entree des
webhooks. Un secret d entree ne se regle pas depuis l interieur.

### Ce qui ne sort jamais

La table n a **aucune policy de lecture et aucun GRANT**. Une table sans policy est
invisible, et c est exactement ce qu on veut d une table de secrets : meme le super
administrateur ne lit jamais une valeur.

L ecran affiche une empreinte — huit caracteres d un SHA-256 **sale par la cle
maitresse** — et les quatre derniers caracteres. Assez pour reconnaitre la bonne cle dans
le tableau de bord du fournisseur ; inutile pour s en servir. Le sel compte : une
empreinte nue d une cle courte se retrouve par force brute.

### Un champ vide ne vide rien

Les champs secrets arrivent vides a chaque affichage. Soumettre le formulaire sans y
toucher conserve donc la cle. C est le seul comportement qui permette de corriger un
reglage voisin sans ressaisir une cle qu on n a plus sous la main. Le retrait a son
propre bouton.

### Le cache

Soixante secondes, en memoire du processus. Sur Vercel, chaque instance a la sienne : une
modification se propage en une minute au plus. L ecran dit *d ici une minute*. Promettre
l instantane serait faux des qu il y a deux instances, et une promesse fausse sur ce
point ferait chercher un bug la ou il n y en a pas.

---

## ADR-042 — Un test de connexion dit ce qu il prouve

**2026-11-05** · Accepte

### Cinq choses sous un seul mot

« Ca marche » recouvre cinq etats differents :

1. la configuration est complete — on a les champs ;
2. les identifiants sont presents — ils ne sont pas vides ;
3. les identifiants sont valides — le fournisseur les accepte ;
4. le service est joignable — il repond ;
5. une operation metier a reussi — un vrai appel, un vrai SMS.

Les confondre fait croire a un produit pret. C est deja arrive sur ce projet : l ecran de
sante affichait « Teste en conditions reelles » a cote de « Variables manquantes »
(ADR-038).

### La decision

Les tests de la console prouvent **3 et 4**. Jamais 5. Chaque resultat l ecrit en toutes
lettres sous le message.

Un compte SMS valide ne garantit pas qu un message arrivera sur un telephone belge ; seul
un vrai envoi le dirait, et un vrai envoi coute de l argent et derange quelqu un.

### Tous en lecture

Liste des assistants chez le fournisseur vocal. Fiche du compte chez l operateur. Comptage
des entreprises en base. Reconnaissance de l application chez Google, par un echange de
jeton volontairement invalide — la seule verification possible sans toucher a l agenda de
quelqu un.

Le seul qui consomme est celui de l IA : une fausse transcription de trois lignes, ecrite
dans le code. **Jamais celle d un vrai client** — son contenu appartient a l artisan et a
son appelant, et un test n est pas une raison de l envoyer a un fournisseur. Son cout est
annonce avant le clic.

### La trace

Chaque test ecrit dans `integration_checks`. C est ce qui transforme « historique non
disponible » en preuve datee, sans attendre qu une operation metier reelle survienne.

### Ce que cela corrige au passage

Supabase et Google Agenda affichaient « Jamais exerce » alors que l un fait tourner
l application pendant qu on lit l ecran. L absence d historique etait une absence de
mesure, pas un diagnostic. L etat s appelle desormais « Historique non disponible », et
l action propose le test qui produira la preuve.

## ADR-043 — Search Console se connecte en lecture seule, et ne touche pas au DNS

**Date** : 2026-11-05 · **Statut** : accepté

### Le problème

Les positions dans Google, les impressions et les mots tapés par les visiteurs
n'existent que dans Search Console. Notre propre mesure de fréquentation ne les
remplace pas : elle compte des visites reçues, pas des apparitions dans les
résultats. Une console qui afficherait un classement sans cette connexion
afficherait un classement inventé — et orienterait de vraies décisions.

### La décision

Une connexion OAuth réelle, avec la seule portée
`https://www.googleapis.com/auth/webmasters.readonly`.

Elle réutilise le client OAuth de l'agenda. Deux clients Google voudraient dire
deux vérifications Google à entretenir, pour le même compte.

Le jeton de rafraîchissement est chiffré (AES-256-GCM, ADR-021) dans
`search_console_connection`, table sans aucune permission de lecture pour `anon`
et `authenticated`. Seul l'état — connecté ou non, quelle propriété, quelle
dernière erreur — sort, par une fonction. Le jeton d'accès n'est jamais stocké :
il vit une heure.

La connexion est unique pour la plateforme, pas par organisation : elle décrit
notre site, pas celui d'un client. Le garde est donc `requirePlatformAdmin`, et
non un rôle d'organisation.

### Ce que cette connexion ne fait pas

**Elle ne vérifie pas la propriété du domaine et ne dépose pas le plan du
site.** L'API ne le permet pas sans une portée d'écriture bien plus large.
Demander en permanence un droit d'écriture sur Search Console pour deux gestes
qui se font une fois, à la main, serait disproportionné — et rallongerait la
vérification de l'application Google.

### Le décalage de trois jours

Google ne publie aucune donnée de recherche avant deux à trois jours. Une
fenêtre qui s'arrêterait hier renverrait presque toujours zéro, et un zéro
ressemble à une panne. La fenêtre s'arrête donc trois jours avant aujourd'hui,
et l'écran l'écrit.

## ADR-044 — Le référencement d une page se règle, son existence non

**Date** : 2026-11-05 · **Statut** : accepté

### Le problème

Une page publique a besoin de son propre titre et de sa propre description. Les
régler depuis la console évite un déploiement pour corriger une phrase. Mais un
champ « chemin » libre dans un formulaire d'administration permettrait
d'annoncer à Google n'importe quelle adresse.

### La décision

Le réglage est en base ; l'existence de la page reste dans le code.

Deux verrous, indépendants :

1. `cheminAutorise()` vérifie que le chemin figure dans `PAGES_PUBLIQUES`, la
   liste écrite à la main dans `lib/seo/site.ts`.
2. La contrainte `seo_pages_chemin_public` refuse tout chemin commençant par
   `/app`, `/admin`, `/api`, `/auth`, `/onboarding`, `/rdv`, `/invitation` ou
   `/nouveau-mot-de-passe`.

Le premier empêche d'annoncer une adresse qui répondrait 404 — Search Console
met des semaines à l'oublier. Le second empêche d'annoncer une page privée — le
plan du site est précisément l'endroit où un moteur va chercher ce qu'il ne
connaît pas encore.

### Les champs vides reprennent le site

Un titre vide ne veut pas dire « pas de titre » mais « garde celui du site ».
Sans cela, on recopierait la même phrase sur chaque page, et la moindre
correction demanderait de repasser partout.

### Quatre conditions pour le plan du site

La page existe dans le code, elle est publiée, elle est marquée pour le plan, et
elle est indexable. Annoncer une page qu'on demande par ailleurs de ne pas
indexer est une contradiction que Google signale.

Et l'indexabilité d'une page ne peut pas dépasser celle du site : les deux
conditions sont nécessaires. `siteIndexable() && page.indexable !== false`.

## ADR-045 — Une page qui lit la base n est jamais prerendue une fois pour toutes

**Date** : 2026-11-05 · **Statut** : accepté

### Le problème constaté

L'écran Paramètres annonçait « ces valeurs s'appliquent d'ici une minute, sans
redéploiement ». C'était faux, et de la pire façon : le formulaire écrivait bien
en base, et le site continuait d'afficher les valeurs du dernier build. Next
avait prérendu la page d'accueil, `robots.txt` et `sitemap.xml` au moment du
build, et rien dans le code ne lui disait de revenir voir.

Un formulaire dont la valeur n'atteint pas le rendu est une interface
décorative, exactement ce que le cahier des charges interdit.

### La décision

Toute page qui lit un réglage en base porte `export const revalidate = 60`.

Soixante secondes, et non `force-dynamic` : la page d'accueil reste servie en
statique, donc rapide, ce qui compte pour le référencement. Les actions
d'administration demandent en plus `revalidatePath` du chemin concerné, ce qui
rend le changement immédiat sans attendre la minute.

### La règle générale

Ajouter une lecture en base dans un fichier de métadonnées ou une page statique
n'est pas une modification locale : c'est un changement de mode de rendu. Un
test vérifie la présence de `revalidate` sur les trois fichiers concernés, pour
que l'oubli se voie au lieu de produire un écran qui mentirait.

## ADR-046 — L accueil est lu a chaque appel, pas ecrit dans l assistant

**Date** : 2026-11-05 · **Statut** : accepté

### Le problème

Un seul assistant chez le fournisseur vocal servait toutes les organisations,
avec une première phrase fixe. Un client qui appelait « Martin Plomberie »
entendait une phrase qui ne nommait pas Martin Plomberie. Pire : la seule
façon de la changer était de modifier l'assistant chez le fournisseur, donc à
la main, donc pour tout le monde à la fois.

### Les options écartées

**Un assistant par organisation.** Techniquement possible, et c'est ce que
prévoyait `upsertAssistant`. Mais chaque assistant doit porter les quatorze
outils de Sophie, et un assistant créé sans eux donne une Sophie qui parle
sans rien savoir. Multiplier les copies, c'est multiplier les occasions qu'une
copie dérive — et le 23 octobre a déjà montré que le tableau de bord du
fournisseur écrase ce qu'un script a poussé.

**Un assistant transitoire à chaque appel.** Le fournisseur l'accepte. Mais il
faudrait alors reconstruire la liste des outils à chaque sonnerie, dans un
budget de 7,5 secondes, et une erreur dans cette liste couperait Sophie de la
base pendant la conversation.

### La décision

Un assistant enregistré, qui porte les outils et rien d'autre de variable. À
chaque appel entrant, le fournisseur demande qui décroche
(`assistant-request`) ; nous répondons `{ assistantId, assistantOverrides }`
avec les mots de cette organisation-là.

L'assistant enregistré porte `{{premierMessage}}` comme première phrase, et
nous envoyons cette variable dans `variableValues` — la voie documentée.
`firstMessage` part aussi dans les surcharges : honoré, tant mieux ; ignoré,
la variable produit exactement la même phrase. **Aucune des deux voies n'est
seule responsable du résultat**, parce que l'une est documentée et l'autre ne
l'est pas, et qu'un accueil muet est un appel perdu.

### Le budget de 7,5 secondes

Le fournisseur attend la réponse 7,5 secondes, délai non configurable,
au-delà duquel l'appel échoue chez un vrai client. D'où une seule fonction en
base (`sophie_runtime_for_number`) qui rend en un aller-retour tout ce qu'il
faut : organisation, nom prononcé, nom de l'assistante, formules, position de
l'annonce, métier.

### Quand on ne sait pas, on ne parle pas

Numéro inconnu, organisation supprimée, Sophie éteinte, aucun assistant
déclaré : quatre refus distincts, quatre phrases distinctes, et **aucune ne
nomme d'entreprise**. À ce stade on ne sait pas laquelle, et c'est la raison
même du refus. Aucun repli sur une organisation par défaut n'existe dans ce
chemin, ni par variable d'environnement, ni par « première ligne trouvée ».

## ADR-047 — La mention d IA s ajoute, elle ne se refuse pas

**Date** : 2026-11-05 · **Statut** : accepté

### Le problème

L'article 50 du règlement (UE) 2024/1689 impose que l'appelant sache qu'il
parle à une machine. Le texte d'accueil, lui, doit pouvoir être écrit par
l'artisan. Deux exigences qui se contredisent dès qu'il oublie la mention.

### Les deux réponses possibles

**Refuser l'enregistrement** de toute formule sans la mention. C'est la
réaction réflexe, et elle a deux défauts. Elle apprend à l'artisan à écrire une
formule magique sans comprendre pourquoi. Et elle ne protège pas les formules
déjà en base, écrites avant la règle.

**Ajouter la mention à la prononciation.** C'est ce qui est fait.
`composerAccueil` vérifie le texte final et, s'il ne dit pas que c'est une
machine, ajoute « Je suis une assistante virtuelle. » L'écran l'annonce
clairement — ajouter en silence serait reprendre d'une main ce qu'on donne de
l'autre.

### Pourquoi la garantie est dans le composeur, pas dans le formulaire

Un formulaire ne garde que ce qu'on lui soumet. Le composeur, lui, est
traversé par **toutes** les phrases prononcées : celle du matin, celle du soir,
celle d'une organisation créée l'an dernier, celle d'un import. Placer la
garantie au dernier point de passage est la seule façon de la rendre vraie
pour tous les appels, pas seulement pour les prochains.

### Ce qui reste refusé

Une formule trop longue pour être écoutée (400 caractères), trop courte pour
dire quelque chose, ou qui utilise une variable inexistante. Dans les trois
cas, l'erreur se découvrirait au téléphone, par un client.

### L'annonce d'enregistrement est séparée

Elle n'est pas dans la formule d'accueil, et c'est délibéré. La demande était
un accueil court et naturel, pas la suppression d'une obligation. Séparées, on
raccourcit l'une sans toucher à l'autre, et la position se règle — avant ou
après l'accueil. Elle disparaît d'elle-même quand l'enregistrement s'arrête,
parce qu'elle vient de `recording_allowed()` et non d'un texte saisi.

## ADR-048 — Pas de bibliotheque d animation sur la page d accueil

**Date** : 2026-11-06 · **Statut** : accepté

### Le problème

La refonte demandait des apparitions progressives, du flottement, des
micro-interactions, et citait Framer Motion. La page d'accueil est aussi celle
où chaque centaine de millisecondes se paie en visiteurs qui partent.

### La décision

Tout en CSS, plus un composant `Reveal` d'une cinquantaine de lignes bâti sur
`IntersectionObserver`.

Framer Motion coûte une cinquantaine de kilo-octets de JavaScript, à
télécharger, analyser et exécuter avant la première animation — sur la seule
page que des visiteurs quittent avant l'affichage. Les animations demandées
sont des apparitions, des flottements et des survols : des transitions et des
`@keyframes` les font, sans rien charger.

Un test interdit d'ajouter `framer-motion`, `motion`, `gsap`, `three` ou
`@react-three/fiber` aux dépendances. Il échouera à l'installation, pas trois
mois plus tard devant un rapport de performance.

### Ce qui aurait justifié l'inverse

Des animations orchestrées par le défilement, du glisser-déposer, des
transitions partagées entre pages. Rien de cela n'est demandé.

## ADR-049 — Une animation d apparition ne doit jamais pouvoir effacer du contenu

**Date** : 2026-11-06 · **Statut** : accepté

### Le défaut constaté

Première version de `Reveal` : masquer en CSS, révéler quand
`IntersectionObserver` signale l'entrée dans l'écran. C'est le schéma le plus
répandu, et il est faux.

La capture d'écran l'a montré en une image. En sautant d'un coup au bas de la
page, l'observateur n'échantillonne pas les blocs traversés : ils restent
masqués. La moitié de la page était blanche. Le même défaut frappe une arrivée
par ancre, une position de défilement restaurée, un onglet rouvert.

### Les trois règles retenues

**Le contenu est visible par défaut.** `.reveal { opacity: 1 }`. C'est le
script qui masque, au premier rendu client. Sans JavaScript — bloqueur,
erreur, vieux navigateur — la page reste entièrement lisible. L'inverse donne
une page blanche à qui n'exécute pas le script.

**On ne masque que ce qui est sous l'écran.** `rect.top <= window.innerHeight`
révèle immédiatement. Ce qui est déjà vu, ou déjà dépassé, n'est jamais caché.

**Un filet de cinq secondes.** Observateur silencieux, onglet en arrière-plan,
bogue de navigateur : le bloc apparaît quand même, sans animation. Mieux vaut
une apparition sèche qu'un trou.

### La règle générale

Une animation est une amélioration. Dès qu'elle devient la condition pour voir
le texte, ce n'est plus une animation, c'est une panne qui attend son moment.

## ADR-050 — Les brouillons juridiques sont accessibles, pas indexables

**Date** : 2026-11-06 · **Statut** : accepté

### La tension

Un pied de page professionnel doit mener à des mentions légales, une politique
de confidentialité et des conditions. Les laisser absentes est une faute. Mais
les textes écrits ici n'ont été relus par aucun juriste.

### Les deux risques, et le choix

**Les publier normalement** : des conditions générales de vente trouvées dans
Google sont lues comme les conditions en vigueur. Un client pourrait
raisonnablement s'en prévaloir, et l'éditeur se retrouverait engagé par un
texte que personne n'a validé.

**Ne pas les écrire** : le pied de page mène dans le vide, et le travail de
rédaction reste entier.

Troisième voie, retenue : les pages existent, le pied de page y mène, chacune
porte un bandeau non refermable « Modèle non validé juridiquement », elles sont
`noindex` et absentes du plan du site.

### Les champs restent vides, volontairement

Raison sociale, adresse, numéro d'entreprise, TVA, hébergeur, responsable de
publication : inventer l'un d'eux produirait un document faux sur l'identité
de l'éditeur. Ils apparaissent en jaune, « [À COMPLÉTER : … ] ». Un blanc se
voit à la relecture ; une valeur plausible se recopie en production.

### L'ouverture, le jour venu

Le réglage par page existe depuis la 0.19.0. Deux cases à cocher dans la
console rendent une page indexable et l'ajoutent au plan du site. Aucune
migration, aucun déploiement.

## ADR-051 — L illustration du hero est un SVG ecrit a la main

**Date** : 2026-11-06 · **Statut** : accepté

### La contrainte honnête

La demande portait sur une illustration 3D originale. Mon environnement ne
produit pas d'images de synthèse. Trois sorties possibles : annoncer un rendu
que je n'ai pas fabriqué, poser une image de banque sans rapport avec le
produit, ou dessiner.

### Pourquoi le dessin est le meilleur des trois, pas le moins mauvais

L'illustration est l'élément le plus large de l'écran d'accueil, donc très
probablement celui que Google chronomètre pour le plus grand contenu affiché.

Un SVG rendu par le serveur est **dans le HTML** : aucune requête réseau à
attendre, aucune dimension inconnue, donc aucun saut de mise en page. Une
image de 400 ko l'aurait retardé de plusieurs centaines de millisecondes ; un
moteur 3D, de plusieurs secondes, pour une illustration décorative.

### Ce qu'elle montre

Un téléphone, un appel entrant, les ondes de la voix, un créneau d'agenda, une
carte de rendez-vous à valider, un SMS de confirmation. Chaque pièce est une
étape réelle du produit. Un robot humanoïde, l'image réflexe pour un produit
d'IA, n'aurait rien dit de ce que Sophie fait.

### Les deux corrections venues de la capture d'écran

Les cartes flottantes mordaient sur le châssis du téléphone, et deux anneaux
de sonnerie traversaient la scène en se lisant comme des traits perdus. Les
cartes ont été écartées, les anneaux retirés. L'ombre au sol est sortie du
groupe flottant : une ombre qui monte avec l'objet annule l'effet de hauteur.

## ADR-052 — Zelicall est la plateforme, Zeli est l assistante

**Date** : 2026-11-06 · **Statut** : accepté

### La décision

Deux noms, deux rôles. **Zelicall** : le service, le site, la facture, le nom
qu'on écrit dans un contrat. **Zeli** : la voix qui décroche, le prénom que le
client entend. Un client ne dit pas « j'ai parlé à Zelicall » ; une entreprise
ne s'abonne pas à Zeli.

`src/lib/brand.ts` les porte, et rien d'autre. Avant cette version, le prénom
était recopié à quatorze endroits.

### Ce qui est renommé, et ce qui ne l'est pas

Renommé : tout ce qu'un utilisateur lit — page publique, application, console,
onboarding, messages, métadonnées, alternatives textuelles.

**Pas renommé** : `sophie_configurations`, `sophie_runtime_for_number`,
`lib/sophie/`, `/app/sophie`, les clés d'énumération. Ces noms ne sortent
jamais de la base ni du dépôt. Les changer demanderait une migration de
renommage de table, la régénération des types, la réécriture de l'historique
des migrations et un redéploiement coordonné — pour un gain que personne ne
voit.

Un test parcourt tout `src/` et échoue sur une mention visible restante, en
laissant passer les identifiants. C'est lui qui rend la distinction tenable :
sans lui, la frontière se brouillerait à la première relecture.

### Les URLs publiques n'ont pas bougé

Changer une adresse publique sans redirection perd le référencement acquis et
casse les liens déjà partagés. `/app/sophie` est privé et non indexé : le
renommer n'apporterait rien et casserait les favoris.

## ADR-053 — Un renommage ne doit jamais ecraser un nom choisi

**Date** : 2026-11-06 · **Statut** : accepté

### Le problème

Changer la valeur par défaut d'une colonne ne touche pas les lignes
existantes. Mais les comptes qui portent « Sophie » parce que c'était le
défaut doivent suivre le produit, alors que ceux qui ont **choisi** ce nom
doivent le garder. Une colonne texte ne dit pas si sa valeur a été tapée ou
héritée.

### La décision

Une colonne `assistant_name_source`, à deux valeurs : `DEFAULT` et `CUSTOM`.
Seul `DEFAULT` est renommé. Tout enregistrement depuis un formulaire écrit
`CUSTOM`, définitivement.

Pour les lignes existantes, deux signaux marquent le choix :

1. un nom qui n'a jamais été un défaut du produit ;
2. un passage par l'écran d'accueil, prouvé par `greeting_updated_at`
   (migration 0036) — le nom affiché à ce moment-là a été vu et conservé.

### La limite, assumée

Une entreprise qui aurait tapé « Sophie » pendant l'onboarding, avant
l'existence de l'écran d'accueil, est indiscernable d'un défaut hérité. Elle
sera renommée. Aucune donnée en base ne permet de la distinguer, et inventer
un troisième signal serait se raconter une histoire.

Le coût est faible aujourd'hui — aucune ligne téléphonique n'est en service.
Il ne le serait plus dans six mois, et c'est la raison de faire ce changement
maintenant plutôt que plus tard.

### La règle générale

Dès qu'un champ peut recevoir à la fois une valeur du produit et une valeur de
l'utilisateur, la colonne qui dit **d'où elle vient** doit naître en même
temps que le champ, pas le jour où on veut la changer.

## ADR-054 — Les illustrations de section sont des fichiers, celle du hero non

**Date** : 2026-11-06 · **Statut** : accepté

### Deux situations différentes

L'illustration du hero est le plus grand élément du premier écran : c'est
elle que Google chronomètre. Écrite dans le HTML, elle n'attend aucune
requête et ne peut pas décaler la mise en page (ADR-051).

Les neuf autres sont sous la ligne de flottaison et pèsent ensemble une
soixantaine de kilo-octets. Les écrire dans la page alourdirait chaque
chargement de tout ce que le visiteur n'a pas encore déroulé. En fichiers,
elles se chargent à l'approche et restent en cache d'une visite à l'autre.

### Trois conséquences qu'il faut accepter

**Les animations vont dans le fichier.** Une image chargée par une balise
`img` n'hérite d'aucune feuille de style de la page. Chaque fichier porte donc
ses `@keyframes` **et** sa règle `prefers-reduced-motion` — sans quoi la
préférence serait ignorée précisément là où ça bouge. Un test le vérifie
fichier par fichier.

**Les dimensions sont obligatoires.** Sans `width` et `height`, le navigateur
ne réserve pas la place et le texte saute quand l'image arrive.

**Pas de survol depuis la page.** Les effets au survol s'appliquent au
conteneur, pas aux formes à l'intérieur.

### Le générateur isométrique, abandonné

Première tentative : un script Python produisant de la géométrie isométrique à
30 degrés. Le résultat, regardé à l'écran, était illisible — des volumes trop
petits qui ne racontaient rien. Jeté, et tout redessiné à la main.

La leçon n'est pas que l'isométrie est mauvaise, mais qu'une illustration se
juge en la regardant. Le script produisait une géométrie correcte et une image
sans intérêt.

## ADR-055 — Les devis oui, les factures jamais

**Date** : 2026-11-19 · **Statut** : accepté

### La question posée

Un artisan qui reçoit une demande de devis au téléphone doit ensuite ouvrir un
autre outil, retrouver l'adresse, retaper le problème. Le travail que Zeli a
fait s'arrête au prospect. Fallait-il aller jusqu'au devis ? Jusqu'à la
facture ?

### Les devis : oui

Le socle est déjà là — contacts, prospects, services, isolation
multi-entreprises. Il manque le document.

Un devis n'engage que commercialement. Pas de déclaration de TVA, pas de
numérotation opposable à l'administration, pas d'archivage obligatoire de dix
ans. La charge réglementaire est faible, et la valeur immédiate : l'artisan
raccroche, ajuste deux prix, envoie.

C'est aussi la seule partie du produit qui pouvait avancer sans numéro de
téléphone, sans clé d'IA et sans compte SMS. Tout le reste attendait.

### Les factures : non, et pas « plus tard »

Depuis le **1er janvier 2026**, toute entreprise assujettie à la TVA établie en
Belgique doit émettre et recevoir des factures électroniques **structurées**
pour ses opérations entre professionnels. Un PDF envoyé par courriel ne suffit
plus : il faut un point d'accès au réseau Peppol et un format structuré.

Construire un générateur de PDF aujourd'hui produirait donc un outil déjà hors
des clous pour tout client professionnel. Construire un vrai outil de
facturation demanderait le réseau Peppol, la numérotation continue opposable,
l'archivage de dix ans, et des règles de TVA qui diffèrent entre la Belgique
et la France.

Ce n'est pas une fonctionnalité de plus dans une secrétaire téléphonique.
C'est un logiciel de comptabilité, avec sa responsabilité propre — et une
responsabilité qu'une panne de notre côté ferait porter à l'artisan devant
l'administration.

L'écran des devis le dit au professionnel, en clair, plutôt que de le laisser
chercher une fonction qui n'existera pas.

## ADR-056 — L argent est en centimes entiers, et les totaux se calculent en base

**Date** : 2026-11-19 · **Statut** : accepté

### Les nombres à virgule sont exclus

`0.1 + 0.2` ne fait pas `0.3`. `1.15 * 100` fait `114.99999999999999`. Un devis
dont le total diffère d'un centime de la somme de ses lignes est un devis que
le client conteste, et il a raison.

Tout est en centimes entiers. La quantité, qui a deux décimales (1,5 heure ;
12,25 mètres), passe par des centièmes entiers avant toute multiplication.

### L'arrondi se fait par ligne

C'est l'usage comptable, et c'est le seul qui tienne : arrondir uniquement à la
fin fait diverger le total de la somme des lignes affichées. Le client
additionne ce qu'il voit.

### Les totaux ne viennent jamais du navigateur

Un total envoyé par le formulaire est un total que le client choisit. Le
serveur refait la somme à chaque écriture de ligne, **par déclencheur** et non
dans le code applicatif : même une requête directe en base ne peut pas laisser
un devis incohérent derrière elle.

L'écran, lui, utilise la même fonction pure pour afficher le montant pendant la
saisie. Et la fiche compare les deux : si le total enregistré s'écarte de la
somme des lignes, un bandeau le dit et demande de ne pas transmettre le devis.
Un écart caché serait pire qu'un écart signalé.

## ADR-057 — Un devis envoye ne se modifie plus

**Date** : 2026-11-19 · **Statut** : accepté

### Le problème

Le client a reçu un document. Si ses lignes changent ensuite, l'entreprise
détient une version et le client une autre, sans que rien ne le signale. Le
jour où les deux se parlent, personne ne sait laquelle fait foi.

### La décision

Un déclencheur `before insert or update or delete` sur les lignes refuse toute
écriture dès que le devis a quitté l'état brouillon. L'écran grise les boutons,
mais ne protège pas : c'est la base qui tranche.

Pour changer un devis envoyé, il faut le refuser et en faire un nouveau. C'est
plus lourd, et c'est ce qui rend l'historique lisible.

### Le numéro arrive à l'envoi, pas à la création

Un brouillon abandonné laisserait un trou dans la série. Le numéro est attribué
au moment où le devis se fige, sous un verrou portant sur le couple
entreprise/année : deux envois simultanés dans la même entreprise attendent
l'un après l'autre, deux entreprises différentes ne se gênent pas. Un index
unique tient même si quelqu'un insère directement en base.

### Ce que « figer » ne veut pas dire

Le bouton dit « Figer et numéroter », pas « Envoyer au client ». À cette étape,
rien ne part. Le lien public et le PDF viennent ensuite. Un bouton qui
annoncerait un envoi sans envoyer serait exactement le bouton décoratif que le
cahier des charges interdit.

## ADR-021 — Un assistant et un jeu d'outils pour toutes les entreprises

**Date** 2026-12-03 · **Statut** acceptée

### Contexte

Chaque entreprise a son nom, son métier, sa voix, son accueil et ses horaires.
La tentation est de lui donner son propre assistant chez le fournisseur de
voix, et ses propres outils.

### Décision

Un seul assistant et un seul jeu d'outils, partagés. Ce qui distingue une
entreprise arrive à l'exécution : le numéro appelé est résolu à chaque appel,
et la réponse porte le nom, le métier, la voix, l'accueil et la consigne de
lieu de cette entreprise-là.

### Conséquences

Un nouveau client coûte un numéro et deux appels d'API. Pas huit outils à
créer, pas un secret à recopier neuf fois, pas un assistant de plus à maintenir
à chaque changement de prompt.

Un changement d'instructions profite immédiatement à tout le monde — ce qui est
aussi le risque : une erreur aussi. D'où les tests sur l'ordre de résolution et
sur les variables envoyées.

### Ce qui aurait coûté cher

Le paramètre `?org=` dans l'adresse des outils donne l'illusion du contraire.
Il n'est qu'un recours pour les essais sans téléphone. Pris pour une
obligation, il transforme chaque vente en une demi-journée de configuration
manuelle — et c'est exactement ce qui a failli être planifié.

## ADR-032 — Les mots que Zeli prononce vivent dans le depot

**Date** 2026-12-03 · **Statut** acceptee

**Contexte.** Le prompt systeme de l assistant etait tape a la main chez le
fournisseur vocal. Trois pannes reelles en sont venues : reponse en anglais,
salutation dite deux fois, adresse demandee au patient d un dentiste. Aucune ne
pouvait etre diagnostiquee, parce qu aucune version du texte n existait ailleurs
que dans une zone de saisie.

**Decision.** `docs/VAPI_PROMPT.md` fait foi. Toute modification se fait la
d abord, puis se recopie chez le fournisseur. `tests/prompt-vapi.test.ts` lie le
prompt au code dans les deux sens : une variable envoyee doit etre utilisee, une
variable utilisee doit etre envoyee.

**Consequence.** Une etape manuelle subsiste — recopier et publier — et elle est
assumee : l API du fournisseur permettrait de pousser le prompt, mais cela
rendrait une livraison capable de modifier une ligne telephonique en service.
La recopie reste un acte volontaire de la proprietaire.

**Alternative ecartee.** Pousser le prompt depuis le code au deploiement. Un
deploiement rate changerait alors ce que Zeli dit a de vrais clients.

---

## ADR-058 — Google ne fait jamais attendre un appelant

**Date** : 2026-12-09 · **Statut** : accepté

### Le problème

Mesure d'un vrai appel téléphonique du 8 décembre 2026 (journal Vapi, appel
`01a254e5-d8fa-7001-b271-df32ce8540cd`) :

| Outil | Temps de notre serveur |
|---|---|
| `identify_caller` | 1,46 s |
| `get_business_information` | 0,85 s |
| `check_availability` | 1,95 s · 1,76 s · 1,86 s |

Pendant ces secondes, l'appelant entend le silence.

Aucune requête n'était lente. C'était leur **nombre** : un seul
`check_availability` enchaînait sept allers-retours vers la base, l'un après
l'autre. Le serveur est loin de la base — environ 270 ms par aller-retour, et
sept fois 270 ms font les 1,9 seconde mesurées.

S'y ajoutait un risque plus grave. `check_availability` appelait
`ensureCalendarFresh` sans délai utile : le défaut était de **six secondes**.
Un agenda périmé pouvait donc produire six secondes de silence au téléphone.

### La décision

**Trois règles.**

1. **Les lectures qui ne dépendent pas l'une de l'autre se font en une seule
   requête.** Migration 0053 (`contexte_appel`) pour l'organisation, le mode
   essai et l'appel enregistré. Migration 0054 (`prepare_agenda`) pour le
   fuseau, l'état de l'agenda, les services et le compteur de boucle.
   Sept allers-retours deviennent trois.

2. **Google n'a jamais plus de 1,2 seconde**, et on ne l'appelle que si
   l'agenda est réellement périmé — ce que la requête ci-dessus dit déjà, sans
   coût. La synchronisation principale reste au début de l'appel, pendant que
   la phrase d'accueil se joue (ADR du 0.39.0).

3. **La correspondance entre ce que le client a dit et le nom du service reste
   en TypeScript.** La descendre en SQL avec le reste créerait deux règles qui
   divergeraient le jour où l'une change. La base rend les faits, le serveur
   rapproche.

### Ce qui ne change pas

Zeli ne propose toujours aucun créneau sur une information ancienne. Si
l'agenda est périmé et que le rattrapage échoue, elle le dit et transmet la
demande (section 19 du cahier des charges). Un créneau inventé serait pire
qu'un silence.

### Ce que ça a appris sur les tests

Les tests de latence existants cherchaient des mots dans le fichier source.
Ils étaient **verts** pendant que l'outil prenait 1,95 seconde, parce qu'ils
vérifiaient la présence d'un `Promise.all` et non le nombre d'allers-retours.

`tests/agenda-un-seul-aller-retour.test.ts` les remplace : il exécute le code
avec un faux client qui **compte** les appels. Le chiffre est l'assertion.
Ajouter une lecture dans le chemin fait tomber le test, même si tous les mots
sont encore là.

## ADR-059 — La liste des créneaux est complète, ou elle le dit

**Date** : 2026-12-09 · **Statut** : accepté

### Le problème

Trois fois en deux jours, Zeli a refusé une heure qui était libre.

- **7 décembre.** L'outil répond « Créneaux disponibles : 10:30, 14:30,
  16:00 ». La cliente demande 9 h. Zeli répond « 9 h n'est pas disponible ».
  Elle ne mentait pas : elle n'avait jamais vu les autres créneaux.
- **8 décembre.** Le client demande 10 h. Zeli répond « je n'ai pas de créneau
  libre précisément à 10 h ». L'agenda avait **trente-trois** créneaux ce
  jour-là, dont 10 h.

Deux corrections avaient déjà été tentées :

1. l'outil annonce le nombre, le premier, le dernier, et ajoute « cette liste
   n'est PAS complète : rappelez cet outil avec `preferred_time` » ;
2. la même consigne dans le prompt système.

Le prompt réellement envoyé pendant l'appel du 8 décembre a été relu dans le
journal Vapi : la consigne y était. Le modèle a appelé `check_availability`
trois fois **sans** `preferred_time`.

### La décision

**On arrête de dépendre de l'obéissance du modèle.**

L'outil rend désormais **toutes** les heures libres, et écrit que la liste est
complète. Une heure qui y figure est libre ; une heure qui n'y figure pas ne
l'est pas. Le modèle ne peut plus se tromper sur ce qu'il n'a pas vu, parce
qu'il voit tout.

Le coût est nul : une journée découpée au quart d'heure fait au plus une
cinquantaine d'horaires, soit quelques centaines de caractères.

Au-delà de `HORAIRES_MAX_ENONCES` (60), la liste redeviendrait illisible. On
revient alors à un échantillon — **en le disant**, parce que mentir par
omission est précisément ce qui a produit le bogue. `preferred_time` reste en
place pour ce cas, et reste utile ; mais plus aucune règle n'en dépend.

### La règle générale

C'est la section 62 du cahier des charges, apprise à nos frais : une vérité
métier ne se délègue pas au raisonnement conversationnel. Si une consigne de
prompt est le seul rempart contre une réponse fausse, le rempart n'existe pas.

Quand une consigne au modèle échoue **deux** fois, la troisième tentative ne
doit pas être une meilleure consigne. Elle doit être un changement de
conception qui rend l'erreur impossible.

## ADR-060 — L'adresse des outils partagés ne porte jamais d'organisation

**Date** : 2026-12-09 · **Statut** : accepté

### Le problème

Le 9 décembre 2026, la configuration réelle de Vapi a été relue en entier pour
la première fois. Deux écarts avec le dépôt, invisibles jusque-là :

**1. L'outil `check_availability` n'avait que deux paramètres** chez le
fournisseur : `date` et `duration_minutes`. Le dépôt en déclare quatre :
`date`, `service`, `duration_minutes`, `preferred_time`.

C'est la cause exacte du refus de 10 h (ADR-059). Pendant deux jours, on a
cru que le modèle désobéissait à la consigne « rappelle l'outil avec
`preferred_time` ». **Le paramètre n'existait pas chez lui.** Il n'avait aucun
moyen d'obéir. Même chose pour `service`, d'où les mauvaises durées et le
« nous ne proposons pas de services pour les maux de dents ».

**2. Les huit outils portaient encore `?org=<une organisation>`** dans leur
adresse — et le script de synchronisation le remettait à chaque exécution,
depuis `SOPHIE_ORG_ID`.

### La décision

**`SOPHIE_ORG_ID` est supprimée.** L'adresse des outils est
`${BASE}/api/voice/tools`, sans paramètre.

Les huit outils sont partagés par toutes les entreprises (ADR-021). Ce qui
appartient à une entreprise, c'est son numéro de téléphone : il arrive dans la
charge utile de chaque appel. Mettre une organisation dans l'adresse d'outils
partagés envoie les appels de **tout le monde** vers un seul compte.

Les essais au navigateur n'en ont plus besoin : depuis la 0.52.0 ils passent
par une session créée par le serveur, qui expire (migration 0052).

### Les deux leçons

**1. Une configuration externe non versionnée dérive, et sa dérive est
invisible.** Le code et les tests étaient justes ; c'est la copie chez le
fournisseur qui était vieille. Aucun test ne pouvait le voir, parce qu'aucun
test ne regardait là.

La seule défense est de relire la configuration réelle et de la comparer au
dépôt, comme on relit un journal d'appel. `npm run vapi:tools` sans `--apply`
le fait : il montre l'écart sans rien écrire. **À lancer après chaque
livraison qui touche aux outils.**

**2. Avant d'accuser le modèle de désobéir, vérifier qu'il pouvait obéir.**
Deux corrections ont été écrites pour mieux expliquer une consigne à un modèle
qui n'avait pas le paramètre nécessaire. La question « en a-t-il les moyens ? »
vient avant la question « comprend-il ? ».

## ADR-061 — Le démarrage à froid se paie pendant la phrase d'accueil

**Date** : 2026-12-10 · **Statut** : accepté

### La mesure

Vrai appel téléphonique du 10 décembre 2026 :

| Outil | Temps | État de la fonction |
|---|---|---|
| `identify_caller` | 1,45 s | froide |
| `check_availability` | 2,09 s | froide |
| `get_business_information` | **0,74 s** | chaude |
| `create_task` | **0,75 s** | chaude |

Les deux derniers sont partis à deux secondes d'intervalle. Même code, même
base, même réseau. La seule différence est que la fonction tournait déjà.

### Ce que ça règle

La 0.54.0 avait ramené sept allers-retours vers la base à trois. Le gain
n'apparaissait pas dans les mesures, et j'avais écrit que mon estimation était
fausse. Elle ne l'était pas : **0,75 seconde est exactement ce qui était
annoncé**. Ce qui masquait le gain, c'est que chaque mesure portait sur un
premier appel d'outil, donc sur une fonction froide.

Le démarrage à froid coûte environ 1,3 seconde, et il tombe toujours sur le
**premier** outil de l'appel — juste après la première question du client, au
pire moment possible.

### La décision

Au début de l'appel, dès que le fournisseur demande la configuration de
l'assistant, le serveur se réveille lui-même : un `GET` sur
`/api/voice/tools`, lancé dans `after()`, pendant que la phrase d'accueil se
joue. Deux secondes suffisent largement à démarrer une fonction.

Trois précautions :

- **Il faut frapper cette route exactement.** Sur Vercel chaque route est sa
  propre fonction : réveiller `/api/voice/tools/manifest` ne réveille pas
  `/api/voice/tools`.
- **Le `GET` exige le secret** et répond `204` avec un corps vide. Un endpoint
  sans authentification, même sans donnée, est une surface.
- **Un réveil manqué ne déclenche aucune alerte.** Ce n'est pas une panne :
  l'appel se déroule comme avant, un peu plus lentement. Alerter pour ça
  noierait les vraies pannes.

### La leçon de méthode

Une optimisation jugée inutile l'était peut-être simplement **masquée par une
autre**. Avant d'annoncer qu'un correctif n'a rien donné, vérifier que les deux
mesures sont comparables. Ici, comparer un premier appel d'outil à un
troisième ne mesurait pas le même système.

## ADR-062 — La conservation de l'audio est un choix, jusqu'à six mois

**Date** : 2026-12-10 · **Statut** : accepté · **Remplace** : ADR-013

### Ce qui a déclenché la décision

Mesure sur la vraie base, le 10 décembre 2026 : **cinquante appels
enregistrés, et `recording_status` à `NOT_APPLICABLE` sur les cinquante.**
Aucun audio, depuis le premier jour.

Ce n'était pas une panne. `recording_enabled` était faux et
`recording_policy_accepted_at` vide, donc `recording_allowed()` répondait non,
donc le serveur ne téléchargeait rien. Correct — et invisible. L'artisan devait
cocher une case dans un écran qu'il ne trouvait pas, et son logiciel ne faisait
pas ce pour quoi il l'avait acheté.

Vapi, lui, gardait bien l'enregistrement de son côté. On ne le récupérait
jamais.

### Ce qui change

**1. Le plafond passe de 30 jours à 180.** Le coût n'était pas l'argument : un
artisan chargé — quinze appels par jour de trois minutes — représente environ
onze gigaoctets en régime de croisière sur six mois, soit **environ 0,25 € par
mois**.

**2. La durée devient un choix, avec son usage écrit à côté :** 30 jours
(vérifier un rendez-vous récent), 90 jours (un trimestre de chantiers et les
réclamations post-facture), 6 mois (la preuve de ce qui a été convenu sur un
travail saisonnier).

C'est le cœur de la décision. Une durée ne se défend pas par elle-même, elle se
défend par **l'usage annoncé**. « Vérifier un rendez-vous récent » ne justifie
pas six mois ; « prouver ce qui a été convenu » les justifie. Un dentiste qui
garde des plaintes de patients — donc des données de santé — et un serrurier
qui se fait contester une intervention de l'automne n'ont ni le même besoin ni
la même exposition.

**3. Le défaut reste 30 jours.** Une entreprise qui n'a rien choisi ne doit pas
se retrouver à garder six mois d'appels de tiers. Le défaut protège celui qui
ne lit pas les réglages ; le choix sert celui qui en a besoin.

**4. L'enregistrement est actif dès l'inscription**, parce que l'inscription
porte l'acceptation : le texte est affiché au-dessus du bouton « Continuer », et
`create_organization` date la trace.

### Ce qui a été refusé

**Enregistrer sans aucun accord.** La demande initiale était de supprimer
l'accord et de ne garder que la suppression automatique. Deux accords étaient
confondus :

- celui de **l'artisan** — un sujet de contrat, qu'on peut effectivement régler
  par les conditions du service à l'inscription ;
- celui de **l'appelant** — le client du plombier, le patient du dentiste, qui
  n'a rien signé. En Belgique, l'article 314bis du Code pénal ; en France,
  l'article 226-1 ; et dans les deux cas le RGPD, qui exige une base légale
  **et** d'informer la personne.

Supprimer l'audio après six mois ne répare rien : la faute serait au moment de
l'enregistrer, pas au moment de le garder. Et l'artisan est le responsable du
traitement — c'est **lui** qui prendrait l'amende, à cause de notre logiciel.

L'annonce reste donc obligatoire, et elle ne coûte presque rien : une phrase
collée à l'accueil que l'artisan a écrit lui-même, avant ou après selon
`notice_position`.

**Remplir `recording_policy_accepted_at` par migration.** Cette colonne porte
un fait : « cette entreprise a accepté, ce jour-là ». Y écrire une date par
migration serait fabriquer une acceptation qui n'a pas eu lieu. Les entreprises
déjà créées passent par leur écran.

### Une erreur de conception attrapée par la vraie base

Première version de la migration : `alter column recording_enabled set default
true`. La base a refusé. La contrainte
`organizations_recording_requires_policy`, posée par la migration 0006,
interdit `recording_enabled = true` tant que l'acceptation est vide.

Elle avait raison, et on ne la touche pas : elle dit en base ce que la loi dit.
« Actif par défaut » ne veut donc pas dire « vrai par défaut dans la colonne »,
mais : toute entreprise créée par l'inscription normale a l'enregistrement
actif, parce que les deux colonnes sont écrites **ensemble, dans le même
insert**. L'état « enregistre sans avoir accepté » devient impossible à
produire.

Sans le banc PostgreSQL réel (`scripts/base-locale.sh`), cette erreur serait
partie en production.

### Ce qui reste à faire, et qui n'est pas du code

Le texte de l'annonce doit être validé par un avocat, pour la Belgique et pour
la France. La consigne à lui donner n'est pas « ce texte est-il bon » mais
**« quelle est la version la plus courte qui soit en règle »** : plus l'annonce
est courte, moins l'appel sonne comme une notice juridique.

## ADR-063 — Une fonction SQL et le type qui la lit se vérifient l'un contre l'autre

**Date** : 2026-12-10 · **Statut** : accepté

### Le bug

L'artisan coche « conserver l'enregistrement de mes appels », choisit une
durée, clique. Le message confirme. Les cases reviennent décochées. Il
actualise : toujours décochées.

L'écriture en base marchait. C'est la **lecture** qui était fausse.

`my_organizations()` rendait six colonnes :

```
organization_id, name, slug, role, onboarding_step, onboarding_completed_at
```

`MyOrganizationRow` en déclarait dix-sept, dont `recording_enabled`,
`audio_retention_days`, `recording_policy_accepted_at` et
`is_test_organization`. **Les onze autres valaient `undefined` depuis le
premier jour.**

### Pourquoi c'était pire qu'un écran qui ne se souvient pas

`undefined !== null` vaut **vrai**.

`canEnableRecording()` teste `recording_policy_accepted_at !== null`. Elle
répondait donc « la charte est acceptée » pour **toutes** les entreprises, y
compris celles qui n'avaient jamais rien accepté. Un garde-fou juridique
retournait la mauvaise réponse, sans la moindre erreur, sur tous les écrans qui
l'appellent.

Le bandeau ajouté le matin même ne s'affichait jamais, pour la même raison.

### Pourquoi le compilateur n'a rien dit

```ts
const organizations = (data ?? []) as MyOrganizationRow[];
```

Une conversion de ce genre n'est pas une vérification : c'est une
**affirmation**. TypeScript croit le développeur sur parole, et il n'a rien à
vérifier — la forme réelle n'existe qu'à l'exécution, dans PostgreSQL.

### La décision

Toute fonction SQL dont le résultat est converti vers un type TypeScript doit
avoir un test qui **compare les deux listes de colonnes**.
`tests/my-organizations.test.ts` lit la signature dans la migration, lit
l'interface dans `database.ts`, et les compare triées. Un écart tombe au test,
pas six semaines plus tard sur un écran.

Le même fichier fige, dans un test d'une ligne, la raison pour laquelle le bug
était invisible :

```ts
expect(absente !== null).toBe(true);  // ce que le garde-fou répondait
expect(null !== null).toBe(false);    // ce qu'il aurait dû répondre
```

### Ce que ça dit de la méthode

Deux bugs de la semaine ont la même forme : un comportement **correct** du
point de vue du code, et **faux** du point de vue de l'utilisateur, sans
aucune erreur pour le signaler.

L'enregistrement qui ne s'activait pas (ADR-062) était un garde-fou qui faisait
son travail. Celui-ci est un type qui mentait. Dans les deux cas, chercher une
exception dans les journaux n'aurait rien donné.

Quand une fonctionnalité ne marche pas et que rien ne casse, le suspect n'est
pas une panne : c'est une hypothèse que personne n'a jamais vérifiée.

## ADR-064 — Valider une annonce est un geste qui porte un nom

**Date** : 2026-12-10 · **Statut** : accepté

### Le constat

« Cabinet dentaire Dupont » a l'enregistrement activé, l'acceptation datée du
10/12 à 09h53, 30 jours de conservation. Et `recording_status` reste à
`NOT_APPLICABLE`.

La raison est correcte : l'organisation n'est pas une organisation d'essai, ses
appels sont donc traités comme réels, et `recording_allowed()` exige pour un
appel réel une annonce **validée juridiquement**. Celle de Belgique est un
texte provisoire.

La première réponse proposée était de marquer l'organisation comme
organisation d'essai. **Le porteur du projet l'a refusée, et avait raison** :
tester dans un mode spécial ne prouve rien sur ce que vivra un vrai client. Un
produit se teste dans l'état où il sera vendu.

### Le vrai manque

La table `recording_notice_templates` existe depuis la migration 0007, avec une
contrainte qui interdit de marquer un texte validé sans dire **par qui** et
**quand**. Le modèle de données avait anticipé exactement ce moment.

Mais aucun écran ne la servait. Le seul moyen de lever le verrou était un
`UPDATE` en SQL : un acte juridique posé par une commande anonyme, sans nom,
sans date réelle, sans trace.

### La décision

Un écran de l'administration de la plateforme, `/admin/annonces`, avec trois
règles.

**Valider exige un nom.** Qui prend la responsabilité de ce texte — un cabinet,
un juriste, une personne. Pas « coché par quelqu'un, un jour ».

**La date n'est jamais saisie.** Le serveur la pose au moment où la case est
cochée. Une date de validation qu'on peut taper n'est pas une preuve, et le
formulaire ne contient aucun champ de date.

**Modifier le texte annule la validation.** C'est la règle qui compte le plus.
Un texte lu par un juriste, puis réécrit, n'est plus le texte qu'il a lu — et
sans cette règle la case resterait cochée, personne ne s'en apercevrait, et le
produit enregistrerait des appels sur la foi d'une validation périmée.

Cocher et réécrire dans le même geste est impossible : le bloc de validation
disparaît dès que le texte bouge.

Les deux sens sont journalisés, `RECORDING_NOTICE_VALIDATED` et
`RECORDING_NOTICE_INVALIDATED`. On doit pouvoir répondre, des mois plus tard, à
« qui a décidé, et quand ».

### Où passe la ligne

Ce n'est pas un contournement du verrou, c'est son interface.

Je refuse toujours de poser `is_legally_validated` à vrai par une migration ou
un SQL anonyme — comme je refuse de fabriquer une date d'acceptation
(ADR-062). La différence tient à ce qui est enregistré : un `UPDATE` ne dit
rien, cet écran enregistre un nom, une date posée par le serveur, une référence
et une entrée d'audit.

Si le porteur du projet valide avant d'avoir vu un juriste, c'est sa décision
de chef d'entreprise, et elle est **écrite**. C'était le but.

### Ce qui reste vrai

Pour un vrai client, l'annonce doit être validée pour la Belgique et pour la
France. La demande à faire au juriste n'est pas « ce texte convient-il » mais
**« quelle est la version la plus courte qui soit en règle »**.

## ADR-065 — La mention d'enregistrement se place dans la phrase, pas à côté

**Date** : 2026-12-10 · **Statut** : accepté

### Le problème

Le texte de repli faisait vingt-trois mots, soit **environ neuf secondes**
ajoutées à l'accueil. Mesure sur de vrais appels du 9 et 10 décembre :
l'appelant coupe la parole au bout de deux secondes. Neuf secondes de notice
avant de pouvoir dire pourquoi on téléphone, c'est un raccroché.

Et la mention ne pouvait aller qu'**avant** ou **après** l'accueil :

> …Comment puis-je vous aider ? Cet appel est enregistré…

On pose une question, puis on continue de parler : l'appelant ne sait plus si
c'est son tour.

> Cet appel est enregistré… Cabinet dentaire Dupont, bonjour…

On ouvre un appel sur du juridique.

La bonne place est **au milieu**, et aucune des deux positions ne la permettait.

### Ce qui a été proposé, et refusé

Supprimer le mécanisme, et écrire la phrase en dur dans l'accueil de chaque
artisan. Trois raisons de refuser :

- un artisan réécrit son accueil, efface la phrase sans comprendre à quoi elle
  servait, et **enregistre sans prévenir** — illégal, et silencieux ;
- l'enregistrement est coupé, mais l'accueil continue de dire « cet appel est
  enregistré » : un mensonge à l'appelant, tout aussi faux qu'une omission ;
- le juriste change un mot → il faut rouvrir **chaque** fiche à la main. À dix
  clients c'est pénible ; à deux cents c'est impossible, et des textes périmés
  restent en production sans qu'on sache lesquels.

Ce dernier point est décisif pour un SaaS : tout l'intérêt du texte par pays
est qu'un changement juridique touche tout le monde en une fois.

### La décision

Une variable `{annonce}`, comme `{entreprise}` ou `{moment}`.

```
{entreprise}, {moment}. {assistante} à l'appareil, assistante virtuelle.
{annonce} Que puis-je pour vous ?
```

**L'artisan décide OÙ la phrase tombe ; le système décide LAQUELLE, et SI elle
tombe.**

Trois garanties conservées :

- enregistrement éteint → `{annonce}` devient vide, et le nettoyage de
  ponctuation referme la phrase. Zeli ne dit jamais qu'un appel est enregistré
  quand il ne l'est pas ;
- le texte vient du modèle validé du pays, jamais de la fiche de l'entreprise ;
- **filet de sécurité** : une formule sans `{annonce}` reçoit la mention au
  bout, comme avant. Moins joli, mais présent. Une obligation ne peut pas
  dépendre de ce qu'un client a pensé à garder.

### Et le bon réglage est celui qu'on obtient en ne faisant rien

`{annonce}` est **dans les formules par défaut**, avant la question. L'artisan
qui ne touche à rien obtient une phrase naturelle sans jamais savoir qu'une
variable existe.

Pour celui qui veut changer la forme : des boutons écrivent la variable à la
place du curseur, avec un nom en français — « + Nom de l'entreprise », « +
Mention d'enregistrement ». Lire « Variables disponibles — {entreprise} » sous
un champ est du langage d'informaticien ; l'artisan est un plombier sur un
chantier, il ne devine pas qu'il faut les taper, accolades comprises, sans
faute de frappe.

### La question à poser au juriste

Pas « ce texte convient-il », mais :

> Quelle est la formulation la plus courte qui soit en règle en Belgique et en
> France ? Et peut-on retirer la mention du droit d'opposition de l'annonce
> parlée, si l'assistante le gère quand le client le demande ?

Ces deux questions valent cinq secondes sur chaque appel, au même prix de
consultation qu'une question vague.

---

## ADR-066 — Ce qui sera prononcé part en mots, jamais en chiffres

**10 décembre 2026. Accepté.**

`check_availability` renvoyait ses créneaux sous la forme « 10:00 ». Appel du
10 décembre, 11 h 22 : la synthèse vocale a lu « dig heures ».

Trois corrections étaient possibles.

Changer de voix : on déplace le problème jusqu'à la prochaine voix.

Demander au modèle d'écrire les heures en lettres : c'est faire reposer une
prononciation sur l'obéissance du modèle, et la section 62 dit que non. Le
8 décembre a déjà montré ce que vaut une consigne de prompt face à un modèle
pressé.

Envoyer les mots depuis le serveur : il ne reste plus rien à interpréter.
C'est ce qui est fait.

`heureEnMots("10:00")` donne « dix heures ». Minuit et midi portent leur nom.
Les minutes sont dites comme un nombre — « dix heures trente » — et non « et
demie », parce que « et demi » change de genre selon ce qui précède et qu'une
faute d'accord s'entend.

Le format « HH:MM » reste partout ailleurs : comparaisons, tris,
`preferred_time`. La frontière n'est pas technique, elle est physique — ce qui
passe par un haut-parleur part en mots, ce qui passe par un écran ou un SMS
garde ses chiffres.

---

## ADR-067 — Un texte d'outil est une consigne, et se relit comme telle

**10 décembre 2026. Accepté.**

Même appel. Phrase d'accueil à 0,58 seconde : « Cabinet dentaire Dupont,
bonjour… ». Puis, à 33,28 secondes, après `identify_caller` : « Bonjour
monsieur Martin ».

Le prompt interdisait pourtant le deuxième bonjour. Le modèle ne l'a pas
enfreint : le résultat de l'outil, écrit par nous, disait « Saluez-le par son
nom ».

Nommer quelqu'un et le saluer sont deux gestes différents. J'avais écrit le
second en voulant le premier.

La leçon n'est pas « mieux écrire ». C'est que le texte qu'un outil renvoie a
le même poids qu'une ligne de prompt, et qu'il échappe à toute relecture parce
qu'il vit au milieu du code. Un test lit donc désormais les fichiers d'outils
et refuse tout ordre de saluer. Il ne vérifie pas une phrase : il vérifie une
classe d'erreur.
