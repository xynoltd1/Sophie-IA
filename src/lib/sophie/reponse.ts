/**
 * Quand Zeli décroche.
 *
 * ## Le défaut que ce fichier répare
 *
 * Deux colonnes disaient la même chose — `is_active` et `answer_mode` — et une
 * seule était écrite. `is_active` vaut `false` par défaut en base, l'onboarding
 * n'y touchait pas, et aucun écran de l'application ne l'exposait.
 *
 * Conséquence : après une inscription complète, Zeli ne décrochait jamais. Le
 * bandeau annonçait « Zeli en pause » et renvoyait vers un écran où rien ne
 * permettait de la réveiller. Pour tous les clients, pas seulement pour un.
 *
 * Il n'y a donc plus qu'un seul réglage pour l'artisan : le moment où elle
 * répond. « Jamais » est la pause. Les deux colonnes restent, mais elles sont
 * écrites ensemble, par le même code, et `is_active` se déduit du mode.
 */

export const MODES_REPONSE = [
  {
    valeur: "WHEN_UNAVAILABLE",
    libelle: "Quand je ne réponds pas",
    detail:
      "Le téléphone sonne chez vous d’abord. Zeli prend le relais après quelques sonneries.",
  },
  {
    valeur: "ALWAYS",
    libelle: "Toujours",
    detail:
      "Zeli décroche tous les appels. Utile quand vous êtes sur un chantier toute la journée.",
  },
  {
    valeur: "SCHEDULE",
    libelle: "Selon des horaires",
    detail:
      "Zeli répond en dehors de vos heures de travail, réglées dans vos horaires.",
  },
  {
    valeur: "OFF",
    libelle: "Jamais — Zeli est en pause",
    detail:
      "Vos appels sonnent chez vous comme avant. Rien n’est perdu : les réglages restent.",
  },
] as const;

export type ModeReponse = (typeof MODES_REPONSE)[number]["valeur"];

/**
 * Zeli décroche-t-elle, avec ce mode ?
 *
 * Une seule source pour les deux colonnes. Écrire `answer_mode` sans écrire
 * `is_active` est exactement ce qui a rendu Zeli muette.
 */
export function repondAuTelephone(mode: ModeReponse): boolean {
  return mode !== "OFF";
}
