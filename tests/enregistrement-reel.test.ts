import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Un écran ne dit « enregistré » que si quelque chose a été écrit.
 *
 * Une mise à jour qui ne trouve aucune ligne ne renvoie pas d'erreur : elle
 * réussit en ne faisant rien. L'écran « Quand Zeli décroche » annonçait donc
 * « enregistré » et revenait sur « Jamais » à chaque fois, sans que rien ne le
 * dise — et Zeli restait muette.
 *
 * C'est la même règle que pour les intégrations : ne jamais annoncer une
 * action qui n'a pas eu lieu.
 */
describe("un enregistrement annonce est un enregistrement fait", () => {
  function actions(): string[] {
    const trouves: string[] = [];
    const parcourir = (dossier: string) => {
      for (const entree of readdirSync(dossier, { withFileTypes: true })) {
        const chemin = `${dossier}/${entree.name}`;
        if (entree.isDirectory()) parcourir(chemin);
        else if (/actions\.ts$/.test(entree.name)) trouves.push(chemin);
      }
    };
    parcourir("src/app");
    return trouves;
  }

  it("toute ecriture suivie d un message de succes verifie ses lignes", () => {
    for (const fichier of actions()) {
      const source = readFileSync(fichier, "utf8");
      // `insert` et `upsert` écrivent toujours une ligne quand ils
      // réussissent. Seule une mise à jour peut réussir sans rien toucher.
      if (!/\.update\(/.test(source)) continue;
      if (!source.includes("success:")) continue;

      expect(
        /\.select\(/.test(source),
        `${fichier} annonce un succes sans verifier ce qui a ete ecrit`,
      ).toBe(true);
    }
  });

  it("les reglages de Zeli creent la ligne quand elle manque", () => {
    // Une entreprise sans ligne de configuration est un cas normal : la ligne
    // nait au premier reglage, pas a l inscription.
    for (const fichier of [
      "src/app/(app)/app/sophie/actions.ts",
      "src/app/(app)/app/sophie/voix-actions.ts",
    ]) {
      const source = readFileSync(fichier, "utf8");
      expect(source).toContain(".upsert(");
      expect(source).toContain('onConflict: "organization_id"');
    }
  });

  it("zero ligne ecrite donne un message, pas un succes", () => {
    const source = readFileSync("src/app/(app)/app/sophie/actions.ts", "utf8");
    expect(source).toContain("if (!ecrites?.length)");
    expect(source).toContain("n’a pas été enregistré");
  });
});
