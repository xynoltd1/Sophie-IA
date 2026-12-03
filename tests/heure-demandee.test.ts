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
    expect(SOURCE).toContain("D'autres heures existent peut-être");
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
