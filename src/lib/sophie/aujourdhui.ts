/**
 * La date du jour, telle qu'on la dit au téléphone.
 *
 * ## Le bug que ce fichier corrige
 *
 * Le 7 décembre 2026, un appel réel : l'appelante demande un rendez-vous,
 * Zeli appelle `check_availability`, et le serveur refuse —
 *
 *   « Cette date est déjà passée. Nous sommes aujourd'hui le 2026-12-07. »
 *
 * Zeli recalcule, rappelle l'outil, et obtient sa réponse. Coût de l'aller-
 * retour : environ trois secondes, et le client entend « je consulte
 * l'agenda » **deux fois**.
 *
 * La cause est simple : rien ne disait au modèle quel jour nous sommes. Il
 * connaît le monde jusqu'à sa date d'entraînement et rien après. « Jeudi »
 * devenait donc un jeudi de son souvenir, pas le jeudi qui vient.
 *
 * Le serveur avait raison de refuser — une disponibilité ne s'invente pas
 * (section 19) — mais le refus arrivait trop tard, après un aller-retour
 * complet que personne n'aurait dû payer.
 *
 * ## La règle
 *
 * Ce que le modèle ne peut pas savoir, on le lui donne. La date part avec les
 * autres variables, à chaque appel, dans le fuseau de l'entreprise : un
 * rendez-vous à Bruxelles ne se calcule pas sur l'heure d'un serveur.
 */

const JOURS = [
  "dimanche",
  "lundi",
  "mardi",
  "mercredi",
  "jeudi",
  "vendredi",
  "samedi",
];

/**
 * « lundi 7 décembre 2026 (2026-12-07) ».
 *
 * Les deux formes servent à deux choses : le nom du jour pour que le modèle
 * sache à quoi « jeudi prochain » se compare, et la forme chiffrée parce que
 * c'est celle que les outils attendent.
 */
export function dateDuJour(
  timezone: string,
  maintenant: Date = new Date(),
): string {
  const zone = timezone?.trim() || "Europe/Brussels";

  // `en-CA` donne « 2026-12-07 » : c'est la seule locale courante dont le
  // format court est déjà celui que nos outils attendent. Le choix est
  // technique, il n'a rien à voir avec la langue de la conversation.
  const chiffree = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(maintenant);

  const lisible = new Intl.DateTimeFormat("fr-BE", {
    timeZone: zone,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(maintenant);

  return `${lisible} (${chiffree})`;
}

/** Le nom du jour seul, pour les consignes qui n'ont pas besoin du reste. */
export function jourDeLaSemaine(
  timezone: string,
  maintenant: Date = new Date(),
): string {
  const zone = timezone?.trim() || "Europe/Brussels";
  const indice = Number(
    new Intl.DateTimeFormat("en-US", { timeZone: zone, weekday: "short" })
      .formatToParts(maintenant)
      .find((p) => p.type === "weekday")
      ? new Date(
          new Intl.DateTimeFormat("en-CA", {
            timeZone: zone,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
          }).format(maintenant) + "T12:00:00Z",
        ).getUTCDay()
      : 0,
  );
  return JOURS[indice] ?? "";
}
