import "server-only";

import { dateDuJour } from "./aujourdhui";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildAnnouncement } from "./announcement";
import {
  composerAccueil,
  modelePourMoment,
  momentDeLaJournee,
  porteAnnonce,
  premierMessage,
  type Moment,
} from "./greeting";
import { consigneLieu, lieuRetenu, type Lieu } from "./lieu";

/**
 * Ce que Zeli dit en décrochant, pour UNE organisation.
 *
 * ## La règle qui gouverne ce module
 *
 * Si on ne sait pas avec certitude au nom de qui on parlerait, on ne parle
 * pas. Aucun repli sur une organisation par défaut, aucune valeur
 * d'environnement qui servirait de filet. Un filet, ici, ferait décrocher
 * Zeli au nom d'une entreprise qui n'est pas celle qu'on a appelée — c'est
 * exactement la fuite entre clients que toute l'architecture cherche à
 * empêcher.
 *
 * ## Le budget de temps
 *
 * Le fournisseur vocal attend la réponse 7,5 secondes, délai non
 * configurable, au-delà duquel l'appel échoue chez un vrai client. D'où une
 * seule fonction en base (`sophie_runtime_for_number`) qui rend tout, et une
 * annonce légale calculée ensuite seulement si l'enregistrement est actif.
 */

export type RefusAccueil =
  "NUMERO_INCONNU" | "ORGANISATION_SUPPRIMEE" | "SOPHIE_INACTIVE";

export interface AccueilResolu {
  organizationId: string;
  /**
   * La date du jour dans le fuseau de l'entreprise.
   *
   * Le modele n a pas d horloge : sans cette ligne, « jeudi » se calculait sur
   * sa date d entrainement. Voir aujourdhui.ts.
   */
  aujourdhui: string;
  /**
   * Comment Zeli désigne le professionnel à l'oral.
   *
   * « le docteur Dizer », « Marc », « notre équipe ». Sans cette variable,
   * elle disait « le professionnel » — le seul mot qu'on lui avait donné.
   */
  professionnel: string;
  phoneNumberId: string | null;
  isTest: boolean;
  /** L'assistant à utiliser chez le fournisseur, quand le numéro en nomme un. */
  assistantExternalId: string | null;

  entreprise: string;
  assistante: string;
  langue: string;
  voiceId: string | null;
  voiceProvider: string;
  style: string;
  metier: string | null;
  moment: Moment;

  /** L'accueil commercial seul. */
  accueil: string;
  /** L'annonce légale seule, ou null quand elle n'est pas due. */
  annonce: string | null;
  /** Ce qui sera réellement prononcé en premier : les deux, dans l'ordre réglé. */
  premierMessage: string;
  /** Faux si l'annonce d'enregistrement n'a pas été validée juridiquement. */
  annonceValidee: boolean;
  mentionneEnregistrement: boolean;

  comportement: string | null;
  transfertVers: string | null;

  /** Où le rendez-vous a lieu, l'arbitrage métier/entreprise déjà fait. */
  lieu: Lieu;
  /** La consigne correspondante, en toutes lettres, pour l'assistante. */
  consigneLieu: string;
}

interface LigneRuntime {
  organization_id: string;
  phone_number_id: string | null;
  is_test: boolean;
  assistant_external_id: string | null;
  organization_name: string;
  country_code: string;
  locale: string;
  timezone: string;
  organization_active: boolean;
  assistant_name: string;
  spoken_name: string | null;
  language: string;
  voice_id: string | null;
  voice_provider: string | null;
  style: string;
  greeting: string | null;
  greeting_morning: string | null;
  greeting_evening: string | null;
  greeting_closed: string | null;
  notice_position: string;
  behavior_notes: string | null;
  sophie_active: boolean;
  answer_mode: string;
  transfer_number_e164: string | null;
  profession_label: string | null;
  /** Comment Zeli designe le professionnel a l oral (migration 0051). */
  professional_label: string | null;
  service_location: string | null;
  business_address: string | null;
}

/**
 * Résout le numéro appelé en accueil prononçable.
 *
 * Rend un refus motivé plutôt que `null` : l'appelant du module doit pouvoir
 * dire pourquoi Zeli ne décroche pas, et les trois raisons n'appellent pas
 * la même réponse au téléphone.
 */
/**
 * Le même accueil, retrouvé par l'organisation plutôt que par le numéro.
 *
 * Sert à l'essai depuis l'application, qui n'a pas de numéro appelé. On passe
 * par la ligne de l'entreprise pour emprunter **exactement** le chemin d'un
 * vrai appel : une seconde fonction qui recomposerait l'accueil autrement
 * finirait par en diverger, et l'essai cesserait de prouver quoi que ce soit.
 *
 * Limite assumée : une entreprise sans numéro rattaché ne peut pas être
 * essayée. C'est le numéro qui porte l'assistant chez le fournisseur.
 */
export async function accueilPourOrganisation(
  organizationId: string,
  options: { maintenant?: Date } = {},
): Promise<(AccueilResolu & { assistantId: string | null }) | null> {
  const admin = createAdminClient();

  const { data: ligne } = await admin
    .from("phone_numbers")
    .select("e164")
    .eq("organization_id", organizationId)
    .eq("is_active", true)
    .order("created_at")
    .limit(1)
    .maybeSingle();

  if (!ligne?.e164) return null;

  const resolution = await accueilPourNumero(ligne.e164 as string, {
    ...options,
    pourEssai: true,
  });

  if (!resolution.ok) return null;

  return {
    ...resolution.accueil,
    assistantId: resolution.accueil.assistantExternalId,
  };
}

