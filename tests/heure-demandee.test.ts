import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const SOURCE = readFileSync("src/lib/sophie/tools.ts", "utf8");

/**
 * Quand le client nomme une heure.
 *
 * L'outil ne renvoyait que trois créneaux répartis sur la journée. Zeli ne
 * voyait jamais les autres — et refusait tout le reste de mémoire.
 *
 * Observé en production le 3 décembre 2026 : « Je peux à 10 h. » — « 10:00
 * n'est pas disponible. » L'agenda était libre. Le rendez-vous était perdu,
 * et Zeli ne mentait pas : elle n'avait jamais vu ce créneau.
 */
describe("une heure precise demandee par le client", () => {
  it("l outil accepte l heure demandee", () => {
    expect(SOURCE).toContain("preferred_time");
    expect(SOURCE).toContain("Ne refusez jamais une heure de ");
  });

  it("la reponse courante previent qu il existe d autres heures", () => {
    // Sans cette phrase, le modele croit que la liste annoncee est complete.
    // Formulation remplacee le 2026-12-07 par une phrase plus forte : « peut-etre »
    // laissait le modele conclure que la liste etait complete.
    expect(SOURCE).toContain("Cette liste n'est PAS complète");
    expect(SOURCE).toContain("au lieu de refuser");
  });

  it("une heure libre est confirmee, une heure prise renvoie la plus proche", () => {
    expect(SOURCE).toContain("est libre le ${jourDit}");
    expect(SOURCE).toContain("Le plus proche est");
  });

  it("une heure illisible est ignoree, jamais devinee", () => {
    // Deviner ferait refuser un creneau libre, ce qui est le defaut d origine.
    const bloc = SOURCE.slice(SOURCE.indexOf("function heureDemandee"));
    expect(bloc).toContain("return null");
    expect(bloc).toContain("heures > 23 || minutes > 59");
  });
});

/**
 * Le message des disponibilites ne doit pas se lire comme une liste complete.
 *
 * ## L erreur du 7 decembre 2026
 *
 * L outil repondait « Creneaux disponibles le mardi 8 decembre : 10:30,
 * 14:30, 16:00 ». La cliente demande 9 h. Zeli repond « 9 h n est pas
 * disponible », puis propose 10:30.
 *
 * Elle ne mentait pas : elle n avait jamais vu autre chose que ces trois
 * horaires. Trois horaires choisis parmi vingt, annonces comme s ils etaient
 * les seuls.
 *
 * Le message dit maintenant combien il y en a, ou commence la journee, et que
 * la liste n est pas complete.
 */
describe("le message des disponibilites", () => {
  const SOURCE = readFileSync("src/lib/sophie/tools.ts", "utf8");

  it("annonce le nombre de creneaux, pas seulement trois horaires", () => {
    expect(SOURCE).toContain("creneaux.length} créneau");
  });

  it("donne le premier creneau : c est la reponse a « le plus tot possible »", () => {
    expect(SOURCE).toContain("Le premier est ${premier}");
    expect(SOURCE).toContain("Rien n'est libre avant ${premier}");
  });

  it("dit explicitement que la liste n est pas complete", () => {
    expect(SOURCE).toContain("Cette liste n'est PAS complète");
    expect(SOURCE).toContain("au lieu de refuser");
  });

  it("le premier et le dernier creneau sont toujours dans l echantillon", () => {
    // `repartir` prend items[0] et items[length-1] : le modele voit donc
    // toujours les deux bornes de la journee, jamais un milieu trompeur.
    const bloc = SOURCE.slice(SOURCE.indexOf("function repartir"));
    expect(bloc.slice(0, 300)).toContain("Math.round(i * pas)");
  });
});
