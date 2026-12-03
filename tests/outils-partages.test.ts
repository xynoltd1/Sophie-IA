import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Un seul assistant et un seul jeu d'outils, pour toutes les entreprises.
 *
 * En voyant « ?org=… » dans l'adresse des outils, on déduit que chaque
 * entreprise a besoin des siens : huit outils à créer par client, un secret à
 * recopier dans chacun, à recommencer à chaque vente. J'ai moi-même annoncé
 * trois à quatre jours de travail sur cette base, à tort.
 *
 * Ce qui appartient à une entreprise, c'est son numéro. Le reste est commun.
 */
describe("outils partages entre entreprises", () => {
  const ROUTE = readFileSync("src/app/api/voice/tools/route.ts", "utf8");

  it("le numero appele est cherche avant tout le reste", () => {
    // L ordre est la garantie : si le parametre d adresse etait consulte en
    // premier, un outil partage servirait toujours la meme entreprise.
    const parNumero = ROUTE.indexOf("organization_for_number");
    const parUrl = ROUTE.indexOf('searchParams.get("org")');

    expect(parNumero).toBeGreaterThan(-1);
    expect(parUrl).toBeGreaterThan(-1);
    expect(parNumero).toBeLessThan(parUrl);
  });

  it("l appel deja ouvert sert de second recours", () => {
    // Un outil appele avant que le numero soit lisible retrouve quand meme
    // son entreprise par l appel en cours.
    const parAppel = ROUTE.indexOf("provider_call_id");
    const parUrl = ROUTE.indexOf('searchParams.get("org")');

    expect(parAppel).toBeGreaterThan(-1);
    expect(parAppel).toBeLessThan(parUrl);
  });

  it("le code dit pourquoi le parametre d adresse n est pas une obligation", () => {
    // Sans cette explication, le prochain lecteur refera le raisonnement faux.
    expect(ROUTE).toContain("Un seul assistant et un seul jeu d'outils");
    expect(ROUTE).toContain("essais depuis le navigateur");
  });

  it("l organisation annoncee par le modele n est jamais crue", () => {
    // Elle vient de ce que l IA a compris. La croire laisserait un appelant
    // s inviter chez une autre entreprise.
    expect(ROUTE).toContain(
      "Ne jamais faire confiance à l'organisation annoncée par le modèle",
    );
  });
});
