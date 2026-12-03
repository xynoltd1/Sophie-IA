import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fournisseurVoix, FOURNISSEURS_VOIX } from "@/lib/sophie/voix";
import { reponseAssistant } from "@/lib/sophie/assistant-response";

/**
 * La voix, et la maison qui la fabrique.
 *
 * La réponse envoyée au fournisseur vocal forçait `provider: "azure"`. Seule
 * la voix changeait d'une entreprise à l'autre. Une voix clonée ailleurs
 * partait donc chez Azure, qui ne la connaît pas — et l'entreprise gardait la
 * voix par défaut sans qu'aucun message ne le dise.
 */
const BASE = {
  premierMessage: "Cabinet Martin, bonjour.",
  accueil: "Cabinet Martin, bonjour.",
  annonce: null,
  entreprise: "Cabinet Martin",
  assistante: "Zeli",
  metier: "Dentiste",
  comportement: null,
  consigneLieu: "Le rendez-vous a lieu au cabinet.",
};

describe("voix de Zeli", () => {
  it("une voix clonee part chez son propre fournisseur", () => {
    const reponse = reponseAssistant("asst_1", {
      ...BASE,
      voiceId: "21m00Tcm4TlvDq8ikWAM",
      voiceProvider: "11labs",
    });

    expect(reponse.assistantOverrides.voice).toEqual({
      provider: "11labs",
      voiceId: "21m00Tcm4TlvDq8ikWAM",
    });
  });

  it("sans fournisseur choisi, la voix standard", () => {
    const reponse = reponseAssistant("asst_1", {
      ...BASE,
      voiceId: "fr-FR-DeniseNeural",
      voiceProvider: "",
    });

    expect(reponse.assistantOverrides.voice?.provider).toBe("azure");
  });

  it("sans identifiant, aucune voix n est imposee", () => {
    // Taire la consigne laisse la voix reglee chez le fournisseur. En envoyer
    // une vide la remplacerait par rien.
    const reponse = reponseAssistant("asst_1", {
      ...BASE,
      voiceId: null,
      voiceProvider: "11labs",
    });

    expect(reponse.assistantOverrides.voice).toBeUndefined();
  });

  it("un fournisseur vide ou blanc n est pas un choix", () => {
    for (const vide of ["", "   ", null, undefined, 42]) {
      expect(fournisseurVoix(vide)).toBe("azure");
    }
    expect(fournisseurVoix("  11labs ")).toBe("11labs");
  });

  it("chaque fournisseur propose est explique", () => {
    expect(FOURNISSEURS_VOIX.length).toBeGreaterThanOrEqual(3);
    for (const f of FOURNISSEURS_VOIX) {
      expect(f.detail.length).toBeGreaterThan(30);
    }
  });

  it("la base rend le fournisseur avec la voix", () => {
    const sql = readFileSync(
      "supabase/migrations/20261203180000_0044_fournisseur_de_voix.sql",
      "utf8",
    );
    expect(sql).toContain("voice_provider         text");
    expect(sql).toContain("coalesce(nullif(trim(c.voice_provider), ''), 'azure')");
    // Supprimer une fonction efface ses droits.
    expect(sql).toMatch(
      /grant execute on function public\.sophie_runtime_for_number\(text\) to service_role/,
    );
  });
});
