/**
 * Les heures, écrites en mots pour la voix.
 *
 * ## Pourquoi ce module existe
 *
 * L'outil `check_availability` renvoyait ses créneaux sous la forme « 10:00 ».
 * C'est juste pour un écran et faux pour une oreille : la synthèse vocale
 * décide elle-même comment lire deux chiffres séparés par deux points, et sa
 * décision dépend de la voix, de la langue détectée et du contexte. Appel du
 * 10 décembre 2026 : « 10:00 » a été prononcé « dig heures ».
 *
 * On ne corrige pas cela en changeant de voix, ni en demandant au modèle
 * d'écrire les heures en lettres. Une règle métier ne doit pas reposer sur
 * l'obéissance du modèle (section 62), et une prononciation ne doit pas
 * reposer sur l'humeur d'un moteur de synthèse. Le serveur envoie donc
 * directement les mots : « dix heures ». Il ne reste plus rien à interpréter.
 *
 * Le format « HH:MM » reste utilisé partout ailleurs — comparaisons, tris,
 * `preferred_time`. Ce module ne sert qu'à ce qui sera prononcé.
 */

const UNITES = [
  "zéro", "une", "deux", "trois", "quatre", "cinq", "six", "sept", "huit",
  "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize",
] as const;

const DIZAINES: Record<number, string> = {
  // 10 y figure pour « dix-sept » à « dix-neuf », que les unités ne couvrent
  // pas : dix-sept n'est pas un mot simple, c'est dix et sept.
  10: "dix",
  20: "vingt",
  30: "trente",
  40: "quarante",
  50: "cinquante",
};

/** Un nombre de 0 à 59, en mots. */
export function nombreEnMots(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 59) return String(n);
  if (n < 17) return UNITES[n] as string;

  const dizaine = Math.floor(n / 10) * 10;
  const unite = n % 10;
  const base = DIZAINES[dizaine] as string;

  if (unite === 0) return base;
  if (unite === 1) return `${base} et une`;
  return `${base}-${UNITES[unite] as string}`;
}

/**
 * « 10:00 » → « dix heures ». « 14:30 » → « quatorze heures trente ».
 *
 * Minuit et midi portent leur nom : personne ne dit « zéro heure » au
 * téléphone. Les minutes sont dites comme un nombre — « dix heures trente »
 * plutôt que « dix heures et demie » — parce que « et demi » change de genre
 * selon ce qui précède (« midi et demi », « dix heures et demie ») et qu'une
 * faute d'accord s'entend.
 *
 * Une entrée qui n'est pas une heure est renvoyée telle quelle plutôt que
 * remplacée : mieux vaut entendre l'anomalie que la masquer.
 */
export function heureEnMots(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return hhmm;

  const heures = Number(m[1]);
  const minutes = Number(m[2]);
  if (heures > 23 || minutes > 59) return hhmm;

  const nom =
    heures === 0 && minutes === 0
      ? "minuit"
      : heures === 12
        ? "midi"
        : heures === 0
          ? "minuit"
          : heures === 1
            ? "une heure"
            : `${nombreEnMots(heures)} heures`;

  return minutes === 0 ? nom : `${nom} ${nombreEnMots(minutes)}`;
}

/** Plusieurs heures « HH:MM », toutes en mots. */
export function heuresEnMots(liste: readonly string[]): string[] {
  return liste.map(heureEnMots);
}
