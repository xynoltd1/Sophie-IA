import { describe, expect, it } from "vitest";
import { dateDuJour } from "@/lib/sophie/aujourdhui";

/**
 * Le modele n a pas d horloge.
 *
 * Appel reel du 7 decembre 2026 : l appelante demande un rendez-vous, Zeli
 * appelle `check_availability`, et le serveur refuse —
 *
 *   « Cette date est deja passee. Nous sommes aujourd hui le 2026-12-07. »
 *
 * Zeli recalcule, rappelle l outil, obtient sa reponse. Trois secondes
 * perdues, et « je consulte l agenda » entendu deux fois.
 *
 * Le serveur avait raison de refuser : une disponibilite ne s invente pas
 * (section 19). Mais le refus arrivait apres un aller-retour que personne
 * n aurait du payer. Ce que le modele ne peut pas savoir, on le lui donne.
 */
describe("la date du jour", () => {
  const LE_7_DECEMBRE = new Date("2026-12-07T10:00:00Z");

  it("porte le nom du jour et la forme attendue par les outils", () => {
    const texte = dateDuJour("Europe/Brussels", LE_7_DECEMBRE);
    // Le nom du jour, pour que « jeudi prochain » ait un point de comparaison.
    expect(texte).toContain("lundi");
    expect(texte).toContain("décembre");
    // Et la forme chiffree, celle que les outils attendent.
    expect(texte).toContain("(2026-12-07)");
  });

  it("suit le fuseau de l entreprise, pas celui du serveur", () => {
    // Un rendez-vous a Bruxelles ne se calcule pas sur l heure d un serveur
    // americain. A 23h30 a Bruxelles, il est encore la veille a New York.
    const tardLeSoir = new Date("2026-12-07T23:30:00Z");
    expect(dateDuJour("Europe/Brussels", tardLeSoir)).toContain("(2026-12-08)");
    expect(dateDuJour("America/New_York", tardLeSoir)).toContain("(2026-12-07)");
  });

  it("un fuseau vide retombe sur Bruxelles plutot que de rendre une date fausse", () => {
    expect(dateDuJour("", LE_7_DECEMBRE)).toBe(
      dateDuJour("Europe/Brussels", LE_7_DECEMBRE),
    );
  });

  it("la date part reellement chez le fournisseur", async () => {
    const { reponseAssistant } = await import("@/lib/sophie/assistant-response");
    const variables = reponseAssistant("asst_1", {
      premierMessage: "Bonjour.",
      accueil: "Bonjour.",
      annonce: null,
      entreprise: "Cabinet Martin",
      assistante: "Zeli",
      metier: "Dentiste",
      comportement: null,
      consigneLieu: "Le rendez-vous a lieu au cabinet.",
      langue: "fr",
      aujourdhui: dateDuJour("Europe/Brussels", LE_7_DECEMBRE),
      professionnel: "le docteur Dizer",
      voiceId: null,
      voiceProvider: "azure",
    }).assistantOverrides.variableValues;

    expect(variables.aujourdhui).toContain("2026-12-07");
  });
});
