import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Un bout d URL ne doit jamais designer une entreprise reelle.
 *
 * ## Ce qui s est passe le 7 decembre 2026
 *
 * Les huit outils sont partages par toutes les entreprises (ADR-021). Leur
 * adresse portait encore `?org=39c8ed9d-…`, laisse la pendant un essai au
 * navigateur des semaines plus tot.
 *
 * Tant que l appel etait enregistre, le numero appele suffisait et le
 * parametre ne servait pas. Le jour ou l enregistrement a cesse de
 * fonctionner, le recours est devenu la source principale : chaque appel recu
 * sur le numero du dentiste repondait avec les services d un plombier.
 *
 *   « Je note que vous avez mal a une dent, mais notre service ne concerne
 *   pas les soins dentaires. »
 *
 * Zeli n a pas menti : elle a dit ce que la base lui donnait. On lui donnait
 * la mauvaise entreprise.
 *
 * ## La regle
 *
 * Ce recours ne peut designer qu une organisation **en mode essai**. Un
 * compte reel n est jamais atteignable ainsi. Au pire, un parametre oublie
 * mene a un bac a sable ; jamais aux donnees d un client.
 */
const OUTILS = readFileSync("src/app/api/voice/tools/route.ts", "utf8");
const REGISTRE = readFileSync("src/lib/calls/registry.ts", "utf8");

describe("recours ?org= dans l adresse", () => {
  it("il ne resout qu une organisation en mode essai", () => {
    const bloc = OUTILS.slice(OUTILS.indexOf('searchParams.get("org")'));
    expect(bloc.slice(0, 2500)).toContain("data.is_test_organization");
  });

  it("une organisation reelle designee ainsi est ignoree, pas acceptee", () => {
    const bloc = OUTILS.slice(OUTILS.indexOf('searchParams.get("org")'));
    expect(bloc.slice(0, 2500)).toContain("désigne une organisation réelle");
    expect(bloc.slice(0, 2500)).toContain("Ignoré");
  });

  it("l usage de ce recours est consigne, jamais silencieux", () => {
    // Le parametre est reste des semaines sans que rien ne le signale.
    const bloc = OUTILS.slice(OUTILS.indexOf('searchParams.get("org")'));
    expect(bloc.slice(0, 2500)).toContain("org-depuis-url");
    expect(bloc.slice(0, 2500)).toContain("signalerErreurFournisseur");
  });

  it("un appel d essai ne s ouvre que dans une organisation d essai", () => {
    expect(REGISTRE).toContain("!org.is_test_organization");
  });

  it("le numero appele reste la source principale", () => {
    // Le recours ne doit pas remonter dans l ordre : c est le numero qui
    // identifie l entreprise (ADR-021).
    const numero = OUTILS.indexOf('rpc("organization_for_number"');
    const url = OUTILS.indexOf('searchParams.get("org")');
    expect(numero).toBeGreaterThan(0);
    expect(numero).toBeLessThan(url);
  });
});
