# Journal des versions

Format : [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/).
Versionnement sémantique.

## [0.62.0] — 2026-12-10 — Ce qui est prononcé part en mots

Deux défauts entendus sur le même appel, le 10 décembre à 11 h 22. Les deux
venaient de textes écrits par nous, pas du modèle.

### Les heures en mots (ADR-066)

`check_availability` envoyait « 10:00 ». La synthèse vocale a lu « dig heures ».
Elle décide seule comment lire deux chiffres séparés par deux points, et sa
décision change avec la voix.

Le serveur envoie maintenant les mots : « dix heures », « quatorze heures
trente », « midi », « minuit quinze ». Il ne reste plus rien à interpréter.

- `src/lib/sophie/heures.ts` : `heureEnMots`, `nombreEnMots`, pur et testable
- les heures libres, le créneau demandé, les créneaux proches et les exemples
  partent tous en mots
- les SMS et les écrans gardent les chiffres : ça se lit, ça ne s'écoute pas
- un test parcourt les 96 quarts d'heure de la journée et refuse qu'un seul
  chiffre ressorte

### Un seul bonjour par appel (ADR-067)

À 33,28 secondes, après `identify_caller` : « Bonjour monsieur Martin » —
trente secondes après la phrase d'accueil. Le prompt interdisait ce deuxième
bonjour. Le modèle a obéi à autre chose : le résultat de l'outil disait
« Saluez-le par son nom ».

- le résultat de `identify_caller` dit maintenant d'appeler l'appelant par son
  nom, et de ne PAS le saluer une seconde fois
- le prompt l'étend à tout l'appel : apprendre un nom au milieu d'une
  conversation ne rouvre pas les salutations
- un test relit les fichiers d'outils et refuse tout ordre de saluer, parce que
  le même mot écrit ailleurs produirait le même appel raté

816 tests.

## [0.61.0] — 2026-12-10 — La mention d'enregistrement entre dans la phrase

Le texte de repli faisait vingt-trois mots : **environ neuf secondes** ajoutées
à l'accueil. Sur les vrais appels, l'appelant coupe la parole au bout de deux
secondes.

Et la mention ne pouvait aller qu'avant ou après l'accueil. Après, on pose
« comment puis-je vous aider ? » puis on continue de parler. Avant, on ouvre
l'appel sur du juridique. La bonne place est **au milieu**.

### Ce qui change

Une variable `{annonce}`, comme `{entreprise}` :

```
{entreprise}, {moment}. {assistante} à l'appareil, assistante virtuelle.
{annonce} Que puis-je pour vous ?
```

> Cabinet dentaire Dupont, bonjour. Zeli à l'appareil, assistante virtuelle.
> Cet appel est enregistré ; dites-le-moi si vous préférez que non. Que
> puis-je pour vous ?

**L'artisan décide où la phrase tombe ; le système décide laquelle, et si elle
tombe.**

Enregistrement éteint → `{annonce}` devient vide et la phrase se referme
proprement. Zeli ne dit jamais qu'un appel est enregistré quand il ne l'est
pas.

### Ce qui a été refusé

Écrire la phrase en dur dans l'accueil de chaque artisan. Un artisan qui
réécrit son accueil l'effacerait sans comprendre — et enregistrerait sans
prévenir. Et le jour où le juriste change un mot, il faudrait rouvrir chaque
fiche sans jamais savoir lesquelles ont été oubliées.

Le filet reste : une formule sans `{annonce}` reçoit la mention au bout, comme
avant. Moins joli, mais présent (ADR-065).

### Et personne n'a besoin de le savoir

`{annonce}` est **déjà dans les formules par défaut**, avant la question.
L'artisan qui ne touche à rien obtient la bonne phrase sans jamais voir une
variable.

Pour les autres : des boutons écrivent la variable à la place du curseur, avec
un nom en français — « + Nom de l'entreprise », « + Mention d'enregistrement ».
Plus d'accolades à taper.

### Vérifié

802 tests, 22 ignorés — typecheck, lint, audit et build verts. Treize nouveaux
cas, dont celui qui vérifie qu'une mention n'est jamais dite deux fois, et
celui qui vérifie qu'elle disparaît sans laisser de double espace.

### À faire de ton côté

Pousser et déployer. Puis dans l'écran Annonces d'enregistrement, remplacer le
texte belge par la version courte, et le valider.

## [0.60.0] — 2026-12-10 — L'écran qui manquait pour valider une annonce

Enregistrement activé, acceptation datée, 30 jours de conservation — et
toujours `NOT_APPLICABLE`.

La raison était correcte. « Cabinet dentaire Dupont » n'est pas une
organisation d'essai : ses appels sont de vrais appels, et pour un vrai appel
l'annonce lue à l'appelant doit être **validée juridiquement**. Celle de
Belgique est un texte provisoire.

J'ai d'abord proposé de marquer l'organisation comme organisation d'essai. **Ça
a été refusé, et à raison** : tester dans un mode spécial ne prouve rien sur ce
que vivra un vrai client.

### Le vrai manque

La table des annonces existe depuis septembre, avec une contrainte qui interdit
de marquer un texte validé sans dire par qui et quand. Le modèle de données
avait anticipé ce moment.

Mais aucun écran ne la servait. Lever le verrou demandait un `UPDATE` en SQL :
un acte juridique posé par une commande anonyme.

### Ce qui change

Un écran dans l'administration de la plateforme, avec trois règles :

- **Valider exige un nom** — qui prend la responsabilité du texte ;
- **la date n'est jamais saisie** — le serveur la pose, et le formulaire n'a
  aucun champ de date ;
- **modifier le texte annule la validation** — un texte lu par un juriste puis
  réécrit n'est plus le texte qu'il a lu.

Cocher et réécrire dans le même geste est impossible : le bloc de validation
disparaît dès que le texte bouge. Les deux sens sont journalisés.

### Où passe la ligne

Ce n'est pas un contournement du verrou, c'est son interface. Je refuse
toujours de poser ce drapeau par un SQL anonyme, comme je refuse de fabriquer
une date d'acceptation. La différence est ce qui reste écrit : un nom, une date
posée par le serveur, une référence, une entrée d'audit (ADR-064).

### Vérifié

789 tests, 22 ignorés — typecheck, lint, audit et build verts.

### À faire de ton côté

Pousser, déployer. L'écran est dans l'administration, sous « Annonces
d'enregistrement ». Il te faut être administratrice de la plateforme :

```sql
update public.profiles set is_platform_admin = true
where id = (select id from auth.users where email = 'xynoltd@gmail.com');
```

## [0.59.0] — 2026-12-10 — Le type mentait sur ce que la base rendait

Signalé dans la foulée de la 0.58.0 : on coche « conserver l'enregistrement »,
on choisit une durée, on clique. Le message confirme. **Les cases reviennent
décochées**, et actualiser n'y change rien.

L'écriture marchait. C'est la lecture qui était fausse.

`my_organizations()` rendait **six** colonnes. Le type `MyOrganizationRow` en
déclarait **dix-sept**. Les onze autres valaient `undefined` depuis le premier
jour.

### Pourquoi c'était plus grave qu'un écran qui oublie

`undefined !== null` vaut **vrai**.

`canEnableRecording()` teste exactement ça. Elle répondait donc « la charte est
acceptée » pour **toutes** les entreprises, y compris celles qui n'avaient
jamais rien accepté. Un garde-fou juridique donnait la mauvaise réponse, sans
erreur, partout où il était appelé.

Et le bandeau ajouté le matin même ne s'affichait jamais, pour la même raison.

### Pourquoi rien ne l'avait attrapé

```ts
const organizations = (data ?? []) as MyOrganizationRow[];
```

Ce n'est pas une vérification, c'est une affirmation. TypeScript croit sur
parole : la forme réelle n'existe qu'à l'exécution, dans PostgreSQL.

### Ce qui change

La migration 0056 fait rendre à `my_organizations()` les quatorze colonnes que
le code lui réclame. Et `tests/my-organizations.test.ts` compare désormais la
signature SQL et l'interface TypeScript, triées : un écart tombe au test.

Changer le type de retour exige un `drop`, et un `drop` efface les droits. Le
`grant` est redonné dans la même migration — sans lui, la fonction existe et
personne ne peut l'appeler, et l'application se vide sans message d'erreur.

### Vérifié

782 tests, 22 ignorés — typecheck, lint, audit et build verts. 57 migrations
sur un vrai PostgreSQL 16, avec le parcours `09_colonnes_mes_entreprises.sql`
qui lit la politique d'enregistrement de deux entreprises et vérifie qu'une
entreprise sans acceptation rend bien `NULL`, et non une colonne absente.

### La leçon, pour les deux bugs de la journée

Les deux avaient la même forme : un comportement **correct** côté code, **faux**
côté utilisateur, et **aucune erreur** pour le signaler. Chercher une exception
dans les journaux n'aurait rien donné ni pour l'un ni pour l'autre.

Quand une fonctionnalité ne marche pas et que rien ne casse, le suspect n'est
pas une panne : c'est une hypothèse que personne n'a jamais vérifiée (ADR-063).

## [0.58.0] — 2026-12-10 — Les appels seront enfin enregistrés

**Cinquante appels en base, et aucun audio.** Sur les cinquante,
`recording_status` valait `NOT_APPLICABLE`. Depuis le premier jour.

Ce n'était pas une panne. `recording_enabled` était faux, l'acceptation vide,
donc la base répondait « non autorisé » et le serveur ne téléchargeait rien.
Correct — et invisible. L'artisan devait cocher une case dans un écran qu'il ne
trouvait pas.

Vapi, lui, gardait bien l'enregistrement de son côté. On ne l'a jamais
récupéré.

### Ce qui change

**L'enregistrement est actif dès l'inscription.** Le texte des conditions
s'affiche au-dessus du bouton « Continuer », et la date d'acceptation est
écrite en base au même moment que l'activation — dans le même insert, donc ils
ne peuvent pas diverger.

**La conservation va jusqu'à six mois, au choix de l'artisan**, avec trois
durées et l'usage de chacune écrit à côté :

| Durée | À quoi ça sert |
|---|---|
| 30 jours *(défaut)* | Vérifier ce qu'un client a dit sur un rendez-vous récent |
| 90 jours | Un trimestre de chantiers, et les réclamations après la facture |
| 6 mois | La preuve de ce qui a été convenu sur un travail saisonnier |

Une durée ne se défend pas par elle-même, elle se défend par l'usage annoncé.
Un dentiste qui garde des plaintes de patients et un serrurier qui se fait
contester une intervention de l'automne n'ont pas la même exposition.

Le défaut reste 30 jours : qui ne choisit rien ne doit pas garder six mois
d'appels de tiers.

### Ce qui a été refusé, et pourquoi

La demande était d'enregistrer **sans aucun accord**, avec la seule suppression
automatique comme garde-fou.

Deux accords étaient confondus. Celui de l'artisan est un sujet de contrat, et
il passe effectivement dans les conditions à l'inscription. Celui de
**l'appelant** — le client du plombier, le patient du dentiste — n'a rien
signé : article 314bis en Belgique, 226-1 en France, et le RGPD dans les deux
cas.

Supprimer l'audio après six mois ne répare rien : la faute serait au moment de
l'enregistrer. Et c'est l'artisan qui est responsable du traitement — **lui**
qui prendrait l'amende, à cause de notre logiciel.

L'annonce reste donc obligatoire. Elle coûte une phrase, collée à l'accueil que
l'artisan a écrit lui-même (ADR-062).

### Une erreur rattrapée par la vraie base

Ma première migration faisait `recording_enabled` vrai par défaut. PostgreSQL
l'a refusée : une contrainte posée en septembre interdit l'activation sans
acceptation datée. Elle avait raison, et je ne l'ai pas touchée.

Sans le banc PostgreSQL réel, cette erreur partait en production.

### Vérifié

774 tests, 22 ignorés — typecheck, lint, audit et build verts. 56 migrations
appliquées sur un vrai PostgreSQL 16, avec le parcours
`08_conservation_six_mois.sql` : 181 jours refusé par la contrainte, 0 jour
refusé aussi, une entreprise sans acceptation n'enregistre rien, et le drapeau
d'essai reste ignoré hors organisation d'essai.

### Et les entreprises déjà créées

Elles n'ont pas de date d'acceptation, et aucune migration ne leur en écrira :
cette colonne porte un fait, pas un réglage.

Mais ne rien faire les laisserait dans la situation qu'on vient de corriger —
un logiciel qui n'enregistre rien, sans dire pourquoi. Alors on demande. Un
bandeau en haut de l'application, pour le responsable seulement :

