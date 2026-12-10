# Reprise du projet

> Ce document est le point d'entrée d'une nouvelle session. Lisez-le en premier, puis
> `PROJECT.md`, `ARCHITECTURE.md`, `DECISIONS.md`, `LEGAL_COMPLIANCE.md`, `CHANGELOG.md`.
> **Le code et les tests font foi.** Si ce document et le code divergent, vérifiez le code,
> corrigez ce document, et signalez l'écart.

---

## Où en est le projet

**Version** 0.62.0 · **Phases 0 à 7 écrites ; trois fonctions majeures jamais exercées en réel** · **Vérifié le 2026-12-10**

> **La console d'administration, le référencement et la mesure de fréquentation ont
> leurs propres documents** : `docs/ADMIN_DASHBOARD.md`, `docs/SEO.md`,
> `docs/ANALYTICS.md`. Les lire avant de toucher à `/admin`, au site public ou à la
> collecte.
>
> **Pour tout ce qui dépend de Zehra et non du code — comptes, clés, numéro, juridique —
> lire `docs/OWNER_ACTION_PLAN.md`.** C'est la liste ordonnée de ses actions, avec les
> dépendances et les preuves de réussite. Ne lui redemandez pas une étape qu'elle y a
> cochée.
>
> **Lire aussi `docs/FUNCTIONAL_AUDIT.md`** : l'état réel de chaque fonctionnalité, vérifié
> dans le code. Les sept problèmes qui y étaient listés en 0.14.0 ont été repris en
> 0.15.0 : six sont traités, le septième — l'usage réel des connaissances pendant un appel —
> demande un appel sur un vrai numéro.

**État de maturité : `TECHNICALLY READY` + `LEGAL REVIEW REQUIRED`.**
Pas `PRODUCTION READY`, et pas « candidate à la 1.0 » non plus. Trois fonctions centrales
n'ont jamais touché un service réel : le résumé (pas de clé d'IA), le SMS (pas de compte
opérateur), l'appel sur un vrai numéro (pas de numéro). La `PRE_PRODUCTION_LEGAL_CHECKLIST`
de `docs/LEGAL_COMPLIANCE.md` reste ouverte.

### Le scénario du cahier des charges, section 63

| Étape | État |
|---|---|
| Configuration entreprise, métier, services, horaires | ✅ vérifié |
| Agenda Google connecté | ✅ vérifié le 2026-10-15 par un événement réel |
| Un client appelle, Sophie répond en français | ✅ vérifié les 22 et 23 octobre |
| Elle comprend, identifie ou crée le contact | ✅ vérifié |
| Elle vérifie les vraies disponibilités, propose un créneau | ✅ vérifié |
| Le créneau est bloqué, rendez-vous « À valider » | ✅ vérifié |
| L'artisan est alerté | ✅ accueil, pastille et écran d'alertes |
| L'audio est conservé chez nous et écoutable | ✅ vérifié le 2026-10-23 |
| La transcription apparaît | ✅ vérifié |
| Le résumé apparaît | ⚠️ écrit, produit par nous (ADR-031), **jamais exercé** : pas de clé |
| Il accepte, l'agenda Google est mis à jour | ⚠️ écrit, **jamais exercé** avec un vrai rendez-vous |
| Le client reçoit le SMS | ⚠️ écrit, **jamais envoyé** : pas de compte opérateur |

Les trois dernières lignes sont les seules qui restent, et aucune ne dépend du code.

### Vérifications passées, exécutées le 2026-11-02

```
npm run typecheck   ✓
npm run lint        ✓
npm run test        ✓  383 tests passés, 0 ignoré avec SUPABASE_TEST_* (2026-11-04)
npm run build       ✓
```

**Ces quatre contrôles ne suffisent pas.** La version 0.5.1 les passait tous et son
déploiement a été refusé par Vercel (ADR-024). Avant d'annoncer une version livrable,
vérifier qu'un déploiement réel est passé.

**La suite d'isolation multi-tenant a tourné contre une vraie base le
2026-11-04** : 356 tests, **zéro ignoré**, 17 d'entre eux exercés contre le
projet Supabase de préproduction. Sont vérifiés, en conditions réelles :
lecture et écriture croisées entre deux organisations, auto-promotion comme
membre ou comme administrateur de plateforme, illisibilité du journal d'audit,
RLS active sur toutes les tables, et — depuis les migrations 0031 et 0032 —
l'absence du droit de vider une table.

Pour les relancer : renseigner `SUPABASE_TEST_URL`, `SUPABASE_TEST_ANON_KEY` et
`SUPABASE_TEST_SERVICE_ROLE_KEY` dans `.env.local`, **jamais sur Vercel**, et de
préférence avec les clés de la préproduction.

## Ce qui fonctionne réellement

**Fondations (Phase 0)**
- Authentification e-mail et mot de passe : inscription, connexion, déconnexion, callback
  protégé contre l'open redirect.
- Multi-tenant : `create_organization()`, appartenance `OWNER` automatique, RLS active
  partout, **prouvée par les tests contre la vraie base**.
- Session : `getSessionContext()`, `requireSession()`, `requireOrganization()`.
  L'organisation active est en cookie, toujours confrontée à `my_organizations()`.
