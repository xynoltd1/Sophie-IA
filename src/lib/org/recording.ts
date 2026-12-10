import type { OrganizationRow } from "@/types/database";

/**
 * Politique d'enregistrement des appels.
 *
 * Decision produit (ADR-062, qui remplace l'ADR-013) : l'audio original est
 * conserve au CHOIX de l'entreprise, jusqu'a six mois, puis supprime
 * automatiquement. La transcription et le resume ne sont pas concernes par
 * cette purge.
 *
 * Pourquoi un choix et non une duree unique : une duree ne se defend pas par
 * elle-meme, elle se defend par l'usage annonce. « Verifier un rendez-vous
 * recent » ne justifie pas six mois ; « prouver ce qui a ete convenu » les
 * justifie. Un dentiste qui garde des plaintes de patients et un serrurier
 * qui se fait contester une intervention de l'automne n'ont pas le meme
 * besoin, et n'exposent pas la meme chose.
 *
 * Le plafond est aussi une contrainte en base : ce module est un confort
 * d'interface, pas la garantie.
 */
export const MAX_AUDIO_RETENTION_DAYS = 180;

/** Duree appliquee a une entreprise qui n'a rien choisi. */
export const DEFAUT_AUDIO_RETENTION_DAYS = 30;

/**
 * Les durees proposees, avec l'usage qui les justifie.
 *
 * Le texte compte autant que le chiffre : il doit aider l'artisan a choisir
 * pour une raison, et c'est cette raison qui rend la duree defendable.
 */
export const DUREES_CONSERVATION: {
  jours: number;
  libelle: string;
  usage: string;
}[] = [
  {
    jours: 30,
    libelle: "30 jours",
    usage:
      "Verifier ce qu'un client a dit sur un rendez-vous recent. Le choix le plus prudent.",
  },
  {
    jours: 90,
    libelle: "90 jours",
    usage:
      "Couvrir un trimestre de chantiers, et les reclamations qui arrivent apres la facture.",
  },
  {
    jours: 180,
    libelle: "6 mois",
    usage:
      "Garder la preuve de ce qui a ete convenu sur un travail saisonnier. A ne choisir que si vous en avez vraiment l'usage : vous gardez six mois de conversations de vos clients.",
  },
];

export type RecordingPolicy = Pick<
  OrganizationRow,
  | "recording_enabled"
  | "audio_retention_days"
  | "recording_notice_required"
  | "recording_notice_text"
  | "recording_policy_accepted_at"
  | "is_test_organization"
>;

/** L'enregistrement ne peut etre active qu'apres acceptation de la charte. */
export function canEnableRecording(policy: RecordingPolicy): boolean {
  return policy.recording_policy_accepted_at !== null;
}

export function isRecordingActive(policy: RecordingPolicy): boolean {
  return policy.recording_enabled && canEnableRecording(policy);
}

/**
 * Borne la valeur saisie par l'utilisateur au plafond autorise.
 *
 * Une valeur illisible retombe sur le DEFAUT, pas sur le plafond. L'inverse
 * ferait qu'un champ vide ou abime donnerait six mois de conservation a une
 * entreprise qui n'a rien demande.
 */
export function clampRetentionDays(days: number): number {
  if (!Number.isFinite(days)) return DEFAUT_AUDIO_RETENTION_DAYS;
  return Math.min(Math.max(Math.round(days), 1), MAX_AUDIO_RETENTION_DAYS);
}

/** Date de purge prevue d'un enregistrement realise a `recordedAt`. */
export function purgeDate(recordedAt: Date, retentionDays: number): Date {
  const date = new Date(recordedAt);
  date.setUTCDate(date.getUTCDate() + clampRetentionDays(retentionDays));
  return date;
}

/**
 * Marqueur affiché partout où un texte d'annonce non validé est visible.
 * Voir docs/LEGAL_COMPLIANCE.md, point L9.
 */
export const UNVALIDATED_NOTICE_WARNING = "NON VALIDÉ JURIDIQUEMENT";

export interface ResolvedNotice {
  body: string;
  isLegallyValidated: boolean;
  source: string;
}

/**
 * Texte d'annonce de secours.
 *
 * PLACEHOLDER — NON VALIDÉ JURIDIQUEMENT.
 *
 * Le texte réel vient de la table `recording_notice_templates`, résolue par pays
 * et par langue via la fonction SQL `resolve_recording_notice()`. Cette
 * constante n'existe que pour le développement hors base et ne doit jamais être
 * lue pendant un appel réel.
 */
export const PLACEHOLDER_NOTICE_TEXT =
  "Bonjour, vous êtes en relation avec l'assistante virtuelle de {{organization}}. " +
  "Cet appel est enregistré afin de traiter votre demande. Vous pouvez vous y opposer " +
  "ou demander à parler directement à un membre de l'équipe.";

/**
 * Un appel doit-il être traité comme un test ?
 *
 * Le drapeau demandé par l'appelant du code ne suffit pas : l'organisation
 * elle-même doit être une organisation d'essai. Sinon l'intention est ignorée et
 * l'appel est traité comme réel (ADR-019).
 *
 * Reproduit `call_is_test()` en base, qui reste la garantie.
 */
export function callIsTest(
  policy: RecordingPolicy,
  requestedTest: boolean,
): boolean {
  return requestedTest && policy.is_test_organization;
}

/**
 * L'enregistrement d'un appel RÉEL est-il autorisé ?
 *
 * Reproduit la logique de la fonction SQL `recording_allowed()`. La base reste
 * la garantie : cette fonction sert à afficher un état correct dans l'interface,
 * pas à décider.
 */
export function isRealRecordingAllowed(
  policy: RecordingPolicy,
  notice: ResolvedNotice | null,
): boolean {
  if (!isRecordingActive(policy)) return false;
  if (!policy.recording_notice_required) return true;
  return notice !== null && notice.isLegallyValidated;
}

/** Ce qu'il manque pour pouvoir enregistrer un appel réel, en clair. */
export function recordingBlockers(
  policy: RecordingPolicy,
  notice: ResolvedNotice | null,
): string[] {
  const blockers: string[] = [];
  if (policy.is_test_organization) {
    return [
      "Organisation d'essai : aucun appel de tiers réel ne doit y transiter.",
    ];
  }
  if (!policy.recording_policy_accepted_at) {
    blockers.push(
      "La charte de traitement des enregistrements n'a pas été acceptée.",
    );
  }
  if (!policy.recording_enabled) {
    blockers.push("L'enregistrement est désactivé pour cette entreprise.");
  }
  if (
    policy.recording_notice_required &&
    (notice === null || !notice.isLegallyValidated)
  ) {
    blockers.push(
      `Le texte d'annonce applicable est un placeholder ${UNVALIDATED_NOTICE_WARNING}.`,
    );
  }
  return blockers;
}
