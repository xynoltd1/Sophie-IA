import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  consigneLieu,
  demandeAdresseClient,
  LIEUX,
  lieuRetenu,
} from "@/lib/sophie/lieu";

/**
 * Où le rendez-vous a lieu.
 *
 * Aucun modèle de métier ne portait cette question. Le logiciel supposait donc
 * que tout le monde se déplace, comme un plombier, et au premier appel d'un
 * cabinet dentaire Zeli a demandé à l'appelant l'adresse où il se trouvait,
 * pour y envoyer le dentiste.
 *
 * Elle a suivi ses instructions. Le défaut était dans le modèle.
 */
describe("lieu du rendez-vous", () => {
  it("le choix de l entreprise l emporte sur celui du metier", () => {
    expect(lieuRetenu("AU_CABINET", "CHEZ_LE_CLIENT")).toBe("AU_CABINET");
  });

  it("sans choix d entreprise, le metier decide", () => {
    // `null` veut dire « comme mon métier », jamais « inconnu » : c est ce qui
    // permet a un modele metier corrige de profiter aux entreprises qui n ont
    // rien decide.
    for (const vide of [null, undefined, ""]) {
      expect(lieuRetenu(vide, "LES_DEUX")).toBe("LES_DEUX");
    }
  });

  it("sans metier connu, on suppose un metier de terrain", () => {
    expect(lieuRetenu(null, null)).toBe("CHEZ_LE_CLIENT");
  });

  it("une valeur inconnue ne passe jamais", () => {
    // Une colonne texte venue de la base ne doit pas pouvoir devenir une
    // consigne inventee dans la bouche de l assistante.
    expect(lieuRetenu("CHEZ_LE_VOISIN", null)).toBe("CHEZ_LE_CLIENT");
    expect(lieuRetenu(null, "n importe quoi")).toBe("CHEZ_LE_CLIENT");
  });

  it("au cabinet, l adresse de l appelant ne sert a rien", () => {
    expect(demandeAdresseClient("AU_CABINET")).toBe(false);
    expect(demandeAdresseClient("CHEZ_LE_CLIENT")).toBe(true);
    expect(demandeAdresseClient("LES_DEUX")).toBe(true);
  });

  it("la consigne au cabinet interdit de demander l adresse", () => {
    const consigne = consigneLieu("AU_CABINET", "Grote Markt 1, 3700 Tongeren");
    expect(consigne).toContain("Ne demandez jamais l’adresse de l’appelant");
    // Et elle donne l adresse du cabinet, puisque c est la question qui vient.
    expect(consigne).toContain("Grote Markt 1, 3700 Tongeren");
  });

  it("sans adresse enregistree, la consigne ne l invente pas", () => {
    const consigne = consigneLieu("AU_CABINET", null);
    expect(consigne).toContain("l’adresse du professionnel");
    expect(consigne).not.toContain("undefined");
    expect(consigne).not.toContain("null");
  });

  it("les deux : Zeli demande lequel avant tout", () => {
    expect(consigneLieu("LES_DEUX", null)).toContain("Demandez d’abord lequel");
  });

  it("chaque lieu a un libelle et une explication", () => {
    expect(LIEUX).toHaveLength(3);
    for (const lieu of LIEUX) {
      expect(lieu.libelle.length).toBeGreaterThan(5);
      expect(lieu.detail.length).toBeGreaterThan(30);
    }
  });
});

describe("le lieu arrive jusqu a l assistante", () => {
  it("la consigne part dans les variables de l appel", () => {
    const source = readFileSync("src/lib/sophie/assistant-response.ts", "utf8");
    expect(source).toContain("lieuRendezVous: accueil.consigneLieu");
  });

  it("l arbitrage est fait en base, pas refait dans le code", () => {
    // Deux endroits qui arbitrent finissent par arbitrer differemment.
    const sql = readFileSync(
      "supabase/migrations/20261203120000_0043_lieu_rendez_vous.sql",
      "utf8",
    );
    expect(sql).toContain(
      "coalesce(b.service_location, t.service_location, 'CHEZ_LE_CLIENT')",
    );
  });

  it("la fonction regagne son droit d execution apres le drop", () => {
    // Supprimer une fonction efface ses droits. L oubli a deja rendu Zeli
    // muette une fois : sans ce GRANT, elle ne decroche plus du tout.
    const sql = readFileSync(
      "supabase/migrations/20261203120000_0043_lieu_rendez_vous.sql",
      "utf8",
    );
    expect(sql).toContain("drop function if exists public.sophie_runtime_for_number");
    expect(sql).toMatch(
      /grant execute on function public\.sophie_runtime_for_number\(text\) to service_role/,
    );
  });
});
