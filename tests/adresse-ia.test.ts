import { describe, expect, it } from "vitest";
import {
  adresseApi,
  modeleParDefaut,
} from "@/lib/providers/ai/adresses";

/**
 * L'adresse de l'API du fournisseur d'IA.
 *
 * Trois endroits la décrivaient autrement : le code retombait sur OpenAI,
 * l'exemple affiché dans la console montrait Mistral, et la base pouvait
 * contenir une chaîne vide. Cette chaîne vide l'emportait — `reglages()`
 * applique son défaut quand la clé est absente, pas quand elle est vide — et
 * la requête partait sur « /chat/completions », que `fetch` refuse.
 */
describe("adresse de l API d IA", () => {
  it("une case vide n est pas un choix", () => {
    // C est le defaut exact que Zehra a rencontre : « Failed to parse URL
    // from /chat/completions ».
    for (const vide of ["", "   ", undefined, null]) {
      expect(adresseApi("mistral", vide)).toBe("https://api.mistral.ai/v1");
    }
  });

  it("le defaut suit le fournisseur choisi", () => {
    // Une cle Mistral envoyee chez OpenAI est refusee comme une cle fausse :
    // un defaut unique aurait remplace une panne par une autre.
    expect(adresseApi("mistral")).toBe("https://api.mistral.ai/v1");
    expect(adresseApi("openai")).toBe("https://api.openai.com/v1");
    expect(modeleParDefaut("mistral")).toBe("mistral-small-latest");
    expect(modeleParDefaut("openai")).toBe("gpt-4.1-mini");
  });

  it("une adresse saisie l emporte, espaces retires", () => {
    expect(adresseApi("mistral", "  https://interne.exemple/v1  ")).toBe(
      "https://interne.exemple/v1",
    );
  });

  it("un fournisseur inconnu ne rend jamais une adresse vide", () => {
    expect(adresseApi("inconnu")).toMatch(/^https:\/\//);
    expect(modeleParDefaut("inconnu")).not.toBe("");
  });
});

describe("le nom de l integration IA", () => {
  it("la console et le registre de sante parlent de la meme chose", async () => {
    // La console disait « ai », le registre « ai-postcall » : la carte ne
    // trouvait jamais son etat et s affichait « Indisponible » meme
    // entierement configuree.
    const { CATALOGUE } = await import("@/lib/config/catalogue");
    const { INTEGRATIONS } = await import("@/lib/providers/status");

    const testables = CATALOGUE.filter((c) => c.testable).map((c) => c.cle);
    const connues = new Set(INTEGRATIONS.map((i) => i.key));

    for (const cle of testables) {
      expect(connues, `« ${cle} » absente du registre de sante`).toContain(cle);
    }
  });

  it("l ancien nom garde son historique", async () => {
    // Renommer sans alias aurait efface les tests deja dates.
    const { INTEGRATIONS } = await import("@/lib/providers/status");
    const entree = INTEGRATIONS.find((i) => i.key === "ai");
    expect(entree?.aliasesHistorique).toContain("ai-postcall");
  });
});
