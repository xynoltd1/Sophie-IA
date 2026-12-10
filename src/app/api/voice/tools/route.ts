import { after, NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { VapiVoiceProvider } from "@/lib/providers/voice/vapi";
import { findTool } from "@/lib/sophie/tools";
import { consignerRefusWebhook } from "@/lib/providers/voice/authentification";
import { signalerErreurFournisseur } from "@/lib/platform/errors";

export const dynamic = "force-dynamic";
export const maxDuration = 25;

/**
 * Un identifiant venu de l'URL est filtré avant d'atteindre la base.
 * Pas par peur d'une injection — le client Supabase paramètre ses requêtes —
 * mais pour qu'une valeur fantaisiste soit rejetée tout de suite, sans aller
 * interroger la base à chaque appel d'outil.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Endpoint d'outils appelé par le fournisseur de voix PENDANT un appel.
 *
 * C'est le point de contact de l'architecture décidée en ADR-002 : l'audio ne
 * passe pas par ici, seulement des questions métier courtes.
 *
 * Trois règles, dans cet ordre :
 *
 * 1. **Vérifier la signature avant de lire le corps.** Sans cela, n'importe qui
 *    peut interroger l'agenda de n'importe quelle entreprise.
 *
 * 2. **Répondre 200 même en cas d'erreur métier.** Un code d'erreur HTTP est
 *    compris par le fournisseur comme une panne de notre serveur : il coupe la
 *    conversation. Une erreur métier se signale dans le champ `error`, ce qui
 *    permet à Zeli de dire au client qu'elle ne peut pas répondre, sans
 *    raccrocher.
 *
 * 3. **Ne jamais faire confiance à l'organisation annoncée par le modèle.** Elle
 *    est lue depuis la configuration de l'assistant, que nous avons créée
 *    nous-mêmes, et jamais depuis les arguments de l'outil.
 */
/**
 * Réveil de la fonction, avant que Zeli en ait besoin.
 *
 * ## Pourquoi cet endpoint existe
 *
 * Mesure d'un vrai appel téléphonique du 10 décembre 2026 :
 *
 *   identify_caller .............. 1,45 s   (fonction froide)
 *   check_availability ........... 2,09 s   (fonction froide)
 *   get_business_information ..... 0,74 s   (fonction chaude)
 *   create_task .................. 0,75 s   (fonction chaude)
 *
 * Les deux derniers ont été appelés à deux secondes d'intervalle. Même code,
 * même base, même réseau : la seule différence est que la fonction était déjà
 * réveillée. Le travail de la 0.54.0 — sept allers-retours ramenés à trois —
 * donne bien 0,75 seconde. Ce qui reste, environ 1,3 seconde, est le démarrage
 * à froid, et il est payé par le PREMIER outil de chaque appel : celui qui
 * arrive quand le client vient de poser sa question.
 *
 * Alors on ne le paie plus pendant la conversation. Au début de l'appel, dès
 * que le fournisseur demande la configuration de l'assistant, le serveur se
 * réveille lui-même. La phrase d'accueil dure deux secondes : largement de
 * quoi démarrer une fonction.
 *
 * ## Pourquoi un GET, et pourquoi il demande quand même le secret
 *
 * Sur Vercel, chaque route est sa propre fonction : réveiller
 * `/api/voice/tools/manifest` ne réveille pas `/api/voice/tools`. Il faut donc
 * frapper CETTE route, et un GET est le seul verbe qui ne risque rien — il ne
 * lit aucun corps, ne touche à aucune donnée, ne consigne rien.
 *
 * Le secret reste exigé malgré tout. Un endpoint sans authentification, même
 * sans donnée, est une surface : il confirme ce qui tourne ici et invite à
 * essayer. Le coût de le protéger est nul, puisque le serveur connaît déjà le
 * secret.
 */
export async function GET(request: NextRequest) {
  const headers: Record<string, string> = {};
  request.headers.forEach((value, key) => {
    headers[key] = value;
  });

  let authentique = false;
  try {
    authentique = new VapiVoiceProvider().verifyRequest({ rawBody: "", headers });
  } catch {
    authentique = false;
  }

  if (!authentique) {
    return new NextResponse(null, { status: 401 });
  }

  // Rien à dire. La fonction est debout, c'était tout l'intérêt.
  return new NextResponse(null, { status: 204 });
}

export async function POST(request: NextRequest) {
  // Le corps brut, et non un objet re-sérialisé : la signature porte sur les
  // octets exacts reçus.
  const rawBody = await request.text();

  const headers: Record<string, string> = {};
  request.headers.forEach((value, key) => {
    headers[key] = value;
  });

  const provider = new VapiVoiceProvider();

  let authentique = false;
  let causeRefus: unknown = null;
  try {
    authentique = provider.verifyRequest({ rawBody, headers });
  } catch (cause) {
    // Secret non configuré : on refuse plutôt que d'accepter par défaut.
    authentique = false;
    causeRefus = cause;
  }

  if (!authentique) {
    // Un refus se consigne : sans cela, notre propre secret manquant et une
    // requête forgée se ressemblent, et l'écran de santé reste au vert pendant
    // que tous les appels sont refusés.
    await consignerRefusWebhook({
      operation: "tools",
      headers,
      cause: causeRefus,
    });
    return new NextResponse("signature invalide", { status: 401 });
  }

  const appel = provider.parseToolCall(rawBody);
  if (!appel) {
    return new NextResponse("charge utile non reconnue", { status: 400 });
  }

  const contexte = await contexteDeLAppel(
    rawBody,
    appel.providerCallId,
    request.nextUrl,
  );

  if (!contexte) {
    return NextResponse.json(
      provider.formatToolResponse([
        {
          toolCallId: appel.toolCallId,
          error:
            "Entreprise introuvable pour cet appel. Prenez les coordonnées du client et " +
            "dites que le professionnel le rappellera.",
        },
      ]),
    );
  }

  const outil = findTool(appel.name);
  if (!outil) {
    return NextResponse.json(
      provider.formatToolResponse([
        {
          toolCallId: appel.toolCallId,
          error: `Outil inconnu : ${appel.name}.`,
        },
      ]),
    );
  }

  const admin = createAdminClient();

  try {
    const resultat = await outil.handler(appel.arguments, {
      organizationId: contexte.organizationId,
      providerCallId: appel.providerCallId,
      // ADR-019 : un appel n'est un test que dans une organisation d'essai.
      isTest: contexte.isTest,
      // Le numéro de l'appelant vient du réseau téléphonique, jamais de ce que
      // le modèle a cru entendre. C'est la seule donnée de la conversation
      // qu'on ne peut pas mal comprendre.
      callerNumber: contexte.callerNumber ?? callerNumber(rawBody),
      callId: contexte.callId,
    });

    // L'historique part APRES la reponse. Personne n attend cette ecriture :
    // ni le modele, ni l appelant. L attendre avant de repondre ajoutait un
    // aller-retour de plus au silence entendu au telephone.
    //
    // `after` garantit que le travail s execute quand meme sur Vercel, au lieu
    // d etre interrompu avec la fonction — une promesse laissee en suspens
    // serait perdue, et l historique mentirait par omission.
    after(async () => {
      const { error } = await admin.from("activities").insert({
        organization_id: contexte.organizationId,
        actor_kind: "SOPHIE",
        type: "SOPHIE_TOOL_CALLED",
        subject_type: "call",
        summary: `${appel.name}${resultat.error ? " — refusé" : ""}`,
        metadata: { tool: appel.name, arguments: appel.arguments },
        correlation_id: null,
      });
      if (error) {
        // Sans cela, une historisation qui echoue disparait en silence.
        await signalerErreurFournisseur({
          provider: "VOICE",
          operation: "tool-activity",
          message: error.message,
          correlationId: appel.providerCallId,
        });
      }
    });

    return NextResponse.json(
      provider.formatToolResponse([
        { toolCallId: appel.toolCallId, ...resultat },
      ]),
    );
  } catch (cause) {
    // Une exception non prévue ne doit pas couper l'appel en cours : on la
    // consigne et on laisse Zeli continuer avec une réponse honnête.
    console.error("[voice/tools] échec de l'outil", appel.name, cause);

    return NextResponse.json(
      provider.formatToolResponse([
        {
          toolCallId: appel.toolCallId,
          error:
            "Cette information n'est pas disponible pour le moment. Prenez la demande du " +
            "client et dites que le professionnel le rappellera.",
        },
      ]),
    );
  }
}

interface ContexteAppel {
  organizationId: string;
  isTest: boolean;
  callId: string | null;
  callerNumber: string | null;
}

/**
 * Le contexte de l'appel en UN SEUL aller-retour vers la base.
 *
 * Mesure du 8 décembre 2026, sur un vrai appel téléphonique : `check_availability`
 * prenait 1,9 seconde, et `identify_caller` 1,46 seconde. Aucune requête n'était
 * lente ; c'était leur nombre. Chaque outil enchaînait sept allers-retours, et
 * l'appelant entendait le silence pendant tout ce temps.
 *
 * Trois lectures en formaient le début : l'organisation du numéro appelé, le mode
 * essai, puis l'appel enregistré. Elles portaient sur des tables voisines. La
 * migration 0053 les réunit en une seule fonction SQL.
 *
 * Aucune règle ne change. Le numéro APPELÉ reste la source de référence, l'appel
 * déjà ouvert vient après, et le modèle ne décide toujours pas chez qui il
 * travaille (ADR-021). Les recours plus rares — session d'essai, `?org=`,
 * métadonnées — restent dans `resolveOrganization`, qui n'est pas touchée : ils
 * ne servent qu'aux essais au navigateur, où une centaine de millisecondes de
 * plus n'a aucune importance.
 */
async function contexteDeLAppel(
  rawBody: string,
  providerCallId: string,
  requestUrl: URL,
): Promise<ContexteAppel | null> {
  let payload: VapiContext = {};
  try {
    payload = JSON.parse(rawBody) as VapiContext;
  } catch {
    /* charge utile illisible : les recours ci-dessous restent disponibles */
  }

  const admin = createAdminClient();

  const { data: rapide } = await admin.rpc("contexte_appel", {
    p_numero_appele: calledNumber(payload),
    p_provider_call_id: providerCallId || null,
  });

  const ligne = Array.isArray(rapide) ? rapide[0] : rapide;
  if (ligne?.organization_id) {
    return {
      organizationId: ligne.organization_id as string,
      isTest: Boolean(ligne.is_test),
      callId: (ligne.call_id as string | null) ?? null,
      callerNumber: (ligne.from_e164 as string | null) ?? null,
    };
  }

  // Le chemin rapide a déjà épuisé le numéro appelé et l'appel enregistré :
  // les redemander coûterait un aller-retour pour rien.
  const organizationId = await resolveOrganization(
    rawBody,
    providerCallId,
    requestUrl,
    { sauterNumeroEtAppel: true },
  );

  if (!organizationId) return null;

  // Ces recours ne portent ni le mode essai ni l'appel enregistré. Les deux
  // lectures sont indépendantes, donc simultanées.
  const [{ data: org }, { data: appelEnregistre }] = await Promise.all([
    admin
      .from("organizations")
      .select("is_test_organization")
      .eq("id", organizationId)
      .maybeSingle(),
    providerCallId
      ? admin
          .from("calls")
          .select("id, from_e164")
          .eq("provider_call_id", providerCallId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  return {
    organizationId,
    // ADR-019 : un appel n'est un test que dans une organisation d'essai.
    isTest: Boolean(org?.is_test_organization),
    callId: (appelEnregistre?.id as string | null) ?? null,
    callerNumber: (appelEnregistre?.from_e164 as string | null) ?? null,
  };
}

/**
 * Retrouve l'organisation concernée.
 *
 * Trois sources, dans cet ordre de confiance décroissante. Aucune ne vient du
 * modèle : Zeli ne décide jamais chez qui elle travaille.
 *
 * **1. Le numéro appelé.** C'est la source de référence. La table
 * `phone_numbers` fait le lien, et elle est écrite par nous. Un appel arrivé
 * sur le numéro d'un plombier ne peut pas toucher les données d'un autre, quoi
 * qu'annonce le reste de la charge utile.
 *
 * **2. L'appel déjà enregistré chez nous**, retrouvé par son identifiant
 * fournisseur. Utile quand la charge utile d'un outil ne répète pas le numéro
 * appelé — c'est fréquent en milieu de conversation.
 *
 * **3. Les métadonnées de l'assistant**, que nous avons écrites nous-mêmes.
 * Gardées en dernier recours parce qu'elles dépendent d'une configuration
 * manuelle dans l'interface du fournisseur, donc d'un oubli possible.
 *
 * Limite assumée du troisième cas : le secret de webhook est global. Quelqu'un
 * qui le connaîtrait pourrait se présenter au nom de n'importe quelle
 * organisation. Les deux premières sources n'ont pas ce défaut, puisqu'elles
 * vérifient contre nos propres tables. C'est pourquoi elles passent devant.
 */
async function resolveOrganization(
  rawBody: string,
  providerCallId: string,
  requestUrl: URL,
  options: { sauterNumeroEtAppel?: boolean } = {},
): Promise<string | null> {
  let payload: VapiContext = {};
  try {
    payload = JSON.parse(rawBody) as VapiContext;
  } catch {
    /* charge utile illisible : il reste la correspondance par appel */
  }

  const admin = createAdminClient();

  // 1. Le numéro appelé.
  const numeroAppele = options.sauterNumeroEtAppel ? null : calledNumber(payload);
  if (numeroAppele) {
    const { data } = await admin.rpc("organization_for_number", {
      numero: numeroAppele,
    });
    const ligne = Array.isArray(data) ? data[0] : data;
    if (ligne?.organization_id) return ligne.organization_id as string;
  }

  // 2. L'appel déjà ouvert chez nous.
  if (providerCallId && !options.sauterNumeroEtAppel) {
    const { data } = await admin
      .from("calls")
      .select("organization_id")
      .eq("provider_call_id", providerCallId)
      .maybeSingle();

    if (data?.organization_id) return data.organization_id as string;
  }

  // 3. La session d'essai lancée depuis l'application.
  //
  // Un essai depuis l'application n'a pas de numéro appelé non plus. Mais
  // contrairement au recours `?org=`, l'identifiant ne désigne rien par
  // lui-même : il a été créé par le serveur, après vérification du compte et
  // du rôle, et il expire au bout de quelques minutes.
  //
  // Le navigateur peut le changer ; il n'ira nulle part. C'est la table qui
  // dit à quelle organisation il correspond (migration 0052).
  const essai =
    payload.message?.assistant?.metadata?.essaiId ??
    payload.message?.call?.metadata?.essaiId ??
    payload.message?.call?.assistantOverrides?.metadata?.essaiId;

  if (typeof essai === "string" && UUID.test(essai)) {
    const { data } = await admin.rpc("organisation_de_l_essai", {
      p_session: essai,
    });
    if (typeof data === "string" && data) return data;
  }

  // 4. L'organisation inscrite dans l'adresse de notre propre endpoint.
  //
  // **Ce recours ne sert qu'aux essais depuis le navigateur**, qui n'ont aucun
  // numéro appelé. En production c'est la source 1 qui répond, toujours.
  //
  // La distinction compte, parce qu'elle a déjà coûté cher. En voyant
  // « ?org=… » dans l'adresse des outils, on en déduit que chaque entreprise a
  // besoin de ses propres outils — et on se prépare à créer huit outils par
  // client, à recopier un secret dans chacun, et à recommencer à chaque vente.
  //
  // C'est faux. **Un seul assistant et un seul jeu d'outils servent toutes les
  // entreprises.** Ce qui appartient à une entreprise, c'est son numéro : il
  // arrive dans la charge utile, et la source 1 le résout. Exactement comme
  // l'accueil personnalisé, qui tire le nom, le métier et la voix du même
  // numéro.
  //
  // Un paramètre d'adresse, c'est NOUS qui l'écrivons chez le fournisseur : le
  // modèle ne peut pas le changer. Il reste donc sûr, et utile pour essayer
  // sans téléphone. Il ne doit simplement jamais être pris pour une obligation.
  const depuisUrl = requestUrl.searchParams.get("org");
  if (depuisUrl && UUID.test(depuisUrl)) {
    const { data } = await admin
      .from("organizations")
      .select("id, is_test_organization")
      .eq("id", depuisUrl)
      .is("deleted_at", null)
      .maybeSingle();

    // **Uniquement vers une organisation en mode essai.**
    //
    // Le 7 décembre 2026, les huit outils partagés portaient encore
    // `?org=<une autre entreprise>`, laissé là pendant un essai au
    // navigateur. Chaque appel reçu sur le numéro du dentiste répondait donc
    // avec les services d'un plombier : « nous ne faisons pas de soins
    // dentaires ». Personne n'a vu le paramètre pendant des heures.
    //
    // Les outils sont partagés par toutes les entreprises (ADR-021). Un
    // paramètre oublié dans leur adresse envoie donc les appels de TOUT LE
    // MONDE vers un seul compte. C'est la fuite entre entreprises que ce
    // projet s'interdit, par un simple bout d'URL.
    //
    // La règle : ce recours ne peut désigner qu'une organisation d'essai. Un
    // compte réel n'est jamais atteignable ainsi. Au pire, un paramètre
    // oublié mène à un bac à sable ; jamais aux données d'un client.
    if (data && data.is_test_organization) {
      // Et il ne passe plus en silence : l'écran de santé le dira.
      await signalerErreurFournisseur({
        provider: "VOICE",
        operation: "org-depuis-url",
        message: `L'adresse de l'outil porte « ?org=${depuisUrl} ». Ce recours n'existe que pour les essais au navigateur : retirez-le des outils partagés.`,
        correlationId: providerCallId,
      });
      return data.id as string;
    }

    if (data) {
      await signalerErreurFournisseur({
        provider: "VOICE",
        operation: "org-depuis-url",
        message: `L'adresse de l'outil porte « ?org=${depuisUrl} », qui désigne une organisation réelle. Ignoré : ce recours ne peut viser qu'une organisation d'essai.`,
        correlationId: providerCallId,
      });
    }
  }

  // 5. Les métadonnées.
  const depuisMetadonnees =
    payload.message?.assistant?.metadata?.organizationId ??
    payload.message?.call?.metadata?.organizationId ??
    payload.message?.call?.assistantOverrides?.metadata?.organizationId;

  if (depuisMetadonnees) {
    const { data } = await admin
      .from("organizations")
      .select("id")
      .eq("id", depuisMetadonnees)
      .is("deleted_at", null)
      .maybeSingle();

    return data ? (data.id as string) : null;
  }

  return null;
}

interface VapiContext {
  message?: {
    assistant?: { metadata?: { organizationId?: string; essaiId?: string } };
    phoneNumber?: { number?: string };
    call?: {
      assistantId?: string;
      metadata?: { organizationId?: string; essaiId?: string };
      assistantOverrides?: { metadata?: { organizationId?: string; essaiId?: string } };
      phoneNumber?: { number?: string };
      phoneCallProviderDetails?: { to?: string };
      customer?: { number?: string };
      to?: string;
    };
  };
}

/**
 * Le numéro APPELÉ, et surtout pas celui de l'appelant.
 *
 * Les fournisseurs ne s'accordent pas sur l'endroit où ils le placent, et la
 * forme change d'une version d'API à l'autre. On essaie les emplacements
 * connus plutôt que d'en supposer un seul : se tromper ici ne produit pas une
 * erreur visible, mais un appel rattaché à la mauvaise entreprise.
 *
 * `customer.number` est délibérément EXCLU : c'est le numéro de l'appelant.
 * L'utiliser rattacherait l'appel à l'organisation du client s'il se trouvait
 * être lui-même utilisateur du produit.
 */
function calledNumber(payload: VapiContext): string | null {
  const candidats = [
    payload.message?.phoneNumber?.number,
    payload.message?.call?.phoneNumber?.number,
    payload.message?.call?.phoneCallProviderDetails?.to,
    payload.message?.call?.to,
  ];

  for (const candidat of candidats) {
    if (typeof candidat === "string" && candidat.trim().length > 0) {
      return candidat.trim();
    }
  }
  return null;
}

/**
 * Numéro de l'appelant lu dans la charge utile.
 *
 * Repli utilisé tant que l'appel n'a pas été enregistré chez nous — un outil
 * peut arriver avant l'événement de début d'appel, les webhooks n'étant pas
 * ordonnés. Moins fiable que notre propre table, d'où sa place en second.
 */
function callerNumber(rawBody: string): string | null {
  try {
    const payload = JSON.parse(rawBody) as {
      message?: {
        customer?: { number?: string };
        call?: { customer?: { number?: string } };
      };
    };

    const brut =
      payload.message?.customer?.number ??
      payload.message?.call?.customer?.number;

    return typeof brut === "string" && brut.trim().length > 0
      ? brut.trim()
      : null;
  } catch {
    return null;
  }
}