export async function accueilPourNumero(
  numeroAppele: string,
  options: { maintenant?: Date; ouvert?: boolean; pourEssai?: boolean } = {},
): Promise<
  { ok: true; accueil: AccueilResolu } | { ok: false; refus: RefusAccueil }
> {
  const admin = createAdminClient();

  const { data } = await admin.rpc("sophie_runtime_for_number", {
    numero: numeroAppele,
  });

  const ligne = (Array.isArray(data) ? data[0] : data) as
    LigneRuntime | undefined;

  if (!ligne?.organization_id) return { ok: false, refus: "NUMERO_INCONNU" };
  if (!ligne.organization_active) {
    return { ok: false, refus: "ORGANISATION_SUPPRIMEE" };
  }
  // Un essai depuis l'application passe même quand Zeli est en pause.
  //
  // C'est précisément à ce moment qu'on veut l'entendre : avant de la laisser
  // répondre à de vrais clients (section 45). Refuser ici obligerait à
  // l'activer pour l'essayer, donc à la laisser décrocher avant d'avoir
  // vérifié ce qu'elle dit.
  if (!options.pourEssai && (!ligne.sophie_active || ligne.answer_mode === "OFF")) {
    return { ok: false, refus: "SOPHIE_INACTIVE" };
  }

  const maintenant = options.maintenant ?? new Date();
  const moment = momentDeLaJournee(maintenant, ligne.timezone);

  const entreprise =
    ligne.spoken_name?.trim() || ligne.organization_name.trim();

  // L'arbitrage métier/entreprise est fait par la fonction en base : le code
  // ne le refait pas, il ne peut donc pas le faire autrement.
  const lieu = lieuRetenu(ligne.service_location, null);

  // L'annonce légale est calculée AVANT l'accueil, et c'est l'ordre qui
  // compte : depuis la variable `{annonce}`, la formule peut la placer
  // elle-même, au milieu d'une phrase. Il faut donc la connaître avant de
  // composer.
  //
  // `buildAnnouncement` interroge `recording_allowed()`, qui refuse tant que
  // le texte du pays n'a pas été validé juridiquement : on ne décide rien ici.
  const annonceComplete = await buildAnnouncement({
    organizationId: ligne.organization_id,
    organizationName: entreprise,
    assistantName: ligne.assistant_name,
    countryCode: ligne.country_code,
    locale: ligne.locale,
    isTest: ligne.is_test,
  });

  // Seule la partie enregistrement nous intéresse : la mention d'IA est déjà
  // dans l'accueil, garantie par `composerAccueil`. La répéter deux fois en
  // deux phrases est exactement le discours robotique qu'on veut éviter.
  const annonce = annonceComplete.mentionsRecording
    ? partieEnregistrement(annonceComplete.text)
    : null;

  const modele = modelePourMoment({
    base: ligne.greeting,
    matin: ligne.greeting_morning,
    soir: ligne.greeting_evening,
    horsHoraires: ligne.greeting_closed,
    moment,
    ouvert: options.ouvert ?? true,
  });

  const accueil = composerAccueil({
    modele,
    entreprise,
    assistante: ligne.assistant_name,
    metier: ligne.profession_label,
    moment,
    annonce,
  });

  const position =
    ligne.notice_position === "AVANT_ACCUEIL"
      ? "AVANT_ACCUEIL"
      : "APRES_ACCUEIL";

  return {
    ok: true,
    accueil: {
      organizationId: ligne.organization_id,
      phoneNumberId: ligne.phone_number_id,
      isTest: ligne.is_test,
      assistantExternalId: ligne.assistant_external_id,
      entreprise,
      assistante: ligne.assistant_name,
      langue: ligne.language,
      voiceId: ligne.voice_id,
      // Le fournisseur voyage avec la voix. Un identifiant sans sa maison ne
      // veut rien dire : envoyé ailleurs, il est simplement ignoré.
      voiceProvider: ligne.voice_provider?.trim() || "azure",
      style: ligne.style,
      metier: ligne.profession_label,
      moment,
      accueil,
      annonce,
      premierMessage: premierMessage({
        accueil,
        annonce,
        position,
        // La formule l'a déjà placée : la recoller au bout la dirait deux fois.
        dejaPlacee: porteAnnonce(modele),
      }),
      annonceValidee: annonceComplete.legallyValidated,
      mentionneEnregistrement: annonceComplete.mentionsRecording,
      comportement: ligne.behavior_notes,
      lieu,
      consigneLieu: consigneLieu(lieu, ligne.business_address),
      // Ce que le modele ne peut pas savoir, on le lui donne (voir aujourdhui.ts).
      aujourdhui: dateDuJour(ligne.timezone),
      // Vide = « le professionnel ». L'entreprise ecrit ce qu'elle veut
      // entendre ; rien n'est deduit du nom du compte (migration 0051).
      professionnel: ligne.professional_label?.trim() || "le professionnel",
      transfertVers: ligne.transfer_number_e164,
    },
  };
}

/**
 * Isole la phrase d'enregistrement de la présentation qui la précède.
 *
 * `buildAnnouncement` rend un texte entier parce qu'il servait de message
 * unique. Ici la présentation est déjà faite par l'accueil ; on ne garde que
 * ce qui porte sur l'enregistrement. Si le découpage échoue, on garde tout :
 * répéter une présentation est maladroit, perdre l'information légale ne
 * l'est pas, c'est une faute.
 */
function partieEnregistrement(texte: string): string {
  const marqueur = texte.search(/Cet appel|Vos échanges|Cette conversation/i);
  if (marqueur > 0) return texte.slice(marqueur).trim();

  const phrases = texte.split(/(?<=\.)\s+/);
  const retenues = phrases.filter((phrase) => /enregistr/i.test(phrase));
  return retenues.length > 0 ? retenues.join(" ").trim() : texte.trim();
}
