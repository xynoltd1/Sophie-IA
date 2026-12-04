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

/**
 * Le couple fournisseur + identifiant est-il crédible ?
 *
 * ## Le bug que ce contrôle empêche
 *
 * Un identifiant de voix n'a de sens que chez son fournisseur. Le code
 * envoyait pourtant `provider: "azure"` dès que l'entreprise n'avait rien
 * choisi — y compris quand son identifiant était une voix ElevenLabs. Le
 * fournisseur vocal refuse ce couple, la demande d'assistant échoue, et il
 * joue alors **son propre message d'erreur, en anglais**, avant de raccrocher.
 *
 * Le client entend donc une voix anglaise lui dire que le service n'est pas
 * disponible. Vu en vrai le 3 décembre 2026.
 *
 * ## La règle
 *
 * Un couple douteux n'est pas envoyé. L'assistant garde alors la voix réglée
 * chez le fournisseur : un couple connu pour fonctionner, choisi par
 * l'entreprise elle-même. Mieux vaut une voix moins jolie qu'un appel perdu.
 *
 * Les formes sont reconnaissables :
 *
 * - Azure : une langue, une région, un nom, `fr-FR-DeniseNeural` ;
 * - ElevenLabs : un jeton d'une vingtaine de caractères sans séparateur ;
 * - OpenAI : un mot court en minuscules, `alloy`, `shimmer`.
 *
 * Un fournisseur hors de cette liste passe sans contrôle : la liste reste
 * ouverte (voir plus haut), et refuser l'inconnu empêcherait d'essayer une
 * voix sans livrer une version.
 */
export function voixCoherente(
  fournisseur: string,
  voiceId: string,
): { ok: true } | { ok: false; raison: string } {
  const id = voiceId.trim();
  const maison = fournisseur.trim().toLowerCase();
  if (id.length === 0) return { ok: false, raison: "identifiant de voix vide" };

  const formeAzure = /^[a-z]{2}-[A-Z]{2}-/.test(id);

  if (maison === "azure" && !formeAzure) {
    return {
      ok: false,
      raison: `« ${id} » n’est pas une voix Azure : une voix Azure s’écrit comme fr-FR-DeniseNeural. Si cette voix vient d’ElevenLabs, choisissez ElevenLabs comme fournisseur.`,
    };
  }

  if (maison !== "azure" && formeAzure) {
    return {
      ok: false,
      raison: `« ${id} » est une voix Azure, mais le fournisseur choisi est « ${maison} ».`,
    };
  }

  return { ok: true };
}
