import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Un webhook refusé doit laisser une trace.
 *
 * Vu de l'extérieur, deux situations se ressemblent : une requête forgée, et
 * notre propre secret absent ou différent de celui du fournisseur. La seconde
 * refuse tous les appels de tous les clients.
 *
 * C'est arrivé en production. L'appelant entendait le message d'erreur du
 * fournisseur, en anglais, puis la ligne raccrochait — et l'écran de santé
 * affichait « Opérationnel », parce que le test manuel n'exerce que la clé
 * d'API, jamais le secret des webhooks.
 */
describe("refus d un webhook", () => {
  const ROUTES = readdirSync("src/app/api/voice", { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => `src/app/api/voice/${e.name}/route.ts`);

  it("chaque route vocale consigne son refus", () => {
    expect(ROUTES.length).toBeGreaterThan(0);
    for (const route of ROUTES) {
      const source = readFileSync(route, "utf8");
      if (!source.includes("signature invalide")) continue;
      expect(source, `${route} refuse sans rien consigner`).toContain(
        "consignerRefusWebhook",
      );
    }
  });

  it("le message distingue les deux causes, sans ecrire le secret", () => {
    const source = readFileSync(
      "src/lib/providers/voice/authentification.ts",
      "utf8",
    );
    expect(source).toContain("absente de l’environnement");
    expect(source).toContain("ne correspond pas");
    // Le message nomme l endroit reellement oublie : chaque outil porte ses
    // propres en-tetes chez le fournisseur, et c est celui-la qu on oublie.
    expect(source).toContain("CHAQUE outil");
    // Le secret lui-meme ne doit jamais partir dans la trace.
    expect(source).not.toMatch(/params\.headers\[["']x-vapi-secret/);
    expect(source).not.toContain("cause.message\n");
  });
});
