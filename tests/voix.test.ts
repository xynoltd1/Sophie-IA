import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fournisseurVoix, FOURNISSEURS_VOIX } from "@/lib/sophie/voix";
import {
  incoherenceVoix,
  reponseAssistant,
} from "@/lib/sophie/assistant-response";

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
  langue: "fr",
  aujourdhui: "lundi 7 décembre 2026 (2026-12-07)",
  professionnel: "le docteur Dizer",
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

  it("une voix ElevenLabs sans fournisseur choisi n est PAS envoyee chez Azure", () => {
    // Le bug du 3 decembre 2026 : faute de fournisseur choisi, le code
    // envoyait `provider: "azure"` avec une voix ElevenLabs. Le fournisseur
    // vocal refuse ce couple, la demande d assistant echoue, et il joue son
    // propre message d erreur EN ANGLAIS avant de raccrocher.
    const reponse = reponseAssistant("asst_1", {
      ...BASE,
      voiceId: "21m00Tcm4TlvDq8ikWAM",
      voiceProvider: "",
    });

    // Rien n est impose : l assistant garde la voix reglee chez le
    // fournisseur, un couple connu pour fonctionner.
    expect(reponse.assistantOverrides.voice).toBeUndefined();
    // Et la raison est disponible, pour que la route la consigne.
    expect(
      incoherenceVoix({
        ...BASE,
        voiceId: "21m00Tcm4TlvDq8ikWAM",
        voiceProvider: "",
      }),
    ).toContain("ElevenLabs");
  });

  it("une voix Azure declaree chez un autre fournisseur n est pas envoyee", () => {
    expect(
      incoherenceVoix({
        ...BASE,
        voiceId: "fr-FR-DeniseNeural",
        voiceProvider: "11labs",
      }),
    ).toContain("voix Azure");
  });

  it("un couple credible passe, et aucune incoherence n est signalee", () => {
    for (const [maison, voix] of [
      ["azure", "fr-FR-DeniseNeural"],
      ["11labs", "21m00Tcm4TlvDq8ikWAM"],
      ["openai", "shimmer"],
      ["", "fr-BE-CharlineNeural"],
    ] as const) {
      const accueil = { ...BASE, voiceId: voix, voiceProvider: maison };
      expect(incoherenceVoix(accueil), `${maison} / ${voix}`).toBeNull();
      expect(reponseAssistant("a", accueil).assistantOverrides.voice?.voiceId).toBe(voix);
    }
  });

  it("la langue reglee en base part chez le fournisseur", () => {
    // Elle etait lue puis jetee : la colonne existait, le reglage ne servait
    // a rien, et Zeli pouvait repondre dans une autre langue.
    const reponse = reponseAssistant("asst_1", {
      ...BASE,
      langue: "fr",
    aujourdhui: "lundi 7 décembre 2026 (2026-12-07)",
    professionnel: "le docteur Dizer",
      voiceId: null,
      voiceProvider: "azure",
    });
    expect(reponse.assistantOverrides.variableValues.langue).toBe("fr");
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
