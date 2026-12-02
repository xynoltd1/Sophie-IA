import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MODES_REPONSE, repondAuTelephone } from "@/lib/sophie/reponse";

/**
 * Zeli décroche-t-elle ?
 *
 * Deux colonnes disaient la même chose : `is_active` et `answer_mode`. Une
 * seule était écrite. `is_active` vaut `false` par défaut en base, l'onboarding
 * n'y touchait pas, et aucun écran de l'application ne l'exposait.
 *
 * Après une inscription complète, Zeli ne décrochait donc jamais, et le bandeau
 * « Zeli en pause » renvoyait vers un écran où rien ne permettait de la
 * réveiller. Pour tous les clients.
 */
describe("quand Zeli decroche", () => {
  it("« jamais » est la pause, tout le reste decroche", () => {
    expect(repondAuTelephone("OFF")).toBe(false);
    expect(repondAuTelephone("ALWAYS")).toBe(true);
    expect(repondAuTelephone("WHEN_UNAVAILABLE")).toBe(true);
    expect(repondAuTelephone("SCHEDULE")).toBe(true);
  });

  it("l artisan peut choisir chacun des modes", () => {
    expect(MODES_REPONSE.map((m) => m.valeur)).toEqual([
      "WHEN_UNAVAILABLE",
      "ALWAYS",
      "SCHEDULE",
      "OFF",
    ]);
    for (const mode of MODES_REPONSE) {
      expect(mode.libelle.length).toBeGreaterThan(3);
      expect(mode.detail.length).toBeGreaterThan(20);
    }
  });

  it("aucun code n ecrit le mode sans ecrire l activation", () => {
    // C est la regle qui manquait. Un ecran futur qui changerait le mode sans
    // toucher a is_active recreerait exactement la panne.
    const fichiers: string[] = [];
    const parcourir = (dossier: string) => {
      for (const entree of readdirSync(dossier, { withFileTypes: true })) {
        const chemin = `${dossier}/${entree.name}`;
        if (entree.isDirectory()) parcourir(chemin);
        else if (/\.tsx?$/.test(entree.name)) fichiers.push(chemin);
      }
    };
    parcourir("src");

    for (const fichier of fichiers) {
      const source = readFileSync(fichier, "utf8");
      if (!source.includes("answer_mode:")) continue;
      // Lire le mode est sans danger ; seul l ecrire exige d ecrire aussi
      // l activation.
      if (!/\.(update|insert|upsert)\(/.test(source)) continue;
      expect(source, `${fichier} ecrit answer_mode sans is_active`).toContain(
        "is_active:",
      );
    }
  });

  it("un ecran permet de reveiller Zeli", () => {
    // Le bandeau « Zeli en pause » renvoie sur /app/sophie : cet ecran doit
    // porter le reglage, sinon il promet une action qui n existe pas.
    const page = readFileSync("src/app/(app)/app/sophie/page.tsx", "utf8");
    expect(page).toContain("FormulaireReponse");

    const entete = readFileSync("src/components/nav/app-header.tsx", "utf8");
    expect(entete).toContain('href="/app/sophie"');
  });
});

describe("ce que l en-tete annonce", () => {
  it("une ligne d essai n est pas une pause", () => {
    // Zeli decroche sur une ligne d essai. Ecrire « en pause » faisait croire
    // a l artisan que son reglage n avait pas pris, et il cherchait une panne
    // qui n existait pas. C est arrive le jour du premier appel.
    const entete = readFileSync("src/components/nav/app-header.tsx", "utf8");
    expect(entete).toContain('"Zeli en essai"');
    expect(entete).toContain('"Zeli en pause"');

    const layout = readFileSync("src/app/(app)/layout.tsx", "utf8");
    expect(layout).toContain('ligne.raison === "LIGNE_ESSAI"');
  });
});
