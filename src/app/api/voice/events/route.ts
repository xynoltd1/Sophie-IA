import { NextResponse, type NextRequest } from "next/server";
import { VapiVoiceProvider } from "@/lib/providers/voice/vapi";
import {
  closeCall,
  openCall,
  openTestCall,
  schedulePostCall,
} from "@/lib/calls/registry";
import { etatsDepuisRapport, lireRapport } from "@/lib/calls/report";
import { rapatrierEnregistrement } from "@/lib/calls/recording-storage";
import { genererIntelligenceAppel } from "@/lib/calls/intelligence";
import { enregistrerUsage } from "@/lib/platform/usage";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  noterEchangeReussi,
  signalerErreurFournisseur,
} from "@/lib/platform/errors";
import { consignerRefusWebhook } from "@/lib/providers/voice/authentification";

export const dynamic = "force-dynamic";
// 60 secondes, et non 30 : ce webhook rapatrie maintenant le fichier audio,
// ce qui ajoute un téléchargement et un dépôt. C'est le maximum autorisé sur
// le plan Hobby, et ce chemin n'est pas dans la conversation — contrairement
// aux outils, où une seconde de trop s'entend au téléphone.
export const maxDuration = 60;

/**
 * Événements d'appel envoyés par le fournisseur de voix.
 *
 * Distinct de `/api/voice/tools` à dessein. Les outils répondent PENDANT la
 * conversation et sont dans le chemin critique : un retard s'entend au
 * téléphone. Les événements, eux, racontent le cycle de vie de l'appel et
 * peuvent prendre leur temps.
 *
 * Trois règles, héritées des erreurs déjà commises sur ce projet.
 *
 * **Toujours répondre 200.** Un code d'erreur fait réessayer le fournisseur, et
 * ses réessais arrivent dans le désordre. Un événement qu'on ne sait pas
 * traiter est un événement qu'on ignore, pas une panne qu'on signale.
 *
 * **Être idempotent.** Les webhooks sont rejoués. Deux livraisons du même
 * événement doivent produire le même résultat qu'une seule.
 *
 * **Ne jamais perdre l'appel.** L'appel est créé dès qu'il sonne. Si la suite
 * échoue — transcription, résumé, audio — il reste la trace d'un appel reçu,
 * ce qui est déjà l'essentiel pour l'artisan.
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

  // Ici, et seulement ici, on refuse avec un code d'erreur : une requête non
  // authentifiée n'est pas un événement mal formé, c'est quelqu'un d'autre.
  if (!authentique) {
    // Un refus se consigne : sans cela, notre propre secret manquant et une
    // requête forgée se ressemblent, et l'écran de santé reste au vert pendant
    // que tous les appels sont refusés.
    await consignerRefusWebhook({
      operation: "events",
      headers,
      cause: causeRefus,
    });
    return new NextResponse("signature invalide", { status: 401 });
  }

  const evenement = provider.parseEvent(rawBody);
  if (!evenement?.providerCallId) {
    return NextResponse.json({ ignored: true });
  }

  try {
    switch (evenement.type) {
      case "CALL_STARTED":
        await demarrer(
          rawBody,
          evenement.providerCallId,
          evenement.occurredAt,
          request.nextUrl,
        );
        break;

      case "CALL_ENDED":
        await terminer(rawBody, evenement.providerCallId, evenement.occurredAt);
        break;

      default:
        // Transcriptions partielles et mises à jour de parole : utiles plus
        // tard pour l'affichage en direct, sans intérêt aujourd'hui.
        break;
    }

    // L'événement a été traité sans erreur : le fournisseur de voix nous parle
    // et nous le comprenons. C'est la définition d'un échange réussi.
    await noterEchangeReussi("VOICE", `events:${evenement.type}`);
  } catch (cause) {
    // On consigne et on acquitte quand même. Faire réessayer le fournisseur
    // sur une erreur de notre côté ne répare rien et multiplie les livraisons.
    console.error("[voice/events] traitement échoué", evenement.type, cause);

    // Les journaux de Vercel expirent ; ce journal-ci reste et se compte.
    await signalerErreurFournisseur({
      provider: "VOICE",
      operation: `events:${evenement.type}`,
      message: cause instanceof Error ? cause.message : "traitement échoué",
      correlationId: evenement.providerCallId,
    });
  }

  return NextResponse.json({ received: true });
}

interface EventPayload {
  message?: {
    /** Essai lancé depuis l'application (migration 0052). */
    assistant?: { metadata?: { essaiId?: string } };
    call?: {
      id?: string;
      phoneNumber?: { number?: string };
      customer?: { number?: string };
      metadata?: { essaiId?: string };
      assistantOverrides?: { metadata?: { essaiId?: string } };
    };
    phoneNumber?: { number?: string };
    customer?: { number?: string };
    durationSeconds?: number;
    endedReason?: string;
    recordingUrl?: string;
    artifact?: { recordingUrl?: string };
  };
}

