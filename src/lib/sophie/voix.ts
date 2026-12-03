/**
 * La voix de Zeli, et la maison qui la fabrique.
 *
 * Les deux vont ensemble. Un identifiant de voix n'a de sens que chez son
 * fournisseur : envoyé ailleurs, il est ignoré, et l'entreprise garde la voix
 * par défaut sans qu'aucun message ne le dise.
 *
 * La liste reste ouverte volontairement. Le fournisseur vocal en accepte une
 * vingtaine et en ajoute régulièrement ; une liste fermée obligerait à livrer
 * une version du logiciel pour essayer une nouvelle voix.
 */

export const FOURNISSEURS_VOIX = [
  {
    valeur: "azure",
    libelle: "Voix standard",
    detail:
      "Incluse, rapide, correcte en français. L’identifiant ressemble à fr-FR-DeniseNeural.",
  },
  {
    valeur: "11labs",
    libelle: "ElevenLabs",
    detail:
      "Pour une voix clonée ou une voix plus naturelle. Demande votre clé ElevenLabs chez le fournisseur vocal, et coûte plus cher la minute.",
  },
  {
    valeur: "openai",
    libelle: "OpenAI",
    detail: "Voix de synthèse d’OpenAI, par exemple alloy ou shimmer.",
  },
] as const;

export const FOURNISSEUR_VOIX_PAR_DEFAUT = "azure";

/** Un fournisseur vide n'est pas un choix : c'est une absence. */
export function fournisseurVoix(saisie: unknown): string {
  const texte = typeof saisie === "string" ? saisie.trim() : "";
  return texte.length > 0 ? texte : FOURNISSEUR_VOIX_PAR_DEFAUT;
}
