import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Le script qui declare les outils chez le fournisseur ne doit JAMAIS ecrire
 * d organisation dans leur adresse.
 *
 * ## Pourquoi ce test existe
 *
 * Les huit outils sont partages par toutes les entreprises (ADR-021). Ce qui
 * appartient a une entreprise, c est son numero de telephone : il arrive dans
 * la charge utile de chaque appel, et le serveur resout l organisation a
 * partir de lui.
 *
 * Le 7 decembre 2026, les huit outils portaient `?org=<une autre entreprise>`.
 * Chaque appel recu sur le numero du dentiste repondait avec les services d un
 * plombier. Le correctif de la 0.47.0 a ferme la faille cote serveur — ce
 * recours ne peut plus designer qu une organisation d essai — mais le script
 * de synchronisation, lui, remettait le parametre a chaque execution.
 *
 * Deux gardes, donc : le serveur refuse, et le script n ecrit plus.
 */
const SCRIPT = readFileSync("scripts/sync-vapi-tools.mjs", "utf8");
const EXEMPLE = readFileSync(".env.example", "utf8");

/** Le code du script, sans les commentaires qui racontent l histoire. */
const CODE = SCRIPT.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^\s*\/\/.*$/gm, " ");

describe("declaration des outils chez le fournisseur", () => {
  it("l adresse des outils ne porte aucune organisation", () => {
    expect(CODE).toContain("const URL_OUTILS = `${BASE}/api/voice/tools`");
    expect(CODE).not.toContain("?org=");
  });

  it("le script ne demande plus d identifiant d organisation", () => {
    // Une variable obligatoire finit toujours par etre utilisee.
    expect(CODE).not.toContain("SOPHIE_ORG_ID");
  });

  it("l exemple d environnement ne la propose plus", () => {
    const lignes = EXEMPLE.split("\n").filter(
      (l) => l.startsWith("SOPHIE_ORG_ID="),
    );
    expect(lignes).toEqual([]);
  });

  it("le catalogue est lu depuis le serveur deploye, pas depuis le code local", () => {
    // Si la machine est en avance sur la production, c est la production qui a
    // raison : c est elle qui repondra aux appels.
    expect(CODE).toContain("/api/voice/tools/manifest");
  });

  it("rien n est ecrit sans --apply", () => {
    expect(CODE).toContain('--apply');
    expect(CODE).toContain("APPLIQUER");
  });
});
