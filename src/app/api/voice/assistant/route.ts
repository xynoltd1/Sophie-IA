import { after, NextResponse, type NextRequest } from "next/server";
import { VapiVoiceProvider } from "@/lib/providers/voice/vapi";
import { accueilPourNumero } from "@/lib/sophie/runtime";
import {
  incoherenceVoix,
  reponseAssistant,
  reponseRefus,
} from "@/lib/sophie/assistant-response";
import { reglages } from "@/lib/config/platform";
import { publicEnv } from "@/lib/env";
import { signalerErreurFournisseur } from "@/lib/platform/errors";
import { consignerRefusWebhook } from "@/lib/providers/voice/authentification";
import { ensureCalendarFresh } from "@/lib/providers/calendar/service";

export const dynamic = "force-dynamic";
// Le fournisseur attend 7,5 secondes, délai non configurable, au-delà duquel
// l'appel échoue chez un vrai client. On se donne une marge franche en
// dessous : mieux vaut un refus poli qu'une sonnerie dans le vide.
export const maxDuration = 10;

/**
 * Qui décroche, et avec quelles phrases.
 *
 * Le fournisseur vocal envoie cette requête au moment où le téléphone sonne,
 * quand le numéro appelé ne désigne pas d'assistant fixe. Notre réponse
 * décide du nom prononcé, de la voix et de la première phrase. C'est ce qui
 * permet à chaque entreprise d'avoir son propre accueil sans qu'on déploie
 * quoi que ce soit : la phrase est lue en base à chaque appel.
 *
 * ## Les trois contraintes
 *
 * **Le temps.** 7,5 secondes de bout en bout. Une lecture en base, une
 * réponse, rien d'autre.
 *
 * **La certitude.** Si le numéro appelé n'est rattaché à personne, on ne
 * cherche pas une organisation « probable ». On rend une erreur parlée. Faire
 * décrocher Zeli au nom d'une entreprise qu'on a devinée serait pire que de
 * ne pas décrocher.
 *
 * **La transparence.** La mention d'IA est garantie par `composerAccueil`,
 * pas par le texte que le client a saisi. L'annonce d'enregistrement est
 * ajoutée séparément, et seulement quand l'enregistrement a réellement lieu.
 */