- Design system, PWA (manifeste, icônes, bouton d'installation Android et iPhone),
  sondes `/api/health` et `/api/health/supabase`.

**Entreprise et Sophie (Phase 1)**
- Onboarding complet en sept étapes, sauvegardé à chaque étape, reprenable, avec garde
  d'étape côté serveur.
- Catalogue de douze métiers ; `apply_profession_template()` crée profil, services,
  horaires et configuration Sophie en une transaction.
- Configuration de Sophie : nom, ton, accueil, consignes, transparence sur sa nature.
- Règles de prise d'appel avec numéro de transfert.

**CRM (Phase 2)**
- Contacts avec déduplication par téléphone normalisé (index unique en base).
- Prospects, pipeline `NEW → QUALIFIED → APPOINTMENT → CUSTOMER → WON | LOST`,
  transitions vérifiées côté serveur.
- Tâches rattachées à un contact, échéances, retards.
- Fiche contact : appel direct, prospects, tâches, coordonnées éditables.
- Recherche globale (nom, entreprise, ville, téléphone normalisé), portée par l'URL.
- Accueil : bloc « Ce qui presse » alimenté par `dashboard_counts()`.

**Agenda (Phase 3, sauf Google Calendar)**
- `appointments` avec les huit états du cycle de vie.
- **Contrainte d'exclusion GiST** : deux rendez-vous actifs ne peuvent pas se chevaucher.
  La seconde réservation simultanée échoue en base. L'IA n'est jamais le verrou.
- Holds avec expiration, libérés avant chaque réservation.
- `available_slots()` calcule les créneaux réellement libres (horaires, rendez-vous,
  holds, absences, marge).
- Écran Agenda : réservation par choix de créneau réel, regroupement par jour, actions
  selon l'état. Bloc « Aujourd'hui » de l'accueil alimenté.

**Téléphonie et Sophie Voice (Phase 4)**
- `phone_numbers` fait le lien numéro appelé → organisation. L'artisan garde son numéro et
  le renvoie vers le nôtre (ADR-022).
- `calls` avec six états et trois statuts de traitement indépendants.
- Huit outils métier servis par `/api/voice/tools`, signature vérifiée avant lecture du
  corps ; une erreur métier revient en HTTP 200 avec une phrase que Sophie peut prononcer.
- `npm run vapi:tools` synchronise les outils et les rattache à l'assistant.
- Vérifié par un appel réel le 2026-10-22 : contact créé, demande urgente enregistrée,
  rendez-vous « À valider » dans l'agenda.
- Accueil : rendez-vous à valider, appels à rappeler et appels échoués (0.10.0). Un appel
  dont rien n'est sorti est la seule perte qui était invisible ; elle ne l'est plus.

**Workflow du rendez-vous (Phase 6, 0.13.0)**
- Accepter, refuser avec motif, proposer un autre horaire, annuler. Chaque décision peut
  prévenir le client, et l'échec du message ne défait jamais la décision.
- Page publique de réponse du client, par jeton, sans compte (ADR-034).
- File des messages sortants avec reprise, accusés de réception, SMS entrants.
- Alertes avec déduplication, pastille dans l'en-tête, écran dédié.

**Réglages (0.13.0)**
- Services, horaires, absences et vacances, équipe et invitations, connaissances de Sophie,
  intégrations, consommation du mois. Chaque écran vérifie le rôle côté serveur.

**Administration de la plateforme (Phase 7, 0.13.0)**
- Entreprises, métiers modifiables sans déploiement, offres, abonnements, consommation,
  erreurs des fournisseurs, santé des intégrations.
- Autorisation entièrement séparée de celle des entreprises. Aucun accès aux
  enregistrements (ADR-033). Chaque écriture est journalisée.

**Conversations (0.13.0)**
- Entité `Conversation` avec les cinq canaux ; fil unifié sur la fiche contact réunissant
  appels, messages, rendez-vous et demandes.

## Ce qui est écrit mais jamais exercé

Le registre `src/lib/providers/status.ts` fait foi. Un test interdit d'y déclarer une
intégration externe `PRODUCTION_READY`.

| Élément | État | Ce qui manque |
|---|---|---|
| Résumé et extraction | `BLOCKED_EXTERNAL_CONFIG` | `AI_API_KEY`. Sans elle, un résumé **simulé** s'affiche en disant qu'il l'est |
| SMS (confirmation, refus, annulation, proposition) | `BLOCKED_EXTERNAL_CONFIG` | compte opérateur et numéro expéditeur. L'adaptateur gère signature, idempotence et reprise, mais aucun SMS n'est jamais parti |
| Écriture d'un rendez-vous confirmé dans Google Calendar | code en place | accepter un vrai rendez-vous et vérifier l'événement |
| Réponse du client à une proposition d'horaire | code en place | dépend du SMS pour que le lien arrive |
| Administration de la plateforme | écrite en entier | aucun compte administrateur n'a encore été créé (`profiles.is_platform_admin`) |
| SMS entrant et conversations | code en place | dépend du compte opérateur |

**Vérifié et acquis :** OAuth Google et disponibilités réelles (15 octobre), Sophie Voice
avec ses huit outils (22-23 octobre), audio rapatrié et écouté, transcription horodatée
(23 octobre).

## Ce qui est partiel

| Élément | État |
|---|---|
| Transcription en français | qualité insuffisante : « Tongeren » → « Tangerine », numéros dictés tronqués. Deepgram et Google restent à comparer (`docs/VOICE_PROVIDERS.md`) |
| Sophie coupe la parole | réglages identifiés, à appliquer et retester |
| Purge des transcriptions et des SMS | écrite en 0.15.0 (migration 0030) : trois durées par entreprise, journal `retention_runs`, six purges indépendantes. **Jamais exercée sur des données réellement arrivées à échéance**, et les durées attendent une validation juridique |
| WhatsApp, e-mail, formulaire web | structure en base, aucun adaptateur, aucun point d'entrée |
| Invitations d'équipe | le lien est affiché et transmis à la main : aucun service d'envoi d'e-mail |
| Réglages de notification | déduplication en base, mais pas de préférence par utilisateur |
| Connaissances de Sophie | l'écran existe, l'outil les lit et passe avant les autres sources ; **l'usage réel pendant un appel reste non vérifié** — le fournisseur vocal n'est pas appelable depuis cet environnement. C'est la dernière ligne ouverte de l'audit 0.14.0 |
| Écran de tâches | écrit en 0.15.0 : `/app/taches`, quatre vues, clôture d'un pouce. Jamais exercé avec des tâches créées par Sophie en appel réel |
| Configuration de Sophie après l'inscription | voix, style et message d'accueil se changent chez le fournisseur, pas dans l'application. `/app/sophie` dit l'état réel de la ligne et le reconnaît au lieu de promettre un écran absent |
| Ligne téléphonique | écran écrit en 0.15.0 (`/app/sophie/ligne`), trois modes de raccordement. **Aucun numéro n'est encore déclaré** : tant que `phone_numbers` est vide, chaque appel tombe dans le repli « essai » |
| `src/types/database.ts` | écrit à la main (ADR-012), à régénérer depuis le schéma réel |
| Application Google | en mode Test : autorisations révoquées à 7 jours (ADR-028) |
| Préproduction | documentée dans `DEPLOYMENT.md`, jamais montée |

## Ce qui n'est pas commencé

Adaptateurs WhatsApp, e-mail et formulaire web. Envoi d'e-mails transactionnels. Tests de
bout en bout automatisés. Facturation réelle (les offres et abonnements existent, aucun
paiement n'est branché, et aucun prix n'est fixé — volontairement, section 38).

## Architecture en trois phrases

Next.js App Router sur Vercel, sans back-end séparé (ADR-001). L'isolation des clients
repose sur RLS PostgreSQL, pas sur des filtres applicatifs (ADR-003). Le flux audio d'un
appel **ne passe jamais par Vercel** : notre application n'expose que des outils HTTP
appelés pendant la conversation (ADR-002) — c'est la contrainte la plus structurante du
projet, et le premier critère de choix du fournisseur de voix.

## Migrations — cinquante-quatre

```
0001_extensions_and_helpers      extensions, set_updated_at, normalize_phone, slugify
0002_core_identity               profiles, organizations, organization_members, invitations
0003_activity_and_audit          activities (lisible par le tenant), audit_logs (jamais)
0004_authorization_functions     is_org_member, org_role, has_org_role, my_organizations,
                                 create_organization
0005_rls_policies                RLS + une policy par opération
0006_audio_retention_policy      enregistrement désactivé par défaut, rétention audio
                                 plafonnée à 30 jours en base, preuve de purge
0007_recording_notice_templates  annonces par pays et langue, non validées par défaut ;
                                 recording_allowed() bloque l'enregistrement réel
0008_test_organizations          is_test_organization ; call_is_test() fait foi
0009_profession_templates        modèles de métier + catalogue de douze métiers
0010_business_configuration      business_profiles, services, business_hours, absences
0011_sophie_configuration        sophie_configurations, business_knowledge,
                                 apply_profession_template(), set_onboarding_step()
0012_table_grants                privilèges de table (bug trouvé par les tests)
0013_crm                         contacts (déduplication téléphone), leads, tasks
0014_crm_search                  search_crm(), dashboard_counts(), find_contact_by_phone()
0015_appointments                appointments + contrainte d'exclusion anti-doublon,
                                 book_appointment(), set_appointment_status()
0016_availability                available_slots(), appointments_for_day(),
                                 calendar_connections, vue calendar_status
0017_calendar_security_and_sync  privileges colonne sur les jetons, calendar_busy_blocks,
                                 calendar_sync_state(), available_slots() avec agenda externe
0018_calendar_connection_upsert  unicite sur colonnes nues pour l'upsert d'agenda (ADR-025)
0019_calls_and_numbers           phone_numbers, calls, statuts de traitement independants,
                                 organization_for_number(), disclose_ai verrouille a true
0020_server_context              is_server_context() : le serveur n'est pas un utilisateur
                                 (ADR-027)
0021_phone_origin                contacts.phone_origin : reseau, dicte ou saisi
0024_recording_storage           bucket prive call-recordings, metadonnees audio sur
                                 calls, expired_recordings()
0023_call_intelligence           call_events (rapport brut, purge 30 jours),
                                 call_transcript_segments, calls.summary,
                                 calls.structured_data, purge_expired_call_events()
0022_call_links                  call_id sur leads, appointments, tasks ;
                                 dashboard_counts compte les rendez-vous a valider,
                                 les appels sans suite et les appels echoues
0025_summary_pipeline            colonnes de reprise du resume, calls_awaiting_summary()
0026_appointment_workflow        outbound_messages, notifications, proposition d horaire
                                 par jeton, respond_to_proposal(), messages_to_send()
0027_platform_admin              plans, subscriptions, usage_records, provider_errors,
                                 platform_overview(), ecriture des metiers
0028_conversations               conversations, conversation_messages,
                                 receive_inbound_message()
0029_calls_management            cle etrangere membre -> profil (corrige la liste
                                 d equipe), corbeille des appels, search_calls(),
                                 trash_calls(), restore_calls(), calls_to_purge()
0030_retention_and_lines         trois durees de conservation par organisation (30 j a
                                 5 ans, bornees en base), retention_runs (journal des
                                 purges, lisible du seul super admin),
                                 purge_expired_transcripts(), purge_expired_summaries(),
                                 purge_expired_messages(), record_retention_run(),
                                 enum line_connection_mode, colonnes de phone_numbers
                                 (connection_mode, public_number, last_error,
                                 verified_at) et leurs policies OWNER/ADMIN
0031_revoke_truncate             retire TRUNCATE, REFERENCES et TRIGGER a anon et
                                 authenticated sur les tables existantes ET les
                                 privileges par defaut. TRUNCATE ignore RLS :
                                 c est le seul droit qui traverse l isolation.
                                 Trouve sur la vraie base le 2026-11-03.
0032_revoke_truncate_views       le meme nettoyage pour les vues : pg_tables ne
                                 les contient pas, calendar_status avait ete
                                 manquee par la 0031.
0033_analytics_and_stats         site_events (frequentation sans cookie, trois
                                 classifications), integration_checks (preuve
                                 datee qu une integration fonctionne), et neuf
                                 fonctions d agregation reservees au super
                                 administrateur : platform_stats,
                                 platform_series, usage_totals, site_traffic,
                                 site_sources, site_pages, site_series,
                                 record_integration_check, integration_health.
0034_platform_configuration      platform_settings (reglages non secrets),
                                 provider_credentials (secrets chiffres, AUCUNE
                                 policy de lecture, aucun GRANT),
                                 search_console_connection, credentials_state()
                                 et search_console_state() qui exposent l etat
                                 sans jamais les valeurs.
0035_seo_pages                   seo_pages (titre/description/indexable par page) avec
                                 la contrainte seo_pages_chemin_public qui refuse tout
                                 chemin prive ; bucket public public-assets (2 Mo,
                                 png/jpeg/webp) pour l image de partage.
```

0036_accueil_personnalise        colonnes d accueil sur sophie_configurations
                                 (spoken_name, formules par moment, position de
                                 l annonce) + sophie_runtime_for_number(), qui
                                 rend toute la configuration d un numero en un
                                 seul aller-retour. Revoquee a anon/authenticated.

0037_pages_legales               seme les cinq pages legales dans seo_pages,
                                 non indexables et hors plan du site. Ce sont
                                 des brouillons : indexees, elles seraient lues
                                 comme les documents en vigueur (ADR-050).

0038_assistante_zeli             assistant_name_source (DEFAULT|CUSTOM), renomme
                                 les seuls noms herites en « Zeli », change le
                                 defaut de la colonne, met a jour le repli de
                                 sophie_runtime_for_number. Ne renomme AUCUNE
                                 table ni fonction (ADR-052).

0039_devis                       quotes + quote_lines, numerotation par
                                 entreprise et par annee sous verrou, recalcul
                                 des totaux par declencheur, verrou des lignes
                                 apres envoi, RLS. PAS de factures (ADR-055).

0040_droits_devis                GRANT select/insert/update/delete sur quotes
                                 et quote_lines pour authenticated. La 0039
                                 avait cree les tables et leurs politiques en
                                 oubliant les droits.

0041_droits_fonctions            GRANT EXECUTE pour le role serveur sur les
                                 fonctions qu il appelle. Le troisieme verrou :
                                 une policy ne sert a rien si la fonction ne
                                 peut pas etre appelee.

0045_activite_sans_essais        activite_zeli() en security INVOKER : les
                                 appels d essai ne gonflent plus les chiffres.

0046_droits_fonctions_anon       boucle sur pg_proc : revoque PUBLIC **et**
                                 anon **et** authenticated, puis re-accorde au
                                 role serveur, et fixe search_path. Lecon : un
                                 droit se revoque DEUX fois — revoquer a PUBLIC
                                 ne retire pas un GRANT fait directement a un
                                 role.

0047_declencheurs_sans_droits    les huit fonctions de declencheur, filtrees
                                 sur prorettype = 'trigger'. PostgreSQL ne
                                 verifie pas EXECUTE pour un declencheur :
                                 prouve sur une vraie base.

0048_mode_essai_visible          une organisation d essai compte ses propres
                                 appels d essai, sinon son tableau de bord
                                 reste vide alors qu elle teste.

0049_rdv_a_valider_depasses      dashboard_counts ne compte plus un rendez-vous
                                 a valider dont l heure est passee : le compteur
                                 menait a un agenda vide.

0050_boucle_outils               call_tool_counters + compter_appel_outil().
                                 Le compteur est tenu par la base, pas par le
                                 modele : une boucle coute de l argent a chaque
                                 tour.

0051_nom_du_professionnel        business_profiles.professional_label, pour que
                                 Zeli dise « le docteur Dupont » et non « le
                                 professionnel ». drop + recreate de
                                 sophie_runtime_for_number, donc re-GRANT dans
                                 la meme migration.

0052_sessions_essai              voice_test_sessions + organisation_de_l_essai().
                                 Un essai au navigateur n a pas de numero
                                 appele : l identifiant est cree par le serveur
                                 et expire.

0053_contexte_appel              organisation, mode essai, identifiant d appel
                                 et numero appelant en UN aller-retour.
                                 Remplace organization_for_number +
                                 call_is_test + select calls dans la route des
                                 outils. Le numero APPELE prime toujours.

0054_prepare_agenda              fuseau, etat de l agenda, services avec leur
                                 duree et compteur de boucle en UN
                                 aller-retour. check_availability passe de sept
                                 allers-retours a deux (ADR-058).

**0033 à 0040 : appliquer celles qui manquent.** Les écrans qui en dépendent
— statistiques, consommation, SEO, intégrations, référencement page par page, envoi
d'image, accueil téléphonique — échouent tant qu'elles ne le sont pas. Procédure dans `OWNER_ACTION_PLAN.md`,
étape D2.

`supabase/checks/01_verify_schema.sql` et `02_verify_content.sql` vérifient l'état du
schéma en lecture seule. Les lancer après toute nouvelle migration.

**Règle absolue** : toute nouvelle table portant un `organization_id` reçoit RLS, ses
policies, **son `GRANT` à `authenticated`** et son index `(organization_id, …)` dans la
même migration. Une table sans policy est une fuite de données ; une table sans `GRANT`
est inaccessible même à son propriétaire — les deux erreurs se sont produites, la seconde
a été trouvée par les tests.

**Écrire des contrôles positifs autant que négatifs.** La suite d'isolation ne contenait
que des assertions « X ne doit pas voir Y ». Une base entièrement verrouillée les faisait
toutes passer. Quatre contrôles positifs ont été ajoutés ; garder ce réflexe.

## Configuration : base d'abord, environnement ensuite

Depuis la 0.18.0, les cles des fournisseurs et les reglages du site se saisissent dans la
console et vivent en base. `src/lib/config/platform.ts` est la seule porte : **la base
l'emporte, l'environnement sert de filet**. Les adaptateurs (`providers/ai`,
`providers/messaging`) sont devenus asynchrones pour cela.

Trois cles restent dans l'environnement et ne seront jamais reglables depuis un ecran :
`SUPABASE_SERVICE_ROLE_KEY`, `SECRETS_ENCRYPTION_KEY`, `CRON_SECRET`. La raison est
mecanique (ADR-041). `VOICE_WEBHOOK_SECRET` les rejoint : un secret qui protege une entree
ne se regle pas depuis l'interieur.

Cache d'une minute, en memoire du processus : une modification se propage en une minute au
plus sur Vercel, sans redeploiement.

## Variables d'environnement

Ajoutée en 0.17.0 : `GOOGLE_SITE_VERIFICATION`, facultative, jeton de propriété Search
Console. Absente, aucune balise n'est émise — une balise vide se lit comme une tentative
ratée.

Requises aujourd'hui : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
`SUPABASE_SERVICE_ROLE_KEY`. Pour lancer la suite d'isolation : `SUPABASE_TEST_URL`,
`SUPABASE_TEST_ANON_KEY`, `SUPABASE_TEST_SERVICE_ROLE_KEY` dans `.env.local`, **jamais sur
Vercel**. `npm run check:env` diagnostique le fichier sans afficher aucune valeur.

Les variables des phases suivantes sont déclarées dans `.env.example`, groupées par phase,
et pas encore utilisées.

---

## Décisions importantes déjà prises

Voir `DECISIONS.md` pour le détail (ADR-001 à ADR-019). Celles à connaître avant de
toucher au code :

- **ADR-002** — la voix ne transite pas par Vercel ; `SophieEngine` est un ensemble
  d'endpoints HTTP courts, pas un processus.
- **ADR-003** — l'isolation est dans la base, pas dans le code.
- **ADR-004** — les fonctions d'autorisation sont `SECURITY DEFINER` pour éviter la
  récursion RLS ; `search_path` figé, filtrage sur `auth.uid()`.
- **ADR-005** — `organizations` n'a **aucune** policy INSERT ; la création passe par
  `create_organization()`.
- **ADR-013** — l'audio est conservé **30 jours maximum**, plafond appliqué par une
  contrainte en base ; la transcription et le résumé survivent à la purge.
- **ADR-014** — lancement limité à la France et à la Belgique.
- **ADR-015** — le texte d'annonce est une donnée, non validée par défaut ; le blocage de
  l'enregistrement réel est en base.
- **ADR-016** — trois états : `TECHNICALLY READY`, `LEGAL REVIEW REQUIRED`,
  `PRODUCTION READY`. Chaque livraison annonce le sien.
- **ADR-018** — les durées de conservation autres que l'audio sont une **décision
  ouverte**. Ne pas inventer de valeur.
- **ADR-019** — le mode test appartient à l'organisation, pas à l'appel. En Phase 4, le
  moteur d'appel doit qualifier chaque appel via `call_is_test()`, jamais faire confiance
  à un drapeau reçu du fournisseur téléphonique.
- **ADR-020** — fournisseur de voix : **Vapi en région européenne, trunk SIP apporté**.
  Ce qui tranche n'est pas le code : l'API Realtime d'OpenAI en mode SIP exige une
  WebSocket maintenue pendant tout l'appel, ce que Vercel ne permet pas.
- **ADR-021** — les jetons d'agenda sont chiffrés par l'application et leurs colonnes
  n'ont aucun privilège pour `authenticated`.
- **ADR-022** — acquisition des numéros de téléphone : **décision ouverte**. Contrainte
  réglementaire réelle en France et en Belgique. Ne pas la trancher seul.

## Problèmes connus et leçons apprises

1. ~~Les tests d'isolation n'ont jamais tourné.~~ **Résolu le 2026-09-08.**
2. ~~Aucune migration appliquée.~~ **Résolu** : les seize sont appliquées et vérifiées.
3. **`src/types/database.ts` est manuel** et peut dériver du schéma réel. Une tentative de
   régénération a échoué (la CLI attendait une connexion, masquée par la redirection `>`).
   Principal point technique ouvert, sans effet connu aujourd'hui.
4. Le contrôle « toute table publique a RLS » dans les tests s'appuie sur une fonction
   absente par défaut ; il s'ignore silencieusement. À remplacer en Phase 8.
5. **Une variable `NEXT_PUBLIC_` absente au build devient une chaîne vide, pas
   `undefined`.** Toute validation de configuration doit convertir les chaînes vides en
   `undefined`. Vu en production le 2026-09-08.
6. **Ne jamais rediriger une page vers elle-même.** Une redirection calculée depuis un
   état stocké doit être comparée à la route courante. Vu en production le 2026-09-08.
7. **Un fichier `"use server"` n'exporte que des fonctions asynchrones.** Un objet exporté
   passe le build et le typecheck, puis échoue quand l'utilisateur soumet le formulaire.
   Couvert par `tests/server-actions.test.ts`.
8. **Toute page dépendant de la session doit porter `export const dynamic =
   "force-dynamic"`.** Sinon Next la prérend au build, sans session ni variables.
9. **Vercel exécutait les fonctions à `iad1` (Washington)** alors que le registre des
   sous-traitants engage un traitement en UE. `vercel.json` fixe `fra1` ; à confirmer dans
   les réglages du projet. Le middleware sur le réseau de périphérie reste un point ouvert.
10. **Les quatre bugs de production du 2026-09-08 ont tous passé typecheck, lint et
    build.** Ils n'ont été trouvés qu'en parcourant l'application réelle. Des tests de
    bout en bout (navigateur automatisé sur le parcours d'inscription) manquent toujours ;
    ils étaient prévus en Phase 8 et devraient venir plus tôt.
11. **Un commentaire qui affirme une propriété de sécurité ne la garantit pas.** La faille
    des jetons d'agenda (ADR-021) a survécu à une relecture parce que l'intention était
    écrite juste à côté du code qui la contredisait. Vérifier les `grant` et les policies,
    pas les commentaires.
12. **Un avertissement de variable inutilisée au build signale souvent une modification
    à moitié appliquée.** C'est ainsi qu'a été repérée la section agenda manquante de la
    page Plus, le 2026-09-24. Ne pas les ignorer.

---

## Prochaines tâches recommandées

**1. Appliquer les migrations 0025 à 0030**, dans l'ordre, puis déployer. Sans elles,
plusieurs écrans échouent : le code attend des colonnes et des tables qui n'existent pas
encore. La 0030 est indispensable à `/app/reglages/conservation` et à `/app/sophie/ligne`.

**2. Créer le premier compte administrateur de plateforme.** L'espace `/admin` est écrit
mais inaccessible : aucun profil n'a `is_platform_admin = true`. Une ligne de SQL.

**3. Renseigner `AI_API_KEY`** pour que le résumé cesse d'être simulé. Mistral est le choix
à retenir pour l'Europe : les transcriptions contiennent nom, adresse et problème d'un
client.

**4. Obtenir un numéro de téléphone.** C'est ce qui bloque la vérification de bout en bout.
Court terme : un numéro américain gratuit chez le fournisseur de voix. Avant le premier
client : un numéro belge ou français, qui demande une preuve d'adresse et plusieurs jours.

**5. Ouvrir un compte opérateur SMS**, puis déclarer les deux webhooks (voir
`DEPLOYMENT.md`, section 5).

**6. Lancer la validation de l'application Google** (ADR-028). Le délai ne se rattrape pas.

**7. Déclarer un numéro dans `/app/sophie/ligne`** dès qu'un numéro existe, puis
**appeler ce numéro une fois**. Ce seul appel vérifie d'un coup : le rattachement du numéro
à l'organisation, `verified_at`, les connaissances de Sophie pendant la conversation, le
résumé réel, et la fiche d'appel complète. C'est la vérification la plus rentable qui reste.

**8. Valider juridiquement les trois durées de conservation.** Le réglage existe depuis la
0.15.0 et les valeurs par défaut sont d'un an, choisies techniquement. La valeur correcte
dépend du pays et du métier (`LEGAL_COMPLIANCE.md`, point L5).

**9. Ajouter la portée Search Console au client OAuth Google** et déclarer l'adresse de
retour `/api/integrations/search-console/callback` (`OWNER_ACTION_PLAN.md`, D3b). La
connexion est écrite et fonctionnelle ; sans cette portée, Google refuse l'autorisation.

**10. Régler l'assistant Vapi pour l'accueil personnalisé** (`OWNER_ACTION_PLAN.md`,
B4b) : première phrase `{{premierMessage}}`, adresse serveur du **numéro** vers
`/api/voice/assistant`, et numéro laissé sans assistant fixe. Sans ces trois réglages,
le code est en place et le fournisseur continue de prononcer sa phrase figée.

**11. Faire relire les cinq documents légaux** et remplir les champs
« [À COMPLÉTER] » : raison sociale, adresse, numéro d'entreprise, TVA,
hébergeur, responsable de publication, durées de conservation, clause de
responsabilité, droit applicable. Puis les rendre indexables depuis
`/admin/seo` et retirer le bandeau de brouillon dans
`src/components/public/legal.tsx`.

**12. Renommer l'assistant chez Vapi** (`OWNER_ACTION_PLAN.md`, B4c) et vérifier que
son instruction système ne dit plus « Sophie ». La phrase d'accueil vient de notre base
depuis la 0.20.0, mais ce que l'assistante dit d'elle-même ensuite vient de là.

**Dettes utiles à tout moment** : régénérer `src/types/database.ts`, comparer les
transcripteurs, monter la préproduction.

## La base locale — `scripts/base-locale.sh`, depuis la 0.25.0

    bash scripts/base-locale.sh

Monte un PostgreSQL 16 jetable, applique les 54 migrations, joue sept parcours
complets avec les vrais roles. **Aucune cle, aucun acces a Supabase.**

**A lancer avant de declarer une phase terminee.** Les tests lisent du texte ;
seule cette base execute. Elle a trouve en une minute deux defauts que 500
tests verts ne voyaient pas : quatorze fonctions sans droit d execution pour le
role serveur, et une numerotation qui violait sa propre contrainte.

Etendre `scripts/base-locale/0X_*.sql` a chaque fois qu un bogue echappe aux
tests parce qu il vivait dans la base.

## Les droits : trois verrous, pas deux

1. **GRANT de table** — le role a-t-il le droit de toucher la table (0012, 0040).
2. **Politique RLS** — quelles lignes il voit.
3. **GRANT EXECUTE de fonction** — peut-il appeler la fonction (0041).

Le troisieme a ete oublie quatorze fois. Piege precis : PostgreSQL accorde
EXECUTE a PUBLIC par defaut ; un `revoke … from public` le retire a TOUT le
monde, service role compris. Toute fonction appelee par le code apres un tel
revoke a besoin d un `grant execute … to service_role` (ou `authenticated`).

## L audit statique — `scripts/audit.mjs`, depuis la 0.24.0

`npm test` le lance (`tests/audit.test.ts`). Un constat bloquant fait echouer
la suite. Il compare le code au SQL des migrations et releve huit familles :

1. table utilisee par le code, absente des migrations ;
2. table ecrite avec une session utilisateur, sans GRANT ;
3. RLS sans politique, ou politique sans RLS ;
4. `throw` dans un fichier `"use server"` ;
5. champ texte pre-rempli dans un formulaire d action serveur ;
6. lien interne qui ne mene nulle part ;
7. ecran prive sans garde ;
8. colonne demandee par une requete, absente des migrations.

**Les tests ne parlent ni a PostgreSQL ni a un navigateur.** C est pour cela
que cet audit existe : trois bogues de production de suite — GRANT manquant,
colonne inventee, champ qui se vide — etaient invisibles a 500 tests verts.
Quand un nouveau bogue echappe aux tests, la bonne reponse est d ajouter une
famille a l audit, pas seulement de corriger le cas.

Deux listes d exceptions, a tenir a jour : `FERMEES_EXPRES` (tables a RLS sans
politique, voulues : `provider_credentials`, `search_console_connection`,
`platform_settings`, `audit_logs`) et la regex des gardes
(`requireOrganization`, `requirePlatformAdmin`, `requireUser`,
`requireOnboarding`, `requireStep`, `requireSession`).

## Lecon de la 0.24.0 — une erreur avalee devient un 404

`lireDevis` rendait `null` sur erreur comme sur absence, et la page traduisait
ce `null` en « cette page n existe pas ». Un devis existant s affichait donc
comme une page inexistante, et l artisan cherchait sa faute.

**Regle.** Une fonction de lecture distingue toujours « rien trouve » de « la
requete a echoue ». `notFound()` ne se declenche que sur une absence. Le
message d echec passe par `messageErreurBase`, qui parle d installation
incomplete a l artisan et nomme le fichier a l administrateur.

Et le nom affiche d un contact se construit avec `contactLabel`
(`src/lib/crm/pipeline.ts`), jamais avec une colonne inventee : la table
`contacts` a `full_name`, `company_name`, `phone` — pas de `display_name`.

## Deux reflexes d ecriture, depuis la 0.23.2

**Un message d erreur s adresse a quelqu un.** `messageErreurBase` prend
`pourAdmin`, obtenu par `estAdminPlateforme()`. L artisan apprend que sa
saisie est bonne et que le probleme vient de nous ; seul l administrateur de
plateforme recoit le nom de la migration. Lui demander d appliquer une
migration, c est lui demander de reparer notre faute dans un outil auquel il
n a pas acces.

**Et il ne doit jamais designer la saisie quand le probleme est ailleurs.**
« Le nom de l assistante n existe pas » se lisait comme un refus du prenom
tape. Un test interdit cette tournure.

**Toute ecriture en base passe par `messageErreurBase`** (`lib/db/erreurs.ts`).
Un message generique comme « Reessayez » cache la cause la plus frequente : une
migration non appliquee. Le traducteur nomme le fichier a coller. Quand une
migration ajoute une table ou une colonne qu un formulaire ecrit, sa ligne va
dans la table de correspondance — un test verifie qu aucune ne manque.

**Aucun champ texte en `defaultValue` dans un formulaire d action serveur.**
React remet le formulaire a zero apres l action : le texte saisi disparait a
chaque echec. Les champs sont pilotes par `useState`. Un test l impose pour
l inscription.

## Lecon de la 0.23.1 — une action serveur ne leve pas d exception

Deux corrections, meme famille : le code etait juste au moment ou il a ete
ecrit, et une evolution ulterieure l a rendu faux sans rien casser
visiblement.

**`redirect("/")` apres connexion.** Juste jusqu a la 0.21.0, ou « / » etait
le tableau de bord. La page d accueil publique a pris sa place et la
connexion n a pas suivi.

**`throw` dans une action serveur.** L exception ne remonte pas a l ecran :
Next affiche « Application error » et un numero. Une action doit RENDRE un
etat lisible ; seul `redirect` peut lever, et jamais dans un bloc try.

**Le reflexe** : quand une route publique change de role, chercher qui y
renvoyait. Et pour toute action serveur, se demander ce que voit l artisan
quand elle echoue.

## Creer une table : les DEUX verrous

Ce projet separe le droit et la visibilite (migration 0012) :

- **GRANT** : ce role a-t-il le droit de toucher la table ?
- **RLS** : quelles lignes voit-il ?

Sans GRANT, PostgreSQL refuse avant de lire les politiques — « permission
denied ». Avec GRANT mais sans politique, la table est entierement ouverte.
Les deux sont obligatoires, et aucun n est automatique : la migration 0031 a
pose des privileges par defaut pour en RETIRER, jamais pour en accorder.

La 0039 a oublie le GRANT et a passe tous les tests d isolation, qui ne
regardaient que les politiques. Un test le couvre maintenant : toute table
ecrite avec le client de SESSION doit avoir un GRANT. Celles passant par le
service role en sont exemptees.

## Les devis — ce qu il ne faut pas defaire

**Les totaux ne se calculent jamais dans le code applicatif.** Un declencheur
les refait en base a chaque ecriture de ligne. Le module `lib/quotes/totals.ts`
est pur et sert a l apercu : les deux doivent donner le meme centime, et un
test le verifie.

**Zeli ne touche pas aux devis.** `services.quote_unit_price_cents` existe pour
pre-remplir une ligne, et aucun outil vocal ne le lit : la section 9 interdit a
Zeli de calculer un prix. Deux tests gardent cette frontiere.

**Pas de factures.** Ce n est pas un retard de developpement, c est une
decision (ADR-055), fondee sur la facturation electronique structuree
obligatoire en Belgique depuis le 1er janvier 2026.

## Les deux noms — à ne pas reconfondre

**Zelicall** est la plateforme, **Zeli** est l'assistante. `src/lib/brand.ts` les
porte, et rien d'autre ne doit les recopier.

Les identifiants techniques gardent « sophie » : table `sophie_configurations`,
fonction `sophie_runtime_for_number`, dossiers `lib/sophie/` et `/app/sophie`, clés
d'énumération. C'est délibéré (ADR-052) et un test l'autorise explicitement. Ce même
test échoue sur toute mention **visible** de l'ancien nom : avant d'ajouter un texte,
vérifier qu'il dit Zeli.

## Lecon de la 0.53.0 — un ecran vide doit dire POURQUOI il est vide

« Aucune heure occupee » peut vouloir dire : rien n est occupe, la
synchronisation s est arretee, ou l affichage est casse. Les trois se
ressemblent, et seule la premiere est une bonne nouvelle.

Quatre requetes SQL ont ete necessaires pour trancher, alors que la reponse
tenait dans une ligne a l ecran.

**Tout affichage qui depend d une donnee rapatriee d ailleurs doit dire quand
elle a ete rapatriee**, et permettre de la rapatrier. Sinon le vide est
ambigu, et l ambiguite se paie en heures.

C est la suite de la lecon de la 0.45.0 : ce qui entre dans un calcul doit se
voir a l ecran. Ici, c est la fraicheur de la donnee qui doit s y voir.

---

## Lecon de la 0.51.0 — livrer sans avoir execute

L ecran « Essayer Zeli » est parti sans avoir jamais tourne. Trois
allers-retours avec la proprietaire ont suivi, sur trois causes differentes,
dont aucune n etait la bonne.

Ce qui manquait n etait pas un test unitaire de plus : les 713 passaient. Ce
qui manquait etait **l execution**.

Trois regles :

1. **Une fonctionnalite qui depend du navigateur se fait tourner dans un
   navigateur avant livraison.** `scripts/banc-vocal/` existe pour cela et a
   donne la reponse en une minute.
2. **Un message d erreur ne devine pas la cause, il rapporte celle qu on lui
   donne.** « Verifiez la cle et le micro » envoyait chercher au hasard.
3. **Une permission du navigateur se verifie dans l en-tete, pas dans le
   code.** `Permissions-Policy` est ecrit une fois, loin du code concerne, et
   personne n y pense en ajoutant une fonctionnalite.

---

## Lecon de la 0.50.0 — un essai qui n emprunte pas le vrai chemin ne prouve rien

Pendant une journee entiere, chaque correction a ete jugee sur un essai au
navigateur. Aucune ne pouvait s y voir : les variables y sont vides, parce
qu elles viennent du numero appele.

Le piege n etait pas l outil d essai, c etait la **confiance** accordee a un
essai qui empruntait un autre chemin que la production.

Deux regles en sortent :

1. **Un banc d essai partage le code de production, ou il ne sert a rien.**
   `preparerEssai` appelle `reponseAssistant`, la meme fonction que la route
   d appel. Pas une copie.
2. **Quand un essai ne peut pas tout prouver, il doit dire ce qu il ne prouve
   pas.** L ecran des appels le dit maintenant ; le prompt porte ses valeurs
   par defaut en clair.

---

## Lecon de la 0.47.0 — un recours dormant devient la regle le jour d une panne

Le parametre `?org=` etait un confort pour essayer sans telephone. Il n a
jamais servi en production : le numero appele repondait toujours avant lui.

Jusqu au jour ou l enregistrement des appels a cesse de fonctionner. Les deux
premieres sources ont echoue, et le troisieme recours — vieux de plusieurs
semaines, oublie dans l adresse de huit outils partages — a pris la main. Il
designait une autre entreprise.

**Un chemin de secours doit etre aussi strict que le chemin principal, parce
qu un jour il sera le chemin principal.** Et il doit crier quand il sert : un
recours qui fonctionne en silence ne se decouvre qu apres les degats.

Ici, la limite est que `?org=` ne peut designer qu une organisation d essai.
Le pire cas devient un bac a sable, pas les donnees d un client.

---

## Lecon de la 0.46.0 — ce qui coute de l argent s arrete cote serveur

Trois fois en une journee, la meme forme de defaut :

- `preferred_time` : consigne dans la reponse d un outil, ignoree (0.41.0) ;
- la liste de creneaux : lue comme complete alors qu elle etait un extrait
  (0.42.0) ;
- sept appels a l agenda d affilee, sans que rien ne les arrete (0.46.0).

A chaque fois, le comportement attendu du modele etait ecrit quelque part. A
chaque fois, le modele a fait autrement.

**Une consigne oriente ; elle ne garantit rien.** Tout ce dont le cout ou le
risque est reel — argent, double reservation, quota externe — se tient par le
serveur ou par la base, jamais par une phrase adressee au modele.

Le prompt reste utile : il evite la plupart des mauvais chemins. Mais il n est
pas un verrou, et on ne lui confie pas ce qu on ne peut pas se permettre de
perdre.

---

## Lecon de la 0.45.0 — ce qui entre dans un calcul doit se voir a l ecran

`available_slots` tenait compte des occupations importees de l agenda externe.
L ecran de l agenda, non. Le calcul et l affichage etaient d accord sur les
faits et en desaccord sur ce qu ils montraient.

Resultat : une journee qui paraissait vide, des creneaux refuses sans raison
visible, et une matinee passee a chercher un defaut qui n existait pas.

**Toute donnee qui entre dans une decision doit etre visible la ou cette
decision se lit.** Sinon le professionnel ne peut ni verifier ni corriger : il
ne peut que douter.

---

## Lecon de la 0.44.0 — une capacite a moitie construite se lit comme une garantie

`watch()` existait, la colonne `channel_expires_at` existait, et le
commentaire annoncait que les notifications de Google etaient « le chemin
normal ». Trois signes concordants, et aucun des trois ne tenait : rien
n appelait `watch()`, aucune route ne recevait les notifications, la colonne
n etait jamais ecrite.

Resultat : personne ne cherchait pourquoi l agenda avait vingt-quatre heures
de retard, puisque le code disait qu il etait tenu a jour en continu.

**Du code ecrit mais jamais appele doit etre signale comme tel a l endroit ou
on le lirait comme une promesse.** Et quand c est possible, un test fige
l etat reel : `tests/fraicheur-agenda.test.ts` echouera le jour ou `watch()`
sera branche, forcant la description a changer en meme temps.

---

## Lecon de la 0.43.0 — un compteur doit mener a ce qu il compte

L accueil comptait les rendez-vous a valider sans filtre de date. L agenda
n affichait que les prochains. Les deux requetes etaient correctes, et
ensemble elles mentaient : un chiffre cliquable menait a une page vide.

**Tout compteur de l accueil doit avoir une destination qui montre exactement
ce qu il a compte.** Quand les deux requetes vivent a deux endroits — ici une
fonction SQL et une page — rien ne les tient ensemble, et elles divergent au
premier changement.

Et le corollaire : restreindre un compteur ne doit jamais faire disparaitre
des donnees. Ce qui sort du compte va ailleurs, visible, avec ce qu il faut en
faire ecrit a cote.

---

## Lecon de la 0.42.0 — un extrait annonce comme un tout devient un mensonge

L outil rendait trois creneaux sur vingt, sans dire que c etait un extrait.
Le modele en a conclu que le reste etait occupe, et a refuse une heure libre.

Le calcul etait juste. La phrase etait fausse.

**Toute reponse d outil qui ne contient qu une partie des donnees doit dire
qu elle est partielle, et donner les bornes du tout.** Un nombre total, une
premiere valeur, une derniere valeur : trois chiffres qui empechent une
conclusion erronee.

C est la suite de la lecon de la 0.41.0 : la consigne « rappelez-moi avec
preferred_time » existait deja dans la reponse, et le modele l a ignoree
parce que la phrase qui precedait lui donnait deja une certitude.

---

## Lecon de la 0.41.0 — une consigne dans une reponse d outil est une suggestion

L outil `check_availability` rend ses creneaux et ajoute, dans le meme texte,
« si le client demande une heure precise, rappelez cet outil avec
preferred_time au lieu de refuser ». Le modele a lu la liste et ignore la
phrase : il a refuse 9 h sans verifier.

Ce qui gouverne le comportement du modele vit dans le prompt. La reponse d un
outil porte des donnees ; elle peut porter un rappel, mais jamais la regle
elle-meme.

Corollaire pour les futurs outils : si une regle compte, elle est dans
`docs/VAPI_PROMPT.md`, et `tests/prompt-vapi.test.ts` la verrouille.

---

## Lecon de la 0.40.0 — ce que le modele ne peut pas savoir, on le lui donne

Le modele n a pas d horloge. Il ne sait pas quel jour nous sommes, et il ne le
demandera pas : il calcule « jeudi » a partir de sa date d entrainement, avec
aplomb.

Le serveur refusait correctement la date passee. Le refus etait juste, mais il
arrivait apres un aller-retour complet : trois secondes, et le client entendait
« je consulte l agenda » deux fois.

**Une verification correcte qui arrive trop tard coute aussi cher qu une erreur.**
Quand une information manque au modele et qu on la possede, on la lui donne au
depart plutot que de corriger a l arrivee.

Et le corollaire : chaque fois qu un outil refuse une entree pour une raison
que le modele ne pouvait pas deviner, c est une variable manquante, pas un
defaut du modele.

---

## Lecon de la 0.39.0 — le travail lent se fait avant qu on en ait besoin

La plus longue attente d un appel n etait pas un calcul : c etait une
synchronisation Google lancee au moment ou l appelant posait sa question.

Trois facons de traiter une attente, dans l ordre de preference :

1. **La deplacer avant** — le travail se fait pendant que la phrase d accueil
   se joue. L exactitude ne change pas, seule l heure du travail change.
2. **La deplacer apres** — par `after()`, pour ce que personne n attend
   (l historique).
3. **La supprimer** — seulement si elle ne servait a rien.

Ce qu il ne faut PAS faire : supprimer la verification pour aller plus vite.
`check_availability` verifie toujours la fraicheur de l agenda. Un creneau
propose sur une information ancienne serait un rendez-vous en double, et la
section 19 l interdit.

---

## Lecon de la 0.37.0 — une consigne qui depend d une variable vide n est plus une consigne

Les variables du prompt ne sont remplies qu au moment ou un vrai appel arrive
sur un numero. Partout ailleurs — essai depuis la console du fournisseur,
assistant ouvert a la main — elles valent vide.

« Tu reponds uniquement en {{langue}} » devenait « tu reponds uniquement en ».
Le modele n avait plus de consigne de langue et disait les dates en anglais.
Le champ « First Message » contenait `{{premierMessage}}` et restait muet.

La regle : **chaque consigne porte sa valeur par defaut en clair, et la
variable ne fait que la remplacer.** Jamais l inverse.

Et une deuxieme, sur le mode essai : une regle de protection ecrite pour une
vraie entreprise doit etre relue pour l entreprise qui n a que des essais.
« Les essais ne comptent pas » laissait un accueil vide a quelqu un dont le
travail du jour etait justement de tester.

---

## Lecon de la 0.36.0 — un avertissement n est pas un defaut

Le conseiller Supabase signale toute fonction `security definer` appelable par
un compte connecte. Trente-trois le sont, et doivent l etre : c est ainsi que
le navigateur lit les donnees de son entreprise.

Le chiffre n ira donc pas a zero, et le poursuivre casserait l application. Ce
qui compte n est pas le compteur mais la propriete : **aucune fonction
`security definer` ne doit etre appelable sans que quelque chose verifie
l appelant.** Trente et une portent un controle d appartenance, deux sont
protegees par le jeton du lien de rendez-vous, huit etaient des declencheurs
qui n avaient besoin d aucun droit.

`scripts/base-locale/05_definer_connectes.sql` tient ce classement a jour sur
une vraie base. Une fonction qui apparaitrait un jour en « appelable / AUCUNE
GARDE » serait une fuite entre entreprises.

---

## Leçon de la 0.35.0 — un droit se retire DEUX fois

`revoke ... from public` ne retire pas un droit accorde directement a un role.
`revoke ... from authenticated` ne retire pas un droit detenu via PUBLIC. Les
deux retraits sont necessaires, et aucun ne remplace l autre.

C est ce qui a laisse `authenticated` appeler `release_expired_holds` apres un
premier passage de la migration 0046. Trouve parce que le scenario s execute
sur une vraie base et echoue fort (`raise exception 'FAILLE'`), pas parce que
j avais relu le SQL.

Trois regles qui en decoulent :

1. **Toute fonction livree est ouverte a `anon` par defaut.** PostgreSQL
   accorde EXECUTE a PUBLIC a la creation. Une fonction `security definer`
   ainsi ouverte contourne RLS pour un visiteur sans compte.
2. **Les signatures viennent de `pg_proc`**, jamais d une recopie a la main :
   une surcharge oubliee reste ouverte en silence.
3. **Le chemin de recherche se fixe par `alter function`**, pas par un
   `drop` + `create` : supprimer une fonction effface ses droits.

Et une sur la verification : `next build` ne typecheck pas les fichiers de
test. La 0.34.0 est partie avec une erreur de typage dans un test parce que
j avais lance les commandes a la main en oubliant `tsc`. **Une seule commande
avant chaque livraison : `npm run check`.**

---

## Leçon de la 0.34.0 — un reglage qui ne sert a rien est un bug silencieux

Trois defauts trouves le meme jour avaient la meme forme : une valeur lue, puis
jetee.

- `sophie_configurations.language` partait de la base et n arrivait nulle part.
- `VOICE_PROVIDER` etait exigee par l ecran de sante et lue par personne.
- `lieuRendezVous` etait envoyee au fournisseur avant que le prompt s en serve.

Aucun des trois ne produit d erreur. Le typecheck passe, les tests passent, le
build passe. Le seul symptome est un comportement faux, qu on ne decouvre qu en
appelant un vrai numero.

Deux gardes en sont nees :

1. **`tests/prompt-vapi.test.ts`** : toute variable envoyee doit etre utilisee
   dans `docs/VAPI_PROMPT.md`, et toute variable du prompt doit etre envoyee.
2. **La comparaison `.env.example` / `process.env`** : une variable documentee
   que rien ne lit est soit a brancher, soit a expliquer. Jamais a laisser.

Et une regle : **les mots que Zeli prononce vivent dans le depot.** Ce qui est
tape a la main chez le fournisseur ne se compare pas, ne se teste pas, et ne se
corrige donc pas.

---

## Leçon de la 0.33.0 — une colonne absente casse la requête entière

Supabase ne renvoie pas une ligne partielle quand un `.select()` nomme une
colonne qui n'existe pas. Il renvoie **une erreur et `data: null`**. Toutes les
autres colonnes de la requête disparaissent avec elle.

Conséquence : un écran qui écrit `const { data } = await supabase…` sans
regarder `error` affiche ses valeurs par défaut dès qu'une migration n'est pas
appliquée. Le professionnel lit « Jamais » et croit que son enregistrement a été
perdu. Pire, s'il enregistre par-dessus, il écrit les valeurs par défaut.

Deux règles :

1. Une page qui affiche un réglage du professionnel **regarde l'erreur** et
   l'affiche. Le contrôle d'audit n°10 le vérifie.
2. Quand une page lit une colonne ajoutée par une migration récente, cette
   migration fait partie de la livraison. Une version qui demande une colonne
   non livrée casse l'écran chez le client, pas chez moi.

Une exception se justifie en une ligne dans le fichier, avec le marqueur
`erreur-ignoree-volontairement :`, et seulement là où aucun réglage du
professionnel n'est affiché.

---

## Leçon de la 0.21.0 — regarder la page, pas seulement la compiler

Le build passait, les tests passaient, le typecheck passait. La première
capture d'écran a montré une page à moitié blanche : l'animation d'apparition
n'avait jamais révélé les blocs traversés d'un seul saut de défilement.

Aucune vérification textuelle ne pouvait trouver ça. Trois défauts sur quatre
de cette version viennent d'avoir ouvert un navigateur :

1. les sections invisibles (ADR-049) ;
2. les cartes de l'illustration qui mordaient sur le téléphone ;
3. sur téléphone, l'illustration placée avant le titre, qui occupait l'écran
   entier et repoussait l'accroche sous la ligne de flottaison.

**Le réflexe à garder** : pour tout travail visuel, prendre une capture sur
1440 px et sur un téléphone, et la regarder. Playwright et Chromium sont
installés. Le script tient en vingt lignes, et il vaut mieux qu'un test qui
compte des caractères.

## Leçon de la 0.20.0 — la vérité est dans ce qui est prononcé

L'accueil téléphonique est le premier endroit où « le formulaire enregistre » et « le
client entend » pouvaient diverger sans que rien ne le signale. Trois choix en
découlent, à garder pour toute fonction qui finit en paroles :

**L'aperçu appelle la fonction du serveur.** `composerAccueil` est pur et importé des
deux côtés. Un aperçu qui recomposerait la phrase de son côté finirait par mentir.

**La garantie légale est au dernier point de passage.** La mention d'IA est ajoutée par
le composeur, pas vérifiée par le formulaire : seul le composeur est traversé par
toutes les phrases, y compris celles écrites l'an dernier.

**La phrase part par deux chemins.** `variableValues` est documenté chez le
fournisseur, `firstMessage` ne l'est pas. Les deux portent la même phrase. Un test
vérifie qu'elles sont identiques — si l'une est ignorée, l'autre tient.

## Leçon de la 0.19.0 — une page statique ne relit pas la base

La page d'accueil, `robots.txt` et `sitemap.xml` lisaient des réglages en base, et Next
les prérendait au build. Le formulaire d'administration écrivait correctement ; le site
affichait les valeurs du dernier déploiement. L'écran annonçait pourtant « s'applique
d'ici une minute ».

Les trois portent maintenant `export const revalidate = 60`, et un test le vérifie
(ADR-045).

**Le réflexe à garder** : ajouter une lecture en base dans un fichier de métadonnées ou
une page statique est un changement de mode de rendu, pas une modification locale. La
vérification n'est pas « le formulaire enregistre-t-il ? » mais « la valeur apparaît-elle
sur la page servie ? ».

## Ce qui attend une décision

**Tranché** : pays (France et Belgique), rétention audio (30 jours), design, domaine
(**zelicall.com**, ADR-023), modèle de numéro — renvoi depuis le numéro de l'artisan
(ADR-022), fournisseur de voix — Vapi, région US faute de libre-service européen (ADR-026),
résumé produit par nous (ADR-031), opérateur SMS pressenti — compatible Twilio (ADR-032),
séparation stricte de l'administration plateforme (ADR-033).

**Ouvert** : nom commercial du produit — le domaine est zelicall.com, le code dit « Sophie
IA » partout (ADR-023) ; transcripteur ; fournisseur d'IA post-appel (Mistral conseillé,
non décidé) ; **valeurs** des durées de conservation hors audio — le mécanisme est tranché
(ADR-036), les durées correctes non ; prix des offres (volontairement non fixés,
section 38) ; voix et style de Sophie dans l'application ou chez le fournisseur.

**Chantiers non techniques** : `docs/LEGAL_COMPLIANCE.md`, points L1 à L12.

Si une session future a besoin d'une de ces valeurs, la réponse correcte est de la
demander, pas de la choisir.

## Procédure de fin de phase

1. Terminer le périmètre prévu, rien de plus.
2. `npm run check` (typecheck + lint + tests + build).
3. Corriger les problèmes bloquants ; vérifier migrations et RLS.
4. Mettre à jour `DECISIONS.md`, `CHANGELOG.md`, ce fichier.
5. Incrémenter la version dans `package.json`.
6. `npm run release:zip`.
7. Indiquer ce qui fonctionne réellement et ce qui attend une clé externe.
8. Annoncer l'état de maturité.
9. Proposer le message de commit.
10. **Attendre la validation avant la phase suivante.**

## Lecon de la 0.54.0 — un test qui lit le code ne mesure rien

Zeli attendait avant de repondre. Pendant des jours, la question est restee
« c est Vapi ou c est nous ? », et personne ne pouvait trancher parce que
personne n avait de chiffre.

Le chiffre existait. Il etait dans le journal de Vapi, dans le tableau
`messages` de chaque appel : chaque ligne porte `time` et `endTime`. La
difference entre la fin d une ligne et le debut de la suivante EST le silence
entendu au telephone.

Un appel reel du 8 decembre 2026 a donne ceci :

    blanc avant un outil ............ 1,56 · 1,99 · 2,01 s   -> Vapi
    blanc sans aucun outil .......... 2,24 · 2,48 s          -> Vapi seul
    duree de notre serveur .......... 0,85 · 1,46 · 1,76 · 1,86 · 1,95 s

**Les deux cotes etaient en cause, et pas a egalite.** Un blanc de deux
secondes sans aucun appel d outil prouve que notre code n est meme pas
contacte : ce silence-la n est pas reductible depuis ce depot.

### Ce qui etait de notre faute

Sept allers-retours vers la base pour un seul `check_availability`. Aucune
requete lente — leur nombre. Corrige par les migrations 0053 et 0054 :
sept deviennent trois.

Et un client Supabase reconstruit **trois fois par requete**, parce que
`createAdminClient()` etait appele dans la route, dans la resolution
d organisation et dans l outil. Il est desormais garde.

### Ce qu il faut retenir pour la suite

**1. Pour une lenteur, mesurer avant de corriger.** Le journal Vapi suffit :

    $key = Read-Host "Cle Vapi"; Invoke-RestMethod -Uri "https://api.vapi.ai/call?limit=1" -Headers @{Authorization="Bearer $key"} | ConvertTo-Json -Depth 25 | Out-File "$env:USERPROFILE\Desktop\appel.json" -Encoding utf8

Le fichier contient la conversation et les horaires, et aucune cle.

**2. Un test qui cherche des mots dans un fichier source ne mesure rien.**
`tests/latence-outils.test.ts` verifiait la presence d un `Promise.all`. Il
etait vert pendant que l outil prenait 1,95 seconde, parce que paralleliser
deux lectures sur sept ne change presque rien.

`tests/agenda-un-seul-aller-retour.test.ts` fait l inverse : il remplace le
client Supabase par un faux qui **compte**, execute l outil, et affirme le
nombre. Ajouter une lecture dans le chemin le fait tomber. C est le modele a
suivre pour toute regle qui porte sur un nombre.

**3. Ne jamais faire attendre un appelant pour un service externe.**
`ensureCalendarFresh` avait un delai par defaut de six secondes, herite d un
usage a l ecran. Au telephone, six secondes font raccrocher. Tout appel
externe place dans le chemin d un outil vocal doit porter son propre budget,
court et explicite — ici `BUDGET_SYNCHRO_PENDANT_APPEL_MS`.


## Lecon de la 0.55.0 — une consigne qui echoue deux fois ne se reecrit pas

Zeli a refuse trois fois une heure qui etait libre. Le 8 decembre, « pas de
creneau precisement a 10 h » alors que l agenda en avait trente-trois, dont
10 h.

La cause n etait pas l agenda, ni la synchronisation, ni le prompt. L outil ne
montrait que **trois exemples** sur trente-trois, et le modele en concluait
que le reste n existait pas.

Deux corrections avaient deja ete tentees, et les deux consistaient a mieux
expliquer au modele : d abord dans la reponse de l outil (« cette liste n est
PAS complete, rappelle-moi avec preferred_time »), puis la meme phrase dans le
prompt systeme.

**Le prompt reellement envoye a ete relu dans le journal Vapi : la consigne y
etait.** Le modele a appele l outil trois fois sans le parametre.

### La regle a retenir

Quand une consigne au modele echoue DEUX fois, la troisieme tentative ne doit
pas etre une meilleure consigne. Elle doit etre un changement de conception qui
rend l erreur impossible.

Ici : rendre la liste entiere. Trente-trois horaires font deux cents
caracteres. Il n y avait aucune raison de les cacher, et les cacher a coute
trois rendez-vous.

C est la section 62 du cahier des charges, apprise a nos frais : si une
consigne de prompt est le seul rempart contre une reponse fausse, le rempart
n existe pas.

### Comment verifier ce que le modele a vraiment recu

Le prompt systeme envoye pendant un appel est la premiere ligne du tableau
`messages` dans le journal Vapi. Ne jamais supposer que le prompt deploye est
celui du depot : le lire.


## Lecon de la 0.56.0 — la configuration chez le fournisseur derive en silence

Le 9 decembre 2026, la configuration reelle de Vapi a ete relue en entier pour
la premiere fois. Elle ne correspondait pas au depot.

`check_availability` n avait que `date` et `duration_minutes` chez le
fournisseur. Le depot declare aussi `service` et `preferred_time`.

**C etait la cause du refus de 10 h.** Pendant deux jours, deux corrections
ont ete ecrites pour mieux expliquer au modele qu il devait rappeler l outil
avec `preferred_time`. Le parametre n existait pas chez lui.

### Les deux reflexes a garder

**1. Avant d accuser le modele de desobeir, verifier qu il pouvait obeir.**
« En a-t-il les moyens ? » vient avant « comprend-il ? ».

**2. Relire la configuration externe, pas seulement le code.** Le code et les
tests etaient justes. Aucun test ne pouvait voir l ecart, parce qu aucun test
ne regardait la.

    npm run vapi:tools

Sans `--apply`, il n ecrit RIEN : il montre l ecart entre le depot deploye et
le fournisseur. A lancer apres chaque livraison qui touche aux outils.

Et pour tout relire d un coup, depuis le PC de l utilisatrice :

    $key = Read-Host "Cle Vapi"; $h = @{Authorization="Bearer $key"}; $o = [ordered]@{ assistants = (Invoke-RestMethod -Uri "https://api.vapi.ai/assistant" -Headers $h); numeros = (Invoke-RestMethod -Uri "https://api.vapi.ai/phone-number" -Headers $h); outils = (Invoke-RestMethod -Uri "https://api.vapi.ai/tool" -Headers $h) }; ($o | ConvertTo-Json -Depth 30) | Out-File "$env:USERPROFILE\Desktop\vapi-reglages.json" -Encoding utf8

**ATTENTION** : ce fichier contient le secret des webhooks, range sous
`headers."x-vapi-secret"`. Un masquage qui ne cherche que le mot « secret » ne
le trouve PAS — l erreur a ete faite le 9 decembre, et le secret a du etre
change aux dix endroits. Masquer `x-vapi-secret` explicitement, ou ne jamais
sortir ce fichier de la machine.


## Lecon de la 0.57.0 — comparer deux mesures comparables

Le 9 decembre, j ai annonce que la reduction des allers-retours (0.54.0)
n avait rien donne : `check_availability` restait a 1,9 seconde.

C etait faux. Le 10 decembre, le meme appel a montre :

    identify_caller .............. 1,45 s   fonction froide
    check_availability ........... 2,09 s   fonction froide
    get_business_information ..... 0,74 s   fonction chaude
    create_task .................. 0,75 s   fonction chaude

Les deux derniers sont partis a deux secondes d intervalle. **0,75 seconde,
c est exactement ce que la 0.54.0 annoncait.**

Toutes mes mesures precedentes portaient sur le PREMIER outil de l appel, donc
sur une fonction Vercel qui venait de demarrer. Je comparais un demarrage a
froid a un demarrage a froid, et j en concluais que le code n avait pas change.

### Le reflexe a garder

Avant de declarer qu un correctif n a rien donne, verifier que les deux
mesures portent sur le meme systeme dans le meme etat. Sur Vercel, « premier
appel » et « troisieme appel » ne sont pas le meme systeme : il y a environ
1,3 seconde de demarrage entre les deux.

Et un corollaire : une optimisation jugee inutile peut etre simplement masquee
par un cout plus gros qui n a pas encore ete nomme.

### Ou le demarrage a froid se paie maintenant

Pendant la phrase d accueil, pas pendant la conversation. La route
`/api/voice/assistant` lance un `GET` sur `/api/voice/tools` dans `after()`.

Il faut frapper CETTE route : sur Vercel chaque route est sa propre fonction,
donc reveiller `/api/voice/tools/manifest` ne reveille pas `/api/voice/tools`.


## Lecon de la 0.58.0 — un refus correct et invisible reste un produit casse

Cinquante appels en base, `recording_status` a NOT_APPLICABLE sur les
cinquante. Aucun audio depuis le premier jour.

Le code etait juste. `recording_enabled` etait faux, l acceptation vide, donc
`recording_allowed()` repondait non et le serveur ne telechargeait rien. Il
ecrivait meme la bonne valeur : NOT_APPLICABLE veut dire « il n y avait rien a
faire », pas « ca a echoue ».

Mais l artisan devait cocher une case dans un ecran qu il ne trouvait pas, et
son logiciel ne faisait pas ce pour quoi il l avait achete. Personne ne pouvait
le deviner : aucune erreur, aucune alerte, un etat parfaitement correct.

### Le reflexe a garder

Quand une fonctionnalite majeure ne marche pas et qu aucune erreur n apparait,
chercher un garde-fou qui fait son travail — pas un bug. Et se demander qui
etait cense lever ce garde-fou, et s il avait le moyen de le savoir.

Un verrou legitime qui bloque silencieusement doit se voir dans l interface, la
ou l utilisateur regarde, pas dans un ecran separe.

### La ligne qui ne se franchit pas

`recording_policy_accepted_at` porte un fait : « cette entreprise a accepte, ce
jour-la ». Aucune migration ne doit la remplir pour les lignes existantes. Une
date fabriquee est un faux dans un registre juridique, et c est la seule chose
de ce lot que je refuserais de coder meme si on me le demandait.

Les entreprises deja creees passent par leur ecran. Les nouvelles acceptent en
creant leur entreprise, et les deux colonnes — acceptation et activation —
s ecrivent ENSEMBLE dans le meme insert, pour que l etat « enregistre sans
avoir accepte » soit impossible a produire.

### Ce que la vraie base a rattrape

Premiere version de la migration : `alter column recording_enabled set default
true`. Refusee par la contrainte
`organizations_recording_requires_policy` (migration 0006), qui interdit
l activation sans acceptation.

Elle avait raison. « Actif par defaut » ne veut pas dire « vrai par defaut dans
la colonne » : ca veut dire que l inscription ecrit les deux colonnes ensemble.

Sans `scripts/base-locale.sh`, cette erreur partait en production.


## Lecon de la 0.59.0 — `as Type` est une affirmation, pas une verification

`my_organizations()` rendait six colonnes. `MyOrganizationRow` en declarait
dix-sept. Les onze autres valaient `undefined` depuis le premier jour, et rien
ne l a dit.

    const organizations = (data ?? []) as MyOrganizationRow[];

TypeScript croit le developpeur sur parole. La forme reelle n existe qu a
l execution, dans PostgreSQL.

### Pourquoi c etait grave

`undefined !== null` vaut VRAI. `canEnableRecording()` teste exactement ca :
elle repondait « charte acceptee » pour TOUTES les entreprises, y compris
celles qui n avaient jamais rien accepte. Un garde-fou juridique donnait la
mauvaise reponse, partout, sans erreur.

### La regle

Toute fonction SQL dont le resultat est converti vers un type TypeScript doit
avoir un test qui compare les deux listes de colonnes. Modele :
`tests/my-organizations.test.ts` — il lit la signature dans la migration, lit
l interface dans `database.ts`, et les compare triees.

A appliquer aux autres RPC convertis de la meme facon. Pour les trouver :

    grep -rn "as [A-Z][A-Za-z]*Row\[\]" src/

### Et la lecon commune aux deux bugs du 10 decembre

Enregistrement jamais actif (ADR-062) : un garde-fou qui faisait son travail.
Colonnes manquantes (ADR-063) : un type qui mentait.

Les deux avaient la meme forme — correct cote code, faux cote utilisateur,
aucune erreur. Chercher une exception dans les journaux n aurait rien donne.

**Quand une fonctionnalite ne marche pas et que rien ne casse, le suspect n est
pas une panne : c est une hypothese que personne n a jamais verifiee.**


## Lecon de la 0.60.0 — un verrou correct merite une interface, pas un contournement

L enregistrement ne partait pas sur « Cabinet dentaire Dupont » alors que tout
semblait regle. La cause : l organisation n est pas une organisation d essai,
donc ses appels sont REELS, donc `recording_allowed()` exige une annonce
validee juridiquement — et celle de Belgique est provisoire.

Ma premiere proposition a ete de marquer l organisation comme organisation
d essai. **Refusee par le porteur du projet, et a raison** : tester dans un
mode special ne prouve rien sur ce que vivra un vrai client.

### Le reflexe a garder

Quand un verrou legitime bloque, la question n est pas « comment passer
autour » mais « qui est cense le lever, et a-t-il un moyen de le faire ».

Ici la table `recording_notice_templates` existait depuis septembre, avec une
contrainte exigeant un nom et une date pour toute validation. Le modele avait
anticipe le moment. Il manquait seulement l ecran, et son absence transformait
un acte juridique en `UPDATE` anonyme.

### La ligne, pour les prochaines fois

Je ne pose pas `is_legally_validated` ni `recording_policy_accepted_at` par
migration ou par SQL anonyme. Mais construire l interface qui permet a
l utilisateur de poser ces drapeaux EN LAISSANT UNE TRACE — un nom, une date
posee par le serveur, une reference, une entree d audit — n est pas un
contournement : c est le travail.

La difference tient a ce qui reste ecrit apres le geste.

### La regle la plus utile de cet ecran

Modifier un texte valide annule sa validation. Sans elle, un texte lu par un
juriste puis reecrit garderait sa case cochee, et le produit enregistrerait sur
la foi d une validation perimee. A reprendre partout ou un contenu valide peut
etre modifie apres coup.


## Lecon de la 0.61.0 — le bon reglage est celui qu on obtient en ne faisant rien

La mention d enregistrement faisait neuf secondes et ne pouvait aller qu avant
ou apres l accueil. Le porteur du projet a propose de supprimer le mecanisme et
d ecrire la phrase en dur dans l accueil de chaque artisan.

Refuse, pour une raison de SaaS : le jour ou le juriste change un mot, il
faudrait rouvrir chaque fiche a la main, sans jamais savoir lesquelles ont ete
oubliees. Un texte perime resterait en production sans trace.

La bonne reponse etait une variable `{annonce}` : l artisan decide OU la phrase
tombe, le systeme decide LAQUELLE et SI elle tombe.

### Les deux reflexes a garder

**1. Quand une demande vise a supprimer un mecanisme, chercher d abord ce qui
rend ce mecanisme penible.** Ici ce n etait pas le mecanisme : c etait mon
texte de repli, deux phrases la ou une suffisait. La demande pointait le bon
symptome et la mauvaise cause.

**2. Un reglage obligatoire doit etre dans le DEFAUT, pas dans la
documentation.** `{annonce}` est dans les formules par defaut, avant la
question. L artisan qui ne touche a rien obtient la bonne phrase sans jamais
savoir qu une variable existe.

Corollaire : afficher « Variables disponibles — {entreprise}, {moment} » sous
un champ n est pas une aide, c est du langage d informaticien. Un bouton qui
ecrit la variable au curseur, avec un nom en francais, l est.

### Le filet qui ne se retire jamais

Une formule sans `{annonce}` recoit quand meme la mention, au bout. Moins joli,
mais present. **Une obligation legale ne peut pas dependre de ce qu un client a
pense a garder dans un champ libre.**


## Lecon de la 0.62.0 — un texte d outil pese autant qu une ligne de prompt

Deux defauts entendus sur un seul appel, le 10 decembre 2026 a 11 h 22. Les
deux venaient de chaines de caracteres ecrites par nous, et aucun du modele.

« dig heures » pour « 10:00 ». La synthese vocale interprete elle-meme deux
chiffres separes par deux points. Tout ce qui sera prononce part desormais en
mots (`heureEnMots`), et les chiffres restent aux ecrans et aux SMS (ADR-066).

« Bonjour monsieur Martin » trente secondes apres la phrase d accueil. Le
prompt interdisait ce deuxieme bonjour ; le resultat de `identify_caller`
disait « Saluez-le par son nom ». Le modele a obei au texte le plus proche
(ADR-067).

Ce qu il faut en retenir pour la suite : les resultats d outils ne sont pas des
donnees, ce sont des consignes. Ils echappent a toute relecture parce qu ils
vivent au milieu du code, alors qu une ligne de prompt se relit. Deux tests
les relisent maintenant a notre place — l un refuse un chiffre dans une heure
prononcee, l autre refuse un ordre de saluer.

Verification faite : `npm run check` vert, 83 fichiers, 816 tests passes,
22 ignores. Aucune migration touchee, donc la base locale n a pas ete rejouee.
