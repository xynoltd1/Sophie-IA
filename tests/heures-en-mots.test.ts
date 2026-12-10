import { describe, expect, it } from "vitest";

import { heureEnMots, heuresEnMots, nombreEnMots } from "@/lib/sophie/heures";

/**
 * Une heure annoncée au téléphone part en mots, jamais en chiffres.
 *
 * L'appel du 10 décembre 2026 a fait entendre « dig heures » pour « 10:00 ».
 * La synthèse vocale interprétait « 10:00 » à sa façon. On ne lui laisse plus
 * rien à interpréter.
 */
describe("heureEnMots", () => {
  it("dit l'heure ronde sans les minutes", () => {
    expect(heureEnMots("10:00")).toBe("dix heures");
    expect(heureEnMots("09:00")).toBe("neuf heures");
    expect(heureEnMots("16:00")).toBe("seize heures");
  });

  it("dit une heure au singulier", () => {
    expect(heureEnMots("01:00")).toBe("une heure");
    expect(heureEnMots("13:00")).toBe("treize heures");
    expect(heureEnMots("21:00")).toBe("vingt et une heures");
  });

  it("nomme midi et minuit", () => {
    expect(heureEnMots("12:00")).toBe("midi");
    expect(heureEnMots("12:30")).toBe("midi trente");
    expect(heureEnMots("00:00")).toBe("minuit");
    expect(heureEnMots("00:15")).toBe("minuit quinze");
  });

  it("dit les minutes comme un nombre, sans accord à faire", () => {
    expect(heureEnMots("10:30")).toBe("dix heures trente");
    expect(heureEnMots("10:15")).toBe("dix heures quinze");
    expect(heureEnMots("14:45")).toBe("quatorze heures quarante-cinq");
    expect(heureEnMots("08:05")).toBe("huit heures cinq");
    expect(heureEnMots("08:21")).toBe("huit heures vingt et une");
  });

  it("ne contient aucun chiffre", () => {
    const quartsDHeure = Array.from({ length: 96 }, (_, i) => {
      const h = String(Math.floor(i / 4)).padStart(2, "0");
      const m = String((i % 4) * 15).padStart(2, "0");
      return `${h}:${m}`;
    });

    for (const dit of heuresEnMots(quartsDHeure)) {
      expect(dit).not.toMatch(/\d/);
    }
  });

  it("laisse passer ce qui n'est pas une heure plutôt que de le masquer", () => {
    expect(heureEnMots("demain")).toBe("demain");
    expect(heureEnMots("25:00")).toBe("25:00");
    expect(heureEnMots("10:70")).toBe("10:70");
    expect(heureEnMots("")).toBe("");
  });

  it("accepte une heure sans zéro devant", () => {
    expect(heureEnMots("9:30")).toBe("neuf heures trente");
  });
});

describe("nombreEnMots", () => {
  it("écrit les dizaines et les unités", () => {
    expect(nombreEnMots(0)).toBe("zéro");
    expect(nombreEnMots(16)).toBe("seize");
    expect(nombreEnMots(17)).toBe("dix-sept");
    expect(nombreEnMots(20)).toBe("vingt");
    expect(nombreEnMots(31)).toBe("trente et une");
    expect(nombreEnMots(59)).toBe("cinquante-neuf");
  });

  it("renvoie le nombre hors plage plutôt que d'inventer", () => {
    expect(nombreEnMots(60)).toBe("60");
    expect(nombreEnMots(-1)).toBe("-1");
  });
});
