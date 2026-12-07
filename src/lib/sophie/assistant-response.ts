/**
 * La réponse envoyée au fournisseur vocal quand le téléphone sonne.
 *
 * Pure, et séparée de la route, pour une raison précise : c'est le seul
 * endroit qui décide ce qui sera prononcé. Enfouie dans un gestionnaire HTTP,
 * cette décision ne se vérifierait qu'en lisant le code ou en appelant un
 * vrai numéro. Ici, un test peut affirmer que deux entreprises obtiennent
 * deux phrases différentes, et qu'un numéro inconnu n'en obtient aucune.
 *
 * ## La forme de la réponse
 *
 * `{ assistantId, assistantOverrides }` : l'assistant enregistré chez le
 * fournisseur porte les outils de Zeli, et nous ne remplaçons que les mots.
 * Un assistant construit de toutes pièces à chaque appel devrait porter aussi
 * les quatorze outils, et une erreur dans cette liste couperait Zeli de la
 * base pendant la conversation.
 *
 * `variableValues` est la voie documentée par le fournisseur. L'assistant
 * enregistré porte `{{premierMessage}}` comme première phrase. `firstMessage`
 * est envoyé en plus : s'il est honoré, tant mieux ; s'il est ignoré, la
 * variable produit exactement la même phrase. Aucune des deux voies n'est
 * seule responsable du résultat.
 */

import { fournisseurVoix, voixCoherente } from "./voix";

export interface AccueilPourFournisseur {
  premierMessage: string;
  accueil: string;
  annonce: string | null;
  entreprise: string;
  assistante: string;
  metier: string | null;
  comportement: string | null;
  /**
   * Où le rendez-vous a lieu, en toutes lettres.
   *
   * Cette règle métier vit dans le dépôt, pas dans un texte édité à la main
   * chez le fournisseur : elle est ainsi testée, versionnée, et elle suit le
   * métier de chaque entreprise au lieu d'être la même pour tout le monde.
   */
  consigneLieu: string;
  voiceId: string | null;
  /**
   * La maison qui fabrique la voix, telle que le fournisseur vocal la nomme.
   *
   * Elle était forcée à « azure ». Une voix clonée ailleurs partait donc chez
   * Azure, qui ne la connaît pas, et l'entreprise gardait la voix par défaut
   * sans qu'aucun message ne le dise.
   */
  voiceProvider: string;
  /**
   * La langue de la conversation, telle que l'entreprise l'a reglee.
   *
   * Elle etait lue en base puis jetee : la colonne existait, le reglage ne
   * servait a rien. Elle part maintenant en variable, et le modele s'en sert
   * pour ne pas repondre dans une autre langue que celle de l'entreprise.
   */
  langue: string;
  /**
   * La date du jour, dans le fuseau de l'entreprise.
   *
   * Sans elle, le modele calculait « jeudi » a partir de sa date
   * d'entrainement et appelait l'agenda sur une date passee. Le serveur
   * refusait, le modele recommencait : trois secondes perdues et un « je
   * consulte l'agenda » entendu deux fois. Vu sur un appel reel le
   * 2026-12-07.
   */
  aujourdhui: string;
  /**
   * Comment Zeli désigne le professionnel à l'oral.
   *
   * « Le docteur Dizer vous rappellera » rassure un patient ; « le
   * professionnel vous rappellera » sonne comme un serveur vocal. Rien dans
   * la base ne portait ce nom avant la migration 0051.
   */
  professionnel: string;
}

export type MotifRefus =
  | "NUMERO_INCONNU"
  | "ORGANISATION_SUPPRIMEE"
  | "SOPHIE_INACTIVE"
  | "SANS_ASSISTANT"
  | "PANNE";

/**
 * Ce qui est dit quand Zeli ne décroche pas.
 *
 * Aucune de ces phrases ne nomme une entreprise. À ce stade, on ne sait pas
 * laquelle — c'est la raison même du refus — et en nommer une au hasard
 * serait la faute que toute cette architecture cherche à éviter.
 */
export const MESSAGES_REFUS: Record<MotifRefus, string> = {
  NUMERO_INCONNU:
    "Ce numéro n’est rattaché à aucune entreprise. Vérifiez le numéro composé.",
  ORGANISATION_SUPPRIMEE:
    "Cette ligne n’est plus en service. Merci de votre appel.",
  SOPHIE_INACTIVE:
    "L’assistante téléphonique n’est pas activée sur cette ligne pour le moment.",
  SANS_ASSISTANT:
    "L’assistante téléphonique n’est pas encore configurée sur cette ligne.",
  PANNE:
    "Je ne peux pas prendre votre appel pour le moment. Merci de rappeler dans quelques minutes.",
};

export interface ReponseAssistant {
  assistantId: string;
  assistantOverrides: {
    variableValues: Record<string, string>;
    firstMessage: string;
    voice?: { provider: string; voiceId: string };
  };
}

export interface ReponseRefus {
  error: string;
}

export function reponseAssistant(
  assistantId: string,
  accueil: AccueilPourFournisseur,
): ReponseAssistant {
  return {
    assistantId,
    assistantOverrides: {
      variableValues: {
        premierMessage: accueil.premierMessage,
        accueil: accueil.accueil,
        entreprise: accueil.entreprise,
        assistante: accueil.assistante,
        metier: accueil.metier ?? "",
        annonce: accueil.annonce ?? "",
        comportement: accueil.comportement ?? "",
        lieuRendezVous: accueil.consigneLieu,
        langue: accueil.langue,
        aujourdhui: accueil.aujourdhui,
        professionnel: accueil.professionnel,
      },
      firstMessage: accueil.premierMessage,
      ...voixPourFournisseur(accueil),
    },
  };
}

/**
 * L'override de voix, ou rien.
 *
 * Rien, c'est un choix : l'assistant garde alors la voix reglee chez le
 * fournisseur. Un couple fournisseur/identifiant douteux, lui, fait echouer la
 * demande d'assistant, et le client entend un message d'erreur en anglais.
 */
function voixPourFournisseur(
  accueil: AccueilPourFournisseur,
): { voice?: { provider: string; voiceId: string } } {
  if (!accueil.voiceId || incoherenceVoix(accueil)) return {};
  return {
    voice: {
      provider: fournisseurVoix(accueil.voiceProvider),
      voiceId: accueil.voiceId,
    },
  };
}

/**
 * Pourquoi la voix choisie n'a pas ete envoyee, en une phrase, ou `null`.
 *
 * La route s'en sert pour consigner l'incident : sans cela, l'entreprise
 * garderait la voix par defaut sans qu'aucun ecran ne dise pourquoi.
 */
export function incoherenceVoix(
  accueil: AccueilPourFournisseur,
): string | null {
  if (!accueil.voiceId) return null;
  // Un fournisseur vide n'est pas une incoherence : c'est une absence, et
  // l'absence vaut « voix standard ». C'est le couple REELLEMENT envoye qui
  // se verifie, pas la valeur brute lue en base.
  const verdict = voixCoherente(
    fournisseurVoix(accueil.voiceProvider),
    accueil.voiceId,
  );
  return verdict.ok ? null : verdict.raison;
}

export function reponseRefus(motif: MotifRefus): ReponseRefus {
  return { error: MESSAGES_REFUS[motif] };
}