export async function POST(request: NextRequest) {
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
    authentique = false;
    causeRefus = cause;
  }

  if (!authentique) {
    // Un refus se consigne : sans cela, notre propre secret manquant et une
    // requête forgée se ressemblent, et l'écran de santé reste au vert
    // pendant que tous les appels sont refusés.
    await consignerRefusWebhook({
      operation: "assistant-request",
      headers,
      cause: causeRefus,
    });
    return new NextResponse("signature invalide", { status: 401 });
  }

  const payload = lire(rawBody);
  if (payload.message?.type !== "assistant-request") {
    // Ce chemin ne traite que la demande d'assistant. Les autres événements
    // ont leur route ; répondre ici produirait deux traitements du même fait.
    return NextResponse.json({});
  }

  const numeroAppele =
    payload.message?.phoneNumber?.number ??
    payload.message?.call?.phoneNumber?.number;

  if (!numeroAppele) {
    return NextResponse.json(reponseRefus("NUMERO_INCONNU"));
  }

  try {
    const resolution = await accueilPourNumero(numeroAppele);

    if (!resolution.ok) {
      return NextResponse.json(reponseRefus(resolution.refus));
    }

    const { accueil } = resolution;

    const config = await reglages("voice", {
      assistant_id: process.env.VOICE_ASSISTANT_ID?.trim() ?? "",
    });

    const assistantId =
      accueil.assistantExternalId?.trim() ||
      String(config.assistant_id ?? "").trim();

    if (!assistantId) {
      // Aucun assistant déclaré : rien à personnaliser, et un assistant
      // inventé ici serait refusé par le fournisseur.
      return NextResponse.json(reponseRefus("SANS_ASSISTANT"));
    }

    // Une voix qu'on refuse d'envoyer se consigne. Sans cela, l'entreprise
    // garde la voix par defaut et aucun ecran ne dit pourquoi : c'est
    // exactement le silence que ce projet s'interdit.
    const incoherence = incoherenceVoix(accueil);
    if (incoherence) {
      await signalerErreurFournisseur({
        provider: "VOICE",
        operation: "assistant-request",
        message: `voix non appliquee : ${incoherence}`,
        correlationId: numeroAppele,
      });
    }

    // L'agenda se rafraichit MAINTENANT, pendant que la phrase d'accueil se
    // joue, et non quand l'appelant demande un creneau.
    //
    // `check_availability` appelle `ensureCalendarFresh`. Quand l agenda etait
    // perime, la synchronisation avec Google partait au milieu de la
    // conversation : l appelant entendait le silence pendant tout ce temps.
    // C est la plus longue attente du parcours, et la seule qu on puisse
    // deplacer sans rien changer a l exactitude.
    //
    // Deplacer n est pas supprimer : l outil verifie toujours la fraicheur.
    // S il trouve l agenda a jour, il n attend rien. S il le trouve perime
    // malgre tout, il synchronise comme avant. Aucun creneau n est propose
    // sur une information ancienne.
    after(async () => {
      // Réveiller la fonction des outils PENDANT la phrase d'accueil.
      //
      // Mesure du 10 décembre 2026, sur un vrai appel : le premier outil
      // appelé prend 1,45 à 2,09 seconde, le troisième 0,74. Même code, même
      // base — la fonction était simplement déjà debout. Le démarrage à froid
      // coûte environ 1,3 seconde, et il tombe toujours sur le premier outil,
      // c'est-à-dire juste après la première question du client.
      //
      // La phrase d'accueil dure deux secondes. On s'en sert.
      //
      // Un échec ici n'est jamais signalé : ce n'est pas une panne, seulement
      // un réveil manqué. L'appel se déroulera comme avant, un peu plus
      // lentement. Lever une alerte pour ça noierait les vraies.
      void reveillerLesOutils();

      try {
        await ensureCalendarFresh(accueil.organizationId);
      } catch (cause) {
        // Un agenda non rafraichi n est pas une panne d appel : l outil
        // reessaiera. Mais le silence sur cet echec en serait une.
        await signalerErreurFournisseur({
          provider: "CALENDAR",
          operation: "prechauffage-appel",
          message: cause instanceof Error ? cause.message : "echec inconnu",
          correlationId: numeroAppele,
        });
      }
    });

    return NextResponse.json(reponseAssistant(assistantId, accueil));
  } catch (cause) {
    await signalerErreurFournisseur({
      provider: "VOICE",
      operation: "assistant-request",
      message: cause instanceof Error ? cause.message : "résolution échouée",
      correlationId: numeroAppele,
    });

    // Le client est au bout du fil. On préfère une phrase honnête à un silence.
    return NextResponse.json(reponseRefus("PANNE"));
  }
}

/**
 * Frappe la route des outils pour la sortir du sommeil.
 *
 * Sur Vercel, chaque route est sa propre fonction : réveiller le manifeste ne
 * réveille pas les outils. Il faut frapper exactement l'adresse que le
 * fournisseur utilisera.
 *
 * Deux secondes au maximum. Au-delà, la phrase d'accueil est finie et le
 * réveil n'a plus d'intérêt : mieux vaut lâcher que retenir une ressource.
 */
async function reveillerLesOutils(): Promise<void> {
  const secret = process.env.VOICE_WEBHOOK_SECRET?.trim();
  if (!secret) return;

  const base = publicEnv().NEXT_PUBLIC_APP_URL.replace(/\/+$/, "");
  if (base.includes("localhost")) return;

  const abandon = AbortSignal.timeout(2_000);

  try {
    await fetch(`${base}/api/voice/tools`, {
      method: "GET",
      headers: { "x-vapi-secret": secret },
      signal: abandon,
      cache: "no-store",
    });
  } catch {
    /* un réveil manqué n'est pas une panne : l'appel se poursuit */
  }
}

interface AssistantRequestPayload {
  message?: {
    type?: string;
    phoneNumber?: { number?: string };
    call?: { phoneNumber?: { number?: string } };
  };
}

function lire(rawBody: string): AssistantRequestPayload {
  try {
    return JSON.parse(rawBody) as AssistantRequestPayload;
  } catch {
    return {};
  }
}