function lire(rawBody: string): EventPayload {
  try {
    return JSON.parse(rawBody) as EventPayload;
  } catch {
    return {};
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * L'identifiant d'une session d'essai, s'il y en a un.
 *
 * Il voyage dans les métadonnées de l'appel. Le navigateur peut le changer :
 * cela ne lui donne rien, puisque seul le serveur sait à quelle organisation
 * un identifiant correspond, et seulement pendant quelques minutes.
 */
function sessionDEssai(payload: ReturnType<typeof lire>): string | null {
  const brut =
    payload.message?.assistant?.metadata?.essaiId ??
    payload.message?.call?.metadata?.essaiId ??
    payload.message?.call?.assistantOverrides?.metadata?.essaiId;

  return typeof brut === "string" && UUID.test(brut) ? brut : null;
}

async function demarrer(
  rawBody: string,
  providerCallId: string,
  occurredAt: Date,
  requestUrl: URL,
) {
  const payload = lire(rawBody);

  const numeroAppele =
    payload.message?.phoneNumber?.number ??
    payload.message?.call?.phoneNumber?.number;

  const appelant =
    payload.message?.customer?.number ??
    payload.message?.call?.customer?.number;

  if (numeroAppele) {
    // Chemin normal : le numéro appelé désigne l'organisation, et la table
    // `phone_numbers` dit si cette ligne est une ligne d'essai.
    await openCall({
      provider: "VAPI",
      providerCallId,
      toNumber: numeroAppele,
      fromNumber: appelant ?? null,
      startedAt: occurredAt,
    });
    return;
  }

  // Essai lancé depuis l'application : l'identifiant vient d'une session
  // créée par le serveur (migration 0052). Le navigateur ne peut pas en
  // inventer un : il ne désigne rien par lui-même.
  const essai = sessionDEssai(payload);
  if (essai) {
    const admin = createAdminClient();
    const { data } = await admin.rpc("organisation_de_l_essai", {
      p_session: essai,
    });

    if (typeof data === "string" && data) {
      await openTestCall({
        organizationId: data,
        provider: "VAPI",
        providerCallId,
        fromNumber: appelant ?? null,
        startedAt: occurredAt,
        sessionVerifiee: true,
      });

      // On note quel appel correspond à cette session : la fiche d'appel sera
      // retrouvable depuis l'écran d'essai.
      await admin
        .from("voice_test_sessions")
        .update({ provider_call_id: providerCallId })
        .eq("id", essai);

      return;
    }
  }

  // Essai depuis le navigateur : aucun numéro appelé. L'organisation vient de
  // l'adresse que nous avons configurée, et l'appel est forcément un essai —
  // personne ne peut composer un numéro qui n'existe pas.
  const org = requestUrl.searchParams.get("org");
  if (!org || !UUID.test(org)) return;

  await openTestCall({
    organizationId: org,
    provider: "VAPI",
    providerCallId,
    fromNumber: appelant ?? null,
    startedAt: occurredAt,
  });
}

async function terminer(
  rawBody: string,
  providerCallId: string,
  occurredAt: Date,
) {
  const payload = lire(rawBody);
  const admin = createAdminClient();

  const { data: appel } = await admin
    .from("calls")
    .select("id, organization_id, is_test")
    .eq("provider", "VAPI")
    .eq("provider_call_id", providerCallId)
    .maybeSingle();

  if (!appel) return;

  const callId = appel.id as string;
  const organizationId = appel.organization_id as string;

  const raison = payload.message?.endedReason ?? null;

  // La durée est arrondie par `closeCall`. Elle est transmise telle quelle ici
  // pour que l'arrondi reste à un seul endroit.
  await closeCall(callId, {
    // La distinction est celle que l'artisan lira sur sa fiche : un appel
    // qu'il a manqué et un appel qui a échoué techniquement n'appellent pas
    // la même réaction.
    status: raisonEstEchec(raison) ? "FAILED" : "COMPLETED",
    endedAt: occurredAt,
    durationSeconds: payload.message?.durationSeconds ?? null,
    endedReason: raison,
  });

  // La consommation se compte une seule fois par appel, meme si le webhook
  // est rejoue : la cle de deduplication est l identifiant de l appel chez le
  // fournisseur (section 38).
  const secondes = payload.message?.durationSeconds;
  if (typeof secondes === "number" && secondes > 0 && !appel.is_test) {
    await enregistrerUsage({
      organizationId,
      kind: "VOICE_MINUTES",
      quantity: secondes / 60,
      callId,
      dedupeKey: `call:${providerCallId}`,
    });
  }

  await exploiterRapport(
    callId,
    organizationId,
    Boolean(appel.is_test),
    payload,
  );
}

/**
 * Tire du rapport de fin d'appel tout ce qu'il contient : la trace brute, la
 * transcription, le résumé, les données extraites.
 *
 * L'ordre n'est pas indifférent. La trace brute est écrite EN PREMIER, avant
 * toute interprétation. Si notre lecture se trompe — un champ renommé par le
 * fournisseur, une forme inattendue — le rapport reste en base et l'extraction
 * peut être rejouée après correction. Sans lui, une erreur de lecture perdrait
 * définitivement la conversation (section 16).
 *
 * Chaque étape est isolée : un résumé manquant n'empêche pas la transcription
 * d'être écrite, et une transcription manquante n'empêche pas l'audio.
 */
async function exploiterRapport(
  callId: string,
  organizationId: string,
  estEssai: boolean,
  payload: unknown,
) {
  const admin = createAdminClient();

  // 1. La source, avant toute interprétation.
  const { error: traceEchouee } = await admin.from("call_events").upsert(
    {
      organization_id: organizationId,
      call_id: callId,
      provider: "VAPI",
      type: "end-of-call-report",
      payload: payload as Record<string, unknown>,
    },
    { onConflict: "call_id,type" },
  );
  if (traceEchouee) {
    console.error(
      "[voice/events] rapport brut non conservé",
      traceEchouee.message,
    );
  }

  const rapport = lireRapport(payload);

  // 2. L'enregistrement n'est autorisé que si l'organisation l'a activé et a
  //    accepté la politique applicable (section 42). La question est tranchée
  //    en base, jamais ici.
  //
  //    Le drapeau d'essai porté par l'appel ne suffit pas : `call_is_test()`
  //    exige que l'ORGANISATION soit une organisation d'essai (ADR-019). Sans
  //    ce passage, un appel réel marqué essai — ce qui arrive tant qu'aucun
  //    numéro n'est déclaré — profiterait de la dispense réservée aux essais.
  let enregistrementAutorise = false;
  const { data: essaiEffectif } = await admin.rpc("call_is_test", {
    org_id: organizationId,
    requested_test: estEssai,
  });

  const { data: autorise, error: refus } = await admin.rpc(
    "recording_allowed",
    {
      org_id: organizationId,
      is_test: essaiEffectif === true,
    },
  );
  if (refus)
    console.error(
      "[voice/events] recording_allowed indisponible",
      refus.message,
    );
  else enregistrementAutorise = autorise === true;

  // 3. La transcription. Réécrite entièrement : un rapport rejoué doit donner
  //    la même conversation, pas une conversation doublée.
  if (rapport.segments.length > 0) {
    await admin.from("call_transcript_segments").delete().eq("call_id", callId);

    const { error } = await admin.from("call_transcript_segments").insert(
      rapport.segments.map((segment) => ({
        organization_id: organizationId,
        call_id: callId,
        ordinal: segment.ordinal,
        speaker: segment.speaker,
        content: segment.content,
        started_ms: segment.startedMs,
        ended_ms: segment.endedMs,
      })),
    );
    if (error)
      console.error("[voice/events] transcription non écrite", error.message);
  }

  // 4. Le résumé et les données extraites, quand le fournisseur les donne.
  //
  //    Il ne les donne pas, en pratique : son plan d'analyse est accepté puis
  //    ignoré (ADR-031). On garde ce chemin parce qu'il est gratuit quand il
  //    fonctionne, et on produit nous-mêmes à l'étape 7 quand il ne donne rien.
  if (rapport.resume || rapport.donnees) {
    const { error } = await admin
      .from("calls")
      .update({
        summary: rapport.resume,
        structured_data: rapport.donnees,
        summary_source: "VAPI",
        summary_generated_at: new Date().toISOString(),
      })
      .eq("id", callId);
    if (error) console.error("[voice/events] résumé non écrit", error.message);
  }

  // 5. Les trois états, chacun indépendant.
  const etats = etatsDepuisRapport(rapport, { enregistrementAutorise });
  await schedulePostCall(callId, {
    transcription: etats.transcription,
    summary: etats.resume,
    recording: etats.enregistrement,
  });

  // 6. L'audio, en dernier, et seulement s'il y a quelque chose à rapatrier.
  //
  //    Fait ici et pas dans une tâche différée : les adresses du fournisseur
  //    expirent. Une tâche de nuit ne trouverait que des liens morts.
  if (etats.enregistrement === "PENDING" && rapport.audioUrl) {
    const { data: org } = await admin
      .from("organizations")
      .select("audio_retention_days")
      .eq("id", organizationId)
      .maybeSingle();

    await rapatrierEnregistrement({
      callId,
      organizationId,
      sourceUrl: rapport.audioUrl,
      retentionDays: (org?.audio_retention_days as number | undefined) ?? 30,
    });
  }

  // 7. Le résumé, produit par nous si le fournisseur n'en a pas donné.
  //
  //    En dernier, et c'est voulu : l'audio passe avant parce que ses adresses
  //    expirent, alors qu'un résumé manquant est rattrapable à tout moment par
  //    le travail planifié ou par le bouton « Réessayer ». Si cette fonction
  //    dépasse le temps imparti au webhook, rien n'est perdu.
  if (!rapport.resume) {
    await genererIntelligenceAppel(callId);
  }
}

/** Les fins d'appel qui traduisent une panne, et non un raccrochage normal. */
function raisonEstEchec(raison: string | null): boolean {
  if (!raison) return false;
  const normalise = raison.toLowerCase();
  return (
    normalise.includes("error") ||
    normalise.includes("failed") ||
    normalise.includes("pipeline")
  );
}
