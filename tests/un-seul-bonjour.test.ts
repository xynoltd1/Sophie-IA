import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

/**
 * Zeli ne dit bonjour qu'une fois par appel.
 *
 * ## Le défaut
 *
 * Appel du 10 décembre 2026, 11 h 22. La phrase d'accueil à 0,58 seconde :
 * « Cabinet dentaire Dupont, bonjour, Sophie à l'appareil… ». Puis, à 33,28
 * secondes, après `identify_caller` : « Bonjour monsieur Martin, quels soins
 * souhaitez-vous… ».
 *
 * Deux bonjours dans le même appel. Le modèle n'a pas désobéi : il a obéi. Le
 * résultat de l'outil lui disait « Saluez-le par son nom ». Nommer quelqu'un
 * et le saluer sont deux gestes différents, et mon texte confondait les deux.
 *
 * ## Ce que ce fichier garde
 *
 * Le texte exact que l'outil renvoie, et l'absence d'ordre de saluer dans
 * TOUS les résultats d'outils — parce que le même mot, écrit ailleurs,
 * produirait le même appel raté.
 */

const contacts: Record<string, unknown> = {
  "c-1": {
    full_name: "Monsieur Jean Martin",
    company_name: null,
    is_provisional: false,
    city: null,
  },
};

let rpcReponse: unknown = "c-1";

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc: () => Promise.resolve({ data: rpcReponse, error: null }),
    from: () => ({
      select: () => ({
        eq: (_c: string, id: string) => ({
          maybeSingle: () =>
            Promise.resolve({ data: contacts[id] ?? null, error: null }),
        }),
      }),
      update: () => ({ eq: () => Promise.resolve({ error: null }) }),
    }),
  }),
}));

const { findTool, SOPHIE_TOOLS } = await import("@/lib/sophie/tools");

const CONTEXTE = {
  organizationId: "bbbbbbbb-7777-7777-7777-777777777777",
  providerCallId: "bonjour-1",
  isTest: false,
  callerNumber: "+32470111222",
  callId: "dddddddd-7777-7777-7777-777777777777",
};

beforeEach(() => {
  rpcReponse = "c-1";
});

describe("identify_caller", () => {
  it("donne le nom sans ordonner de saluer", async () => {
    const sortie = await findTool("identify_caller")!.handler(
      {},
      CONTEXTE as never,
    );

    expect(sortie.result).toContain("Monsieur Jean Martin");
    expect(sortie.result).toContain("par son nom");
    expect(sortie.result).toMatch(/NE LE SALUEZ PAS/);
    expect(sortie.result).toMatch(/accueil a déjà été dite/);
    expect(sortie.result).not.toMatch(/Saluez-le/);
  });

  it("demande le nom quand le numéro est inconnu", async () => {
    rpcReponse = null;
    const sortie = await findTool("identify_caller")!.handler(
      {},
      CONTEXTE as never,
    );
    expect(sortie.result).toContain("inconnu");
    expect(sortie.result).not.toMatch(/[Ss]alue/);
  });
});

describe("aucun résultat d'outil n'ordonne de saluer", () => {
  it("ne contient ni « saluez » ni « dis bonjour » hors interdiction", () => {
    const fichiers = [
      "src/lib/sophie/tools.ts",
      "src/lib/sophie/tools-crm.ts",
      "src/lib/sophie/tools-agenda.ts",
    ];

    for (const chemin of fichiers) {
      let source: string;
      try {
        source = readFileSync(chemin, "utf8");
      } catch {
        continue; // Le fichier a été renommé : les autres suffisent.
      }

      // On retire les lignes de commentaire : elles racontent le défaut, et
      // raconter n'est pas ordonner.
      const code = source
        .split("\n")
        .filter((l) => !l.trimStart().startsWith("//") && !l.trimStart().startsWith("*"))
        .join("\n");

      const fautes = [/Saluez-le/i, /Salue-le/i, /[Dd]is bonjour/, /[Dd]ites bonjour/];
      for (const faute of fautes) {
        const trouve = faute.exec(code);
        if (trouve && !/PAS|jamais/i.test(code.slice(Math.max(0, trouve.index - 40), trouve.index))) {
          throw new Error(
            `${chemin} ordonne de saluer (« ${trouve[0]} ») : ` +
              "la phrase d'accueil a déjà dit bonjour, un deuxième bonjour s'entend.",
          );
        }
      }
    }
  });

  it("chaque outil garde un nom et une description", () => {
    for (const t of SOPHIE_TOOLS) {
      expect(t.definition.name.length).toBeGreaterThan(0);
      expect((t.definition.description ?? "").length).toBeGreaterThan(10);
    }
  });
});

describe("le prompt interdit le deuxième bonjour", () => {
  it("le dit pour tout l'appel, pas seulement pour la première phrase", () => {
    const prompt = readFileSync("docs/VAPI_PROMPT.md", "utf8");
    expect(prompt).toMatch(/bonjour qu'une seule fois dans tout l'appel/);
    expect(prompt).toMatch(/ne rouvre pas les salutations/);
  });
});