> **Les appels ne sont pas encore enregistrés.**
> Zeli répond, mais aucun audio n'est conservé : il manque votre accord. Sans
> lui, vous ne pouvez pas réécouter ce qu'un client a dit.
> [ Activer l'enregistrement ]

Il mène au réglage ; il ne signe rien à la place de l'artisan. Il disparaît dès
que l'accord est donné. Aucune requête de plus : l'état d'acceptation et le
rôle sont déjà dans la session.

### À faire de ton côté

Pousser et laisser Vercel déployer. Le bandeau apparaîtra alors sur **Cabinet
dentaire Dupont** : clique dessus, accepte, choisis la durée.

## [0.57.0] — 2026-12-10 — Le réveil pendant la phrase d'accueil

Hier j'ai écrit que mon travail sur les allers-retours n'avait rien donné.
**C'était faux**, et la mesure d'aujourd'hui le prouve.

| Outil | Temps | État de la fonction |
|---|---|---|
| `identify_caller` | 1,45 s | froide |
| `check_availability` | 2,09 s | froide |
| `get_business_information` | **0,74 s** | chaude |
| `create_task` | **0,75 s** | chaude |

Les deux derniers sont partis à deux secondes d'intervalle. Même code, même
base. **0,75 seconde, c'est exactement ce que la 0.54.0 avait annoncé.**

Ce qui masquait le gain : chaque mesure précédente portait sur le premier outil
de l'appel, donc sur une fonction qui venait de démarrer. Le démarrage à froid
coûte environ 1,3 seconde, et il tombe toujours sur ce premier outil — juste
après la première question du client.

### Ce qui change

Au début de l'appel, le serveur se réveille lui-même pendant que la phrase
d'accueil se joue. Quand Zeli appelle son premier outil, la fonction est déjà
debout.

Le réveil n'est jamais attendu, abandonne au bout de deux secondes, exige le
secret, répond `204` avec un corps vide, et ne déclenche aucune alerte s'il
rate : ce n'est pas une panne (ADR-061).

### Et les blancs sont réglés

Mesures du même appel, après avoir retiré `smartEndpointingPlan` et réglé
l'attente après une ponctuation à 0,8 s :

| | 8 déc | 9 déc (0,4 s) | **10 déc (0,8 s)** |
|---|---|---|---|
| après une phrase | 1,56 – 2,48 s | 1,44 – 2,16 s | **1,32 – 1,98 s** |
| après un nombre | 2,58 s | 2,58 s | **1,80 s** |
| coupures de parole | 0 | **3** | **0** |

À 0,4 s Zeli coupait la cliente trois fois en quinze secondes. À 0,8 s, plus
aucune coupure et les blancs restent au plus bas.

### Zeli savait ce qu'elle était, et l'a quand même transmis au docteur

Même appel : « tu as une IA ? ». Elle a répondu « je n'ai pas d'informations
précises sur ce sujet », appelé `get_business_information`, puis créé une
**tâche** pour que le docteur rappelle le client au sujet de l'intelligence
artificielle.

La règle « quand tu ne sais pas, transmets » avait avalé une question dont elle
connaissait la réponse. Le prompt porte maintenant une section `CE QUE TU ES`,
placée **avant** `CE QUE TU NE SAIS PAS`, et cette dernière dit explicitement
qu'elle ne porte que sur l'entreprise.

### Vérifié

765 tests, 22 ignorés — typecheck, lint, audit et build verts. Dix nouveaux cas
exécutent la route de réveil : secret exigé, `204` à corps vide, `401` sans
secret.

### À faire de ton côté

Pousser, laisser Vercel déployer, puis recoller `docs/VAPI_PROMPT.md` dans
Vapi. Et changer le nom : elle s'appelle toujours « Sophie » (Zeli → Accueil).

## [0.56.0] — 2026-12-09 — Les outils chez Vapi étaient vieux

La configuration réelle de Vapi a été relue en entier pour la première fois.
Elle ne correspondait pas au dépôt.

### La vraie cause du refus de 10 h

L'outil `check_availability` déclaré chez le fournisseur n'avait que **deux**
paramètres : `date` et `duration_minutes`. Le dépôt en déclare quatre, dont
`service` et `preferred_time`.

Pendant deux jours, on a cru que le modèle désobéissait. **Le paramètre
n'existait pas chez lui.** Il n'avait aucun moyen de transmettre l'heure
demandée. Même chose pour le service, d'où les mauvaises durées et le
« nous ne proposons pas de services pour les maux de dents ».

La correction de la 0.55.0 — donner la liste complète des heures — reste utile
et reste en place. Mais la cause était ailleurs.

### Le `?org=` revenait tout seul

Les huit outils portaient encore `?org=<une organisation>` dans leur adresse.
Et le script `npm run vapi:tools` **le remettait à chaque exécution**, depuis
une variable `SOPHIE_ORG_ID`.

C'est le bogue du 7 décembre : chaque appel reçu sur le numéro du dentiste
répondait avec les services d'un plombier. Le serveur s'en protège depuis la
0.47.0, mais la source du paramètre, elle, n'avait pas été trouvée.

`SOPHIE_ORG_ID` est supprimée. L'adresse des outils ne porte plus rien. Cinq
tests gardent la porte fermée (ADR-060).

### Ce qu'il faut retenir

Une configuration externe non versionnée dérive, et sa dérive est invisible :
le code et les tests étaient justes, c'est la copie chez le fournisseur qui
était vieille.

`npm run vapi:tools` sans `--apply` montre l'écart sans rien écrire. À lancer
après chaque livraison qui touche aux outils.

### Vérifié

753 tests, 22 ignorés — typecheck, lint, audit et build verts.

### Fait de ton côté aujourd'hui

Le secret des webhooks a été changé, aux dix endroits de Vapi, dans Vercel et
dans `.env.local`. L'ancien avait fui dans une conversation.

## [0.55.0] — 2026-12-09 — Zeli voit toutes les heures libres

Trois fois en deux jours, Zeli a refusé une heure qui était libre. Le
8 décembre, un client demande 10 h ; elle répond « je n'ai pas de créneau
libre précisément à 10 h ». L'agenda avait **trente-trois** créneaux ce
jour-là, dont 10 h.

Elle ne mentait pas. L'outil ne lui montrait que **trois exemples**.

### Pourquoi les deux corrections précédentes n'ont pas suffi

On avait déjà ajouté, dans la réponse de l'outil, le nombre de créneaux, le
premier, le dernier, la mention « cette liste n'est PAS complète » et la
consigne de rappeler l'outil avec `preferred_time`. Puis la même consigne dans
le prompt système.

Le prompt réellement envoyé pendant l'appel du 8 décembre a été relu dans le
journal Vapi : **la consigne y était**. Le modèle a appelé
`check_availability` trois fois sans jamais passer `preferred_time`.

### Ce qui change

L'outil rend maintenant **toutes** les heures libres, et écrit que la liste est
complète :

    33 créneaux libres le mercredi 9 décembre. Liste complète des heures
    libres : 08:00, 08:15, 08:30, … 16:00. Cette liste est COMPLÈTE : une
    heure qui y figure est libre, une heure qui n'y figure pas n'est pas
    libre. Propose-en une ou deux au client, jamais la liste entière.

Le modèle ne peut plus se tromper sur ce qu'il n'a pas vu, parce qu'il voit
tout. Trente-trois horaires font deux cents caractères : il n'y avait aucune
raison de les cacher.

Au-delà de soixante horaires, la liste redevient un échantillon — **et l'outil
le dit**, parce que mentir par omission est exactement ce qui a produit le
bogue. `preferred_time` reste en place pour ce cas.

### La leçon

Quand une consigne au modèle échoue deux fois, la troisième tentative ne doit
pas être une meilleure consigne, mais une conception qui rend l'erreur
impossible (ADR-059).

### Vérifié

748 tests, 22 ignorés — typecheck, lint, audit et build verts. Quatre nouveaux
cas exécutés : les trente-trois heures sont toutes présentes dans la réponse,
le modèle reçoit l'ordre de ne pas tout lire à voix haute, le cas des quatre-
vingts horaires revient à un échantillon en l'annonçant, et une heure hors
liste est refusée avec la plus proche.

### À faire de ton côté

Le prompt système a changé. Il faut recoller `docs/VAPI_PROMPT.md` dans Vapi,
sinon la partie modèle reste à l'ancienne version.

## [0.54.0] — 2026-12-09 — Sept allers-retours deviennent trois

Zeli attendait avant de répondre. La question était : Vapi ou nous ?

Les horaires d'un vrai appel du 8 décembre ont tranché. Il y avait **deux
silences différents**, et un seul nous appartenait.

| Moment | Blanc mesuré | Qui |
|---|---|---|
| « est-ce que tu es une IA ? » | 2,48 s | Vapi seul, notre serveur n'est pas contacté |
| « non merci, bonne journée » | 2,24 s | Vapi seul |
| avant chaque appel d'outil | 1,56 à 2,01 s | Vapi : décider que le client a fini, puis choisir l'outil |
| **`check_availability`** | **1,95 s · 1,76 s · 1,86 s** | **nous** |

Aucune de nos requêtes n'était lente. Il y en avait **sept, l'une après
l'autre**, pour un seul `check_availability` : l'organisation, le mode essai,
l'appel, le fuseau, l'état de l'agenda, les services, le compteur, les
créneaux. Le serveur est loin de la base : environ 270 ms chacune.

### Ce qui change

Deux nouvelles fonctions SQL regroupent les lectures qui ne dépendent pas
l'une de l'autre :

- **`contexte_appel`** (migration 0053) — organisation, mode essai,
  identifiant d'appel et numéro de l'appelant en une requête.
- **`prepare_agenda`** (migration 0054) — fuseau, état de l'agenda, services
  avec leur durée, et compteur de boucle en une requête.

**Sept allers-retours deviennent trois.**

Et le client Supabase n'est plus reconstruit trois fois par requête : il est
gardé entre les appels.

### Google ne fait plus attendre personne

`check_availability` appelait Google avec un délai de **six secondes**. Six
secondes de silence au téléphone font raccrocher.

Désormais on ne l'appelle que si l'agenda est vraiment périmé — la requête
ci-dessus le dit déjà, sans coût — et avec **1,2 seconde** au maximum.

Rien n'est inventé pour autant : si le rattrapage échoue, Zeli dit qu'elle ne
peut pas vérifier et transmet la demande. Un créneau imaginaire serait pire
qu'un silence.

### Les tests mentaient

Les tests de latence cherchaient des mots dans le code source. Ils étaient
**verts** pendant que l'outil prenait 1,95 seconde.

`tests/agenda-un-seul-aller-retour.test.ts` les remplace : il **exécute**
l'outil avec un faux client qui compte les requêtes. Le chiffre est
l'assertion. Douze cas, dont le garde-fou de boucle, l'agenda périmé, la durée
du service et la panne de base.

### Vérifié

- 744 tests, 22 ignorés — typecheck, lint, audit et build verts ;
- 55 migrations appliquées sur un vrai PostgreSQL 16, avec le parcours
  `07_un_seul_aller_retour.sql` : le numéro appelé prime toujours, une
  organisation réelle n'est jamais marquée essai, et `anon` comme
  `authenticated` se voient refuser les deux nouvelles fonctions.

### Ce qui reste du côté de Vapi

Les 2 à 2,5 secondes entendues quand Zeli n'a rien à chercher ne viennent pas
d'ici. C'est le plancher de la chaîne Soniox + GPT-4.1 Mini + Eleven Flash,
plus le temps que Vapi met à décider que le client a fini de parler. Rien dans
ce dépôt ne peut les raccourcir.

## [0.53.0] — 2026-12-08 — Un agenda vide ne dit pas pourquoi il est vide

L'écran de l'agenda ne montrait aucune heure occupée. Trois lectures étaient
possibles :

- l'agenda Google est vide ;
- la synchronisation s'est arrêtée il y a trois jours ;
- l'affichage est cassé.

Les trois se ressemblent à l'écran et n'ont rien à voir. Il a fallu quatre
requêtes SQL pour trancher — alors que la réponse tenait en une ligne :
**« Agenda Google vérifié il y a 4 minutes. »**

C'était la première : Google était vide après le 4 décembre, et tout
fonctionnait.

### Ce qui change

L'agenda affiche la date de la dernière vérification, en clair — « il y a 4
minutes », « il y a 3 jours », ou « jamais synchronisé » — et un bouton
**Mettre à jour maintenant**.

La synchronisation ne tourne qu'une fois par jour (ADR-024) et au début de
chaque appel. Attendre le lendemain pour savoir si l'on a bien compris n'est
pas une façon de travailler.

### Une demande explicite passe outre

`ensureCalendarFresh` refuse de synchroniser si la dernière est récente, ou
après trois échecs. Ces deux garde-fous protègent les appels automatiques, pas
un clic : répondre « c'est déjà à jour » à quelqu'un qui demande une mise à
jour, c'est lui refuser le seul moyen qu'il a de vérifier.

Une erreur de Google est rapportée telle quelle. « La synchronisation a
échoué » n'apprend rien ; c'est le message de Google qui dit s'il faut
reconnecter ou attendre.

### Vérifié

731 tests · audit statique propre · lint, typecheck et build verts.

## [0.52.0] — 2026-12-08 — La durée du rendez-vous suit enfin le soin demandé

Essai réel, 8 décembre :

> « Essayez de prendre vers 10 h. »
>
> « Je n'ai pas de créneau libre précisément à 10 h demain. »

C'était exact — un rendez-vous de 9 h à 10 h, plus la marge de 15 minutes,
occupait jusqu'à 10 h 15 — mais exact pour la mauvaise raison.

### La durée était lue, puis jetée

`get_business_information` sélectionnait `duration_minutes` pour chaque service
et ne l'écrivait jamais dans sa réponse. Le modèle ne pouvait donc pas savoir
qu'une urgence prend 30 minutes et une couronne 60. Il interrogeait l'agenda
avec la durée standard, pour tout.

Conséquence : un créneau de 30 minutes était refusé parce qu'il n'en contenait
pas 60, et le client s'entendait dire « je n'ai rien » alors que son soin y
tenait.

C'est la quatrième fois en deux jours qu'une valeur est lue en base puis
perdue en chemin — après la langue, la date et le nom du professionnel.

### Ce qui change

Les services sont annoncés avec leur durée : « Détartrage — 45 minutes ».

`check_availability` accepte le **nom du service**, et c'est le serveur qui lit
la durée correspondante. Le modèle nomme ; il ne calcule pas. Une durée devinée
serait une vérité métier inventée (section 62).

La comparaison des noms ignore accents et majuscules : le modèle répète ce
qu'il a entendu, et « detartrage » ne doit pas faire échouer la lecture en
silence.

La réponse dit avec quelle durée elle a cherché — « 12 créneaux libres le
mercredi 9 décembre pour « Détartrage » (45 minutes) » — sans quoi personne ne
peut comprendre pourquoi une heure est refusée.

### Vérifié

724 tests · audit statique propre · lint, typecheck et build verts.

## [0.51.0] — 2026-12-07 — L'application interdisait le micro sur toutes ses pages

L'écran « Essayer Zeli » affichait « la connexion au fournisseur vocal a
échoué ». La clé était bonne, l'assistant aussi.

### La cause, trouvée en faisant tourner le greffon pour de vrai

Le greffon vocal exécuté dans un vrai navigateur donne l'étape exacte :

```
stage: "microphone-preflight"
error: "Cannot read properties of undefined (reading 'getUserMedia')"
```

L'en-tête de sécurité de l'application disait :

```
Permissions-Policy: camera=(), geolocation=(self), microphone=()
```

**Micro interdit sur toutes les pages.** Aucune configuration n'aurait pu y
changer quoi que ce soit, et l'écran ne pouvait pas fonctionner — jamais.

### La correction

Le micro est autorisé sur `/app/sophie/essai`, et sur cette page seulement.
`(self)` : un script tiers injecté n'y a toujours pas accès, et le navigateur
demande de toute façon l'accord de la personne. La caméra reste interdite
partout.

L'exception doit venir **après** la règle générale : Next applique toutes les
règles qui correspondent, et c'est la dernière qui l'emporte pour un même
en-tête. Placée avant, elle était écrasée en silence. Vérifié en lançant le
serveur et en lisant l'en-tête — pas en le supposant.

### Le message d'erreur disait n'importe quoi

« Vérifiez la clé publique et votre micro » : deux pistes, aucune n'était la
bonne, et la vraie raison était jetée. L'écran affiche maintenant ce que le
fournisseur répond, avec l'étape où ça a lâché.

Un message d'erreur qui cache la cause fait perdre plus de temps qu'il n'en
épargne.

### Un banc d'essai, pour ne plus livrer sans avoir exécuté

`scripts/banc-vocal/` fait tourner le greffon dans un vrai navigateur, sans
compte ni clé valable, et rend l'erreur telle qu'elle est. Il a donné la
réponse en une minute, après trois allers-retours.

Il ne prouve pas qu'un appel aboutit — cela demande une vraie clé et un vrai
micro. Il prouve que le greffon se charge, que nos paramètres sont acceptés,
et ce qui manque quand ça échoue.

### Vérifié

719 tests · audit statique propre · lint, typecheck et build verts · en-têtes
lus sur un serveur réellement démarré.

## [0.50.1] — 2026-12-07 — L'essai ne cherchait l'assistant qu'à un seul endroit

« Aucun assistant n'est rattaché à votre ligne », alors que les vrais appels
fonctionnaient.

Un seul assistant sert toutes les entreprises (ADR-021). Son identifiant vit
donc dans la configuration de la plateforme, et la colonne de la ligne ne sert
qu'à en imposer un autre. La route d'appel regardait les deux ; l'écran
d'essai, un seul.

L'essai mentait donc encore — pour une raison nouvelle, mais de la même
famille : il n'empruntait pas tout à fait le chemin d'un vrai appel.

Le message d'erreur dit maintenant la vérité : si aucun assistant n'est
déclaré **nulle part**, c'est la même chose qui empêcherait Zeli de décrocher
au téléphone.

### Vérifié

714 tests · audit statique propre · lint, typecheck et build verts.

## [0.50.0] — 2026-12-07 — Essayer Zeli pour de vrai, depuis l'application

Une journée entière passée à essayer Zeli depuis la console du fournisseur
vocal, et à conclure à chaque fois que les corrections ne marchaient pas.
Elles marchaient. **L'essai ne pouvait rien prouver.**

Un essai au navigateur ne passe par aucun numéro. Or c'est le numéro qui porte
le nom de l'entreprise, celui du professionnel, la date, les services et
l'agenda. Zeli y répondait donc « l'assistante virtuelle » et « le
professionnel », faute d'avoir reçu autre chose.

### Zeli → Essayer Zeli

Un bouton, un micro, et Zeli répond **avec les vraies données de
l'entreprise**. Ce qui s'entend est ce que les clients entendront.

Les consignes envoyées ne sont pas une copie de celles d'un vrai appel : c'est
`reponseAssistant`, la même fonction, appelée de la même façon. Un essai qui
emprunterait un autre chemin finirait par en diverger, et l'on retomberait
exactement dans le piège qu'on vient de quitter.

La transcription s'affiche au fur et à mesure, et l'appel apparaît ensuite
dans **Appels**, avec son résumé et son enregistrement.

### Zeli s'essaie même quand elle est en pause

C'est précisément le moment où l'on veut l'entendre : avant de la laisser
décrocher pour de vrais clients (section 45). Exiger qu'elle soit active
obligerait à l'activer pour l'essayer.

### Ce qui empêche d'écouter une autre entreprise

Un appel web est créé par le navigateur : tout ce qu'il envoie peut être
modifié par qui regarde la page. Lui laisser annoncer « je suis
l'organisation X » rendrait les données de n'importe quelle entreprise
lisibles par n'importe qui.

Le serveur crée donc la session (migration **0052**) après avoir vérifié le
compte et le rôle. Le navigateur ne reçoit qu'un identifiant opaque, valable
trente minutes, qui **ne désigne rien par lui-même** : seule la table le relie
à une organisation, et elle n'est lisible que par le serveur.

C'est ce qui rend le recours `?org=` inutile. Celui-là avait coûté cher :
oublié sur une autre entreprise, il faisait répondre Zeli avec les services
d'un plombier au numéro d'un dentiste.

### À configurer

`NEXT_PUBLIC_VOICE_PUBLIC_KEY` sur Vercel. C'est la clé **publique** du
fournisseur vocal : elle part dans le navigateur, c'est son rôle, et elle ne
permet que de démarrer un appel — jamais de lire ou de modifier quoi que ce
soit. Sans elle, l'écran dit ce qui manque au lieu d'échouer en silence.

### Vérifié

713 tests · audit statique propre · lint, typecheck et build verts · 52
migrations sur une vraie base PostgreSQL, sept scénarios exécutés.

## [0.49.0] — 2026-12-07 — « Le professionnel vous rappellera »

Question posée : pourquoi Zeli dit-elle « le professionnel » au lieu du nom ?

Parce que **rien dans la base ne portait ce nom.** La fonction d'accueil
rendait le nom de l'entreprise, celui de l'assistante, le métier, la voix, la
langue, le lieu des rendez-vous — jamais celui de la personne. Zeli disait le
seul mot qu'on lui avait donné.

Au téléphone, la différence est grande. « Le docteur Dizer vous rappellera »
rassure un patient. « Le professionnel vous rappellera » sonne comme un
serveur vocal.

### Un champ, pas une déduction

Le compte appartient à une personne, mais ce n'est pas forcément elle qu'on
nomme au téléphone. Un cabinet dit « le docteur Dizer », un garage dit
« Marc », une entreprise de nettoyage dit « notre équipe ». Déduire ce mot du
nom du compte ferait dire à Zeli « Zehra Dizer vous rappellera » à des
patients.

L'entreprise écrit donc ce qu'elle veut entendre, dans **Réglages →
Entreprise**. Le champ vide garde l'ancien comportement.

### La substitution vaut aussi pour les outils

Les réponses des outils disent « le professionnel » : ce sont des consignes au
modèle, pas des phrases à répéter. Le prompt lui demande explicitement de dire
`{{professionnel}}` chaque fois qu'un outil emploie ce mot.

### Migration 0051

La colonne `professional_label` sur `business_profiles`, et
`sophie_runtime_for_number` qui la rend. Changer le type de retour impose de
supprimer la fonction d'abord — ce qui efface ses droits. Ils sont reposés
dans la même migration : l'oubli avait déjà rendu Zeli muette une fois (0041).

### Vérifié

701 tests · audit statique propre · lint, typecheck et build verts · 51
migrations sur une vraie base PostgreSQL, sept scénarios exécutés.

## [0.48.0] — 2026-12-07 — Le nom de l'entreprise ne pouvait pas être corrigé

Le nom ne se fixait qu'à la création du compte, par `create_organization`.
Aucun écran ne permettait de le changer ensuite.

Ce n'est pas un détail d'affichage : **c'est la première chose que Zeli
prononce en décrochant.** Une faute de frappe à l'inscription s'entendait à
chaque appel, et un compte nommé « dentiste » faisait répondre Zeli par
« dentiste, bonjour » au lieu du nom du cabinet.

### L'écran

**Réglages → Entreprise.** Un champ, une explication de ce que le nom devient
à l'oral, et trois précautions prises ailleurs dans ce projet et reprises ici :

- le rôle est vérifié **à l'affichage et à l'envoi**, pas seulement à l'envoi ;
- l'écriture est vérifiée par un `.select()` — une mise à jour sur zéro ligne
  réussit sans rien faire, et l'écran annoncerait un enregistrement qui n'a pas
  eu lieu ;
- le champ garde ce qui a été tapé après une erreur, parce que React 19 remet
  un formulaire à zéro après une action serveur.

Le cache de toute l'application est invalidé : le nom se lit sur chaque page,
et Zeli le prononce dès l'appel suivant.

### Vérifié

700 tests · audit statique propre · lint, typecheck et build verts.

## [0.47.0] — 2026-12-07 — Un bout d'URL envoyait les appels chez une autre entreprise

> « J'ai mal à une dent. »
>
> « Je note que vous avez mal à une dent, mais notre service ne concerne pas
> les soins dentaires. »

Zeli n'a pas menti. Elle a dit ce que la base lui donnait — et on lui donnait
la mauvaise entreprise.

### Ce que le relevé a montré

`get_business_information` a répondu : « Fuite d'eau ; Débouchage ;
Remplacement de sanitaire ». Des services de plombier, sur le numéro d'un
dentiste.

Les huit outils sont partagés par toutes les entreprises (ADR-021). Leur
adresse portait encore `?org=39c8ed9d-…`, laissé là pendant un essai au
navigateur des semaines plus tôt. Le numéro appelé, lui, pointait bien vers le
dentiste.

Tant que l'appel était enregistré, le numéro suffisait et le paramètre ne
servait jamais. Le jour où l'enregistrement a cessé de fonctionner, le recours
est devenu la source principale — et il désignait un autre compte.

### Pourquoi c'est grave au-delà de ce cas

Avec des outils partagés, un paramètre oublié dans leur adresse envoie les
appels de **toutes** les entreprises vers un seul compte. C'est la fuite entre
entreprises que ce projet s'interdit depuis la première ligne, obtenue par un
bout d'URL.

### La règle

Ce recours ne peut désormais désigner qu'une organisation **en mode essai**.
Un compte réel n'est jamais atteignable ainsi : il est ignoré, et le refus est
consigné. Au pire, un paramètre oublié mène à un bac à sable.

Même garde dans `openTestCall` : un appel d'essai ne s'ouvre que dans une
organisation d'essai.

Et surtout, l'usage de ce recours **n'est plus silencieux**. Chaque fois qu'il
sert, une erreur fournisseur est enregistrée et l'écran de santé l'affiche,
avec la phrase qui dit quoi faire. Le paramètre est resté des semaines sans
que rien ne le signale.

### Ce qui reste à comprendre

Un seul appel enregistré depuis ce matin, à 9h59. Ceux de 10h29, 10h31, 11h52
et 15h49 n'ont laissé aucune trace. C'est cette panne qui a transformé un
paramètre dormant en source principale. La cause n'est pas encore identifiée.

### Vérifié

694 tests · audit statique propre · lint, typecheck et build verts.

## [0.46.0] — 2026-12-07 — Sept fois « je consulte l'agenda »

Appel réel de 11h52, relevé seconde par seconde.

L'appelant demande « neuf heures ». La transcription le coupe en morceaux :
`91.`, `9.`, `Heures.` Le modèle appelle `check_availability`, reçoit la
liste, n'y trouve pas son compte, et rappelle.

**Sept fois en quatorze secondes**, en disant à chaque tour « Je consulte
l'agenda. Un instant. »

### Pourquoi une consigne n'aurait pas suffi

On peut écrire dans le prompt « n'appelle pas cet outil en boucle ». La 0.41.0
a déjà montré ce que vaut une consigne : `preferred_time` était écrit noir sur
blanc dans la réponse de l'outil, et le modèle l'a ignoré.

Une boucle coûte de l'argent à chaque tour — un aller-retour serveur, un appel
au modèle, une synthèse vocale — pendant que le client entend la même phrase.
Elle doit être arrêtée par le serveur.

C'est le principe de la section 20, écrit pour la double réservation et qui
vaut ici aussi : **l'IA n'est jamais le verrou.**

### Migration 0050

Une table `call_tool_counters`, une ligne par couple conversation/outil. Le
compteur s'incrémente et se lit **en une seule opération**, donc deux appels
simultanés ne peuvent pas lire le même chiffre. Il disparaît avec la
conversation.

Au-delà de quatre consultations dans le même appel, l'agenda ne répond plus.
Il dit au modèle d'arrêter, de demander au client ses disponibilités,
d'enregistrer la demande et d'annoncer un rappel — un refus sans issue
relancerait la boucle sous une autre forme.

Quatre, parce qu'un échange normal en demande trois au plus : un premier jour,
un deuxième si le client change d'avis, une heure précise ensuite.

### Prouvé sur une vraie base

`scripts/base-locale/06_boucle_outils.sql` : sept incréments donnent 1 à 7
sans saut, chaque outil a son propre compteur, chaque conversation aussi,
`anon` reçoit une erreur de droits, et le compteur disparaît avec l'appel.

### Vérifié

689 tests · audit statique propre · lint, typecheck et build verts · 50
migrations sur une vraie base PostgreSQL, sept scénarios exécutés.

## [0.45.0] — 2026-12-07 — L'agenda montre enfin pourquoi une heure est refusée

Demande : « est-ce qu'on peut afficher dans l'agenda les heures déjà occupées
dans Google, différentes des créneaux réservés ici ? »

Oui, et c'était le chaînon manquant de toute la matinée.

### Le problème que cela résout

`available_slots` refuse un créneau dès qu'une occupation importée le
recouvre. Le professionnel, lui, ouvrait son agenda, le voyait vide, et ne
comprenait pas que Zeli ait refusé 9 h à sa cliente.

Les deux écrans étaient d'accord sur les faits et en désaccord sur ce qu'ils
montraient : le calcul tenait compte de l'agenda Google, l'affichage non.

### Ce qui change

Les heures occupées apparaissent dans la journée, **mêlées aux rendez-vous et
dans l'ordre des heures**. Deux listes séparées auraient obligé à recoudre la
journée de tête pour savoir si l'après-midi est libre.

Ce qui les distingue se voit sans être expliqué : bordure en pointillés,
couleur atténuée, étiquette « Pris ailleurs », mention « votre agenda
Google », et **aucun bouton**. Il n'y a rien à accorder ni à refuser : ce ne
sont pas des rendez-vous.

### Trois précautions

- Seules les occupations `opaque` sont montrées. Un événement auquel le
  professionnel a répondu « non » ne l'occupe pas, et l'afficher ferait croire
  à une journée pleine.
- L'intitulé n'est jamais inventé : la table ne stocke pas le contenu des
  événements, seulement leur emprise horaire et un intitulé facultatif. Sans
  intitulé, la ligne dit simplement « Occupé ».
- Une journée sans rendez-vous mais pleine d'occupations n'est plus déclarée
  vide — c'est exactement le cas qui cachait l'explication.

### Vérifié

681 tests · audit statique propre · lint, typecheck et build verts.

## [0.44.0] — 2026-12-07 — L'agenda pouvait avoir vingt-quatre heures de retard

Question posée : « et si on allait chercher les heures occupées dans Google
toutes les heures, pour les mettre dans un tableau que Zeli consulte ? »

C'est exactement le dessin existant. `available_slots` ne lit **jamais**
Google pendant un appel : il lit la table `calendar_busy_blocks`, remplie par
la synchronisation. Un appel téléphonique ne peut pas attendre un service
externe.

Ce qui manquait n'était pas le tableau. C'était la fréquence — et une
affirmation fausse qui empêchait de la voir.

### Ce que le code affirmait

> « Les notifications de Google sont le chemin normal, mais elles expirent et
> peuvent se perdre. Ce travail planifié est le filet. »

### Ce qui est vrai

`GoogleCalendarProvider.watch()` est écrit. `calendar_connections` porte une
colonne `channel_expires_at`. Et pourtant :

- **rien n'appelle `watch()`** ;
- **aucune route ne reçoit ces notifications** ;
- **`channel_expires_at` n'est jamais écrite**.

Il n'y a donc pas de filet et de chemin normal : il y a deux chemins, et c'est
tout. La tâche planifiée une fois par jour, et `ensureCalendarFresh` au début
de chaque appel. Entre deux appels, l'agenda peut avoir vingt-quatre heures de
retard.

Une capacité à moitié construite est pire qu'une absence : elle se lit comme
une garantie, et personne ne cherche la cause.

### La sortie, sans changer de forfait

`jobAutorise` accepte déjà deux secrets, dont `JOB_RUNNER_SECRET`, prévu pour
un ordonnanceur extérieur. `pg_cron`, chez Supabase, peut appeler l'adresse de
synchronisation toutes les quinze minutes, gratuitement — là où Vercel Hobby
refuse mieux qu'une fois par jour (ADR-024).

La marche à suivre complète est dans `docs/DEPLOYMENT.md` : créer le secret,
le poser sur Vercel, programmer la tâche chez Supabase, et la vérifier le
lendemain dans `cron.job_run_details`.

### Le test qui garde la description honnête

`tests/fraicheur-agenda.test.ts` vérifie que personne n'appelle `watch()`. Le
jour où les notifications seront réellement branchées, il échouera — et la
description devra être corrigée dans le même changement, au lieu de rester
fausse pendant des mois.

### Vérifié

675 tests · audit statique propre · lint, typecheck et build verts.

## [0.43.0] — 2026-12-07 — « 1 rendez-vous à valider » menait à une page vide

L'accueil annonçait **1 rendez-vous à valider**. On clique, on arrive sur
l'agenda, et il répond **aucun rendez-vous à venir**.

### Les deux écrans avaient raison

`dashboard_counts` comptait tous les rendez-vous en attente d'accord, quelle
que soit leur date. L'agenda n'affichait que ceux dont l'heure était encore
devant nous.

Un rendez-vous demandé pour une heure déjà passée était donc **compté sans
être montrable**. Le professionnel voit un travail à faire et ne le trouve
nulle part.

### La règle

L'accueil répond à « qu'est-ce qui demande mon attention maintenant ? »
(section 61). Accorder un rendez-vous dont l'heure est passée n'a pas de sens :
le client n'a pas été reçu. Ce n'est plus un accord à donner, c'est un client à
rappeler.

Migration **0049** : le compte ne retient que les rendez-vous qui ne sont pas
terminés — `ends_at > now()`, et non `starts_at`, car un rendez-vous qui
commence à l'instant est encore à accorder.

### Ils ne disparaissent pas pour autant

Un client oublié est pire qu'un chiffre faux. L'agenda affiche maintenant une
section **« Dépassés, jamais traités »**, qui dit ce qui s'est passé et ce
qu'il reste à faire : rappeler le client, puis refuser la demande pour qu'elle
disparaisse. La section n'apparaît que s'il y en a.

### Vérifié

670 tests · audit statique propre · lint, typecheck et build verts · 49
migrations appliquées sur une vraie base PostgreSQL, six scénarios exécutés.

## [0.42.0] — 2026-12-07 — Trois horaires annoncés comme s'ils étaient les seuls

L'outil répondait :

> « Créneaux disponibles le mardi 8 décembre : 10:30, 14:30, 16:00. »

Trois horaires choisis parmi vingt, annoncés comme une liste complète. La
cliente demande 9 h, et Zeli répond « 9 h n'est pas disponible ». Elle ne
mentait pas : elle n'avait jamais vu autre chose que ces trois horaires.

### Ce que le message dit maintenant

> « 14 créneaux libres le mardi 8 décembre. Le premier est 10:30, le dernier
> 16:00. Rien n'est libre avant 10:30 ce jour-là. Exemples à proposer :
> 10:30, 14:30, 16:00. […] Cette liste n'est PAS complète : pour toute autre
> heure demandée par le client, rappelez cet outil avec `preferred_time` au
> lieu de refuser. »

Quatre informations que le modèle ne pouvait pas deviner : combien il y en a,
où commence la journée, où elle finit, et que la liste est un extrait.

Le premier créneau compte plus que les autres : c'est la réponse à « le plus
tôt possible », la question la plus fréquente, et la seule qui permette de
dire « nous commençons à 10 h 30 » au lieu de « 9 h n'est pas disponible ».

### Ce que le relevé a aussi prouvé

L'échantillon contient **toujours** le premier et le dernier créneau de la
journée. Si l'outil annonce 10:30 en premier, alors rien n'est libre avant :
le moteur avait raison. Le défaut n'était pas dans le calcul des
disponibilités, il était dans la façon de les annoncer.

### Vérifié

663 tests · audit statique propre · lint, typecheck et build verts.

## [0.41.0] — 2026-12-07 — Une heure refusée sans avoir été vérifiée

Journal d'un appel réel. L'outil rend ses créneaux **et** une consigne :

> « Créneaux disponibles le mardi 8 décembre : 10:30, 14:30, 16:00. […]
> D'autres heures existent peut-être : si le client en demande une précise,
> rappelez cet outil avec `preferred_time` au lieu de refuser. »

L'appelante demande ensuite : « Est-ce que 9 h est saturé ? » Zeli répond
« Oui, 9 h n'est pas disponible » — **sans rappeler l'outil**.

### La leçon

Une consigne placée dans la réponse d'un outil n'est qu'une suggestion au
milieu d'un résultat. Une consigne placée dans le prompt est une règle.

La règle est donc remontée dans `docs/VAPI_PROMPT.md` : la liste reçue ne
contient jamais toutes les heures libres, et aucune heure n'est déclarée
indisponible sans avoir été vérifiée avec `preferred_time`.

### Le test apprend à lire les paramètres

Le contrôle « les outils cités dans le prompt existent dans le code » prenait
`preferred_time` pour un nom d'outil. Il connaît maintenant les noms d'outils
**et** leurs paramètres, lus dans les définitions. Un paramètre inventé serait
aussi faux qu'un outil inventé.

### Vérifié

659 tests · audit statique propre · lint, typecheck et build verts.

## [0.40.0] — 2026-12-07 — Zeli ne savait pas quel jour nous sommes

Le journal d'un vrai appel, lu ligne par ligne, a donné la réponse exacte.

### Ce que disait le journal

```
62,30 s  Zeli appelle check_availability
62,54 s  « je consulte l'agenda »
64,36 s  Tool execution completed with errors
         → « Cette date est déjà passée. Nous sommes aujourd'hui le 2026-12-07. »
65,36 s  Zeli rappelle check_availability
65,16 s  « je consulte l'agenda »  (deuxième fois)
74,84 s  réponse obtenue
```

Trois secondes perdues, et la phrase entendue deux fois. Exactement ce qui
était rapporté.

### La cause

**Rien ne disait au modèle quel jour nous sommes.** Il connaît le monde
jusqu'à sa date d'entraînement et rien après. « Jeudi » devenait donc un jeudi
de son souvenir, et l'agenda était interrogé sur une date passée.

Le serveur avait raison de refuser — une disponibilité ne s'invente pas,
section 19 — mais le refus arrivait après un aller-retour complet que personne
n'aurait dû payer.

La date du jour part maintenant avec les autres variables, à chaque appel, dans
**le fuseau de l'entreprise** : un rendez-vous à Bruxelles ne se calcule pas sur
l'heure d'un serveur. Le prompt dit au modèle que cette ligne est sa seule
source, qu'il ne calcule jamais de mémoire, et que les dates envoyées aux outils
s'écrivent `AAAA-MM-JJ` et ne sont jamais dans le passé.

Le test qui lie le prompt au code a refusé la variable tant que le prompt ne
s'en servait pas. C'est exactement ce pour quoi il a été écrit.

### Ce que le journal dit d'autre, et qui n'est pas dans ce dépôt

Mesuré sur le même appel, entre la fin de la phrase de l'appelante et le début
de la réponse :

| Attente | Mesure | Où elle se règle |
|---|---|---|
| Décision « elle a fini de parler » | 0,85 s à **2,65 s** | fournisseur vocal |
| Modèle, jusqu'au premier mot | 0,48 à 0,65 s | déjà au plancher |
| Voix, jusqu'au premier son | 0,19 s | déjà au plancher |
| Nos outils | 0,88 à 1,50 s | ce dépôt, versions 0.38 et 0.39 |

La décision de fin de phrase est de loin la plus longue, et elle grandit quand
l'appelant parle en plusieurs morceaux. Elle se règle dans le plan de
transcription du fournisseur, pas ici. C'est documenté dans
`docs/INTEGRATIONS.md`.

### Vérifié

658 tests · audit statique propre · lint, typecheck et build verts.

## [0.39.0] — 2026-12-07 — L'agenda se synchronise avant qu'on en ait besoin

Chez le fournisseur vocal, la chaîne est désormais au plancher : transcription
410 ms, modèle 600 ms, voix 410 ms, soit **1420 ms**. Le reste du silence
venait d'ici.

### La plus longue attente était une synchronisation Google

`check_availability` appelait `ensureCalendarFresh`. Quand l'agenda était
périmé, la synchronisation avec Google partait **au milieu de la
conversation**, pendant que l'appelant attendait en silence. Une tâche
planifiée ne tourne qu'une fois par jour (ADR-024) : pendant un appel, l'agenda
était souvent périmé.

La synchronisation part maintenant **dès la demande d'assistant**, c'est-à-dire
avant même que Zeli dise bonjour, et pendant que la phrase d'accueil se joue.
Quand l'appelant demande un créneau quelques secondes plus tard, l'agenda est
déjà à jour et l'outil rend la main tout de suite.

**Déplacer n'est pas supprimer.** L'outil vérifie toujours la fraîcheur avant
de proposer quoi que ce soit. S'il trouve l'agenda périmé malgré tout, il
synchronise comme avant. Aucun créneau n'est proposé sur une information
ancienne : la section 19 l'interdit, et ce changement ne la touche pas.

Un préchauffage raté est signalé au lieu d'être avalé. Ce n'est pas une panne
d'appel — l'outil réessaiera — mais le silence sur cet échec en serait une.

### Et une lecture de moins dans la file

Le fuseau horaire de l'entreprise était lu **avant** la vérification de
l'agenda, alors qu'il n'en dépend pas. Les deux partent ensemble.

### Vérifié

653 tests · audit statique propre · lint, typecheck et build verts.

## [0.38.0] — 2026-12-07 — Deux allers-retours de moins dans le silence

« Zeli attend deux ou trois secondes avant de parler. »

Ce silence a plusieurs sources, et toutes ne sont pas dans ce dépôt. Celles qui
le sont ont été mesurées et corrigées.

### Le chemin d'un appel d'outil

Pendant qu'un outil s'exécute, l'appelant entend le silence. Le serveur est à
Francfort, la base en Irlande : chaque aller-retour coûte environ un dixième de
seconde, et il y en avait deux de trop à **chaque** appel d'outil.

1. `call_is_test` et la lecture de l'appel étaient attendus l'un après l'autre,
   alors qu'ils ne dépendent pas l'un de l'autre. Ils partent maintenant
   ensemble.
2. L'écriture dans l'historique était attendue **avant** la réponse, alors que
   personne ne l'attend : ni le modèle, ni l'appelant. Elle part maintenant
   après, par `after()`, qui garantit que le travail s'exécute quand même au
   lieu d'être interrompu avec la fonction. Une promesse laissée seule aurait
   été perdue, et l'historique aurait menti par omission.

Une historisation refusée est désormais signalée au lieu de disparaître :
`after` protège du travail interrompu, pas d'une écriture rejetée.

### Ce que cela ne corrige pas

Environ deux dixièmes de seconde par appel d'outil. C'est réel, et c'est loin
des deux à trois secondes constatées. Le reste se règle chez le fournisseur
vocal : le modèle de synthèse vocale, le modèle de langage, et la détection de
fin de phrase. Ces réglages sont documentés dans `docs/INTEGRATIONS.md`.

### Vérifié

649 tests · audit statique propre · lint, typecheck et build verts.

## [0.37.0] — 2026-12-07 — Les essais au navigateur, et un accueil vide

Deux défauts constatés pendant un essai, et une même cause derrière le premier :
**une consigne qui dépend d'une variable vide n'est plus une consigne.**

### 1. Zeli disait les dates et les heures en anglais

Les variables du prompt ne sont remplies que lorsqu'un vrai appel arrive sur un
numéro : c'est à ce moment que le fournisseur demande l'assistant au serveur.
Dans un essai lancé depuis la console du fournisseur, personne ne les remplit.

La consigne « tu réponds uniquement en {{langue}} » devenait donc « tu réponds
uniquement en », c'est-à-dire rien. Le modèle partait en anglais pour les dates
et les heures.

Le prompt porte maintenant sa valeur par défaut **en clair** — le français — et
la variable ne fait que la remplacer. Une ligne ajoutée interdit explicitement
l'anglais pour les dates, les jours et les nombres, même quand un outil rend
une date écrite autrement.

### 2. Le champ « First Message » restait muet

Même cause. Ce champ contenait `{{premierMessage}}`, vide hors appel réel :
Zeli n'avait donc rien à dire au navigateur, et seul le micro fonctionnait.

Le serveur envoie de toute façon sa propre phrase d'accueil à chaque appel
réel, et elle l'emporte sur ce champ. Il doit donc contenir une phrase écrite
en clair. `docs/VAPI_PROMPT.md` le dit maintenant, et un test le vérifie.

### 3. Une entreprise en mode essai avait un accueil vide

La section 45 demande que les appels d'essai ne polluent ni les vrais prospects
ni les statistiques. `dashboard_counts` et `activite_zeli` les excluaient donc.

Mais une entreprise **en mode essai** n'a que des appels d'essai. Son accueil
restait vide quoi qu'elle fasse : tester toute la journée et ne jamais rien
voir.

La règle n'était pas fausse, elle était incomplète. Elle protège les chiffres
d'une **vraie** entreprise. Une entreprise en mode essai n'a pas de vrais
chiffres à protéger : ses essais sont son activité.

Migration **0048** : une organisation en mode essai compte ses essais, une
organisation réelle ne les compte jamais. Le jour où elle quitte le mode essai,
ses chiffres redeviennent ceux des vrais clients, sans rien effacer.

Prouvé sur une vraie base, dans les deux sens : réelle → 1 / 2 / 1, mode essai
→ 2 / 3 / 2.

Les deux fonctions sont remplacées par `create or replace` et non recréées : un
`drop` effacerait les droits d'exécution posés par les migrations 0041 et 0046,
et la fonction deviendrait inappelable sans que rien ne le signale.

### 4. L'écran des appels le dit, au lieu de laisser chercher

Un essai lancé depuis la console du fournisseur ne passe par aucun numéro. Rien
ne le rattache à une entreprise, donc aucun appel n'est enregistré. L'écran
vide le dit maintenant en une phrase.

### Vérifié

645 tests · audit statique propre · lint, typecheck et build verts · 48
migrations sur une vraie base PostgreSQL, six scénarios exécutés.

## [0.36.0] — 2026-12-07 — Les 45 restants, classés un par un

La migration 0046 a fait descendre le conseiller Supabase de **89 à 45**
avertissements, et les deux seules lignes « Public » restantes sont les deux
gardées exprès pour le lien de rendez-vous. La faille est fermée.

Les 45 restants disent autre chose : « un utilisateur **connecté** peut appeler
cette fonction ». Ce n'est pas la même chose qu'un inconnu, et ce n'est pas
automatiquement un défaut. Encore fallait-il le vérifier plutôt que l'affirmer.

### Le relevé

`scripts/base-locale/05_definer_connectes.sql` interroge `pg_proc` sur une
vraie base et classe chaque fonction restante :

| Genre | Nombre | Verdict |
|---|---|---|
| Appelable, avec son propre contrôle d'appartenance | 31 | voulu — c'est l'application |
| Appelable, protégée par le jeton du lien de rendez-vous | 2 | voulu |
| Fonction de déclencheur | 8 | **droit inutile, retiré** |

Les 33 premières sont ce que le navigateur appelle pour lire les données de
l'entreprise connectée. Chacune vérifie elle-même qui appelle, ce qui est
indispensable : RLS ne s'applique pas à l'intérieur d'une fonction
`security definer`. Les fermer casserait l'application. C'est un état voulu,
pas un reste à traiter.

### Migration 0047

PostgreSQL ne vérifie pas le droit EXECUTE quand un déclencheur se déclenche :
le droit contrôlé est TRIGGER sur la table. Accorder EXECUTE à ces huit
fonctions n'apportait donc rien, et le leur laisser permettait à un compte
connecté de les appeler directement.

Un garde-fou dans la migration vérifie que chacune est bien un déclencheur
avant de lui retirer ses droits : si l'une cessait un jour de l'être, le
retrait casserait son appelant en silence.

### L'hypothèse est prouvée, pas supposée

Le relevé crée une table d'essai, y attache un déclencheur, retire tous les
droits sur la fonction, puis insère une ligne **sous le rôle
`authenticated`** : le déclencheur tourne. Et l'appel direct de la même
fonction, par le même rôle, est refusé.

### Vérifié

643 tests · audit statique propre · lint, typecheck et build verts · 47
migrations appliquées sur une vraie base PostgreSQL, six scénarios exécutés.

## [0.35.0] — 2026-12-04 — Trente-quatre fonctions ouvertes à un inconnu

Le conseiller de sécurité Supabase a rendu **89 avertissements**, et non les
trois lignes d'information visibles en haut de la liste. Le plus grave : 34
fonctions `security definer` appelables par le rôle `anon`, c'est-à-dire par
n'importe qui, sans compte.

### La cause

PostgreSQL accorde EXECUTE à PUBLIC quand on crée une fonction. PUBLIC contient
`anon` et `authenticated`. Chaque fonction livrée était donc ouverte par défaut,
et seules les quatorze de la migration 0041 avaient été refermées.

`security definer` fait tomber les politiques RLS à l'intérieur de la fonction.
Une fonction qui reçoit un identifiant d'entreprise sans vérifier l'appelant
rend donc les données de n'importe quelle entreprise à qui connaît cet
identifiant.

Quatre fonctions étaient dans ce cas :

| Fonction | Ce qu'elle faisait |
|---|---|
| `release_expired_holds` | **écrit** : libère les créneaux retenus d'une entreprise |
| `call_is_test` | lit un appel |
| `recording_allowed` | lit la politique d'enregistrement |
| `resolve_recording_notice` | lit le texte de l'annonce légale |

La première est la plus grave : un visiteur sans compte pouvait libérer les
créneaux retenus d'une entreprise dont il ne connaissait que l'identifiant.
Aucune des quatre n'est appelée par le navigateur.

### La correction — migration 0046

Les droits sont retirés à PUBLIC **et** à `anon` **et** à `authenticated`, un
par un. Les deux retraits sont nécessaires : retirer PUBLIC ne retire pas un
droit accordé directement à un rôle, et l'inverse non plus. L'oubli du second
laissait `authenticated` appeler `release_expired_holds` — constaté sur une
vraie base, pas supposé.

Puis les droits sont réaccordés : `service_role` pour tout, `authenticated`
sauf pour les quatre fonctions du serveur, `anon` seulement pour
`proposal_by_token` et `respond_to_proposal`, qui servent le lien de rendez-vous
envoyé par SMS — le jeton y fait l'authentification.

Les signatures viennent de `pg_proc` et non d'une recopie à la main : une
surcharge oubliée serait restée ouverte sans que rien ne le signale.

### Huit fonctions sans chemin de recherche fixe

Une fonction `security definer` sans `search_path` résout ses noms de tables
selon le chemin de l'appelant. C'est la voie classique d'escalade de
privilèges. Corrigé par `alter function`, qui ne réécrit pas le corps et
n'effface pas les droits qu'on vient de poser.

### Ce qui reste ouvert, et pourquoi c'est juste

Huit fonctions utilitaires restent appelables par tous. Elles sont
`security invoker` : elles tournent avec les droits de l'appelant, donc RLS
s'applique. Leur retirer EXECUTE casserait les écritures, car certaines sont
évaluées dans des contraintes et des politiques.

Les trois tables signalées « RLS sans politique » — `provider_credentials`,
`audit_logs`, `search_console_connection` — sont fermées **exprès**. Seul le
serveur les atteint. Un dixième contrôle d'audit existait déjà pour les
reconnaître ; un onzième interdit maintenant qu'un écran les lise avec une
session utilisateur, car une telle lecture rend zéro ligne sans erreur.

### La preuve, sur une vraie base

`scripts/base-locale/04_droits_anon.sql` : `anon` et `authenticated` reçoivent
une erreur de droits sur les quatre fonctions du serveur, le serveur passe, le
lien de rendez-vous reste ouvert, et deux requêtes sur `pg_proc` rendent **zéro
ligne** — aucune fonction `security definer` ouverte à `anon`, aucune sans
chemin de recherche fixe. Le scénario vérifie la propriété et non une liste de
noms : une fonction livrée demain est couverte sans y toucher.

### Un défaut dans ma propre vérification

La 0.34.0 est partie avec une erreur de typage dans un fichier de test.
`next build` ne vérifie pas les fichiers de test, et j'avais lancé les quatre
commandes à la main en oubliant `tsc`. `npm run check` fait maintenant les cinq
d'un coup — typecheck, lint, tests, audit, build — et c'est la seule commande à
lancer avant une livraison.

### Vérifié

639 tests · audit statique propre · lint propre · typecheck propre · build
réussi · 46 migrations appliquées sur une vraie base PostgreSQL, cinq scénarios
exécutés.

## [0.34.0] — 2026-12-03 — Audit complet : six problèmes, dont deux bloquants

Aucune liste de bugs cette fois. Audit du projet entier : documentation contre
code, base locale avec les 45 migrations, parcours de l'appel entrant, variables
d'environnement, comptages de l'écran d'accueil.

### 1. Bloquant — une voix impossible faisait raccrocher Zeli en anglais

`provider: "azure"` était envoyé dès que l'entreprise n'avait choisi aucun
fournisseur — y compris quand son identifiant de voix venait d'ElevenLabs. Le
fournisseur vocal refuse ce couple, la demande d'assistant échoue, et il joue
alors **son propre message d'erreur, en anglais**, avant de raccrocher.

C'est le bug entendu en vrai : « elle répond, le service n'est pas disponible,
en anglais, et elle raccroche. »

Un couple fournisseur / identifiant douteux n'est plus envoyé. L'assistant garde
alors la voix réglée chez le fournisseur : un couple choisi par l'entreprise et
connu pour fonctionner. Le refus est consigné, donc visible sur l'écran de
santé, avec sa raison en français.

### 2. Bloquant — les statistiques comptaient les appels d'essai

« Zeli, ces sept jours » comptait les appels d'essai hors du total des appels,
mais comptait les **prospects** et les **rendez-vous** qu'ils avaient créés. Une
journée de tests se lisait donc comme une journée de clients, sur l'écran censé
répondre à « qu'est-ce qui demande mon attention maintenant ? ».

Migration **0045** : une fonction `activite_zeli`, sur le modèle de
`dashboard_counts`. Un prospect ou un rendez-vous né d'un appel d'essai ne
compte pas ; né d'une saisie manuelle, il compte. Exercé sur une vraie base :
un essai et un vrai appel donnent 1, 1, 1 — et non 1, 2, 2.

Un relevé illisible affiche désormais une erreur. Trois zéros se liraient comme
une semaine sans un seul appel, ce qui est une autre information.

### 3. Important — la langue réglée ne servait à rien

`sophie_configurations.language` était lue en base, puis jetée. Le réglage
existait, rien ne l'utilisait, et Zeli pouvait répondre dans une autre langue
que celle de l'entreprise. Elle part maintenant en variable.

### 4. Important — le prompt de Zeli n'était versionné nulle part

La moitié des mots que Zeli prononce vivait dans ce dépôt, l'autre moitié dans
une zone de texte tapée à la main chez le fournisseur. Personne ne pouvait
comparer deux versions. Trois pannes réelles venaient de là : la réponse en
anglais, le « bonjour » dit deux fois, l'adresse demandée au patient d'un
dentiste.

`docs/VAPI_PROMPT.md` fait désormais foi, et huit tests lient le prompt au code :
toute variable envoyée par le serveur doit être utilisée dans le prompt, et
toute variable du prompt doit être réellement envoyée. C'est la garde qui
manquait.

### 5. Petit — une variable exigée que rien ne lit

L'écran de santé réclamait `VOICE_PROVIDER`. Aucune ligne de code ne la lit : le
fournisseur est choisi par le code, derrière l'abstraction de la section 11.
Elle envoyait donc chercher sur Vercel un réglage sans effet.

### 6. Petit — quatre variables de téléphonie à ne jamais remplir

`.env.example` demandait un compte et des jetons de téléphonie. Le son d'un
appel ne passe jamais par cette application (ADR-002) et aucune de ces variables
n'est lue. Elles restent écrites, mais expliquées : une variable absente se fait
chercher, une variable expliquée ne se cherche plus.

### Vérifié

632 tests · audit statique propre · lint propre · build réussi · 45 migrations
appliquées sur une vraie base PostgreSQL, quatre scénarios exécutés.

## [0.33.0] — 2026-12-03 — Un écran qui affiche des valeurs par défaut sans le dire

« Ça revient toujours sur Jamais. »

La version 0.32.0 a corrigé une écriture qui n'écrivait rien. Le symptôme est
resté, et j'ai d'abord accusé la même cause. La requête SQL de Zehra a prouvé le
contraire : la ligne existait, `is_active` était **true**, `answer_mode` valait
**ALWAYS**. L'enregistrement avait marché. C'était l'affichage qui mentait.

### La cause

L'écran « Zeli → Accueil » demande la colonne `voice_provider`, créée par la
migration **0044**. Tant que cette migration n'est pas appliquée, la colonne
n'existe pas — et une requête qui nomme une colonne absente **échoue en entier**.
Pas la colonne : la requête. Les réglages reviennent vides.

L'écran ne regardait pas cette erreur. Il recevait `null`, retombait sur ses
valeurs par défaut, et affichait « Jamais » avec le même aplomb qu'un réglage
réel.

Une page qui lit la base sans regarder l'erreur ne peut pas distinguer « le
professionnel a choisi Jamais » de « je n'ai rien pu lire ». Elle affiche les
deux de la même façon.

### La correction

Les deux écrans concernés — les réglages de Zeli et le lieu de rendez-vous —
lisent l'erreur et l'affichent. Le bandeau dit que les valeurs affichées sont
des valeurs par défaut et non les siennes, et qu'il ne faut rien enregistrer
tant qu'il est là. Un enregistrement par-dessus une lecture ratée écrirait les
valeurs par défaut dans la base.

### La garde

Un dixième contrôle d'audit refuse désormais une page qui lit la base et ignore
l'erreur. Deux pages l'ignorent volontairement — le fuseau horaire des tâches,
le nom sur la fiche de compte — et le justifient en une ligne dans le fichier,
parce qu'aucun réglage du professionnel n'y est affiché : une lecture ratée y
laisse un champ vide, ce qui se voit, au lieu d'un faux réglage, qui ne se voit
pas.

### Ce qui reste à faire côté Zehra

Les migrations **0043** et **0044** ne sont pas appliquées. L'écran dira
maintenant la vérité, mais il dira une erreur jusqu'à ce qu'elles le soient.

## [0.32.0] — 2026-12-03 — « Enregistré », et rien n'était enregistré

« Je coche Toujours, j'enregistre, ça dit que c'est enregistré, et ça revient
sur Jamais. »

### La cause

Une mise à jour qui ne trouve **aucune ligne** ne renvoie pas d'erreur. Elle
réussit en ne faisant rien.

L'écran « Quand Zeli décroche » mettait à jour la configuration de
l'entreprise. Quand cette ligne n'existe pas — un cas normal, elle naît au
premier réglage et non à l'inscription — l'écriture ne touchait rien, la base
ne disait rien, et l'écran annonçait « Enregistré ».

C'est la faute que ce projet s'interdit partout ailleurs : annoncer une action
qui n'a pas eu lieu. Elle était dans mon propre code, et elle a gardé Zeli en
pause toute la journée.

### La correction

Les réglages de Zeli — mode de réponse, voix — créent la ligne si elle manque,
au lieu de la supposer.

Partout ailleurs, chaque mise à jour **relit ce qu'elle a écrit**. Zéro ligne
touchée donne un message, jamais un succès.

Un test parcourt tous les fichiers d'actions : toute mise à jour suivie d'un
message de succès doit vérifier ses lignes. `insert` et `upsert` en sont
exemptés — ils écrivent toujours quand ils réussissent.

### Sept autres écrans avaient le même défaut

Trouvés par ce test, pas par un appel : contacts, conservation, connaissances,
enregistrement, compte, métiers, et les horaires de l'inscription.

Le dernier était le plus grave : les sept jours de la semaine sont mis à jour
un par un. Si l'un manquait, il restait tel quel en silence — et Zeli
proposerait des rendez-vous à des heures où le professionnel ne travaille pas.

Deux écrans annonçaient un état inverse du réel : la bascule d'une
connaissance et la publication d'un métier rendaient « réussi » sans avoir rien
changé.

### Vérifications

614 tests passent, 22 sautés. Typecheck, lint, build propres. Audit sans
constat. Migrations rejouées sur un vrai PostgreSQL. **Aucune migration
nouvelle.**

## [0.31.1] — 2026-12-03 — « Je peux à 10 h. » — « 10:00 n'est pas disponible. »

Observé sur un vrai appel. L'agenda était libre à 10 h. Le rendez-vous a été
perdu, et Zeli ne mentait pas.

### Ce qui se passait

`check_availability` renvoyait **trois créneaux répartis sur la journée**, pour
qu'une liste de vingt horaires ne soit pas récitée au téléphone. L'intention
était bonne. La conséquence ne l'était pas : Zeli ne voyait jamais les autres
créneaux, et refusait donc tout le reste **de mémoire**.

Or un vrai client ne choisit pas dans une liste. Il dit l'heure à laquelle il
peut venir. C'est le cas le plus fréquent, et c'était le seul que l'outil ne
savait pas traiter.

### La correction

`preferred_time` : dès que le client nomme une heure, le modèle rappelle
l'outil avec cette heure au lieu de décider seul.

- l'heure est libre → l'outil le confirme ;
- l'heure est prise → l'outil renvoie les deux créneaux les plus proches ;
- l'heure est illisible → elle est ignorée, jamais devinée. Deviner ferait
  refuser un créneau libre, c'est-à-dire reproduire le défaut.

La réponse courante prévient désormais que d'autres heures existent peut-être,
et dit quoi faire si le client en nomme une. Sans cette phrase, le modèle croit
que la liste annoncée est complète — ce qu'il croyait.

### La leçon, plus large

La vérité métier vient des outils, jamais de la mémoire du modèle. Elle était
déjà écrite dans ce dépôt. Elle n'avait pas été appliquée à la question
inverse : non pas « que proposer ? », mais « est-ce que ceci est libre ? ».

### Vérifications

609 tests passent, 22 sautés. Typecheck, lint, build propres. Audit sans
constat. **Aucune migration.**

## [0.31.0] — 2026-12-03 — Une voix clonée, et la maison qui la fabrique

### Ce qui bloquait

La réponse envoyée au fournisseur vocal forçait `provider: "azure"`. Seule la
voix changeait d'une entreprise à l'autre, jamais sa maison.

Une voix clonée chez ElevenLabs était donc inutilisable : son identifiant
partait chez Azure, qui ne le connaît pas. L'entreprise gardait la voix par
défaut, et **aucun message ne le disait**.

### La correction

`voice_provider` rejoint `voice_id` dans la configuration, et la fonction
d'accueil rend les deux. Ils ne se séparent plus : un identifiant de voix n'a
de sens que chez son fournisseur.

Un écran sur la page Zeli permet de choisir — voix standard, ElevenLabs,
OpenAI — et de coller l'identifiant. Quand ElevenLabs est choisi, l'écran
rappelle que la clé ElevenLabs doit être enregistrée chez le fournisseur
vocal, sans quoi il ne peut pas aller chercher la voix clonée.

Vide, l'identifiant laisse la voix réglée chez le fournisseur. En envoyer un
vide la remplacerait par rien — un test l'interdit.

### La liste reste ouverte

Le fournisseur vocal accepte une vingtaine de maisons et en ajoute
régulièrement. Une liste fermée en base obligerait à livrer une migration pour
essayer une nouvelle voix. Trois sont proposées à l'écran ; une valeur déjà
enregistrée hors liste reste affichée et conservée.

### Vérifications

605 tests passent, 22 sautés. Typecheck, lint, build propres. Audit sans
constat. Migrations rejouées sur un vrai PostgreSQL.

**Une migration à appliquer : 0044.**

## [0.30.1] — 2026-12-03 — Un assistant, huit outils, pour tout le monde

Pas un défaut du produit : un défaut de ma lecture, qui allait coûter cher.

J'avais annoncé qu'une nouvelle entreprise demanderait de créer son numéro,
**ses** huit outils et **son** assistant, avec son propre secret — trois à
quatre jours de travail pour automatiser tout ça.

C'est faux. `resolveOrganization` cherche l'entreprise **d'abord par le numéro
appelé**, puis par l'appel déjà ouvert. Le `?org=` dans l'adresse des outils
n'est que le troisième recours, et il ne sert qu'aux essais depuis le
navigateur, qui n'ont aucun numéro.

Donc un seul assistant et un seul jeu d'outils servent toutes les entreprises,
exactement comme l'accueil personnalisé tire déjà le nom, le métier et la voix
du numéro appelé.

**Ce qui reste propre à une entreprise : son numéro.** Soit deux appels d'API
par vente, et l'installation automatique passe de trois ou quatre jours à un.

### Ce qui est écrit pour que l'erreur ne revienne pas

- le commentaire du recours `?org=` dit maintenant ce qu'il est et ce qu'il
  n'est pas ;
- `tests/outils-partages.test.ts` fige l'ordre des recours — si le paramètre
  d'adresse passait devant le numéro, un outil partagé servirait toujours la
  même entreprise ;
- `docs/INTEGRATIONS.md` sépare ce qui est commun de ce qui est propre ;
- **ADR-021** acte la décision et nomme le piège.

### Vérifications

599 tests passent, 22 sautés. Typecheck, lint, build propres. Audit sans
constat. **Aucune migration.**

## [0.30.0] — 2026-12-03 — Où le rendez-vous a lieu

Le premier appel réussi sur un vrai numéro a aussi montré un défaut de fond :
Zeli a demandé à un patient l'adresse où il se trouvait, pour y envoyer le
dentiste.

### Ce qui manquait

Un modèle de métier décrivait ses services, ses questions, ses urgences, ses
durées et son vocabulaire. Il ne disait pas **où l'on se voit**. Le logiciel
supposait donc que tout le monde se déplace, comme un plombier — exactement le
travers que le cahier des charges interdit.

Zeli a suivi ses instructions. Le défaut était dans le modèle.

### Trois valeurs, pas deux

- **chez le client** — plomberie, serrurerie : adresse complète demandée ;
- **au cabinet** — dentiste, salon : l'adresse de l'appelant n'est jamais
  demandée, et Zeli donne celle du professionnel si on la lui demande ;
- **les deux** — un garagiste répare à l'atelier et dépanne sur la route, un
  vétérinaire reçoit et se déplace. Sans cette valeur, ces métiers devraient
  renoncer à la moitié de leur activité.

### Le métier propose, l'entreprise décide

`profession_templates.service_location` porte le défaut du métier.
`business_profiles.service_location` est nulle tant que l'entreprise n'a rien
dit — **nulle veut dire « comme mon métier », jamais « inconnu »**. C'est cette
différence qui fait qu'un modèle métier corrigé plus tard profite aux
entreprises qui n'ont rien décidé.

L'arbitrage se fait dans la fonction d'accueil, en base, et nulle part
ailleurs : deux endroits qui arbitrent finissent par arbitrer différemment.
Cette fonction reste la seule requête du chemin d'appel entrant — le
fournisseur accorde 7,5 secondes, deux colonnes coûtent moins qu'un
aller-retour.

La consigne est écrite en français dans le dépôt (`src/lib/sophie/lieu.ts`) et
part dans les variables de l'appel, sous le nom `lieuRendezVous`. Une règle
métier qui vivrait dans un texte édité à la main chez le fournisseur ne serait
ni testée, ni versionnée, ni différente d'une entreprise à l'autre.

### Écrans

- **Réglages → Lieu des rendez-vous** pour l'artisan, avec « Comme mon métier »
  en premier choix et le lieu actuel de son métier affiché ;
- le champ dans la console plateforme, pour que tout métier créé sans
  déploiement porte la question dès sa naissance.

### Une migration qui supprime avant de recréer

PostgreSQL refuse de remplacer une fonction dont la forme du résultat change.
La supprimer efface aussi ses droits — l'oubli avait déjà rendu Zeli muette
(0041), alors le GRANT est réécrit et un test l'exige.

### Vérifications

595 tests passent, 22 sautés. Typecheck, lint, build propres. Audit sans
constat. Migrations rejouées sur un vrai PostgreSQL, avec un parcours qui
vérifie les quatre cas d'arbitrage.

**Une migration à appliquer : 0043.**

## [0.29.2] — 2026-12-02 — Le premier vrai appel, et ce qu'il a montré

Zeli a décroché sur un vrai numéro belge, compris une rage de dents, détecté
l'urgence, demandé le nom — et annoncé d'elle-même qu'elle est une assistante
virtuelle. La chaîne complète, du réseau téléphonique jusqu'à la conversation,
fonctionne.

Puis elle a dit : « il y a un souci technique et je ne peux pas enregistrer
votre demande ». Honnête, et c'était le comportement voulu. La page de santé,
elle, portait enfin la cause en clair : neuf refus, tous sur `tools`, secret
différent.

### Trois corrections

**Le message nomme l'endroit oublié.** Chez le fournisseur, le numéro,
l'assistant et **chaque outil** portent leurs propres en-têtes. Le secret
avait été changé sur les deux premiers. Le message le dit maintenant, au lieu
de laisser chercher.

**Les bords du secret sont rognés.** Un retour à la ligne collé à la valeur
n'est jamais un choix, et il produisait un refus indiscernable d'un vrai
mauvais secret.

**La téléphonie ne réclame plus rien.** Elle exigeait `TELEPHONY_PROVIDER`,
`TELEPHONY_ACCOUNT_SID` et `TELEPHONY_AUTH_TOKEN` — trois variables qui
n'existeront jamais : le son d'un appel ne passe pas par l'application
(ADR-002). L'écran des intégrations le disait déjà, celui de la santé
réclamait quand même, et le bandeau annonçait pour toujours « 1 attend une clé
ou un compte ». Nouvel état `SANS_OBJET`, et la ligne de la téléphonie dit
maintenant ce qui a été exercé le 2 décembre.

Deux règles anciennes ont protesté — aucune intégration externe en
`PRODUCTION_READY`, et chaque intégration déclare ses variables. Elles avaient
raison : d'où un état propre plutôt qu'un contournement.

### Vérifications

583 tests passent, 22 sautés. Typecheck, lint, build propres. Audit sans
constat. **Aucune migration.**

## [0.29.1] — 2026-12-02 — « Zeli en essai », et non « en pause »

Zeli réglée sur « toujours », et le bandeau annonçait toujours « Zeli en
pause ». Les deux disaient vrai, mais pas la même chose.

Le bandeau regarde si **un vrai client** peut joindre Zeli. Avec une seule
ligne marquée « essai », la réponse est non : les appels arrivent, mais ils
sont marqués essai et ne comptent nulle part. Le détail de l'écran Zeli le
disait correctement — « les appels arrivent bien, mais ils sont marqués
essai ». Le bandeau, lui, résumait ça en « en pause ».

C'est faux : Zeli décroche. L'artisan qui vient de la régler croit que son
réglage n'a pas pris, et cherche une panne qui n'existe pas. C'est exactement
ce qui s'est passé le jour du premier appel.

Trois états désormais, pas deux : « Zeli répond » en vert, « Zeli en essai » en
orange, « Zeli en pause » en gris.

### Vérifications

581 tests passent, 22 sautés. Typecheck, lint, build propres. Audit sans
constat. **Aucune migration.**

## [0.29.0] — 2026-12-02 — Zeli ne pouvait pas être activée

Le défaut le plus grave trouvé jusqu'ici, et il touchait **tous les clients**,
pas une installation.

### Ce qui se passait

`sophie_configurations.is_active` vaut `false` par défaut en base. L'onboarding
écrivait `answer_mode` — « toujours », « quand je ne réponds pas » — mais ne
touchait jamais à `is_active`. Et aucun écran de l'application ne l'exposait.

Donc, après une inscription complète et correcte, Zeli ne décrochait jamais.
Le bandeau affichait « Zeli en pause » et renvoyait vers un écran où **rien ne
permettait de la réveiller**. Un bouton qui promet une action inexistante est
pire qu'un bouton absent.

Au téléphone, l'appelant entendait « l'assistante téléphonique n'est pas activée
sur cette ligne ». La phrase était juste. Elle ne disait simplement pas que
personne ne pouvait rien y faire.

### La correction

Deux colonnes disaient la même chose. L'artisan n'a plus qu'une question :
**quand Zeli décroche**. « Jamais » est la pause. Les deux colonnes restent —
pas de migration — mais elles sont écrites ensemble, par le même code.

- `src/lib/sophie/reponse.ts` — les quatre modes et la règle unique
  `repondAuTelephone`.
- Un formulaire sur `/app/sophie`, là où le bandeau « Zeli en pause » menait
  déjà. Le réglage du mode de réponse, jusque-là accessible seulement pendant
  l'inscription, l'est maintenant à tout moment.
- L'onboarding écrit les deux colonnes.

Un test parcourt tout `src/` et exige que tout code qui **écrit**
`answer_mode` écrive aussi `is_active`. Lire l'un sans l'autre reste permis ;
l'écrire seul est la panne, et elle ne peut plus revenir par une route neuve.

### Vérifications

580 tests passent, 22 sautés. Typecheck, lint, build propres. Audit sans
constat. **Aucune migration.**

## [0.28.2] — 2026-12-02 — Un webhook refusé laisse enfin une trace

Au premier vrai appel, l'appelant a entendu un message d'erreur en anglais,
puis la ligne a raccroché. Ce message est celui du fournisseur vocal : notre
serveur avait répondu 401, donc aucun assistant n'a été désigné.

### Le défaut

Les trois routes vocales rendaient 401 sans rien écrire nulle part. Vu de
l'extérieur, deux situations très différentes se ressemblaient :

- une requête forgée, qu'il faut refuser sans bruit ;
- **notre propre secret absent, ou différent du sien**, qui refuse tous les
  appels de tous les clients.

Et pendant ce temps l'écran de santé affichait « Opérationnel », parce que le
test manuel n'exerce que la clé d'API — jamais le secret des webhooks. Deux
vérités sur la même intégration, et celle qui comptait était invisible.

### La correction

`consignerRefusWebhook` écrit une erreur fournisseur à chaque refus. L'écran de
santé passe « En panne », et le détail nomme la cause :

- `VOICE_WEBHOOK_SECRET` absente de l'environnement ;
- secret reçu différent du nôtre, avec le rappel qu'un changement demande un
  redéploiement ;
- requête sans secret ni signature.

Le secret lui-même n'apparaît jamais dans la trace, et un test l'interdit.

Un autre test parcourt `src/app/api/voice/` et exige que toute route qui rend
« signature invalide » consigne son refus — pour qu'une route ajoutée plus tard
ne retombe pas dans le silence.

### Vérifications

576 tests passent, 22 sautés. Typecheck, lint, build propres. Audit sans
constat. **Aucune migration.**

## [0.28.1] — 2026-12-02 — « Failed to parse URL from /chat/completions »

Trois défauts de la même famille, trouvés en configurant Mistral sur la
production : deux noms, ou deux valeurs, pour une seule chose.

### L'adresse de l'API

Elle était décrite à trois endroits qui ne s'accordaient pas. La valeur de
secours du code pointait sur OpenAI, l'exemple affiché dans la console pointait
sur Mistral, et la base pouvait contenir une chaîne vide.

Cette chaîne vide l'emportait. `reglages()` applique son défaut quand la clé
est **absente**, pas quand elle est **vide** : enregistrer le formulaire avec
la case « Adresse de l'API » laissée vide écrivait `""`, et la requête partait
sur `/chat/completions` — une adresse relative que `fetch` refuse.

Et le défaut, s'il s'était appliqué, aurait été faux : une clé Mistral envoyée
chez OpenAI est refusée comme une clé invalide. Une panne aurait remplacé
l'autre.

`src/lib/providers/ai/adresses.ts` porte désormais une seule table, lue par le
moteur et par le test. Une case vide est une absence, pas un choix, et le
défaut suit le fournisseur choisi. Même traitement pour le modèle.

### Le nom de l'intégration

La console la nomme `ai`, le registre de santé la nommait `ai-postcall`. La
carte ne trouvait donc jamais son état : elle affichait « Indisponible » même
entièrement configurée, et ses tests datés n'apparaissaient nulle part.

Le registre dit `ai`. L'ancien nom reste déclaré en alias d'historique, pour ne
pas effacer les contrôles déjà enregistrés sous lui. Un test exige que chaque
intégration testable de la console existe dans le registre de santé — c'est
cette correspondance qui manquait, et rien ne la vérifiait.

### Vérifications

574 tests passent, 22 sautés. Typecheck, lint, build propres. Audit sans
constat. **Aucune migration.**

## [0.28.0] — 2026-11-30 — La santé lisait Vercel, l'application lisait la base

La console des intégrations annonce que les clés saisies l'emportent sur les
variables de Vercel. C'est ce que fait `secret()` : base d'abord, environnement
en secours. La santé, elle, ne regardait que l'environnement.

Résultat sur l'écran : une clé enregistrée le 5 novembre, avec son empreinte
affichée juste en dessous, et une pastille rouge « Non configuré » au-dessus.
L'écran envoyait chercher sur Vercel une variable dont l'application n'avait
plus besoin.

Deux vérités sur la même clé, encore. Celle qui compte est celle que le code
exécute.

`santeIntegrations` consulte désormais les secrets enregistrés et les réglages
du fournisseur avant de déclarer une variable manquante. Les champs qui n'ont
pas de case dans la console restent exigés dans l'environnement — c'est le cas
du secret de signature des webhooks, et c'est voulu : il protège l'entrée, il
ne doit pas pouvoir être changé depuis l'intérieur. Un test interdit qu'il
devienne réglable.

### Ce que l'écran dit maintenant, pour cette installation

- **SMS** passe de « Non configuré » à configuré : l'opérateur, le jeton et le
  numéro expéditeur sont en base depuis le 5 novembre. Le compte opérateur
  manquait depuis le début du projet ; il ne manque plus.
- **Zeli Voice** ne réclame plus que deux variables, les vraies :
  `VOICE_PROVIDER` et `VOICE_WEBHOOK_SECRET`.

### Vérifications

568 tests passent, 22 sautés. Typecheck, lint, build propres. Audit sans
constat. **Aucune migration.**

## [0.27.1] — 2026-11-27 — La région de la base, et plus aucun blanc

Relevée dans les réglages du projet de production : `eu-west-1`, Irlande.
Écrite dans les mentions légales et dans `DEPLOYMENT.md`.

**Les mentions légales ne portent plus aucun champ à compléter.** C'est le seul
des cinq documents dont tout le contenu est un fait vérifiable plutôt qu'une
décision de juriste. Un test l'exige désormais : plus aucun `ACompleter` dans
cette page.

Le test qui interdisait toute identité d'entreprise dans les pages légales
gardait un document vide tant que l'identité était inconnue. Il change de sens
sans changer de but : un seul numéro existe, 0801.484.571, et tout autre
numéro à dix chiffres est refusé. Une faute de frappe dans une mention légale
est une faute, pas un détail.

### Un point noté, pas réglé

Les fonctions serveur tournent à Francfort, la base en Irlande. Les deux sont
dans l'Union européenne, donc l'engagement du registre des sous-traitants est
tenu. Mais chaque requête fait un aller-retour entre les deux, de l'ordre de
vingt à trente millisecondes. Sans conséquence pour un écran ; à surveiller sur
le chemin de l'appel entrant, où le budget total est de 7,5 secondes.
Rapprocher les deux régions impose de recréer le projet Supabase et d'y migrer
les données : à faire avant les premiers vrais clients, ou pas du tout.

## [0.27.0] — 2026-11-27 — Dix décisions écrites, quatre laissées au juriste

Les conditions portaient quinze blancs. Onze sont remplis par des propositions
de départ, écrites pour être relues et corrigées, pas pour être arrêtées. Le
bandeau de brouillon reste : rien ici n'a été vu par un juriste.

### Les prix ne sont pas dans le texte

Ils sont lus dans le catalogue — la même source que la page d'accueil et la
console. Un prix recopié dans un document contractuel est changé à un endroit
et oublié à l'autre, et c'est le contrat qui reste faux. Tant qu'une offre n'a
pas de tarif, les conditions le disent au lieu d'inventer un nombre.

La vitrine précise désormais « hors taxes, par mois » sous chaque prix. Un
« 49 € » seul laisse croire au prix payé, et les conditions disent autre chose.

### Ce qui est proposé

**Vente.** Dépassement à 0,35 € HT la minute et 0,12 € HT le SMS. Carte
bancaire et domiciliation SEPA, virement pour l'offre Équipe et les paiements
annuels. Paiement d'avance, par mois, à date anniversaire ; les dépassements
sur la facture du mois suivant. Mention de l'autoliquidation pour un
professionnel assujetti d'un autre État membre.

**Durée.** Un mois, sans engagement plus long, reconduit automatiquement,
résiliable à tout moment depuis le compte avec effet à la fin du mois payé.
Après la fin : trente jours de lecture seule pour tout exporter, suppression
dans les soixante jours, sauf obligation légale de conservation.

**Usage.** Aucun engagement chiffré de disponibilité — le service dépend
d'opérateurs téléphoniques et de fournisseurs d'IA que l'éditeur ne contrôle
pas, et un pourcentage promis sur le dos d'un tiers ne vaut rien. En échange,
un engagement qui tient : les interruptions prévues sont annoncées, et si
l'assistante tombe, l'appel suit le comportement de secours réglé par le
professionnel. Un appel n'est jamais perdu en silence.

**Suspension.** Sans préavis pour un usage illicite. Quinze jours après un
rappel resté sans effet pour un impayé. Une suspension n'est pas une
suppression : trente jours de conservation, rétablissement dès que la cause
disparaît.

**Droit.** Droit belge, tribunal de l'entreprise d'Anvers division Tongeren,
règles impératives du pays du client réservées. À confirmer par un juriste —
le texte le dit lui-même.

### Ce qui reste au juriste, et pourquoi

Quatre clauses, marquées comme telles :

- **la limitation de responsabilité** — celle qui décide jusqu'où l'éditeur
  répond d'un rendez-vous mal noté ou d'un appel manqué. Mal écrite, elle ne
  protège de rien ;
- **les pénalités de retard** — les minimums diffèrent entre la Belgique et la
  France ;
- **le droit de rétractation** — en principe écarté entre professionnels, mais
  la France l'étend à de très petites entreprises hors de leur activité
  principale. Un plombier qui achète un logiciel est le cas limite exact ;
- **le médiateur de la consommation** — obligatoire seulement en cas de vente
  à des particuliers.

### Vérifications

565 tests passent, 22 sautés. Typecheck, lint, build propres. Audit sans
constat. **Aucune migration.**

## [0.26.1] — 2026-11-27 — Le numéro de TVA

Confirmé par l'éditrice : **BE 0801.484.571**, soit le numéro d'entreprise
précédé de « BE ».

Il restait vide dans la 0.26.0 parce qu'aucun des deux actes ne le portait, et
qu'une société non assujettie n'en a pas : une mention légale ne se déduit pas
d'une habitude, même quasi générale.

Le test ne vérifie plus que le champ est vide, mais que les deux numéros
coïncident — un écart serait une faute de frappe dans une mention légale.

Reste ouverte : la région exacte de la base de données de production.

## [0.26.0] — 2026-11-27 — L'identité de l'éditeur

### Ce qui est rempli

Les mentions légales portaient sept champs vides. Six sont remplis, à partir
de deux publications au Moniteur belge — l'acte de constitution du 6 mai 2023
et l'acte du 5 avril 2024 qui nomme la gérante et fixe le siège :

- XYNO, société à responsabilité limitée de droit belge (BV/SRL) ;
- siège : Kuilenstraat 16, 3700 Tongeren ;
- numéro d'entreprise : 0801.484.571 ;
- registre : tribunal de l'entreprise d'Anvers, division Tongeren ;
- responsable de la publication : Zehra Dizer, gérante ;
- contact : contact@zelicall.com.

Le numéro d'entreprise porte une clé de contrôle — les deux derniers chiffres
valent 97 moins le reste des huit premiers modulo 97. Celui-ci la vérifie, ce
qui écarte une erreur de lecture du scan. `tests/mentions-legales.test.ts`
rejoue ce calcul à chaque `npm test`.

L'hébergement est nommé : Vercel Inc. pour le site, avec exécution à
Francfort, et Supabase, Inc. pour les données, en Union européenne.

Les mêmes faits sont repris dans la politique de confidentialité
(responsable du traitement) et dans les conditions de vente (adresse de
réclamation). Une identité écrite à deux endroits différents est une identité
qui finit par diverger.

### Ce qui reste vide, et pourquoi

**Le numéro de TVA.** Il n'apparaît dans aucun des deux actes. En Belgique il
reprend presque toujours le numéro d'entreprise précédé de « BE » — mais
« presque toujours » n'est pas une mention légale : une société non assujettie
n'en a pas. Il se vérifie sur la Banque-Carrefour des Entreprises.

**La région exacte de la base de données.** Le projet Supabase de production
n'est pas joignable depuis l'environnement de développement.

Les clauses juridiques des CGU et des CGV restent intactes : elles relèvent
d'un juriste, pas d'un acte de société.

### Le bandeau de brouillon reste

Les documents ne sont toujours pas relus par un juriste, et des champs
restent ouverts. Le bandeau tombe quand les deux conditions seront levées.

### Vérifications

560 tests passent, 22 sautés. Typecheck, lint, build propres. Audit sans
constat. **Aucune migration.**

## [0.25.0] — 2026-11-23 — Une vraie base, et quinze droits manquants

### Ce qui a changé de méthode

Jusqu'ici, les tests de ce dépôt lisaient du texte. Ils ne parlaient ni à
PostgreSQL ni à un navigateur. Trois bogues de production de suite sont passés
par ce trou : une colonne inventée, un GRANT de table oublié, un droit
d'exécution de fonction perdu — tous invisibles à cinq cents tests verts.

`scripts/base-locale.sh` monte maintenant un PostgreSQL local, y applique les
quarante-deux migrations dans l'ordre, et joue un parcours complet avec les
vrais rôles et les vraies politiques d'isolation. Aucune clé, aucun accès à
Supabase : une base jetable et des données inventées.

Il a trouvé deux défauts en une minute.

### « Le numéro n'a pas pu être attribué » — deux causes empilées

**Premièrement, le droit d'exécution.** Les migrations retirent à PUBLIC le
droit d'exécuter leurs fonctions, pour qu'un navigateur ne puisse pas les
appeler. Mais retirer à PUBLIC retire à tout le monde — y compris au rôle
serveur qui les appelle. Et rien ne le lui rendait.

Quatorze fonctions étaient dans ce cas. Treize ne s'étaient pas encore vues
parce que ces chemins n'ont jamais tourné en réel. Dont celle-ci :

> `sophie_runtime_for_number` — la fonction qui, à l'arrivée d'un appel, trouve
> l'entreprise et l'accueil à prononcer. Sans ce droit, Zeli ne peut pas
> répondre au téléphone. Pas « mal répondre » : pas répondre.

Migration **0041** : le droit est rendu au rôle serveur, pour les quatorze. Les
fonctions restent fermées au navigateur.

**Deuxièmement, la contrainte.** La table porte cette règle, et elle est juste :
un brouillon n'a pas de numéro, un devis numéroté n'est plus un brouillon. Or
le travail se faisait en deux temps — la fonction écrivait le numéro en
laissant l'état à BROUILLON, puis le serveur changeait l'état. Chaque moitié
viole la règle à elle seule. La numérotation ne pouvait donc jamais réussir.

Migration **0042** : la fonction écrit le numéro et l'état dans la même
écriture. C'est la vérité du métier — numéroter, c'est figer.

### Le client d'un devis

Il n'y avait nulle part où le mettre. Le devis acceptait un contact et un nom
depuis le premier jour, mais aucun écran ne les demandait.

La fiche porte maintenant un bloc « Client » : choisir une fiche existante, ou
taper un nom et une adresse, et donner son objet au devis. Les deux voies
coexistent — un devis qui suit un appel part d'un contact créé par Zeli, un
devis commencé sur un chantier n'a qu'un nom sur un bout de papier.

Le nom et l'adresse sont recopiés dans le devis : si la fiche change plus tard,
le devis envoyé garde ce qui y était écrit.

### L'audit apprend deux familles de plus

`scripts/audit.mjs` en relève neuf, dont les deux ajoutées aujourd'hui :

- une colonne demandée par une requête et absente des migrations ;
- **une fonction appelée par le serveur dont le droit a été retiré à PUBLIC
  sans être rendu au rôle appelant.**

La seconde ne se déclenche que si un `revoke … from public` existe : sans lui,
le droit par défaut suffit, et exiger un GRANT produirait sept fausses alertes.
C'est la base locale qui a tranché, pas une supposition.

### Un droit refusé se lit en français

« permission denied for table quotes » partait tel quel à l'écran.
`messageErreurBase` traite désormais un droit manquant comme une colonne
manquante : l'artisan lit que le service n'est pas complètement installé et
qu'il n'a rien à corriger ; l'administrateur lit le nom du fichier.

### Vérifications

555 tests passent, 22 sautés. Typecheck, lint, build propres. Audit sans
constat. Parcours complet rejoué sur une vraie base : totaux calculés par la
base, numérotation réussie, isolation vérifiée.

**Deux migrations à appliquer : 0041 et 0042.**

## [0.24.0] — 2026-11-23 — Une colonne inventée, et l'audit qui l'attrape

### « Cette page n'existe pas » sur un devis qui existait

Le devis se créait, l'adresse de sa fiche s'ouvrait, et la page répondait 404.

La requête demandait `contacts(id, display_name)`. Cette colonne n'a jamais
existé : la table `contacts` nomme son client `full_name` et son entreprise
`company_name`. PostgREST répondait « colonne inexistante », `lireDevis`
rendait `null` sans regarder l'erreur, et la page traduisait ce `null` en
« cette page n'existe pas ».

Trois défauts empilés, corrigés séparément :

1. **La colonne.** Les requêtes demandent maintenant `full_name`,
   `company_name` et `phone`, et le nom affiché est construit par
   `contactLabel`, le helper qui servait déjà aux prospects.
2. **L'erreur avalée.** `lireDevis` et `listerDevis` rendent la raison de
   l'échec, pas seulement une absence. Un devis absent reste un 404 ; une
   lecture qui échoue affiche ce qui s'est passé.
3. **Le message.** La liste ne dit plus à l'artisan d'appliquer une migration.
   Elle passe par `messageErreurBase`, qui parle d'installation incomplète à
   l'artisan et nomme le fichier à l'administrateur.

Le même défaut touchait la liste des tâches : `tasks-query.ts` demandait la
même colonne inexistante. Une tâche rattachée à un contact ne s'affichait pas.

### `scripts/audit.mjs` — l'audit tourne avec les tests

Les tests ne parlent ni à PostgreSQL ni à un navigateur : ils ne pouvaient pas
voir ce défaut. L'audit compare le code au SQL des migrations et relève huit
familles de défauts :

1. une table utilisée par le code mais absente des migrations ;
2. une table écrite avec une session utilisateur mais sans GRANT ;
3. RLS sans politique, ou politique sans RLS ;
4. un `throw` dans un fichier d'actions serveur — l'écran blanc ;
5. un champ texte pré-rempli dans un formulaire d'action serveur ;
6. un lien interne qui ne mène nulle part ;
7. un écran privé sans garde d'authentification ;
8. **une colonne demandée par une requête et absente des migrations.**

`tests/audit.test.ts` le lance avec `npm test`. Un défaut bloquant fait échouer
la suite.

### Les champs ne se vident plus après un échec

React vide un formulaire après une action serveur : un champ non contrôlé perd
ce qui a été tapé à chaque échec d'enregistrement. Le composant
`InputMemoire` / `TextareaMemoire` garde sa valeur lui-même. Appliqué aux
réglages du site, au compte, aux métiers, aux offres, à la durée de
conservation des enregistrements et à la priorité d'une page.

### Vérifications

536 tests passent, 22 sautés. Typecheck, lint et build propres. Audit sans
constat. **Aucune migration nouvelle : ce correctif est entièrement dans le
code.**

## [0.23.4] — 2026-11-23 — Les droits de table manquaient sur les devis

### « permission denied for table quotes »

La migration 0039 a créé les tables, posé leurs politiques d'isolation, et
oublié les GRANT. La table existait, ses règles étaient justes, et personne ne
pouvait y écrire.

Ce projet tient deux verrous séparés depuis la migration 0012 : le GRANT dit
si un rôle a le **droit** de toucher la table, la politique dit **quelles
lignes** il voit. Sans GRANT, PostgreSQL refuse avant même de regarder les
politiques.

La migration 0031 avait bien posé des privilèges par défaut — mais pour en
**retirer**, pas pour en accorder. Rien n'est donc accordé automatiquement, et
c'est voulu : une table nouvelle reste fermée tant que personne ne s'est posé
la question. Cette fois, personne ne se l'est posée.

### Migration 0040

`select, insert, update, delete` sur `quotes` et `quote_lines`, pour
`authenticated` seulement. `anon` ne reçoit rien : un visiteur non connecté
n'a aucune raison de voir un devis. Ni TRUNCATE, ni REFERENCES, ni TRIGGER.

### Un test pour la prochaine fois

Quatre tests nouveaux, dont un qui vérifie que **toute table écrite avec le
client de session possède un GRANT dans une migration**. Les tables passant
par le service role en sont exemptées — il contourne les droits.

C'est exactement le contrôle qui manquait : la 0039 passait tous les tests
d'isolation, parce qu'ils vérifiaient les politiques et pas les droits.

### Vérifié

556 tests (534 passants, 22 ignorés), typecheck, lint, build.

## [0.23.3] — 2026-11-23 — Le message parlait mal, et il parlait à la mauvaise personne

### « Le nom de l'assistante n'existe pas »

C'est ce que l'écran disait à un artisan qui venait de taper « Sophie ». Lu
ainsi, cela signifie que son prénom a été refusé. En réalité, ce qui manquait
était la colonne en base où le ranger.

Zehra l'a signalé, et elle avait raison : un message qui désigne la saisie
alors que le problème est ailleurs envoie chercher l'erreur au mauvais
endroit.

La tournure met maintenant l'absence du côté de la base — « il lui manque
l'emplacement prévu pour le nom de l'assistante » — et commence par « la
saisie est correcte ». Un test interdit la formulation d'origine, pour les
deux publics.

### Un artisan n'a pas à appliquer une migration

Le deuxième défaut, plus grave. Le message technique partait à **tout le
monde**, y compris à un artisan qui n'a aucun accès à la base de données. On
lui demandait de réparer, dans un outil qu'il ne connaît pas, une erreur qui
n'est pas la sienne.

Deux messages selon qui regarde :

- **l'artisan** : « Ce que vous avez saisi est correct, mais l'enregistrement
  a échoué : le service n'est pas complètement installé. Prévenez-nous, il n'y
  a rien à corriger de votre côté. » Ni migration, ni Supabase, ni SQL, ni
  colonne ;
- **l'administrateur de la plateforme** : le nom exact du fichier à appliquer.

La distinction passe par `is_platform_admin`, lu seulement quand une écriture
a déjà échoué. En cas de doute, c'est le message discret qui sort : il ne
révèle rien de notre installation.

### Vérifié

552 tests (530 passants, 22 ignorés), typecheck, lint, build. Cinq nouveaux,
dont un qui vérifie que le message de l'artisan ne contient ni « migration »,
ni « Supabase », ni « SQL », ni « colonne ».

## [0.23.2] — 2026-11-23 — Les erreurs disent enfin ce qui ne va pas

### Le vrai problème était toujours le même

Trois écrans différents affichaient trois messages inutiles — « Réessayez »,
« Application error », « Aucun devis » — pour une seule et même cause : une
migration non appliquée.

Réessayer ne répare jamais une colonne manquante. Le mot invite à refaire
exactement ce qui vient d'échouer.

### Un traducteur, pas trois rustines

`src/lib/db/erreurs.ts` fait le lien entre ce qui manque en base et le fichier
à coller dans l'éditeur SQL. Quand PostgreSQL dit que
`assistant_name_source` n'existe pas, l'écran dit : appliquez
`0038_assistante_zeli`.

Sept migrations sont répertoriées. Un test vérifie qu'aucune ne manque à
l'appel, pour que le prochain oubli se voie à la compilation et non chez
l'utilisateur.

Les erreurs qui **ne sont pas** des absences restent lisibles telles quelles —
une contrainte violée, un droit refusé. Les masquer derrière « Réessayez »
ferait perdre la seule information disponible.

Appliqué dans les trois écrans qui écrivent : l'étape Zeli de l'inscription,
l'accueil téléphonique, les devis.

### Les formulaires ne mangent plus ce qu'on tape

React remet un formulaire à zéro après une action serveur. Les champs
remplis par `defaultValue` étaient donc effacés à chaque échec : on retapait
son texte pour se heurter à la même erreur, puisque la cause n'avait pas
bougé.

Quatre champs passés en pilotage : la phrase d'accueil et les consignes de
Zeli, le numéro de transfert, le métier personnalisé. Un test refuse désormais
tout champ texte en `defaultValue` dans l'inscription.

### Vérifié

547 tests (525 passants, 22 ignorés), typecheck, lint, build. Treize nouveaux.

## [0.23.1] — 2026-11-23 — Deux corrections

### La connexion renvoyait sur la page commerciale

`signIn` finissait par `redirect("/")`. C'était juste jusqu'à la 0.21.0, où
« / » était le tableau de bord. Depuis que la page d'accueil publique existe,
un artisan qui venait de saisir son mot de passe se retrouvait devant
« Essayer Zeli ».

La page d'accueil a remplacé l'ancien comportement et personne n'a mis la
connexion à jour. C'est ma régression.

Deux choses corrigées plutôt qu'une : la connexion mène maintenant à `/app`,
et elle respecte `suite`, le paramètre que le middleware pose quand il
intercepte quelqu'un qui n'est pas connecté. Avant, ce paramètre était écrit
puis ignoré : la personne qui cliquait sur un lien vers un devis se
reconnectait et atterrissait ailleurs.

`suite` arrive dans l'adresse de la page, donc n'importe qui peut forger le
lien. Seuls les chemins internes sont acceptés : une valeur commençant par
`//`, contenant un schéma ou un antislash renvoie sur `/app`. Sans ce filtre,
un lien portant notre nom de domaine pourrait déposer quelqu'un sur un faux
site juste après la saisie de son mot de passe. Sept pièges sont couverts par
un test.

### Créer un devis donnait une page blanche

`creerDevis` levait une exception en cas d'échec. Une exception dans une
action serveur ne remonte pas à l'écran : Next affiche sa page « Application
error » avec un numéro. L'artisan voyait un écran blanc sans savoir quoi
faire.

L'action rend maintenant un message, affiché sous le bouton. Et le message le
plus fréquent est nommé : quand PostgreSQL répond `42P01`, « relation
inexistante », l'écran dit que la migration `0039_devis` n'est pas appliquée,
au lieu de montrer du jargon anglais.

La liste distingue aussi les deux situations. Avant, une table absente
donnait « Aucun devis pour l'instant » — on aurait cherché l'erreur dans son
propre travail.

### Vérifié

534 tests (512 passants, 22 ignorés), typecheck, lint, build. Neuf nouveaux.

## [0.23.0] — 2026-11-19 — Les devis (phase 9.1)

### Pourquoi maintenant

C'est la seule partie du produit qui pouvait avancer sans numéro de téléphone,
sans clé d'IA et sans compte SMS. Tout le reste attend un vrai appel.

Et c'est la suite logique de ce que Zeli fait déjà : elle reconnaît une demande
de devis, note le nom, l'adresse et le problème. Jusqu'ici, l'artisan devait
ensuite tout retaper ailleurs.

### Ce qui est livré

Un écran **Devis**, dans le menu Plus. Créer un devis, ajouter des lignes
(désignation, quantité, unité, prix unitaire, TVA), voir le total se calculer
pendant la saisie, figer, puis marquer accepté ou refusé.

Les services de l'entreprise peuvent porter un prix de devis : choisir un
service pré-remplit le libellé et le prix, tous deux modifiables.

### L'argent

Tout en centimes entiers, jamais en nombre à virgule. L'arrondi se fait par
ligne, comme en comptabilité : le client additionne ce qu'il voit.

La TVA est **par ligne**. En Belgique un même chantier mêle couramment 6 % et
21 % ; un taux unique obligerait à faire deux devis.

Les totaux sont recalculés **en base, par déclencheur**. Le formulaire n'envoie
jamais de total — ce serait laisser le navigateur choisir ce qui est facturé.
La fiche compare les deux et affiche un bandeau si elles divergent, au lieu de
le cacher.

### Un devis figé ne bouge plus

Une fois numéroté, ses lignes sont refusées par la base. Sinon l'entreprise
détient une version et le client une autre, sans que rien ne le signale.

Le numéro est attribué à l'envoi, pas à la création : un brouillon abandonné
laisserait un trou dans la série. Deux envois simultanés dans la même
entreprise ne peuvent pas prendre le même numéro.

### Le bouton dit ce qu'il fait

Il affiche « Figer et numéroter », pas « Envoyer au client ». À cette étape
rien ne part chez le client — le lien public et le PDF sont l'étape 9.3. Un
bouton qui annoncerait un envoi sans envoyer serait décoratif.

### Les factures : non, et pas « plus tard »

Décision prise et écrite (ADR-055). Depuis le 1er janvier 2026, une entreprise
assujettie à la TVA en Belgique doit émettre des factures électroniques
structurées pour ses clients professionnels : réseau Peppol, format structuré,
numérotation opposable, archivage de dix ans. C'est un logiciel de
comptabilité, pas une fonction de secrétaire téléphonique.

L'écran des devis le dit au professionnel, pour qu'il ne cherche pas.

### Zeli ne voit rien de tout ça

Le prix de devis d'un service n'est lu par aucun outil vocal, et aucun outil
vocal ne touche aux devis. Zeli n'énonce que `price_indication`, le texte libre
écrit par l'entreprise — la règle de la section 9 reste entière. Deux tests le
vérifient.

### Vérifié

525 tests (503 passants, 22 ignorés), typecheck, lint, build. Vingt-six
nouveaux : la virgule flottante qui ne dérape pas, le total égal à la somme des
lignes affichées, deux taux de TVA séparés, les totaux jamais reçus du
navigateur, le devis figé que la base refuse de modifier, la numérotation sans
trou et sans collision, l'isolation entre entreprises, et l'absence totale de
devis dans les outils vocaux.

### Migration

`0039_devis` — les deux tables, la numérotation, le recalcul des totaux, le
verrou après envoi, l'isolation. **À appliquer**, avec les six autres en
attente.

### Ce qui reste dans la phase 9

**9.2** les écrans avancés : créer un devis directement depuis un appel ou un
prospect. **9.3** l'envoi : lien public à jeton, page de consultation,
acceptation par le client, PDF. **9.4** les relances avant échéance.

## [0.22.0] — 2026-11-06 — Zeli, et dix illustrations

### Les deux noms sont séparés

**Zelicall** est la plateforme. **Zeli** est l'assistante. Ils étaient confondus
sous « Sophie IA », ce qui empêchait de parler de l'une sans parler de l'autre.

317 lignes réécrites dans 101 fichiers. Les identifiants techniques ne bougent
pas : la table `sophie_configurations`, la fonction
`sophie_runtime_for_number`, les dossiers `lib/sophie` et `/app/sophie`, les
routes. Les renommer casserait la base, les types générés et l'historique des
migrations, pour un nom que personne ne voit. Un test vérifie qu'aucune
mention **visible** ne subsiste, et laisse passer les identifiants.

### Les noms déjà choisis ne sont pas écrasés

C'est le point délicat. Une entreprise qui a appelé son assistante « Camille »
la garde. Mais celles qui portent « Sophie » parce que c'était le défaut
doivent être renommées — et la base ne distinguait pas les deux cas.

La migration `0038` ajoute une colonne `assistant_name_source`. Elle marque
comme **choisi** tout nom qui n'a jamais été un défaut du produit, et tout
compte passé par l'écran d'accueil — `greeting_updated_at` le prouve. Seul le
reste est renommé.

**Une limite, que je préfère écrire :** une entreprise qui aurait tapé
« Sophie » pendant l'onboarding, avant l'existence de l'écran d'accueil, est
indiscernable d'un défaut hérité. Elle sera renommée. Aucune donnée en base ne
permet de le savoir. La colonne ajoutée empêche que le cas se reproduise : à
partir de maintenant, tout nom enregistré depuis un formulaire est marqué
comme choisi, définitivement.

### Dix illustrations

`public/illustrations/`, 60 ko au total pour les dix.

- `probleme-appel-manque` — un artisan sous un évier, les mains prises, le
  téléphone qui sonne et les appels déjà manqués qui s'empilent ;
- `etape-1-repond`, `etape-2-comprend`, `etape-3-agenda`, `etape-4-valide` —
  quatre vignettes de même facture, une par étape ;
- `demonstration-appel` — l'appel de bout en bout, du combiné au rendez-vous ;
- `metiers-outils` — les outils de six métiers ;
- `integrations-connexions` — Zelicall relié à ses quatre services ;
- `garanties-controle` — le bouclier et l'interrupteur de validation ;
- `cta-sereinite` — l'artisan tranquille, le téléphone qui a tout traité.

Elles forment une famille : même palette, même lumière venant d'en haut à
gauche, mêmes ombres au sol, mêmes animations.

**Une tentative abandonnée en route.** J'ai d'abord écrit un générateur de
géométrie isométrique. Le résultat, vu à l'écran, était illisible : des
volumes trop petits qui ne racontaient rien. Je l'ai jeté et tout redessiné à
la main. Je le dis parce que le fichier n'est pas dans la livraison et que
c'est une demi-journée de travail qui n'apparaît nulle part.

### Comment elles sont chargées

En fichiers, pas dans la page. Le hero reste écrit dans le HTML — c'est le
plus grand élément du premier écran, donc celui que Google chronomètre. Les
autres sont sous la ligne de flottaison : en fichiers, elles se chargent à
l'approche et restent en cache d'une visite à l'autre.

Chaque fichier porte ses propres animations **et** sa propre règle
`prefers-reduced-motion` : une image chargée par une balise `img` n'hérite
d'aucune feuille de style de la page, donc la préférence serait ignorée
précisément là où ça bouge. Un test le vérifie fichier par fichier.

### La page alterne

Problème : cartes à gauche, illustration à droite. Garanties : l'inverse.
Démonstration, métiers et intégrations : composition pleine largeur. Appel
final : deux colonnes. Une page qui répète la même disposition se lit comme un
formulaire.

### Vérifié

498 tests (476 passants, 22 ignorés), typecheck, lint, build. Dix-sept
nouveaux : aucune mention visible de l'ancien nom nulle part, la migration
incapable d'écraser un nom choisi, les tables non renommées, aucune URL
publique changée, chaque illustration sans script ni ressource externe, titrée,
sous 24 ko, et respectant la réduction d'animations.

Vérifié aussi dans un navigateur, sur 1440 px et sur iPhone 13 : aucun
débordement horizontal, aucun bloc resté invisible.

### À faire de votre côté

Appliquer la migration `0038`, et **changer le nom de l'assistant chez Vapi**.
Le texte de l'accueil vient de notre base depuis la 0.20.0, mais si l'assistant
enregistré chez eux s'appelle encore « Sophie », ce nom apparaît dans leur
tableau de bord et dans leurs journaux. Détail dans `OWNER_ACTION_PLAN.md`,
étape B4c.

## [0.21.0] — 2026-11-06 — La page d'accueil, refaite

### Le hero

Illustration dessinée en SVG : un téléphone, un appel entrant, la voix qui
répond, le créneau d'agenda, la carte de rendez-vous à valider, le SMS de
confirmation. Chaque pièce est une étape réelle du produit — pas un robot
humanoïde qui ne dit rien de ce que Sophie fait.

**Je n'ai pas généré d'image de synthèse** : mon environnement ne le permet
pas, et annoncer un rendu 3D que je n'ai pas fabriqué aurait été un mensonge.
Le SVG se défend mieux de toute façon : il est dans le HTML, donc aucune
requête réseau à attendre pour l'élément le plus large de l'écran — celui que
Google chronomètre — et aucun saut de mise en page possible.

### Onze sections

Hero, le problème, comment ça marche, démonstration, ce que ça change, les
métiers, les garde-fous, les intégrations, l'accès, les questions, l'appel
final.

La démonstration montre un échange complet, de la sonnerie au SMS, et porte un
bandeau : **exemple illustratif, pas l'enregistrement d'un vrai appel**.

Les intégrations distinguent ce qui marche de ce qui est prévu. WhatsApp et
Outlook sont marqués « à venir », parce qu'ils ne sont pas développés.

### Les prix viennent de la base, ou rien

La section Accès lit les offres marquées publiques. Un prix ne s'affiche que
s'il est renseigné ; sinon « Tarif à venir ». Aucune offre publique
aujourd'hui, donc la section propose la création de compte et dit que les
tarifs ne sont pas fixés — plutôt qu'un chiffre qu'il faudrait démentir.

### Animations

Apparition progressive des blocs, flottement des pièces de l'illustration,
ondes de voix, survols. **Tout en CSS, aucune bibliothèque** : framer-motion
aurait pesé une cinquantaine de kilo-octets sur la page où la vitesse se paie
en visiteurs perdus. Un test interdit d'en ajouter une.

L'apparition ne peut pas effacer du contenu : les blocs sont visibles par
défaut, seuls ceux encore sous l'écran sont masqués, et un filet de cinq
secondes les révèle si l'observateur reste muet. C'est un défaut que j'ai
trouvé en prenant la capture d'écran : en sautant d'un coup au bas de la page,
la moitié des sections restaient vides.

### Pied de page et pages légales

Quatre colonnes, et cinq documents créés : mentions légales, confidentialité,
conditions d'utilisation, conditions de vente, cookies.

Ce sont des **brouillons**, et chacun le dit en haut de page, dans un bandeau
non refermable. Les champs que je ne peux pas connaître — raison sociale,
adresse, numéro d'entreprise, TVA, hébergeur — apparaissent en jaune comme
« [À COMPLÉTER] ». Un blanc se voit ; une valeur plausible se recopie.

Ils sont **hors indexation et hors plan du site**. Des conditions de vente
trouvées dans Google sont lues comme les conditions en vigueur, et un client
pourrait s'en prévaloir. Deux cases à cocher en console les ouvriront le jour
où un juriste les aura relues.

### Correction : une promesse qui n'était pas tenue

La page cookies annonce que le signal « ne pas me suivre » du navigateur est
respecté. Il ne l'était pas. `DNT: 1` et `Sec-GPC: 1` interrompent maintenant
la mesure avant toute lecture.

### Vérification juridique

L'affirmation sur l'obligation d'annoncer qu'on parle à une machine a été
vérifiée : l'article 50 du règlement européen sur l'IA s'applique depuis le
2 août 2026 et **n'a pas été reporté** par le paquet « omnibus numérique »,
qui n'a décalé que les règles sur les systèmes à haut risque. La formulation
sur l'enregistrement des appels reste prudente et renvoie à une validation par
pays.

### Vérifié

481 tests (459 passants, 22 ignorés), typecheck, lint, build. Vingt-cinq tests
nouveaux : aucun témoignage, aucune statistique, aucun prix en dur, aucune
identité d'entreprise inventée, la démonstration annoncée comme exemple,
l'animation incapable d'effacer un bloc, le titre avant l'illustration sur
téléphone, chaque ancre du menu existante, le refus de suivi respecté.

Vérifié aussi dans un vrai navigateur, sur 1440 px et sur iPhone 13 : 18 liens
testés et aucun mort, aucun débordement horizontal, un seul `h1`, aucune image
sans alternative, données structurées valides.

### Migration

`0037_pages_legales` — les cinq pages entrent dans le référencement, fermées.

## [0.20.0] — 2026-11-05 — Sophie décroche au nom de l'entreprise appelée

### Ce qui changeait de place

Un seul assistant servait toutes les entreprises, avec une première phrase
fixe. Un client qui appelait « Martin Plomberie » n'entendait pas « Martin
Plomberie ». Et la seule façon de changer cette phrase était de la modifier à
la main chez le fournisseur vocal — pour tout le monde en même temps.

### L'accueil appartient maintenant à chaque entreprise

> « Martin Plomberie, bonjour. Je suis Sophie, votre assistante virtuelle.
> Comment puis-je vous aider ? »

Le nom de l'entreprise d'abord. C'est ainsi que décroche une vraie secrétaire,
et cela répond tout de suite à la question que se pose l'appelant : ai-je
composé le bon numéro ?

Nouvel écran `/app/sophie/accueil` :

- le **nom de l'assistante** — Sophie, Léa, Camille, ce que vous voulez ;
- le **nom tel qu'il se prononce**, distinct de la raison sociale : on ne dit
  pas « SRL » au téléphone ;
- la **formule d'accueil**, avec les variables `{entreprise}`, `{assistante}`,
  `{metier}`, `{moment}` ;
- des **formules différentes** le matin, le soir, et hors horaires ;
- la **place de l'annonce d'enregistrement** : avant ou après l'accueil.

L'aperçu montre la phrase complète, chronométrée, et bascule entre matin,
après-midi et soir. Il appelle **la même fonction que le serveur** au moment où
le téléphone sonne : un aperçu qui recomposerait la phrase de son côté
finirait par montrer autre chose que ce qui est dit.

### Sans redéploiement

La phrase est lue en base **à chaque appel**. Vous l'enregistrez, le prochain
appel l'utilise.

Techniquement : le fournisseur vocal demande qui décroche
(`assistant-request`), et la nouvelle route `/api/voice/assistant` répond avec
les mots de l'organisation du numéro appelé. L'assistant enregistré garde ses
quatorze outils ; on ne remplace que les mots (ADR-046).

### Quand on ne sait pas, Sophie ne parle pas

Numéro inconnu, organisation supprimée, Sophie éteinte, aucun assistant
déclaré : quatre refus, quatre phrases, et **aucune ne nomme d'entreprise**. À
ce stade on ne sait pas laquelle — c'est la raison du refus. Aucun repli sur
une organisation « probable » n'existe dans ce chemin.

### Ce que l'écran ne peut pas retirer

**Dire que c'est une machine.** Si votre formule l'oublie, la phrase « Je suis
une assistante virtuelle. » est ajoutée automatiquement, et l'écran le dit.
Obligation européenne depuis le 2 août 2026. La garantie est placée dans le
composeur, pas dans le formulaire : c'est le seul point par lequel passent
toutes les phrases, y compris celles écrites avant aujourd'hui (ADR-047).

**Annoncer l'enregistrement**, quand les appels sont enregistrés. Vous
choisissez où la phrase tombe, pas si elle est dite. Elle disparaît d'elle-même
si vous arrêtez l'enregistrement.

### Correction au passage

Le nettoyage de la phrase supprimait l'espace avant « ? » et « ! ». En
français, cette espace existe. L'aperçu affichait « vous aider? », et l'artisan
aurait corrigé à la main en croyant à sa propre faute.

### Migration

`0036_accueil_personnalise` — colonnes d'accueil sur `sophie_configurations`,
et la fonction `sophie_runtime_for_number` qui rend toute la configuration en
un seul aller-retour. **À appliquer**, comme 0033, 0034 et 0035.

### Vérifié automatiquement

456 tests (434 passants, 22 ignorés faute de base de test locale), typecheck,
lint, build. Trente-cinq tests nouveaux : deux entreprises donnent deux
phrases, deux noms d'assistante sont respectés, une formule modifiée change ce
qui est dit, une configuration absente donne quand même un accueil correct, la
mention d'IA est ajoutée quand elle manque et pas dupliquée quand elle est là,
l'annonce légale se place des deux côtés et disparaît quand elle n'est pas due,
le fuseau de l'entreprise décide de « bonjour » ou « bonsoir », un numéro
inconnu ne nomme aucune entreprise, la fonction de résolution est refusée au
navigateur, et la phrase renvoyée au fournisseur est bien celle de la
configuration — par les deux chemins.

Quatre tests d'isolation en plus sur base réelle : deux organisations, deux
numéros, deux accueils, et aucune fuite entre les deux.

### Ce qui demande encore un vrai appel

**Que le fournisseur honore la surcharge.** Les tests prouvent que nous
envoyons la bonne phrase ; ils ne prouvent pas que Vapi la prononce. C'est
pourquoi la phrase part par deux chemins. Un seul appel réel le confirmera.

**Le réglage de l'assistant chez Vapi** : première phrase `{{premierMessage}}`,
adresse serveur `/api/voice/assistant`, numéro laissé sans assistant fixe.
Détail dans `OWNER_ACTION_PLAN.md`, étape B4b.

## [0.19.1] — 2026-11-05 — Le navigateur remplissait les cases à notre place

Chrome ignorait `autocomplete="off"` sur l'écran Intégrations. Il a rempli « Identifiant de
l'assistant », « Expéditeur » et « Identifiant client OAuth » avec l'adresse e-mail du
compte, et les cases à secret avec un mot de passe enregistré.

Aucun de ces champs n'attend une adresse e-mail. Un clic sur Enregistrer aurait rangé un
mot de passe personnel comme clé API — chiffré, mais faux, et le test de connexion aurait
échoué sans dire pourquoi.

`autocomplete="new-password"`, que Chrome respecte, plus les marqueurs que lisent 1Password
et LastPass.

## [0.19.0] — 2026-11-05 — Search Console connecté, et le référencement page par page

### Google Search Console

Le bouton existe et il connecte réellement. `/admin/seo` → **Connecter Search Console**.

L'autorisation demandée est `webmasters.readonly` : lecture seule sur les propriétés
Search Console, rien d'autre. Elle réutilise les identifiants OAuth déjà saisis pour
l'agenda — un seul client Google à entretenir.

Le jeton de rafraîchissement est chiffré avant d'entrer en base, dans une table sans
aucune permission de lecture. Le jeton d'accès, lui, n'est jamais stocké : il vit une
heure et se redemande.

Une fois connecté, l'écran affiche ce que Google rapporte : clics, impressions, position
moyenne, les dix requêtes qui amènent du monde, les dix pages qui ressortent. La fenêtre
s'arrête **trois jours avant aujourd'hui**, parce que Google ne publie rien avant : sans
ce décalage, chaque consultation afficherait zéro et ressemblerait à une panne.

Ce que cette connexion ne fait pas, et le dit : elle ne vérifie pas la propriété du
domaine et ne dépose pas le plan du site. Ces deux gestes se font une fois, à la main,
chez Google, et demandent un accès au DNS.

### Référencement page par page

Titre, description, priorité, et trois interrupteurs — page active, indexable, dans le
plan du site — pour chaque page publique. Champs laissés vides : la valeur du site est
reprise. C'est le cas normal ; recopier le même titre partout obligerait à repasser
partout pour une correction.

Le chemin n'est pas un champ libre. Deux verrous : la liste des pages que le code rend
réellement, et une contrainte de la table qui refuse tout chemin commençant par `/app`,
`/admin`, `/api`, `/auth`, `/onboarding`, `/rdv`, `/invitation`. Un plan du site qui
annoncerait une page privée serait une page privée découverte ; un plan qui annoncerait
une adresse en 404 mettrait des semaines à sortir de Search Console.

Une page marquée non indexable le reste même si le site est indexable : les deux
conditions sont nécessaires, jamais une seule.

### Image de partage

Elle se téléverse, et n'est plus une adresse à saisir. Une image hébergée ailleurs
disparaît un jour sans prévenir, et tous les liens déjà partagés perdent leur aperçu en
silence.

PNG, JPEG ou WebP, 2 Mo maximum, vérifiés côté serveur **et** par le bucket. Le nom du
fichier envoyé par le navigateur est ignoré : un nom venant du client est une adresse
qu'il contrôle. Chaque envoi porte un nom neuf, parce que les caches des réseaux sociaux
gardent longtemps une même adresse. L'image s'applique à tout le site, ou à une seule
page.

### Correction : les réglages n'atteignaient pas le site

L'écran Paramètres annonçait « ces valeurs s'appliquent d'ici une minute, sans
redéploiement ». C'était faux. La page d'accueil, `robots.txt` et `sitemap.xml` étaient
prérendus au moment du build : le formulaire écrivait bien en base, et le site continuait
d'afficher les valeurs figées du dernier déploiement.

`export const revalidate = 60` sur les trois. La page reste servie en statique, donc
rapide, et le réglage arrive dans la minute. Les actions d'administration demandent en
plus une revalidation immédiate du chemin concerné.

### Migration

`0035_seo_pages` — table `seo_pages`, contrainte de chemin public, bucket
`public-assets`. **À appliquer**, comme 0033 et 0034.

### Vérifié

415 tests (397 passants, 18 ignorés faute de base de test locale), typecheck, lint, build.
Dix-huit tests nouveaux : portée en lecture seule, jeton chiffré et non exposé, état
d'autorisation signé et borné à dix minutes, garde administrateur de plateforme sur les
deux routes, décalage de trois jours, double verrou sur les chemins, chemin de fichier non
choisi par le navigateur, et le fait que les réglages ne sont pas figés au build.

### À faire de votre côté

Ajouter la portée `https://www.googleapis.com/auth/webmasters.readonly` à votre client
OAuth Google, et déclarer l'adresse de retour
`https://zelicall.com/api/integrations/search-console/callback`. Détail dans
`docs/OWNER_ACTION_PLAN.md`, section D.

## [0.18.1] — 2026-11-05 — Un trait qui ne voulait rien dire

Les cartes sans champ ni bouton — Transcription, Opérateur téléphonique — dessinaient
quand même le trait de séparation du formulaire. Un trait suivi de rien laisse croire
qu'un élément a raté son chargement.

Le bloc ne se dessine plus que lorsqu'il contient quelque chose.

## [0.18.0] — 2026-11-05 — La console configure au lieu de constater

### Le problème

Les écrans d'administration disaient ce qui manquait sans permettre de le fournir.
« Variables manquantes : AI_PROVIDER, AI_API_KEY » — et pour y répondre, il fallait
ouvrir Vercel, éditer une variable, relancer un déploiement, attendre. Pour quelqu'un
qui n'écrit pas de code, cela revient à ne pas pouvoir administrer son produit.

### Les clés se saisissent depuis la console

`/admin/integrations`. Chaque fournisseur a son formulaire, en français : « Clé API » et
non `AI_API_KEY`, avec une phrase qui dit à quoi elle sert. Le nom technique reste, dans
un repli, parce qu'on en a besoin pour retrouver la variable sur Vercel.

**Les secrets sont chiffrés en AES-256-GCM** avant d'entrer en base, avec la clé maîtresse
qui reste dans l'environnement — la base ne détient jamais de quoi se déchiffrer
elle-même. La table n'a **aucune policy de lecture et aucun GRANT** : même le super
administrateur ne peut pas lire une clé. L'écran affiche une empreinte salée et les
quatre derniers caractères, assez pour reconnaître la bonne clé dans le tableau de bord
du fournisseur, inutile pour s'en servir.

Un champ secret laissé vide **conserve** la valeur existante : c'est le seul comportement
qui permette de corriger un réglage voisin sans ressaisir une clé qu'on n'a plus sous la
main. Le retrait a son propre bouton, qui dit ce qu'il fait.

### Trois clés ne seront jamais réglables ici

Celle qui lit toute la base, celle qui déchiffre cette table, celle qui ouvre les travaux
planifiés. **La raison est mécanique, pas prudentielle** : la clé qui déchiffre les
secrets ne peut pas être rangée avec eux, et la clé qui lit la base ne peut pas être lue
depuis la base. Un test refuse qu'elles apparaissent dans le catalogue (ADR-041).

### Appliqué sans redéploiement

Les adaptateurs lisent désormais une couche de configuration : **la base d'abord,
l'environnement ensuite**. La base l'emporte parce que c'est la seule des deux qu'on peut
changer sans redéployer ; l'environnement reste comme filet, et permet de reprendre la
main depuis Vercel si la console devient inaccessible.

Le cache est d'une minute. Sur Vercel, chaque instance a sa propre mémoire : une
modification se propage donc en une minute au plus. L'écran dit *d'ici une minute* —
promettre l'instantané serait faux dès qu'il y a deux instances.

### Tester une connexion

Un bouton par fournisseur, et chaque test est **une lecture** : liste des assistants chez
le fournisseur vocal, fiche du compte chez l'opérateur SMS, comptage des entreprises en
base, reconnaissance de l'application chez Google. Aucun n'envoie de SMS ni ne passe
d'appel. Le seul qui consomme est celui de l'IA — quelques centièmes de centime — avec
une fausse transcription de trois lignes écrite dans le code : **jamais celle d'un vrai
client**.

Chaque test dit **ce qu'il prouve** : identifiants valides et service joignable. Pas
qu'une opération métier réussira. Cinq choses se confondent sous « ça marche », et les
mélanger fait croire à un produit prêt.

Le résultat s'écrit dans `integration_checks` : le test donne donc à l'écran de santé une
preuve datée.

### Corrigé : « Jamais exercé » était un faux diagnostic

Supabase et Google Agenda affichaient « Jamais exercé » alors que l'un fait tourner
l'application pendant qu'on lit l'écran et que l'autre a été vérifié en octobre. Ni l'un
ni l'autre n'écrivait de trace à l'époque : l'absence d'historique est une absence de
mesure, pas un diagnostic.

L'état s'appelle maintenant **« Historique non disponible »**, et l'action propose le test
qui produira la preuve.

### Le référencement se règle, et le réglage sert

`/admin/parametres` : nom du site, titre, description, adresse canonique, langue, image de
partage, adresses de contact. Avec un aperçu du résultat de recherche et un compteur qui
dit quand Google coupera.

Ces valeurs sont lues par `generateMetadata`, par `robots.txt` et par le plan du site :
elles arrivent réellement dans le `<head>`. Un test le vérifie — un formulaire qui
écrirait en base sans que le rendu change serait une interface décorative.

**L'indexation n'a volontairement pas de bouton.** Elle suit l'environnement. Un
interrupteur qui ferait indexer une préversion mettrait deux sites en concurrence sur les
mêmes mots, et c'est Google qui choisirait lequel montrer.

**Changer l'adresse canonique ne déplace pas le site.** Le formulaire écrit une adresse ;
il ne crée ni DNS, ni domaine Vercel, ni adresse de retour OAuth. Si la canonique ne
correspond pas au domaine servi, l'écran le dit au moment de l'enregistrement.

### Aussi
- La mesure de fréquentation s'active et se désactive depuis la console.
- Les fournisseurs sans adaptateur — opérateur téléphonique, e-mail, paiement —
  apparaissent marqués indisponibles, **avec la raison**. Les cacher laisserait croire
  qu'ils n'existent pas ; leur donner un formulaire laisserait croire qu'ils
  fonctionnent.
- L'écran de santé a ses boutons *Configurer* et *Tester*.
- « Mon compte » a déménagé en `/admin/compte` ; `/admin/parametres` est désormais les
  réglages de la plateforme.

### Migration 0034
`platform_settings`, `provider_credentials`, `search_console_connection`, et deux
fonctions qui exposent l'état sans jamais les valeurs.

### Tests
397 au total, 11 nouveaux : priorité base-sur-environnement, chiffrement avant écriture,
table de secrets invisible, empreinte salée, aucune valeur renvoyée par l'écran, clés de
démarrage absentes du catalogue, réglages qui atteignent le rendu, indexation non
réglable, tests de connexion en lecture seule, et fausse transcription dans le test d'IA.

### Ce qui n'est pas dans cette livraison
**La connexion OAuth à Google Search Console.** La table et l'état sont prêts, le bouton
ne l'est pas. C'est le seul point de la demande que je n'ai pas fait, et je préfère le
dire que livrer un bouton qui simule une connexion.

## [0.17.1] — 2026-11-05 — La page d'accueil sort du groupe de routes

### Corrigé : le déploiement échouait là où la compilation passait

```
Error: ENOENT: no such file or directory, lstat
'/vercel/path0/.next/server/app/(public)/page_client-reference-manifest.js'
```

Next.js n'émet pas le manifeste des composants clients pour une page d'accueil placée
dans un groupe de routes. En local, `npm run build` réussit ; sur Vercel, le déploiement
casse à l'étape qui suit la compilation. Le symptôme n'apparaît donc qu'au dernier
moment, là où il coûte le plus cher — et aucun des quatre contrôles habituels ne le voit.

La page est revenue à `src/app/page.tsx`, et l'en-tête, le pied de page et la mesure de
visite sont devenus `HabillagePublic`, un composant que toute page publique enveloppe.
Rien ne change pour le visiteur.

Un test refuse désormais qu'une page d'accueil réapparaisse dans un groupe de routes. Il
ne couvre pas une classe de bugs : il couvre celui-là, parce qu'il reviendra la prochaine
fois qu'on voudra ranger les pages publiques ensemble.

## [0.17.0] — 2026-11-04 — Une console, un site public, et de quoi les mesurer

Trois chantiers d'un coup, parce qu'ils se tiennent : on ne pilote pas ce qu'on ne mesure
pas, et on ne mesure pas un site qui n'existe pas.

### Le site public n'existait pas

`/` redirigeait vers la page de connexion. Le site n'avait **aucune page indexable** :
tout travail de référencement aurait porté sur rien.

Une vraie page d'accueil existe : ce que fait Sophie, comment un appel se déroule, ce
qu'elle refuse de faire, les questions fréquentes. Aucun chiffre inventé, aucun
témoignage, aucun logo de client — le produit n'a pas de client, et l'écrire serait un
mensonge vérifiable. L'argument, ce sont les limites : « elle n'invente pas un tarif »,
« elle ne confirme rien toute seule ». Un artisan méfiant des outils automatiques cherche
exactement cette information, et personne ne l'écrit (ADR-040).

### Référencement technique

- `robots.txt` et `sitemap.xml` générés, **muets hors production** : une préversion
  indexée fait concurrence au vrai site sur ses propres mots.
- Liste des pages publiques écrite à la main, jamais déduite des dossiers. Un plan du site
  est l'endroit où un moteur va chercher ce qu'il ne connaît pas ; un test refuse qu'une
  page privée y entre.
- Adresse de base, canonique, Open Graph, carte Twitter, langue.
- `noindex` sur `/app` et `/admin` — `robots.txt` n'est pas une protection, il publie même
  la liste des chemins qu'il prétend cacher.
- Données structurées : Organization, SoftwareApplication, FAQPage. **Ni prix ni note** :
  les déclarer sans les avoir est trompeur, et un test l'interdit.
- Vraie page 404, avec le bon code HTTP.
- La balise de propriété Search Console s'émet dès que `GOOGLE_SITE_VERIFICATION` existe —
  et seulement alors : une balise vide se lit comme une tentative ratée.

### Mesure de la fréquentation, sans cookie

Collecte maison, côté serveur. Ni adresse IP, ni agent utilisateur en base : ils servent à
classer puis disparaissent dans un hachage. Seul le domaine du référent est gardé — une
adresse de provenance peut contenir une requête de recherche.

L'empreinte de session **change chaque jour**. Le visiteur unique sur plusieurs jours est
donc perdu, et l'écran le dit : un chiffre dont on ignore le biais est pire qu'un chiffre
absent. En échange, pas de traceur, donc pas de bannière.

**Trois verdicts et non deux** : humain, robot, incertain. Aucune détection de robots
n'est sûre ; `UNKNOWN` porte l'incertitude au lieu de la cacher dans l'une des deux
certitudes. Huit couches de filtrage, de l'agent déclaré à la déduplication en base.

Aucun robot n'est bloqué : les exclure du comptage est une décision de mesure, pas de
sécurité. Googlebot doit parcourir le site (ADR-039).

### La console d'administration, refaite

Panneau vertical à gauche, dix rubriques en trois groupes, fixe sur ordinateur,
rétractable sur téléphone. Bloc compte en bas, avec une déconnexion qui **termine vraiment
la session Supabase** — un bouton qui viderait l'état du navigateur laisserait la personne
connectée sans le savoir.

Le panneau est vert profond quand l'application est claire. Quelqu'un qui a sous les yeux
les données de toutes les entreprises doit savoir d'un coup d'œil qu'il n'est plus chez
lui.

Nouveaux écrans : Statistiques, Utilisateurs, Appels et consommation, SEO et acquisition,
Mon compte. Graphiques tracés à la main en SVG — trois courbes ne valent pas cent
kilo-octets de JavaScript — chacun avec son tableau équivalent pour les lecteurs d'écran.
Export CSV avec point-virgule et BOM, sans quoi Excel en français ouvre le fichier en une
colonne.

### « Non disponible » est devenu une valeur

Chiffre d'affaires, coût fournisseurs, coût par minute, marge, revenu récurrent,
désabonnement, rétention : tous affichent **Non disponible**, avec la raison.

Aucun paiement n'est branché et le produit ne connaît aucun tarif fournisseur. Les estimer
donnerait une marge fausse, et une marge fausse oriente une décision de prix. Un test
l'interdit.

### Corrigé : la santé disait deux choses contradictoires

L'écran affichait « Testé en conditions réelles » juste au-dessus de « Variables
manquantes : VOICE_PROVIDER ». Les deux étaient exactes : l'une venait d'un registre écrit
à la main, l'autre de l'environnement lu à l'affichage.

Le défaut n'était pas l'affichage, c'était qu'un seul mot portait trois questions. Elles
sont séparées, et **le présent l'emporte** : une intégration mal configurée est hors
service, quel que soit son passé (ADR-038).

La preuve ne s'écrit plus à la main : chaque échange réel réussi la date lui-même. Les
opérations simulées n'écrivent rien — un résumé simulé ne prouve pas qu'un modèle répond.

### Migration 0033
`site_events`, `integration_checks`, et neuf fonctions d'agrégation réservées au super
administrateur. Tout est calculé en base : compter côté application obligerait à
rapatrier des milliers de lignes, et la somme serait fausse dès que la pagination s'en
mêlerait.

### Tests
383 au total, dont 20 nouveaux : plan du site sans page privée, canonique en HTTPS,
silence hors production, noindex des espaces privés, données structurées sans prix ni
note, reconnaissance des robots déclarés, refus de trancher quand on ne sait pas, chemins
privés jamais mesurés, aucune IP ni agent en base, réponse toujours identique du
collecteur, droits plateforme vérifiés sur **chaque** page d'administration, déconnexion
par action serveur, et aucun chiffre d'argent inventé.

### Documents
`docs/ADMIN_DASHBOARD.md`, `docs/SEO.md`, `docs/ANALYTICS.md` — nouveaux.
ADR-038, ADR-039, ADR-040.

## [0.16.0] — 2026-11-04 — Mot de passe oublié

### Nouveau : récupérer son mot de passe

L'application n'avait **aucune page** pour cela. Personne ne s'en était aperçu
parce que personne n'avait encore perdu son mot de passe.

C'est arrivé le 2026-11-04. Le bouton du tableau de bord Supabase envoie bien un
e-mail, mais son lien renvoie vers la racine du site : le code de récupération
n'y est jamais échangé, et la personne atterrit sur la page de connexion sans
message et sans comprendre. Pour un artisan, cela aurait voulu dire rester
dehors jusqu'à ce que quelqu'un aille dans Supabase à sa place.

Deux pages et deux actions :

- `/mot-de-passe-oublie` — demande le lien. Le lien pointe vers
  `/auth/callback?suite=/nouveau-mot-de-passe`, seul endroit qui sait échanger
  le code contre une session.
- `/nouveau-mot-de-passe` — pose le nouveau, exige une session, et connecte
  aussitôt.

La page de connexion porte maintenant le lien : une page de récupération que
personne ne trouve ne sert à rien.

**La réponse est la même que l'adresse existe ou non.** Un message qui distingue
les deux transforme le formulaire en annuaire : on y teste des adresses une par
une pour savoir lesquelles ont un compte. Le prix est une personne qui attend un
e-mail qui n'arrivera pas ; c'est le moindre mal, et c'est le même raisonnement
que pour « E-mail ou mot de passe incorrect » à la connexion.

### Tests
Quatre, dont un qui vérifie que le lien pointe vers `/auth/callback` et non vers
la racine — l'erreur exacte qui a coûté la matinée.

## [0.15.3] — 2026-11-04 — Les vues aussi

La migration 0031 bouclait sur `pg_tables`, qui ne contient pas les vues.
`public.calendar_status` a donc gardé `TRUNCATE`, `REFERENCES` et `TRIGGER` pour
`authenticated`.

Le risque réel est nul — vider une vue échoue à l'exécution. Ce qui comptait est
ailleurs : le contrôle ajouté à la suite d'isolation ne fait pas la différence
entre une table et une vue, donc il serait resté rouge. Un contrôle qui échoue
pour une raison bénigne finit par être ignoré, et c'est comme ça qu'on rate le
jour où il échoue pour une vraie raison.

La migration 0032 traite les vues, les vues matérialisées, les tables distantes
et les tables partitionnées — tout ce que `pg_tables` laissait de côté. Les
objets créés plus tard étaient déjà couverts : `alter default privileges ... on
tables` s'applique aussi aux vues.

## [0.15.2] — 2026-11-03 — Un droit que RLS n'arrête pas

### Corrigé : `authenticated` pouvait vider n'importe quelle table

Trouvé sur la base de production, en comparant ses réglages à ceux d'une base
neuve. Le rôle `authenticated` — c'est-à-dire **tout utilisateur connecté** —
possédait le droit `TRUNCATE` sur les **trente-quatre tables** du schéma public.
`calls`, `contacts`, `appointments`, `audit_logs` comprises.

L'origine n'est pas dans notre code : à la création d'un projet, Supabase pose un
privilège par défaut qui accorde `Dxtm` à `authenticated` sur toute table créée
ensuite par le rôle `postgres` — donc sur toutes les nôtres. Le `D`, c'est
TRUNCATE.

**Pourquoi c'est sérieux.** TRUNCATE ignore la sécurité au niveau ligne. Aucune
policy ne l'arrête : RLS filtre des lignes, TRUNCATE supprime la table entière
sans les lire. C'est le seul droit du catalogue qui traverse toute notre
architecture d'isolation.

**Pourquoi ce n'était pas une urgence.** L'API REST de Supabase n'expose pas
TRUNCATE, et un navigateur ne parle jamais à Postgres directement. Il aurait
fallu une fonction SQL `security invoker` qui le fasse — nous n'en avons aucune.
C'était un droit que personne n'utilisait, que rien ne justifiait, et qui serait
devenu exploitable le jour où quelqu'un aurait écrit la mauvaise fonction.

La migration 0031 le retire des tables existantes **et** des privilèges par
défaut, sinon la migration suivante rouvrait le trou. `REFERENCES` et `TRIGGER`
partent avec : un utilisateur connecté n'a aucune raison de poser une clé
étrangère ou un déclencheur sur nos tables. Les droits sur les séquences aussi :
les identifiants sont générés par la base, jamais par le client.

### Tests
Deux nouveaux. Un test statique vérifie que la migration traite les tables
existantes **et** les futures. Un contrôle ajouté à la suite d'isolation relit
les droits réels de la base plutôt que de faire confiance à la migration — parce
qu'une table créée un jour depuis l'interface Supabase, par un autre rôle, ne
serait pas couverte.

### Ce que cet épisode dit de la méthode
La faille n'a été trouvée ni par le typecheck, ni par le lint, ni par les 338
tests, ni par le build. Elle a été trouvée en créant une deuxième base et en
comparant ses réglages à ceux de la première. Les contrôles automatiques
vérifient ce qu'on a pensé à vérifier.

## [0.15.1] — 2026-11-02 — Le plan d'action du propriétaire

Aucun changement de comportement. Documentation, et trois corrections de documentation
trouvées en auditant la 0.15.0 pour écrire ce plan.

### Nouveau : `docs/OWNER_ACTION_PLAN.md`
La liste exhaustive de ce que la propriétaire doit faire elle-même pour mettre Sophie en
service, en trois temps — déployer, tester avec de vrais appels, vendre — avec pour chaque
action : ce qu'il faut faire, pourquoi, le site, les menus, les valeurs, le nom exact des
variables, où les placer, le coût, le résultat attendu, comment le vérifier et quoi faire si
ça échoue. Trente-trois cases à cocher, un tableau récapitulatif, le scénario de validation
de bout en bout et un rapport d'état.

### Corrigé : trois divergences entre la documentation et le code

**`DEPLOYMENT.md` annonçait un webhook de téléphonie sur `/api/webhooks/telephony`.** Cette
route n'existe pas et n'a jamais existé. Déclarer cette URL chez un fournisseur donne des
webhooks qui tombent dans le vide, sans erreur visible. Le tableau des URL liste maintenant
les six vraies : outils et événements de voix, SMS entrant, accusé de réception, et les deux
tâches planifiées. La raison de l'absence d'adaptateur opérateur est expliquée sur place
(ADR-002 : le son ne passe jamais par Vercel, donc un numéro se rattache à l'assistant
vocal, pas à une route de l'application).

**`DEPLOYMENT.md` annonçait une tâche planifiée.** `vercel.json` en déclare deux depuis la
0.13.0, et la seconde porte les six purges de conservation. Le tableau dit maintenant ce que
chacune fait.

**`providers/status.ts` annonçait « seize migrations appliquées ».** Il y en a trente
écrites, et six ne sont pas encore appliquées sur la base de production. Le registre le dit
et renvoie à l'étape A2 du plan.

## [0.15.0] — 2026-11-02 — La ligne, la conservation, et six pannes qui se voient

Les sept problèmes listés comme « non corrigés » dans l'audit fonctionnel ont été repris
par ordre de criticité. Six sont traités ; le septième demande un appel réel.

### Un écran pour la ligne téléphonique
`/app/sophie/ligne`. Jusqu'ici `phone_numbers` s'écrivait en SQL à la main, et comme la
table était vide, **tous les appels tombaient dans le repli « essai »** — ce qui expliquait
pourquoi aucun appel réel n'apparaissait nulle part.

L'écran déclare un numéro, son fournisseur, son état, et son mode de raccordement. Trois
modes existent dans le modèle (`line_connection_mode`) :

- **renvoi** depuis la ligne que le professionnel possède déjà, avec les codes GSM à
  composer (`**61*…*11*20#` pour « après 20 secondes sans réponse ») ;
- **numéro dédié** fourni par l'opérateur programmable ;
- **portabilité** du numéro existant.

Ce que l'écran ne fait pas : fabriquer un numéro. Sans fournisseur configuré, il le dit.
La date de premier appel reçu (`verified_at`) est posée par le webhook et non par le
formulaire : c'est la seule preuve qu'un renvoi fonctionne vraiment.

### Conservation et purge des données d'appel
Migration 0030. L'audio avait sa politique depuis 0.11.0 — 30 jours au plus, ADR-013. La
transcription, le résumé et les messages, eux, restaient indéfiniment. Garder indéfiniment
n'est pas une décision neutre : c'est une décision par omission, et c'est celle qu'un
contrôle reproche.

- Trois durées réglables par entreprise, entre 30 jours et 5 ans, dans
  `/app/reglages/conservation`.
- Trois fonctions de purge qui lisent la durée **de chaque** organisation : une entreprise
  qui a choisi 90 jours ne subit pas le défaut d'une autre.
- Un journal d'exécution, `retention_runs`, lisible du seul super administrateur. Une purge
  sans trace ne peut ni se prouver à un client qui demande l'effacement de ses données, ni
  se diagnostiquer quand elle échoue depuis trois semaines.
- Six purges indépendantes dans la tâche planifiée. Une purge bloquée retarde les autres
  d'une journée au lieu de les empêcher toutes.
- Les fichiers partent **avant** les lignes qui les désignent. L'ordre inverse laisserait
  des objets que plus rien ne référence, donc que plus rien ne supprimerait jamais.

Les durées par défaut — un an — sont un choix technique, pas un avis juridique. L'écran le
dit au professionnel.

### Un écran de tâches
`/app/taches`, quatre vues : en retard, aujourd'hui, à faire, terminées.

L'accueil annonçait « 3 tâches en retard » et renvoyait vers un filtre de prospects qui ne
connaissait pas ce mot. Le compte était juste ; le lien ne menait nulle part.

Une tâche datée du jour était aussi déclarée « en retard » à une heure du matin : l'échéance
était posée à minuit UTC. Elle est désormais posée en fin de journée dans le fuseau de
l'entreprise (ADR-029).

### Six pannes qui se voient enfin
`provider_errors` n'était alimentée que par les échecs SMS. Elle l'est maintenant par six
chemins : SMS refusé, rendez-vous non poussé dans Google, synchronisation ratée, résumé
impossible, événement vocal rejeté, audio perdu.

Un `console.error` ne se mesure pas, et les journaux de l'hébergeur expirent. Une panne de
trois jours y ressemblait à trois accidents isolés. Le journal des purges apparaît sur le
même écran de santé.

### Deuxième passe de design
Pas un changement de couleurs : un changement de hiérarchie.

- **L'accueil empilait six cartes ambre identiques** — une urgence, un rendez-vous à
  valider, des appels sans suite, des prospects, des tâches. Six signaux de même poids ne
  font pas six priorités, ils font un mur. L'urgence garde seule sa carte colorée ; le reste
  tient dans une surface unique, une ligne par sujet, le nombre en tête et aligné.
- **L'heure mène la journée.** Sur l'accueil comme sur l'agenda, l'heure est la première
  colonne, en chasse tabulaire. Un artisan lit son agenda par heures, pas par intitulés.
- **La liste des appels** empilait recherche, filtres, périodes et un lien de corbeille :
  quatre rangées avant le premier appel, donc aucun appel visible sur un téléphone. La
  période est devenue une liste déroulante — native sur mobile — et partage le bouton.
- **Les étiquettes qui ne distinguaient rien ont disparu.** « Enregistrement » figurait sur
  presque chaque appel ; un chevron ▶ devant la durée dit la même chose sans occuper de
  place. « Terminé » n'apparaît plus : seul un statut anormal s'affiche.
- **L'en-tête ne porte plus qu'un seul objet d'état.** Les alertes étaient un nombre encadré
  à côté du badge de Sophie ; deux cadres de même taille se lisent comme deux états. Les
  alertes sont redevenues une cloche avec une pastille.
- **Nouveau relevé sur l'accueil** : « Sophie, ces sept jours » — appels pris, prospects,
  rendez-vous. Trois nombres, pas une courbe.
- Les barres fixes sont posées sur `paper-deep`, le ton prévu pour elles depuis la Phase 0
  et jamais employé. Un jeton déclaré et jamais utilisé est une intention, pas une décision :
  un test l'interdit désormais.
- Trois cibles tactiles de 40 px passées à 44 px.

### Tests
338 tests, 17 ignorés faute de `SUPABASE_TEST_*`. Les nouveaux :

- `tests/retention.test.ts` — bornes en base, durée propre à chaque entreprise, journal
  réservé à la plateforme, ordre fichiers-avant-lignes, et **un filet qui vérifie que chaque
  `rpc()` du code correspond à une fonction existante dans une migration**. Un nom de
  fonction erroné échouait jusqu'ici en production et nulle part ailleurs.
- `tests/observability.test.ts` — les six chemins d'échec consignent, et le journal reste
  invisible du client.
- `tests/design-system.test.ts` — **aucun composant client n'importe un module
  `server-only`** (cette erreur casse le build et seul le build la voit), aucun jeton de
  couleur mort, une seule définition des puces de filtre, cible tactile minimale de 44 px.

### Ce qui reste hors de portée d'ici
- Les connaissances de Sophie sont lues par l'outil et testées ; **leur usage réel pendant
  un appel n'est pas vérifié** — le fournisseur vocal ne peut pas être appelé depuis cet
  environnement.
- Les durées de conservation attendent une validation juridique.
- Voix et style de Sophie se règlent toujours chez le fournisseur vocal.

## [0.14.0] — 2026-11-02 — La liste des appels, et un bug vieux de deux mois

### Corrigé : la liste de l'équipe ne s'était jamais chargée
« Cette information n'a pas pu être chargée. »

`organization_members.user_id` et `profiles.id` pointent tous les deux vers les comptes
d'authentification, mais **aucune clé étrangère ne relie les deux tables**. PostgREST ne
peut donc pas déduire la relation, et toute requête qui demande le nom d'un membre échoue.
Le code était là depuis la Phase 0 ; il n'a jamais fonctionné.

Migration 0029 : les profils manquants sont créés, puis la clé étrangère est posée. Une
équipe réduite au seul propriétaire est un état normal, et elle s'affiche normalement.

### La liste des appels est paginée, filtrée et cherchable
Tout se décide en base, dans une seule fonction SQL : filtres, tri, comptage.

- Dix appels par page par défaut, 20 ou 50 au choix. Dix parce que l'application se lit
  d'abord sur un téléphone, et que dix cartes remplissent déjà un écran.
- Recherche par nom, entreprise ou numéro.
- Filtres : sans suite, rendez-vous, urgents, échoués, essais. Et une période.
- **Affichage de 1 à 10 sur 147 appels**, avec Précédent / Suivant.
- Les filtres vivent dans l'adresse : une recherche se partage et le bouton Retour
  fonctionne.

Deux pièges évités, et c'est le cœur du travail : le filtre « sans suite » ne peut pas se
calculer sur une page partielle, et l'ordre doit être déterministe — sans tri secondaire,
deux appels à la même seconde peuvent se répéter ou disparaître entre deux pages.

### Supprimer un appel (ADR-035)
Une corbeille, pas un effacement. Sélection multiple, confirmation qui dit ce qu'elle fait,
réservée aux responsables, journalisée. Trente jours pour revenir en arrière, puis le
fichier audio part avant la ligne — jamais l'inverse, sinon le fichier devient orphelin.

La suppression n'emporte ni rendez-vous, ni contact, ni demande. Un test le vérifie.

### Sophie lit enfin les connaissances
L'écran « Connaissances de Sophie » existait depuis 0.13.0, et rien de ce qu'on y écrivait
n'atteignait un appel : l'outil n'avait pas de paramètre pour la question du client. Il en
a un, et les consignes de comportement remontent avec la réponse.

### Design : ce qui change, et ce qui ne change pas
La direction visuelle est conservée — fond non blanc contre l'éblouissement, couleur
réservée au statut, arête de couleur sur les blocs qui demandent une action. Elle est bonne
pour un artisan en extérieur, et la remplacer aurait été du goût, pas du progrès.

Ce qui est ajouté : une ombre très basse sur les blocs, un retour au doigt sur les cartes
cliquables (120 ms), deux composants partagés — `Badge` et `Chip` — qui remplacent les
`<span>` stylés à la main qui s'étaient multipliés, et un téléchargement de
l'enregistrement depuis la fiche d'appel.

### Ajouté
`docs/FUNCTIONAL_AUDIT.md` : l'état réel de chaque fonctionnalité, vérifié dans le code et
non repris des anciens documents. Il liste aussi sept problèmes connus non corrigés, avec
leur priorité et la raison.

## [0.13.0] — 2026-11-02 — Tout ce qui pouvait être construit sans comptes externes

Développement autonome d'une traite : intelligence post-appel, workflow complet des
rendez-vous, écrans de réglages, administration de la plateforme, conversations.

### Résumé et extraction, produits par nous (ADR-031)
Le fournisseur de voix accepte notre plan d'analyse, le stocke, le renvoie actif quand on
l'interroge — et exécute les appels avec l'analyse désactivée. Trois corrections n'y ont
rien changé.

Le résumé et les dix champs structurés de la section 15 sont désormais produits à partir de
la transcription conservée en base. Nouvelle abstraction `AIProvider`, compatible avec les
interfaces de type OpenAI, donc avec Mistral, Groq ou un serveur local sans changer une
ligne. Reprise automatique, bouton « Réessayer », et un résumé simulé qui **annonce qu'il
est simulé** tant qu'aucune clé n'est configurée.

### Workflow complet du rendez-vous (ADR-032, ADR-034)
- **Refuser** avec un motif, qui part dans le message au client.
- **Proposer un autre horaire** : le client répond par un lien, sans compte. Le rendez-vous
  ne devient confirmé que s'il accepte, et le créneau d'origine reste bloqué d'ici là.
- **Annuler**, avec synchronisation de l'agenda Google.
- **File de messages sortants** : on met en file, puis on envoie. Un échec d'envoi n'annule
  jamais le rendez-vous, et le message reste réessayable.
- **Adaptateur SMS réel** écrit contre la documentation de l'opérateur, jamais exercé :
  aucun compte n'existe. Il est marqué comme tel.
- **Notifications** avec déduplication, pastille dans l'en-tête, écran dédié.
- **Accusés de réception** et **SMS entrants** branchés sur des webhooks signés.

### Écrans qui manquaient
Services, horaires, absences et vacances, équipe avec invitations, connaissances de Sophie,
intégrations, consommation du mois. Tous reliés à de vraies données, tous avec contrôle de
rôle côté serveur — pas seulement un bouton caché.

### Administration de la plateforme (ADR-033)
Espace `/admin` séparé : entreprises, métiers modifiables **sans toucher au code**, offres,
abonnements, consommation, erreurs des fournisseurs, santé des intégrations. Chaque écriture
est journalisée.

**Aucun accès aux enregistrements des clients**, par construction, et un test parcourt tout
le code de cet espace pour le vérifier.

### Conversations
Entité `Conversation` avec les cinq canaux de la section 18. SMS entrant et sortant
fonctionnels ; WhatsApp, e-mail et formulaire web structurés mais non branchés — dit
franchement plutôt que suggéré.

La fiche contact réunit maintenant appels, messages, rendez-vous et demandes dans un seul
fil chronologique.

### Ce qu'un test a rattrapé pendant ce développement
Le formulaire de proposition d'horaire lisait `datetime-local` avec `new Date()`, donc dans
le fuseau du serveur : exactement le décalage de l'ADR-029, à un endroit neuf. Le test
écrit après ce bug-là a échoué avant le déploiement. Il couvre désormais tout `src`, pas
seulement les outils de Sophie.

### Pourquoi ce n'est pas une version 1.0 candidate
Trois fonctions majeures n'ont jamais été exercées contre un service réel : le résumé (pas
de clé d'IA), le SMS (pas de compte opérateur), l'appel sur un vrai numéro (pas de numéro).
Et la liste juridique reste ouverte. Appeler cette version « candidate » serait exactement
le genre d'annonce que ce projet s'interdit.

## [0.12.3] — 2026-10-23 — Un tableau vide invalide, et un fournisseur silencieux

### Ce que le rapport a montré
L'assistant utilisé pendant l'appel (version 28) portait **mes instructions de résumé**,
mot pour mot — et `enabled: false`. Le plan d'extraction, lui, avait entièrement disparu.

Le fournisseur a donc accepté une partie de l'envoi et nettoyé le reste, sans un mot. Le
script avait pourtant relu l'assistant juste après et lu `enabled: true`.

### La cause probable
Le schéma d'extraction contenait `"required": []`. Un tableau `required` vide est
**invalide en OpenAPI 3.0**, la spécification contre laquelle le fournisseur valide les
schémas. L'absence de la clé dit exactement la même chose — aucun champ obligatoire — et
reste valide. Elle a été retirée.

### Deux écritures au lieu d'une
Le plan d'analyse part maintenant dans une requête séparée de celle des outils. Une
écriture unique ne permet pas de savoir laquelle des deux parties a été refusée.

### Le script montre ce qui est gardé
Après écriture, il affiche le plan d'analyse **tel que le fournisseur le conserve**, en
entier. Un booléen « actif / inactif » ne dit pas qu'un bloc complet a disparu de l'envoi.
S'il manque quelque chose, le script le dit au lieu d'annoncer un succès.

### La leçon
Trois fois aujourd'hui, un service externe a accepté une requête et fait autre chose que ce
qui était demandé. Le seul remède qui a fonctionné à chaque fois : relire l'état réel après
écriture, et afficher ce qu'on a lu — pas ce qu'on a envoyé.

## [0.12.2] — 2026-10-23 — Savoir ce que l'assistant porte avant d'écrire

Le rapport d'un appel de 19 h 55 contenait la configuration réellement utilisée :
`summaryPlan.enabled: false`, `messages: []`. Pas « absent » : **explicitement désactivé**.
Or le script avait relu l'assistant une heure plus tôt et affiché « activés et vérifiés ».

Entre les deux, une sauvegarde faite dans le tableau de bord du fournisseur. L'interface
renvoie l'assistant **entier**, réglages compris, et écrase ce qu'un script a poussé.

### Ajouté
`npm run vapi:tools` affiche désormais l'état de l'assistant **avant** toute écriture :
résumé actif ou non, extraction active ou non, nombre d'outils rattachés. Sans cette
lecture, on ne peut pas distinguer « mon réglage n'a jamais été écrit » de « mon réglage a
été écrasé depuis », et les deux appellent des corrections opposées.

Le script rappelle aussi, à chaque exécution, qu'une modification faite à la main dans le
tableau de bord annule ces réglages.

## [0.12.1] — 2026-10-23 — La bonne adresse du fichier audio

### Le symptôme
« L'enregistrement n'a pas pu être récupéré ». L'erreur conservée par l'application disait
exactement ce qu'il fallait : **le fournisseur a répondu 400**.

### La cause
`message.recordingUrl` est l'adresse **brute** du fichier chez l'hébergeur du fournisseur.
Elle n'est pas signée, et la demander renvoie une erreur. Les seules adresses
téléchargeables sont les `presigned...`, qui figuraient dans le rapport sans que le code
les regarde.

L'ordre de recherche commence désormais par `presignedMonoUrl` — la conversation mixée sur
une piste, deux fois plus légère que la stéréo, et c'est ce qu'un artisan veut écouter. Les
adresses brutes restent en dernier recours.

### Deuxième garde-fou, ajouté au passage
Un hébergeur qui répond `application/octet-stream` — « des octets, débrouillez-vous » — ne
fait plus perdre l'enregistrement : le type est alors déduit de l'extension de l'adresse,
signature exclue.

### Ce qui aurait manqué sans la version précédente
L'erreur était conservée en base, en clair, lisible en une requête. Sans elle, la seule
information disponible aurait été « ça ne marche pas ».

## [0.12.0] — 2026-10-23 — L'audio arrive chez vous

Fin de la Phase 5. « Écouter l'appel » n'est plus un bouton décoratif.

### Ajouté
- **Migration 0024** : un bucket **privé** `call-recordings`. Aucune policy n'y est posée,
  et c'est délibéré : seul le serveur y accède. Un navigateur ne doit même pas pouvoir
  essayer.
- **Rapatriement de l'enregistrement** juste après l'appel, dans le traitement du webhook.
  Pas dans une tâche de nuit : les adresses du fournisseur expirent, une tâche nocturne ne
  trouverait que des liens morts.
- **Route `/api/calls/[id]/audio`**. L'interface pointait vers elle depuis la Phase 4 alors
  qu'elle n'existait pas — un lecteur branché sur une 404 ne dit rien, il reste muet. Elle
  vérifie la session, vérifie que l'appel appartient à l'entreprise active, puis redirige
  vers une adresse signée valable cinq minutes.
- **Écran Sophie → Enregistrement des appels.** Il dit d'abord ce qui est vrai, et demande
  ensuite. Il distingue surtout les deux choses que tout le monde confond : l'opérateur
  enregistre de son côté selon ses règles, ce réglage ne gouverne que la copie conservée
  chez vous.
- **L'écran Sophie devient un vrai écran** : état de la ligne, et ce qui se règle.

### Corrigé
- **Le drapeau d'essai d'un appel ne suffisait pas à autoriser l'enregistrement.**
  `call_is_test()` exige que l'ORGANISATION soit une organisation d'essai (ADR-019). Sans
  ce passage, un appel réel marqué essai — ce qui arrive tant qu'aucun numéro n'est
  déclaré — aurait profité de la dispense réservée aux essais. La base le vérifiait déjà ;
  le serveur ne le lui demandait pas correctement.

### Sécurité du chemin de fichier
Le chemin est calculé par le serveur à partir de deux identifiants, et la fonction refuse
tout ce qui n'est pas un UUID. Un chemin construit à partir d'une valeur libre est une
traversée de répertoire qui attend son heure : `../autre-entreprise/appel.mp3` est une
chaîne parfaitement valide.

### Ce qui reste avant un vrai client
L'annonce applicable au pays n'est pas validée juridiquement, donc `recording_allowed()`
refuse l'enregistrement de tout appel réel. C'est voulu. Les appels d'essai, eux, sont
conservés.

## [0.11.1] — 2026-10-23 — Le résumé, et la vérité sur l'enregistrement

### Le résumé était vide, et rien ne le disait
Le premier rapport réel contenait bien un champ `summary`. Vide. `analysis` existait, sans
rien dedans : l'analyse n'était pas activée chez le fournisseur. Aucune erreur, aucun
journal, juste une fiche d'appel avec « Résumé indisponible ».

Le plan d'analyse vit maintenant dans le code (`src/lib/sophie/analysis.ts`) et part sur
l'assistant avec les outils, par `npm run vapi:tools -- --apply`. Le script relit ensuite
l'assistant pour **constater** que le résumé est actif, au lieu de l'annoncer sur la foi
d'un code HTTP.

Il emporte aussi l'extraction structurée de la section 15 — intention, service, urgence,
nom, adresse, date et heure souhaitées, description du problème, rendez-vous demandé,
rappel demandé. Aucun champ n'est obligatoire : un schéma qui exige une valeur pousse le
modèle à en fabriquer une.

### Corrigé : l'application mentait sur l'enregistrement
La fiche affichait « Cet appel n'a pas été enregistré » alors que le fournisseur, lui,
enregistre par défaut — le rapport contient `recordingUrl`, `stereoRecordingUrl` et des
adresses signées. Le texte dit désormais ce qui est vrai : « Nous ne conservons pas
l'enregistrement de cet appel. Le fournisseur de téléphonie peut en détenir une copie de
son côté. »

La nuance n'est pas de forme. L'une des deux phrases informe l'artisan, l'autre lui fait
croire qu'aucun enregistrement n'existe.

### Contrainte découverte dans le rapport réel
`presignedUrlsExpiresAt` : les adresses du fichier audio expirent. Le rapatriement devra se
faire dans les minutes qui suivent l'appel, pas dans une tâche de nuit. Cette contrainte
aurait été découverte beaucoup plus tard sans la conservation du rapport brut.

### Retiré
Le bandeau de bas de fiche qui répétait « Résumé indisponible » alors que la section
au-dessus le disait déjà.

## [0.11.0] — 2026-10-23 — Sophie raconte ce qui s'est dit

Début de la Phase 5. La transcription et le résumé d'abord, l'audio ensuite.

### Ajouté
- **La fiche d'appel affiche la conversation**, tour par tour, avec le moment où chaque
  phrase a été dite. Cet horodatage n'est pas décoratif : c'est lui qui permettra de
  cliquer sur un passage et d'y placer le lecteur audio (section 14). L'enregistrer
  maintenant évite d'avoir à retraiter tous les appels passés plus tard.
- **Le résumé de Sophie s'affiche vraiment**, à la place du texte d'attente.
- **Migration 0023** : `call_events` garde le rapport **brut** du fournisseur, avant toute
  interprétation. Si notre lecture se trompe, la conversation n'est pas perdue et
  l'extraction peut être rejouée. Le rapport se purge à trente jours comme l'audio : il
  contient la transcription, donc des données personnelles.
- `call_transcript_segments` et les colonnes `calls.summary` / `calls.structured_data`.

### Pourquoi la lecture du rapport est si défensive
La forme exacte du rapport varie selon la version du fournisseur et selon que l'appel vient
d'un numéro ou du navigateur. `src/lib/calls/report.ts` cherche chaque valeur à tous les
emplacements connus et renvoie `null` quand elle est introuvable. Un résumé absent
s'affiche comme absent ; un résumé inventé mentirait.

Les tests de ce fichier utilisent la forme **réellement observée** sur un appel du
22 octobre, pas celle de la documentation.

### Ce qu'un test a rattrapé avant le déploiement
L'index unique de `call_events` était partiel. Un index partiel ne peut pas servir
d'arbitre à un `ON CONFLICT` — c'est l'erreur exacte de l'ADR-025, qui avait fait échouer
la connexion d'un agenda. `tests/upsert-constraints.test.ts`, écrit après cet incident, a
fait échouer la suite immédiatement. Le garde-fou a payé.

### Ce qui reste pour finir la Phase 5
L'audio. Il demande d'abord un écran pour activer l'enregistrement et accepter la politique
applicable : aujourd'hui, `recording_allowed()` renvoie faux pour toute organisation, et
c'est volontaire (section 42).

## [0.10.1] — 2026-10-23 — L'application dit pourquoi elle ne dit rien

### Ce qui s'est passé
Deux heures passées à chercher pourquoi l'accueil restait vide après un appel. La réponse
était juste : aucun numéro de téléphone n'est relié à l'entreprise, donc tous les appels
sont marqués « essai », et un essai ne déclenche jamais d'alerte. L'application le savait.
Elle ne le disait pas.

### Corrigé
- **« Sophie en pause » était écrit en dur.** `const sophieActive = false` dans la mise en
  page depuis la Phase 0. L'en-tête annonçait donc une Sophie en pause alors qu'elle venait
  de tenir une conversation. L'état est maintenant calculé : numéro relié, numéro réel ou
  d'essai, Sophie activée, mode de réponse. Un test interdit de réécrire cette constante.
- **L'accueil explique son silence.** Un bandeau dit laquelle des quatre conditions manque,
  dans l'ordre où il faut les traiter — sans numéro, activer Sophie ne sert à rien.
- **Les dates n'ont plus de majuscules partout.** « Vendredi 23 Octobre À 11:21 » devient
  « Vendredi 23 octobre à 11:21 » : `capitalize` met une majuscule à chaque mot.

### Ce que cette version ne corrige pas
Il n'existe toujours aucun écran pour déclarer un numéro de téléphone : la table
`phone_numbers` s'écrit en SQL. Tant qu'elle est vide, aucun appel réel ne peut être reçu —
le serveur ne sait pas à quelle entreprise il appartient et le laisse tomber.

## [0.10.0] — 2026-10-22 — Un client qui appelle et repart sans rien ne disparaît plus

### Le trou
Un client appelle, parle, raccroche sans expliquer son problème ni prendre de rendez-vous.
Jusqu'ici, cet appel n'apparaissait nulle part ailleurs que dans l'onglet Appels. Personne
ne le rappelait. C'était la seule perte totalement invisible du produit.

### Ajouté
- **Lien direct appel → demande, rendez-vous, rappel.** Migration 0022 : `call_id` sur
  `leads`, `appointments` et `tasks`. L'ancienne déduction par contact et fenêtre de temps
  se trompait dès que le même client rappelait dans la journée, et surtout elle ne savait
  pas conclure à l'absence (ADR-030).
- **Trois nouvelles lignes sur l'accueil** : rendez-vous à valider, appels à rappeler,
  appels que Sophie n'a pas pu prendre. Les rendez-vous à valider manquaient : un créneau
  provisoire pour la semaine suivante n'apparaissait que dans l'agenda, alors que c'est la
  décision la plus urgente que Sophie produise.
- **Filtres sur la liste des appels** : Tous, Sans suite, Échoués. Un appel sans suite
  porte la mention « Rien n'a été noté pendant cet appel ».
- **Fiche appel complète** (section 31) : la demande enregistrée et les rappels créés
  pendant l'appel s'affichent, ou un bloc qui dit franchement que rien n'en est sorti.

### Corrigé
- **Une tâche « rappelez-moi demain à 8 h » était créée à 9 ou 10 heures** selon la saison.
  Même faute que le décalage des rendez-vous corrigé en 0.9.0, au même endroit du code,
  restée dans l'ombre parce qu'une heure d'écart sur un rappel ne se remarque pas. La règle
  est désormais écrite une fois (ADR-029) et un test interdit de la contourner.

### Les garde-fous de cette version
La règle « appel sans suite » vit à deux endroits : en base pour le compteur de l'accueil,
dans l'application pour le filtre de la liste. Deux tests relient les deux — l'un sur les
seuils (15 secondes, 7 jours), l'autre qui vérifie que les colonnes renvoyées par
`dashboard_counts()` correspondent exactement au type TypeScript. Sans ce second test, une
colonne ajoutée d'un côté et pas de l'autre donnerait un compteur silencieusement à zéro.

### Reprise de l'historique
La migration rattache une dernière fois les lignes existantes par l'ancienne heuristique.
Sans cela, tous les appels déjà passés seraient apparus comme « sans suite » au premier
chargement, y compris celui qui a produit un rendez-vous.

## [0.9.1] — 2026-10-22 — Un numéro mal entendu est pire qu'un numéro absent

### Le problème
La transcription a rendu `04 72 12 34` pour un numéro dicté au téléphone — trop court pour
exister. Le serveur l'a enregistré sans rien signaler. L'artisan aurait rappelé dans le
vide, ou dérangé quelqu'un qui n'a jamais appelé.

### Trois protections, de la plus solide à la plus faible

**Le serveur refuse l'impossible.** `src/lib/crm/phone.ts` vérifie la vraisemblance avant
toute écriture. Strict pour la France et la Belgique, dont les longueurs sont connues ;
permissif ailleurs, parce que prétendre connaître tous les plans de numérotation ferait
perdre de vrais clients. Le refus est formulé pour être prononcé : « il en faut neuf,
faites-le répéter chiffre par chiffre ».

**Un numéro dicté n'écrase jamais un numéro du réseau.** Le réseau ne se trompe pas, la
reconnaissance vocale si. Remplacer le certain par l'incertain serait une perte sèche.

**L'artisan voit la différence avant de composer.** Migration 0021 : `contacts.phone_origin`
vaut `NETWORK`, `DICTATED` ou `MANUAL`. La fiche contact affiche « Numéro communiqué par
l'appelant, pas transmis par l'opérateur. À vérifier. »

### Et une quatrième, qui dépend de Sophie
La description du paramètre lui demande de relire le numéro chiffre par chiffre et de le
faire confirmer. C'est la moins fiable des quatre — elle dépend du modèle — d'où sa place
en dernier.

### Portée réelle
En production, le numéro vient du réseau et ce problème ne se pose presque jamais. Il ne
concerne que les appels masqués, et les essais depuis le navigateur — qui n'ont jamais de
numéro, donc tombent dans ce cas à chaque fois.

## [0.9.0] — 2026-10-22 — Premier appel complet, et le décalage horaire

**Le scénario du cahier des charges a fonctionné de bout en bout.** Un appel, un contact
créé, une demande enregistrée en urgent, un rendez-vous « À valider » visible dans l'agenda.

### Corrigé
- **Un rendez-vous demandé à 8 h était enregistré à 10 h.** `new Date("...T08:00:00")` sans
  suffixe est interprété dans le fuseau de la machine ; sur Vercel, cette machine est en
  temps universel. L'heure dictée par le client est une heure **murale** : elle est
  désormais convertie dans le fuseau de l'organisation.

### Pourquoi ce bug était difficile à voir
Les deux valeurs sont des heures parfaitement valides. Aucune erreur n'est levée, rien
n'est anormal dans les journaux. Seul un humain qui compare ce qu'il a dit et ce qu'il voit
s'en aperçoit — et seulement s'il y pense.

### Ajouté
`src/lib/crm/timezone.ts` et six tests, dont un sur le jour du changement d'heure et un qui
vérifie que la France et la Belgique donnent bien le même instant.

## [0.8.3] — 2026-10-22 — L'autorisation Google expire au bout de sept jours

### La cause de la panne du jour
L'agenda avait été connecté le 15 octobre. Google révoque les autorisations des
applications en mode **Test** au bout de **sept jours**. Nous étions le 22. Ce n'est pas une
panne de Google : c'est son comportement documenté pour les applications non validées.

### Corrigé
- `invalid_grant` arrive avec un code **400**, pas 401. Il était donc classé comme une
  simple requête invalide et réessayé indéfiniment, alors qu'aucune tentative ne peut
  aboutir. Il est maintenant reconnu avant les codes HTTP, et la connexion est désactivée.
- Nouvel état `EXPIRED`, distinct de `STALE`. « Synchronisation en retard » laissait croire
  que ça reviendrait tout seul. L'écran dit désormais « Autorisation Google expirée » et
  propose « Reconnecter mon agenda ».

### Ce qui n'est pas corrigeable par du code
Le problème se reproduira chez **chaque client, une semaine après chaque connexion**, tant
que l'application Google n'est pas publiée et validée. Voir ADR-028 : c'est un prérequis de
mise en production, et le délai de validation ne se rattrape pas.

## [0.8.2] — 2026-10-22 — Une réponse d'outil doit dire quoi faire ensuite

### Corrigé
- **Sophie appelait le même outil 61 fois dans un seul appel.** L'agenda était considéré
  comme périmé, `check_availability` répondait « les disponibilités ne sont pas
  vérifiables », et le modèle réessayait indéfiniment : rien ne lui disait d'arrêter.
- Les trois sorties non nominales de `check_availability` nomment désormais l'action
  suivante : ne plus appeler cet outil, prendre les préférences du client, enregistrer la
  demande avec `create_lead`.

### Ce que ça coûtait
Au téléphone, une boucle d'outil se paie trois fois : l'appel s'allonge, les crédits
brûlent, et le client entend une machine bloquée. Le mode dégradé avait pourtant bien
fonctionné — Sophie n'a inventé aucun créneau. C'est l'absence d'issue qui manquait, pas la
prudence.

### Garde-fou
`tests/tool-loops.test.ts` vérifie que chaque sortie non nominale dit au modèle d'arrêter
et propose un repli concret. Le texte de ces réponses **est** l'interface avec le modèle :
le modifier sans y penser rouvre la boucle.

### Non résolu
La cause première reste à trouver : l'agenda répondait correctement le matin même. Le
diagnostic est en cours.

## [0.8.1] — 2026-10-22 — Trois messages d'erreur qui disent enfin quoi faire

### Corrigé
- **La région par défaut pointait vers l'Europe.** `.env.example` et l'adaptateur Vapi
  annonçaient `api.eu.vapi.ai`, hérité de l'époque où ADR-020 supposait la région
  européenne accessible. ADR-026 a constaté le contraire le 19 octobre, et ces deux valeurs
  ne l'avaient pas suivi. Une clé américaine envoyée au serveur européen est refusée
  exactement comme une clé fausse — d'où une demi-heure passée à soupçonner la clé.
- **Le rattachement des outils à l'assistant échouait.** Vapi *remplace* l'objet `model`
  au lieu de le fusionner : envoyer seulement `toolIds` efface le modèle et le provider, et
  la requête est refusée. Le script relit désormais l'assistant et renvoie son modèle
  complet.
- **Le script traduisait `401` par « unauthorized ».** Il nomme maintenant les deux causes
  réelles, dans l'ordre de fréquence : la région avant la clé.
- **Le script n'affichait jamais l'adresse du fournisseur**, seulement la nôtre. S'il
  l'avait fait, l'erreur de région se voyait en une seconde.

### Ce que cette série dit
Trois pannes aujourd'hui, trois messages muets. L'en-tête mal nommé, la durée à virgule, la
région périmée : aucune n'était difficile à corriger, toutes ont été difficiles à trouver.
Le coût n'était pas dans le bug, il était dans ce que le programme refusait de dire.

## [0.8.0] — 2026-10-22 — Les outils se déclarent tout seuls

### Le problème
Sophie n'avait qu'un seul outil déclaré chez Vapi. Les sept autres existaient dans le code
mais lui étaient inaccessibles : elle écoutait poliment un client donner son nom et son
adresse, et ne gardait rien. Rien n'apparaissait dans Prospects, et c'était normal.

Les déclarer à la main demande sept formulaires web. C'est long, et c'est surtout ainsi
qu'ils divergent du code : un paramètre renommé d'un côté et pas de l'autre, et Sophie
appelle un outil avec des arguments que le serveur ne comprend plus. L'erreur ne se voit
alors qu'au téléphone.

### Ajouté
- `GET /api/voice/tools/manifest` : le catalogue des outils tel que le serveur les connaît,
  protégé par le secret des webhooks.
- `scripts/sync-vapi-tools.mjs`, via `npm run vapi:tools` : lit ce catalogue et déclare les
  outils chez le fournisseur.

### Deux choix de conception
**Le catalogue est lu depuis le serveur déployé**, pas depuis le code local. Si votre
machine est en avance sur la production, c'est la production qui a raison : c'est elle qui
répondra aux appels.

**Le script n'écrit rien par défaut.** Il faut `--apply`. Un script qui modifie un service
externe dès sa première exécution est un script qu'on lance une fois de trop.

### Ajouté aussi
`SOPHIE_ORG_ID` et `VOICE_ASSISTANT_ID` dans `.env.example`. Elles servent au script local
uniquement et n'ont rien à faire sur Vercel.

## [0.7.3] — 2026-10-22 — Les appels sans numéro visible

### Ajouté
- `save_caller_details` accepte un numéro **dicté** par l'appelant, et Sophie sait le
  demander quand le numéro ne s'affiche pas.
- Une fois le contact identifié, il est rattaché à l'appel : tous les outils suivants le
  retrouvent sans redemander le numéro.

### Pourquoi
Deux situations bien réelles, pas seulement le confort des essais. Un client sur appel
masqué ne pouvait être rattaché à aucune fiche : ni prospect, ni rendez-vous, ni
historique. Et un essai depuis le navigateur n'a jamais de numéro, ce qui rendait la moitié
du produit invérifiable sans acheter une ligne téléphonique.

### Ordre de confiance, inchangé dans son principe
Le contact déjà rattaché à l'appel, puis le numéro venu du réseau, puis seulement le numéro
dicté. Le dernier passe par la reconnaissance vocale : il est le moins sûr, il arrive donc
en dernier.

## [0.7.2] — 2026-10-22 — Un appel se termine vraiment

### Corrigé
- **Les appels restaient « en cours » pour toujours.** Vapi envoie la durée en virgule
  flottante ; la colonne est un entier. PostgreSQL rejetait la mise à jour **entière**, donc
  le statut, la fin et la durée ne s'écrivaient jamais. L'écriture suivante, elle,
  réussissait : la fiche affichait un appel en cours dont l'enregistrement était déjà en
  attente de traitement — un état impossible.
- **`closeCall` jetait le message d'erreur de la base.** C'est ce qui a rendu le bug
  invisible : l'écriture échouait sans que rien ne le signale. L'erreur est maintenant
  journalisée, et la fonction renvoie `null` au lieu de faire comme si tout allait bien.

### Ajouté
- `dureeEnSecondes()` : arrondit, et préfère l'absence à une valeur absurde. Une durée
  fausse dans une statistique est plus difficile à repérer qu'un trou.
- Trois tests, dont un qui vérifie que l'erreur d'écriture n'est plus avalée.

### La leçon
Deux fautes dans le même bug, et la seconde est la pire. Convertir une valeur avant de
l'écrire est une étourderie ordinaire. Ignorer le message d'erreur que la base renvoie
transforme une étourderie en énigme, et c'est un choix qui avait été fait à l'écriture.

## [0.7.1] — 2026-10-22 — Tester sans numéro de téléphone

### Ajouté
- Un essai depuis le navigateur crée désormais un appel dans l'application, à condition que
  l'adresse des événements porte `?org=<uuid>`.

### Pourquoi
Les numéros gratuits de Vapi sont américains. Les appeler depuis la Belgique coûte à
l'opérateur de l'utilisatrice, et un vrai numéro français ou belge demande un K-bis ou un
extrait BCE, un numéro de TVA et environ 72 heures de validation — à faire avant de vendre,
pas avant de tester.

Ce chemin permet de vérifier tout le produit — contacts, prospects, tâches, rendez-vous,
fiche d'appel — sans numéro et sans frais.

### Garde-fou
`is_test` est **forcé** à vrai sur ces appels, et `to_e164` reste nul. Un appel sans numéro
appelé est inatteignable par un vrai client : personne ne compose un numéro qui n'existe
pas. Trois tests verrouillent cette règle, dont un qui vérifie que le chemin normal reste
prioritaire — si celui-ci passait devant, un vrai appel pourrait être marqué comme essai et
disparaître des statistiques.

## [0.7.0] — 2026-10-22 — Sophie sait travailler

> **Écrit, non vérifié.** Rien de cette version n'a été exercé avec un vrai appel.
> `docs/VERIFICATION_PHASE4.md` liste les appels à passer et ce qu'il faut observer.
> Les contrôles automatiques passent, ce qui ne prouve rien : les trois bugs de la semaine
> avaient tous un build vert.

### Ajouté — les outils métier de Sophie
Six outils, qui parlent à la base et non au fournisseur de voix. Ils restent valables si le
fournisseur change.

- `identify_caller` — reconnaît un client à son numéro. Le numéro vient du réseau, jamais
  du modèle : c'est la seule donnée de l'appel qu'on ne peut pas mal entendre.
- `save_caller_details` — nom, adresse, e-mail. N'écrit que les champs réellement fournis :
  un client qui ne redonne pas son adresse ne doit pas la voir effacée.
- `create_lead` — la demande, avec l'urgence si le client l'exprime.
- `create_task` — « rappelez-moi demain matin » devient un rappel daté.
- `create_pending_appointment` — toujours `PENDING_APPROVAL`. Sophie ne confirme jamais à
  la place de l'artisan (section 22). Si la base refuse le créneau, Sophie en propose un
  autre : la prévention des doubles réservations est dans la base, pas dans l'IA.
- `request_human_transfer` — dit la vérité quand aucun transfert n'est possible, plutôt que
  de faire patienter pour rien.

Aucun outil ne permet de confirmer, refuser ou annuler un rendez-vous. Un test interdit
leur apparition : ce serait une régression de principe, pas un ajout de fonctionnalité.

### Ajouté — l'écran des appels
- Liste des appels, et fiche détaillée : qui, quand, combien de temps, le rendez-vous issu
  de l'appel, et le lecteur audio.
- Quand l'audio, la transcription ou le résumé manquent, la fiche **dit pourquoi**. Un bloc
  vide fait croire à une panne.

### Corrigé
- `Number("")` vaut zéro : une durée non renseignée devenait un rendez-vous de zéro minute.
  Trouvé par un test écrit en même temps que le code.
- Deux paramètres d'outil n'avaient pas de description. La description est tout ce que le
  modèle lit pour décider quoi y mettre ; sans elle, il remplit au hasard.

### Pas encore fait
L'audio dans l'espace européen, la transcription, le résumé, et la configuration
automatique de l'assistant depuis les écrans de réglage. Les quatre demandent
`VOICE_API_KEY` sur Vercel.

## [0.6.2] — 2026-10-22 — Premier appel réel, et ce qu'il a appris

**Premier essai vocal réussi.** Sophie a répondu, appelé `check_availability`, et notre
serveur a répondu pendant la conversation. La chaîne complète tient. Deux problèmes relevés
pendant cet essai, corrigés ici.

### Corrigé
- **« Lundi prochain est déjà passé ».** Un modèle de langage n'a pas d'horloge : il
  calculait les dates relatives à partir d'une date imaginaire, souvent celle de son
  entraînement. `check_availability` rappelle maintenant la date du jour dans son message
  d'erreur, et refuse aussi les dates à plus d'un an — presque toujours une erreur d'année.
  La vraie correction est dans les instructions de l'assistant, où la date du jour doit
  être injectée par le fournisseur de voix ; ceci est le filet.

### Ajouté
- `/api/voice/events` : les appels apparaissent enfin dans le produit. Ouverture à la
  sonnerie, fermeture à la fin, programmation des traitements post-appel.
  - Répond toujours 200 sauf sur signature invalide : un code d'erreur ferait réessayer le
    fournisseur, et ses réessais arrivent dans le désordre.
  - Un essai depuis le navigateur n'a pas de numéro appelé et ne crée donc aucun appel.
    C'est voulu : inventer une organisation serait pire que de ne rien enregistrer.
  - Distingue un appel échoué techniquement d'un appel terminé normalement — l'artisan ne
    réagit pas pareil aux deux.

## [0.6.1] — 2026-10-22 — L'organisation peut venir de l'adresse de l'outil

### Ajouté
- `/api/voice/tools` accepte `?org=<uuid>` comme source d'organisation, en plus du numéro
  appelé, de l'appel déjà ouvert et des métadonnées de l'assistant.

### Pourquoi
Un essai depuis le navigateur n'a aucun numéro appelé, et l'interface de Vapi ne laisse plus
modifier les métadonnées de l'assistant à la main. L'adresse du serveur, elle, reste un champ
texte éditable partout. Elle est configurée par nous, pas par le modèle : même niveau de
confiance que les métadonnées, pour une mise en œuvre plus robuste aux changements
d'interface du fournisseur.

L'ordre de résolution reste inchangé : le numéro appelé passe toujours devant, parce que
c'est la seule source vérifiée contre nos propres tables.

## [0.6.0] — 2026-10-20 — Un appel existe dans le produit (Phase 4, début)

### Corrigé — à appliquer avant tout essai téléphonique
- **Les outils de Sophie échouaient systématiquement pendant un appel.** `is_org_member()`
  exigeait un utilisateur connecté ; pendant un appel il n'y en a aucun, c'est le serveur
  qui agit. `check_availability` aurait répondu « impossible de consulter l'agenda » à
  chaque appel. Migration 0020 et ADR-027.

### Ajouté
- Migration 0019 : tables `phone_numbers` et `calls`.
  - `phone_numbers` relie un numéro appelé à une organisation. C'est ce lien qui permet à
    Sophie de savoir chez qui elle travaille (ADR-022 : l'artisan renvoie son numéro vers
    le nôtre).
  - `calls` porte l'appel, avec quatre statuts indépendants — l'appel, l'enregistrement, la
    transcription et le résumé échouent séparément (sections 12 et 16).
  - Aucun droit d'écriture sur `calls` depuis le navigateur : un appel est un fait constaté
    par le fournisseur, jamais une affirmation du client.
- `src/lib/calls/registry.ts` : ouverture et fermeture d'un appel, idempotentes. Un webhook
  rejoué ne crée pas de doublon et ne fait pas revivre un appel terminé.
- `src/lib/sophie/announcement.ts` : construit l'annonce de début d'appel — nature d'IA,
  enregistrement quand il a réellement lieu, et moyen de s'opposer.
- Tests : transitions d'état, garde-fous sur la migration, détection des formulations
  d'annonce insuffisantes, et vérification que les fonctions appelées par le serveur
  acceptent le serveur.

### Modifié
- **La transparence sur la nature d'IA n'est plus désactivable.** `disclose_ai` est
  verrouillée à vrai par contrainte. Article 50 du règlement (UE) 2024/1689, applicable
  depuis le 2 août 2026. Un client ne peut pas désactiver une obligation légale depuis son
  tableau de bord — et c'est nous qui serions en faute de le lui permettre.

### Pas encore fait
La couche qui parle à Vapi n'est pas vérifiée contre un vrai appel. Rien n'est construit
par-dessus tant que l'essai n'a pas eu lieu.

## [0.5.4] — 2026-10-15 — Google Calendar vérifié en conditions réelles

### Modifié
- `google-calendar` passe de `BLOCKED_EXTERNAL_CONFIG` à **`TESTED`**. Exercé contre Google
  le 2026-10-15 : autorisation, jetons, synchronisation, puis vérification par l'usage —
  un événement réel de 10h à 11h a retiré les créneaux de 09:00 à 11:00 des disponibilités
  proposées, marge de 15 minutes comprise.
- `INTEGRATIONS.md` : ce qui a été exercé, ce qui ne l'est pas encore (écriture d'un
  rendez-vous, suppression, webhook — Phase 6), et ce qui manque avant d'ouvrir à des
  clients.

### Note
Pas `PRODUCTION_READY`. L'application Google est en mode Test : seules les adresses
inscrites comme testeurs peuvent connecter un agenda, 100 au maximum. Aucun client réel ne
le pourra avant la validation de l'application par Google.

### Corrigé
- `tests/calendar.test.ts` épinglait l'état `BLOCKED_EXTERNAL_CONFIG` de Google Calendar.
  Un test qui fige un état transitoire oblige à modifier un test chaque fois qu'un travail
  avance — c'est-à-dire qu'il apprend à modifier les tests. Il vérifie désormais ce qui doit
  rester vrai : les variables indispensables sont déclarées, et une intégration bloquée dit
  toujours par quoi.

### Aucun changement de comportement
Cette version ne contient que des corrections d'état et de documentation. Rien ne presse
pour la déployer ; elle peut accompagner la prochaine livraison fonctionnelle.

## [0.5.3] — 2026-10-14 — Connexion Google Calendar réparée

### Corrigé
- **La connexion d'un agenda Google échouait à la dernière étape.** Google acceptait, les
  jetons étaient en main, et l'écriture en base était rejetée : la contrainte d'unicité de
  `calendar_connections` portait sur une expression (`coalesce`), que `ON CONFLICT` ne peut
  pas déduire. Migration 0018 : index sur colonnes simples avec `nulls not distinct`, même
  garantie, cette fois utilisable.
- L'écran affichait « La connexion a échoué » alors que le code connaissait le motif exact.
  Trois motifs distincts sont maintenant transmis et expliqués, avec le geste à faire.
- L'échec « Google n'a pas fourni de jeton de rafraîchissement » n'était pas journalisé.
  Il l'est.

### Ajouté
- `tests/upsert-constraints.test.ts` : pour chaque `onConflict` du code, exige une
  contrainte unique sur colonnes simples dans les migrations. Vérifié dans les deux sens —
  il échoue sur l'état d'avant la migration 0018.
- ADR-025.

### À faire après mise à jour
Appliquer la migration `0018_calendar_connection_upsert.sql` dans Supabase **avant** de
retenter la connexion. Sans elle, le code corrigé échouera de la même façon.

## [0.5.2] — 2026-10-14 — Déploiement débloqué, agenda synchronisé à la demande

### Corrigé
- **Le déploiement de la 0.5.1 était refusé par Vercel.** La tâche planifiée de
  synchronisation d'agenda était réglée sur toutes les quinze minutes ; un compte Hobby
  n'accepte qu'une exécution quotidienne et rejette le déploiement avant la compilation.
  La version 0.5.1 n'a donc jamais pu être mise en ligne, et la connexion Google Calendar
  a semblé absente du produit alors qu'elle était écrite et testée.

### Ajouté
- `ensureCalendarFresh()` : synchronisation de l'agenda au moment où une réponse en dépend
  — ouverture de la page Agenda, et avant tout `check_availability` pendant un appel.
  Ne synchronise que si les données sont périmées, abandonne au bout de six secondes,
  ignore une connexion qui échoue en boucle, ne lève jamais.
- `tests/vercel-config.test.ts` : échoue si `vercel.json` déclare une tâche plus fréquente
  que quotidienne, ou si la région de déploiement quitte l'Europe. Seul contrôle local
  capable d'attraper cette classe d'erreur.
- ADR-024.

### Modifié
- `vercel.json` : tâche planifiée à `0 4 * * *`, une fois par jour.
- `/api/jobs/calendar-sync` : seuil porté à une heure. Ce travail ne garantit plus la
  fraîcheur, il rattrape les connexions que personne n'a consultées.

### Pourquoi ralentir la tâche n'aurait pas suffi
Un agenda est considéré fiable moins de trente minutes après sa dernière lecture. Une
synchronisation quotidienne l'aurait laissé périmé vingt-trois heures sur vingt-quatre, et
Sophie aurait refusé presque tous les rendez-vous sans que rien n'ait l'air cassé.

## [0.5.1] — 2026-10-13 — Domaine zelicall.com

### Modifié
- Le domaine de production devient **zelicall.com**. Aucun changement de code : toutes les
  adresses étaient déjà lues depuis des variables d'environnement, l'ancienne n'apparaissait
  que dans la documentation.
- `DEPLOYMENT.md` : procédure pour relier le domaine à Vercel, et les trois endroits à
  mettre à jour hors du code — `NEXT_PUBLIC_APP_URL`, les redirections Supabase Auth, les
  URI autorisés Google.
- Les URI de redirection Google listent maintenant les deux domaines, pour pouvoir
  continuer à tester si zelicall.com n'est pas encore propagé.
- ADR-023.

### Supprimé
- Un tableau d'URL périmé dans `DEPLOYMENT.md`, hérité de la version 0.1. Il annonçait
  `/api/jobs/run` et `/api/webhooks/voice`, deux adresses qui n'existent pas.

## [0.5.0] — 2026-09-24 — Google Calendar réel et socle de la Phase 4

**État : `TECHNICALLY READY` + `LEGAL REVIEW REQUIRED`.**
Google Calendar et Sophie Voice sont `BLOCKED_EXTERNAL_CONFIG` : le code est écrit, aucun
compte n'existe encore. Voir `src/lib/providers/status.ts`.

### Sécurité — corrigé
- **Les jetons d'agenda étaient lisibles par tout membre connecté.** La migration 0016
  accordait `select` sur toute la table `calendar_connections` à `authenticated`, avec une
  policy ouverte aux membres — alors qu'un commentaire du même fichier affirmait l'inverse.
  La migration 0017 révoque ce privilège et ne réaccorde que les colonnes non sensibles,
  au niveau colonne. Voir ADR-021.
- Les jetons sont désormais chiffrés par l'application en AES-256-GCM, clé hors base
  (`SECRETS_ENCRYPTION_KEY`). Une copie de la base ne suffit plus à les obtenir.
- Chaque connexion, déconnexion et révocation est journalisée dans `audit_logs`.

### Ajouté — Google Calendar
- Migration `0017` : privilèges au niveau colonne, `calendar_busy_blocks`,
  `calendar_sync_state()`, et `available_slots()` qui exclut désormais les occupations
  importées.
- `CalendarProvider` et son implémentation Google, écrite avec `fetch` plutôt qu'avec le
  SDK officiel — celui-ci pèse des dizaines de mégaoctets par fonction serverless.
- Flux OAuth complet : état signé avec HMAC et horodaté, revérification de la session au
  retour, refus d'une connexion sans jeton de rafraîchissement durable.
- Synchronisation incrémentale avec reprise complète automatique quand Google refuse le
  jeton (410), webhook de notification authentifié par jeton de canal, et tâche planifiée
  de rattrapage toutes les quinze minutes.
- Écriture des rendez-vous confirmés dans l'agenda, suppression à l'annulation.
- **Trois états de confiance distincts** : non connecté, connecté et à jour, connecté mais
  périmé. Le troisième est le plus dangereux parce qu'il ressemble au deuxième ; l'interface
  et l'outil `check_availability` le traitent explicitement (sections 19 et 43).
- Si l'écriture vers Google échoue après une confirmation, le rendez-vous reste confirmé
  chez nous, l'écart est visible, et un bouton permet de réessayer. On n'annule pas un
  rendez-vous réel à cause d'une panne d'agenda (section 22).

### Ajouté — socle de la Phase 4
- Les quatre abstractions demandées : `TelephonyProvider`, `VoiceAIProvider`,
  `MessagingProvider`, `TranscriptionProvider`.
- `VapiVoiceProvider` pour la partie testable sans compte : vérification HMAC avec
  protection contre le rejeu, décodage des appels d'outils, mise en forme des réponses.
- Endpoint `/api/voice/tools` et deux outils métier réels : `check_availability` et
  `get_business_information`. Ils valident l'organisation, les données et les règles
  métier côté serveur — Sophie ne produit aucune vérité métier.
- `src/lib/providers/status.ts` : registre des états d'intégration, avec un test qui
  interdit d'annoncer une intégration externe comme `PRODUCTION_READY`.

### Documenté
- **ADR-020** : comparaison argumentée de Vapi et d'OpenAI Realtime sur quatorze critères,
  et choix de Vapi en région européenne. Ce qui tranche n'est pas la quantité de code :
  l'API Realtime en mode SIP exige une WebSocket maintenue pendant tout l'appel, ce que
  les fonctions Vercel ne permettent pas.
- **ADR-021** : chiffrement des jetons d'agenda.
- **ADR-022** : acquisition des numéros de téléphone — **décision ouverte**. Un numéro
  français exige un K-bis, un numéro belge une adresse dans la zone de l'indicatif et un
  numéro de TVA belge. Cela touche le modèle commercial.
- `DEPLOYMENT.md` : étapes exactes de création des comptes Google Cloud et Vapi.
- `LEGAL_COMPLIANCE.md` : contrainte réglementaire sur les numéros, et audit à mener sur
  la chaîne de sous-traitants du fournisseur de voix.

### Corrigé
- Le titre « Equipe » de la page Plus n'avait pas d'accent — reste de la correction
  incomplète de la version 0.2.11, repéré par un avertissement du build.

## [0.4.0] — 2026-09-09 — Phase 3 : agenda et disponibilités

**État : `TECHNICALLY READY` + `LEGAL REVIEW REQUIRED`.**

### Ajouté
- Migration `0015_appointments` : table `appointments` avec les huit états du cycle de vie,
  et surtout **une contrainte d'exclusion PostgreSQL** qui rend la double réservation
  impossible. Deux réservations simultanées : la seconde échoue en base, quelles que
  soient les conditions de course côté application. L'IA n'est jamais le verrou.
- Holds avec expiration, libérés automatiquement avant chaque réservation : un appel
  interrompu ne bloque plus un créneau indéfiniment.
- `book_appointment()` et `set_appointment_status()` : chemin unique de création et de
  changement d'état, traduisant le refus de la contrainte en message compréhensible.
- Migration `0016_availability` : `available_slots()` calcule les créneaux réellement
  libres à partir des horaires, des rendez-vous, des holds, des absences et de la marge
  entre interventions. Rien n'est estimé côté application.
- `calendar_connections` et la vue `calendar_status` : la structure de l'intégration
  Google Calendar, avec les jetons hors de portée du navigateur.
- Écran Agenda : réservation avec choix du créneau parmi les disponibilités réelles,
  rendez-vous groupés par jour, actions selon l'état.
- Le bloc « Aujourd'hui » de l'accueil affiche les vrais rendez-vous du jour.

### Notes
- Google Calendar n'est pas encore branché : il demande un compte Google Cloud et des
  identifiants OAuth. L'écran le dit explicitement plutôt que de laisser croire que les
  créneaux tiennent compte d'un agenda externe.
- Un rendez-vous annulé n'est jamais supprimé (section 21).

## [0.3.2] — 2026-09-09 — Fiche contact, tâches et recherche

Fin de la Phase 2. **État : `TECHNICALLY READY` + `LEGAL REVIEW REQUIRED`.**

### Ajouté
- Fiche contact : identité, appel direct, prospects du client, tâches, coordonnées
  modifiables. La structure de l'historique est celle qui accueillera les appels, les SMS
  et les rendez-vous aux phases suivantes.
- Tâches rattachées à un contact : création avec échéance facultative, case à cocher, mise
  en évidence des retards. Elles alimentent les compteurs de l'accueil.
- Recherche globale sur l'écran Prospects : nom, entreprise, ville, et téléphone normalisé
  — taper quelques chiffres d'un numéro suffit. La recherche passe par la barre d'adresse,
  donc le retour arrière et le rechargement la conservent.
- Lien du prospect vers la fiche de son client.

### Modifié
- Le bloc d'accueil « À traiter » devient « Ce qui presse ». Il portait le même nom qu'une
  étape du pipeline sans recouvrir la même chose, ce qui a réellement induit en erreur :
  un prospect à l'étape « À traiter » n'apparaît pas dans ce bloc, qui ne compte que les
  urgences, les nouveaux prospects et les tâches en retard.
- Un contact complété à la main cesse d'être marqué provisoire.

## [0.3.1] — 2026-09-09 — Lisibilité du bloc « À traiter »

### Corrigé
- Un résultat vide de `dashboard_counts()` était traité comme un succès à zéro : un échec
  silencieux s'affichait donc en « Rien ne vous attend » rassurant. Il est désormais
  signalé comme une erreur.
- L'accueil porte explicitement `force-dynamic` au lieu de dépendre de l'héritage du
  layout.

### Modifié
- Quand rien ne demande d'action mais que des prospects sont en cours, l'accueil le dit et
  propose d'y aller. Auparavant, un artisan venant de créer un prospect ne voyait aucune
  trace de son action : le bloc ne compte que les urgences, les nouveaux prospects et les
  tâches en retard.

## [0.3.0] — 2026-09-08 — Phase 2 : CRM

**État : `TECHNICALLY READY` + `LEGAL REVIEW REQUIRED`.**

### Ajouté
- Migration `0013_crm` : `contacts`, `leads`, `tasks`, avec RLS, privilèges et index.
  Déduplication des contacts par téléphone normalisé — index unique en base, pas seulement
  une vérification applicative.
- Migration `0014_crm_search` : `search_crm()` (nom, entreprise, ville, et téléphone
  normalisé), `dashboard_counts()` (compteurs de l'accueil, calculés dans le fuseau de
  l'entreprise), `find_contact_by_phone()` — la fonction que Sophie utilisera en Phase 4,
  exposée dès maintenant pour être éprouvée avant que de vrais appels en dépendent.
- Pipeline `NEW → QUALIFIED → APPOINTMENT → CUSTOMER → WON | LOST`, avec transitions
  contrôlées **côté serveur** : un bouton masqué n'est pas une protection. Rouvrir un
  prospect perdu est permis, c'est fréquent et légitime.
- Écran Prospects avec filtres (en cours, urgents, nouveaux, tous), création d'un prospect
  qui crée ou retrouve le contact, fiche prospect avec appel direct et changement d'étape.
- Le bloc « À traiter » de l'accueil affiche enfin de vrais compteurs : urgences, nouveaux
  prospects, tâches en retard — chacun cliquable vers la liste filtrée.
- Tests du pipeline, des transitions, des tâches en retard et du nom affichable.

### Notes
- Les tâches ont leur table et leurs compteurs ; leur interface arrive avec la fiche
  contact.
- L'accueil renvoie des compteurs à zéro plutôt que de planter si la requête échoue :
  c'est le premier écran ouvert, il doit toujours s'afficher.

## [0.2.12] — 2026-09-08 — Installation PWA et passe de design

### Ajouté
- Bouton d'installation dans l'en-tête. Sur Android il déclenche l'invite native ; sur
  iPhone, où aucune API n'existe, il explique le geste (Partager → Sur l'écran d'accueil).
  Il disparaît une fois l'application installée. Ce n'est pas un confort : sur iOS, les
  notifications d'une application web ne fonctionnent que si elle a été installée, et
  « rendez-vous à valider » est le cœur du produit.
- Icônes dans la navigation basse : un texte se lit, une icône se reconnaît.

### Modifié
- Palette revue. Le fond passe du blanc à un gris-vert très pâle : le blanc pur éblouit en
  plein soleil, là où l'artisan regarde son téléphone. Vert plus profond et plus saturé.
- Hiérarchie visuelle par **arête de statut** : une bande de couleur à gauche des blocs qui
  demandent une action, rien pour les autres. Remplace des cartes toutes identiques, où
  « Configuration de Sophie » et « Rien ne vous attend » avaient le même poids.
- États vides en pointillés et en gris : ils informent, ils ne réclament pas.
- Deux rayons de bordure au lieu d'un seul, selon le rôle de la surface.

## [0.2.11] — 2026-09-08 — Orthographe de l'interface

### Corrigé
- Les accents manquaient dans tous les textes visibles : « prete », « repond », « regles »,
  « taches », « Creer mon compte », « Se deconnecter », « Proprietaire », « Etape »,
  « equipe », « parametres », et les messages d'erreur des actions serveur. Héritage de
  mon écriture du SQL sans accents, qui avait débordé dans l'interface.
- Reformulation de « {n} % termine » en « {n} % de la configuration est fait », plus clair.

### Notes
- Les occurrences restantes sont des commentaires de code, des chemins de route
  (`/onboarding/metier`) et un nom d'option HTML : elles ne sont pas visibles par
  l'utilisateur et ne doivent pas être touchées.

## [0.2.10] — 2026-09-08 — Correctif : export interdit dans une action serveur

### Corrigé
- `src/app/onboarding/actions.ts` exportait `SUPPORTED_COUNTRIES`, un objet. Un fichier
  `"use server"` ne peut exporter que des fonctions asynchrones : Next levait
  « A "use server" file can only export async functions » **au moment de soumettre le
  formulaire**, pas au build. C'était la cause réelle de l'erreur après la saisie du nom
  de l'entreprise, et ce qui empêchait `set_onboarding_step()` de s'exécuter.
- L'objet n'était utilisé nulle part ; il est supprimé.

### Ajouté
- `tests/server-actions.test.ts` : vérifie que tout fichier `"use server"` n'exporte que
  des fonctions asynchrones ou des types. Ce défaut passait le build et le typecheck sans
  broncher, il n'apparaissait qu'au clic de l'utilisateur.

## [0.2.9] — 2026-09-08 — Correctif : boucle de redirection dans l'onboarding

### Corrigé
- `/onboarding` redirigeait vers la route de l'étape courante. Quand cette étape était
  encore `ORGANIZATION`, cette route **était cette page elle-même** : boucle infinie,
  transformée par Next en « Application error » après la création de l'entreprise. Une
  page ne se redirige plus jamais vers elle-même, ni dans la page ni dans la garde d'étape.
- L'échec de `set_onboarding_step()` était ignoré silencieusement, ce qui laissait
  l'onboarding bloqué à la première étape sans message. Il est désormais signalé.
- Test de régression : aucune étape ne partage sa route avec une autre.

## [0.2.8] — 2026-09-08 — Correctif : variables facultatives en production

### Corrigé
- L'application échouait en production avec « Configuration incomplete :
  NEXT_PUBLIC_APP_URL, NEXT_PUBLIC_APP_ENV » alors que ces deux variables ont une valeur
  par défaut et que tout fonctionnait en développement.

  Cause : Next.js remplace les variables `NEXT_PUBLIC_` au moment du build. Une variable
  absente devient une **chaîne vide**, pas `undefined` — or `.default()` de zod ne
  s'applique qu'à `undefined`. La chaîne vide était donc validée, et rejetée. En
  développement, `process.env` étant lu à l'exécution, le problème n'apparaissait pas.

  Les valeurs vides sont désormais converties en `undefined` avant validation.
- Test de régression ajouté.

## [0.2.7] — 2026-09-08 — Sonde de connectivite Supabase

### Ajouté
- `/api/health/supabase` : exerce réellement le chemin utilisé par les pages — création du
  client, lecture de session, requête sur une table protégée par RLS — et renvoie le
  message d'erreur exact de chaque étape. Transforme un « Application error » opaque en
  diagnostic lisible, sans exposer aucune valeur secrète.

### Corrigé
- `/api/health` affichait `environment: ""` : `??` ne rattrape pas la chaîne vide, `||` si.

## [0.2.6] — 2026-09-08 — Diagnostic de configuration

### Corrigé
- `/onboarding` renvoyait vers `/app` au lieu de reprendre l'onboarding à l'étape en
  cours : une modification de la Phase 1 n'avait pas été appliquée. Le build le signalait
  par un avertissement `'STEP_ROUTES' is defined but never used`, passé inaperçu.
- `/api/health` affichait toujours `version: 0.1.0` et `environment: ""` : la version est
  désormais lue depuis `package.json`, et l'environnement indique `non defini` plutôt
  qu'une chaîne vide trompeuse. Ces deux valeurs m'avaient conduit à un faux diagnostic.

### Ajouté
- `/api/health` indique quelles variables d'environnement sont présentes — jamais leur
  valeur — et renvoie 503 si l'une manque.
- Le middleware affiche un message lisible nommant les variables manquantes, au lieu de
  laisser une exception opaque « Application error ».

## [0.2.5] — 2026-09-08 — Isolation multi-tenant vérifiée

Pas de changement de code. Cette entrée consigne un jalon.

### Vérifié
- La suite d'isolation multi-tenant s'est exécutée pour la première fois contre une vraie
  base Supabase : 50 tests passés, aucun ignoré. L'isolation entre organisations est
  désormais prouvée, et non plus seulement conçue.
- Les douze migrations sont appliquées et confirmées par les scripts de vérification.

### Notes
- Reste ouvert : `src/types/database.ts` est encore écrit à la main et doit être régénéré
  depuis le schéma réel (ADR-012).

## [0.2.4] — 2026-09-08 — Correctif : privilèges de table manquants

**Bug révélé par la première exécution réelle des tests d'isolation.**

### Corrigé
- Migration `0012_table_grants` : les policies RLS existaient, mais les `GRANT` au niveau
  des tables manquaient. Postgres vérifie le privilège **avant** la policy — résultat,
  `permission denied for table organizations` pour tout utilisateur connecté, y compris
  sur ses propres données. Nous nous reposions sur les privilèges par défaut de Supabase,
  qui ne se sont pas appliqués. Chaque privilège est désormais déclaré explicitement, et
  les privilèges par défaut sont fixés pour les tables futures.
- Le test « s'ajouter comme membre d'un autre tenant est refusé » passait pour la mauvaise
  raison : il attendait le code `42501`, que renvoient aussi bien un refus RLS qu'un
  privilège manquant. Il vérifie maintenant que le refus vient bien de RLS.

### Ajouté
- Quatre contrôles **positifs** dans la suite d'isolation : un membre lit bien sa propre
  organisation, sa propre équipe, ses activités et le catalogue des métiers. Sans eux, une
  base totalement verrouillée ressemblait à un succès — tous les contrôles négatifs
  passaient, pour la mauvaise raison.
- `01_verify_schema.sql` détecte les tables ayant des policies mais aucun privilège.

## [0.2.3] — 2026-09-08 — Chargement fiable de la configuration de test

### Corrigé
- Les variables de `.env.local` étaient injectées dans `process.env` depuis le fichier de
  configuration Vitest. Or les tests s'exécutent dans des processus séparés : la mutation
  ne leur parvenait pas de façon fiable, et la suite d'isolation se marquait « ignorée »
  malgré une configuration correcte. Elles passent désormais par `test.env`.

### Ajouté
- `npm run check:env` : diagnostic de `.env.local` — encodage UTF-16, BOM, espaces autour
  du signe égal, guillemets, clés absentes ou trop courtes. N'affiche jamais la valeur
  d'une clé, seulement son nom et sa longueur.

## [0.2.2] — 2026-09-08 — Correctif : configuration des tests

### Corrigé
- Vitest ne lit pas `.env.local` (contrairement à Next.js). Les variables
  `SUPABASE_TEST_*` étaient donc invisibles pour la suite d'isolation, qui se marquait
  « ignorée » alors que la configuration était présente — un faux négatif silencieux sur
  un contrôle de sécurité. `vitest.config.ts` charge désormais explicitement le fichier.
- Message plus explicite quand la suite est réellement non configurée.

### Ajouté
- `tests/env-loading.test.ts` : vérifie que les variables déclarées dans `.env.local`
  arrivent bien dans `process.env`.

## [0.2.1] — 2026-09-07 — Scripts de vérification

### Ajouté
- `supabase/checks/01_verify_schema.sql` : contrôle en lecture seule des tables, fonctions
  et colonnes attendues, avec le numéro de migration pour chaque objet manquant. Détecte
  aussi les tables sans RLS et les tables avec RLS mais sans policy.
- `supabase/checks/02_verify_content.sql` : catalogue de métiers, modèles d'annonce,
  garde-fous de conformité.
- `supabase/checks/README.md` : lecture des résultats et ordre d'application.

## [0.2.0] — 2026-09-07 — Phase 1 : entreprise et Sophie

**État : `TECHNICALLY READY` + `LEGAL REVIEW REQUIRED`.**

### Ajouté
- Migration `0009_profession_templates` : modèles de métier avec services suggérés,
  questions de qualification, catégories d'urgence, vocabulaire et durées. Catalogue de
  douze métiers, dont « Autre » avec saisie libre. Modifiable depuis la console plateforme.
- Migration `0010_business_configuration` : `business_profiles`, `services`,
  `business_hours`, `absences`, avec RLS et normalisation du téléphone.
- Migration `0011_sophie_configuration` : `sophie_configurations`, `business_knowledge`,
  fonctions `apply_profession_template()` et `set_onboarding_step()`.
- Onboarding complet en sept étapes, sauvegardé au fur et à mesure et reprenable :
  entreprise, métier, services, horaires, agenda, Sophie, appels.
- Garde d'étape : on revient en arrière librement, on ne saute pas en avant. L'organisation
  fait foi, jamais l'URL.
- Éditeur de services : activation, durée, ajout personnalisé, indication de prix en texte.
- Éditeur d'horaires : sept jours, durée standard, marge entre interventions.
- Configuration de Sophie : nom, ton, phrase d'accueil, consignes, transparence sur sa
  nature d'assistante virtuelle.
- Règles de prise d'appel avec numéro de transfert.
- Accueil : reprise de la configuration, message adapté une fois terminée.
- Tests : validation des horaires, cohérence du parcours d'onboarding.

### Notes
- L'étape agenda annonce honnêtement que Google Calendar arrive en Phase 3 plutôt que
  d'afficher un bouton qui ne connecte rien.
- `sophie_configurations.is_active` reste faux : la prise d'appel réelle demande la
  Phase 4.
- Les services issus d'un modèle de métier sont remplacés si l'on change de métier ; ceux
  ajoutés par l'entreprise sont conservés.

## [0.1.5] — 2026-09-07 — Région d'exécution européenne

### Ajouté
- `vercel.json` : `"regions": ["fra1"]`. Le projet s'exécutait à `iad1` (Washington), donc
  hors UE, ce qui contredisait l'engagement du registre des sous-traitants (L2).
- `DEPLOYMENT.md` : tableau des réglages Vercel à vérifier, diagnostic du taux d'erreur
  à 100 %.

### Modifié
- `LEGAL_COMPLIANCE.md` : entrée Vercel du registre mise à jour avec le constat et la
  correction ; le cas du middleware en périphérie est consigné comme point ouvert.

## [0.1.4] — 2026-09-07 — Correctif de déploiement

### Corrigé
- Le build échouait au prérendu des pages sous `(app)` lorsque les variables
  d'environnement Supabase étaient absentes. Ces pages dépendent de la session et ne
  doivent jamais être prérendues : `export const dynamic = "force-dynamic"` est ajouté sur
  le layout `(app)`, la page racine et l'onboarding. Le build passe désormais sans aucune
  variable d'environnement.
- Message d'erreur de configuration : il indique maintenant quoi faire sur Vercel, et
  rappelle qu'une variable `NEXT_PUBLIC_` exige un nouveau déploiement.

### Modifié
- `engines.node` passe de `>=20.9.0` à `22.x` : une plage ouverte laissait Vercel changer
  de version majeure sans préavis.
- `DEPLOYMENT.md` : section de dépannage.

## [0.1.3] — 2026-09-07 — Organisations d'essai

**État : `TECHNICALLY READY` + `LEGAL REVIEW REQUIRED`.**

### Ajouté
- Migration `0008_test_organizations` : `is_test_organization` sur `organizations`, faux
  par défaut, avec traçabilité de l'activation.
- Trigger réservant la bascule en mode test à l'administration de la plateforme.
- Fonction `call_is_test(org_id, requested_test)` : seule qualification faisant foi.
- Section « Faire ses propres essais d'enregistrement » dans `LEGAL_COMPLIANCE.md`.
- ADR-019.
- Tests : le drapeau de test est ignoré hors organisation d'essai ; un propriétaire ne
  peut pas basculer son organisation en mode test.

### Modifié
- `recording_allowed()` : un appel de test n'est reconnu que dans une organisation
  d'essai. Ailleurs, le drapeau est ignoré et l'annonce validée reste obligatoire.

### Sécurité
- Le mode test passe d'une convention déclarative à une garantie de la base.

## [0.1.2] — 2026-09-07 — Cadre de conformité

**État : `TECHNICALLY READY` + `LEGAL REVIEW REQUIRED`.** Pas `PRODUCTION READY`.

### Ajouté
- `docs/LEGAL_COMPLIANCE.md` : définition des trois états de maturité,
  `PRE_PRODUCTION_LEGAL_CHECKLIST` (L1 à L12), checklist des clauses du DPA à faire
  rédiger, registre des fournisseurs et sous-traitants ultérieurs, qualification du rôle
  de Sophie IA par traitement, état des durées de conservation.
- Migration `0007_recording_notice_templates` : textes d'annonce par pays et par langue,
  `is_legally_validated` faux par défaut, traçabilité de la validation, résolution par
  `resolve_recording_notice()`.
- Fonction `recording_allowed(org_id, is_test)` : refuse **en base** l'enregistrement d'un
  appel réel si l'annonce applicable n'est pas validée. Les appels de test restent permis.
- `isRealRecordingAllowed()` et `recordingBlockers()` côté application, avec tests.
- ADR-015 à ADR-018.

### Modifié
- Le texte d'annonce du code est explicitement marqué `NON VALIDÉ JURIDIQUEMENT` et n'est
  plus qu'un secours de développement.
- `ROADMAP.md` : tableau des portes juridiques et états de maturité par livraison.
- `CLAUDE_HANDOFF.md` : état de maturité en tête de document, décisions ouvertes listées.

### Notes
- Les durées de conservation autres que l'audio restent une décision ouverte (ADR-018).
  Aucune valeur ne sera inventée.
- La région d'hébergement des fournisseurs de téléphonie, de voix et d'IA est inconnue
  tant qu'ils ne sont pas choisis (ADR-017).

## [0.1.1] — 2026-09-07 — Politique d'enregistrement

Amendement de la Phase 0 après décision produit : lancement France et Belgique, audio
conservé 30 jours maximum.

### Ajouté
- Migration `0006_audio_retention_policy` : `recording_enabled`, `audio_retention_days`
  (plafonné à 30 par contrainte), `recording_notice_required`, `recording_notice_text`,
  `recording_policy_accepted_at` sur `organizations`.
- Contrainte empêchant d'activer l'enregistrement sans acceptation préalable de la charte.
- Table `audio_retention_events` : preuve de purge, lisible par l'entreprise concernée,
  écriture réservée au serveur.
- `src/lib/org/recording.ts` et ses tests.
- Section « Enregistrement des appels — France et Belgique » dans `SECURITY.md`.
- ADR-013 (rétention 30 jours) et ADR-014 (deux pays au lancement).

### Modifié
- L'onboarding ne propose plus que la France et la Belgique.
- `PRODUCT_SPEC.md` : la question du pays et de l'enregistrement est tranchée.

### Sécurité
- L'enregistrement est désactivé par défaut.
- Le plafond de 30 jours est appliqué en base, pas par le code applicatif.

## [0.1.0] — 2026-09-07 — Phase 0, fondations

### Ajouté
- Projet Next.js 15 (App Router) + React 19 + TypeScript strict + Tailwind CSS 4.
- Cinq migrations Supabase : extensions et fonctions utilitaires, identité et
  multi-tenant, activités et audit, fonctions d'autorisation, policies RLS.
- Tables `profiles`, `organizations`, `organization_members`,
  `organization_invitations`, `activities`, `audit_logs`.
- Fonctions `is_org_member`, `org_role`, `has_org_role`, `is_platform_admin`,
  `my_organizations`, `create_organization`.
- RLS activé sur toutes les tables publiques, avec une policy par opération.
- Trois clients Supabase séparés : navigateur, serveur, administration
  (`server-only`).
- Authentification e-mail et mot de passe : inscription, connexion, déconnexion,
  route de callback protégée contre l'open redirect.
- Middleware de rafraîchissement de session et de protection des routes.
- Première étape d'onboarding réellement fonctionnelle : création de l'entreprise.
- Coquille de l'application mobile : en-tête avec l'état de Sophie, navigation basse à
  cinq entrées, écrans Accueil, Prospects, Agenda, Appels, Sophie et Plus.
- Page Plus fonctionnelle : entreprise, équipe lue sous RLS, rôle, déconnexion.
- Design system : jetons de couleur et de typographie, composants Button, Field, Input,
  Sheet, et les quatre états chargement / vide / erreur / succès.
- PWA : manifeste, icônes, couleur de thème, zones sûres iOS.
- Tests : permissions RBAC, progression d'onboarding, et suite d'isolation multi-tenant
  contre une vraie base (ignorée si non configurée).
- Quatorze documents de mémoire du projet.
- Script `release:zip` produisant une archive complète de la version.

### Sécurité
- `is_platform_admin` non modifiable par l'utilisateur.
- Message d'erreur d'authentification indifférencié.
- En-têtes de sécurité HTTP.
- Trigger empêchant la suppression du dernier propriétaire d'une organisation.

### Notes
- Sophie ne répond pas encore au téléphone : la téléphonie arrive en Phase 4.
- Aucune clé externe n'est requise à ce stade, en dehors de Supabase.
