import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

/**
 * La santé des intégrations doit lire la base avant l'environnement.
 *
 * La console annonce que les clés saisies l'emportent sur les variables de
 * Vercel, et `secret()` fait exactement cela. La santé, elle, ne lisait que
 * l'environnement : une clé enregistrée depuis six semaines s'affichait
 * « Non configuré », et l'écran envoyait chercher sur Vercel une variable
 * dont l'application n'avait plus besoin.
 *
 * Deux vérités sur la même clé. Celle qui compte est celle que le code
 * exécute.
 */
describe("sante des integrations", () => {
  it("une cle enregistree en base ne compte plus comme manquante", async () => {
    vi.resetModules();
    delete process.env.VOICE_API_KEY;
    process.env.VOICE_PROVIDER = "vapi";
    delete process.env.VOICE_WEBHOOK_SECRET;

    vi.doMock("@/lib/config/platform", () => ({
      etatSecrets: async () => [
        { provider: "voice", field: "api_key", fingerprint: "x", last4: "da84" },
      ],
      reglages: async () => ({ base_url: "https://api.vapi.ai" }),
    }));
    vi.doMock("@/lib/supabase/server", () => ({
      createServerSupabase: async () => ({
        rpc: async () => ({ data: [] }),
        from: () => ({
          select: () => ({ gte: () => ({ limit: async () => ({ data: [] }) }) }),
        }),
      }),
    }));

    const { santeIntegrations } = await import("@/lib/platform/health");
    const voix = (await santeIntegrations()).find((s) => s.cle === "voice");

    expect(voix?.variablesManquantes).not.toContain("VOICE_API_KEY");
    // Celles qui n ont pas de champ dans la console restent exigees : le
    // secret de signature protege l entree, il ne se regle pas de l interieur.
    expect(voix?.variablesManquantes).toContain("VOICE_WEBHOOK_SECRET");
    expect(voix?.variablesManquantes).not.toContain("VOICE_PROVIDER");

    vi.doUnmock("@/lib/config/platform");
    vi.doUnmock("@/lib/supabase/server");
  });

  it("le secret de signature ne se regle pas depuis la console", () => {
    // S il devenait reglable, un administrateur pourrait changer la serrure
    // de la porte d entree depuis l interieur, sans redeploiement.
    const catalogue = readFileSync("src/lib/config/catalogue.ts", "utf8");
    expect(catalogue).not.toContain("VOICE_WEBHOOK_SECRET");
  });
});

describe("ce qui n a rien a configurer", () => {
  it("la telephonie ne reclame plus de variables", async () => {
    // Elle en reclamait trois qui n existeront jamais : le son d un appel ne
    // passe pas par l application (ADR-002). L ecran des integrations le
    // disait deja ; celui de la sante reclamait quand meme, et le bandeau
    // annoncait pour toujours « 1 attend une cle ou un compte ».
    const { INTEGRATIONS } = await import("@/lib/providers/status");
    const tel = INTEGRATIONS.find((i) => i.key === "telephony");

    expect(tel?.sansObjet).toBe(true);
    expect(tel?.requiredEnv).toEqual([]);
  });

  it("une integration sans objet n est jamais comptee comme a configurer", async () => {
    const { LIBELLES_ETAT, TONS_ETAT } = await import("@/lib/platform/health");
    expect(LIBELLES_ETAT.SANS_OBJET).toBe("Rien à configurer");
    expect(TONS_ETAT.SANS_OBJET).toBe("neutre");
  });
});
