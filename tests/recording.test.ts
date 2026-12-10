import { describe, expect, it } from "vitest";
import {
  DEFAUT_AUDIO_RETENTION_DAYS,
  DUREES_CONSERVATION,
  MAX_AUDIO_RETENTION_DAYS,
  callIsTest,
  canEnableRecording,
  clampRetentionDays,
  isRealRecordingAllowed,
  isRecordingActive,
  purgeDate,
  recordingBlockers,
  type RecordingPolicy,
  type ResolvedNotice,
} from "@/lib/org/recording";

const base: RecordingPolicy = {
  recording_enabled: false,
  audio_retention_days: 30,
  recording_notice_required: true,
  recording_notice_text: null,
  recording_policy_accepted_at: null,
  is_test_organization: false,
};

describe("politique d'enregistrement", () => {
  it("plafonne la retention a six mois", () => {
    // ADR-062, qui remplace l ADR-013 : la duree devient un choix de
    // l entreprise, jusqu a six mois. Le plafond reste aussi une contrainte en
    // base, et c est elle qui garantit.
    expect(MAX_AUDIO_RETENTION_DAYS).toBe(180);
    expect(clampRetentionDays(90)).toBe(90);
    expect(clampRetentionDays(180)).toBe(180);
    expect(clampRetentionDays(365)).toBe(180);
    expect(clampRetentionDays(7)).toBe(7);
    expect(clampRetentionDays(0)).toBe(1);
  });

  it("une valeur illisible retombe sur le DEFAUT, pas sur le plafond", () => {
    // Sinon un champ vide ou abime donnerait six mois de conservation a une
    // entreprise qui n a rien demande.
    expect(DEFAUT_AUDIO_RETENTION_DAYS).toBe(30);
    expect(clampRetentionDays(Number.NaN)).toBe(30);
    expect(clampRetentionDays(Number.POSITIVE_INFINITY)).toBe(30);
  });

  it("chaque duree proposee dit a quoi elle sert", () => {
    // Une duree ne se defend pas par elle-meme : elle se defend par l usage
    // annonce. Un choix sans raison affichee est un choix indefendable.
    expect(DUREES_CONSERVATION.map((d) => d.jours)).toEqual([30, 90, 180]);
    for (const choix of DUREES_CONSERVATION) {
      expect(choix.libelle.length).toBeGreaterThan(0);
      expect(choix.usage.length).toBeGreaterThan(30);
      expect(choix.jours).toBeLessThanOrEqual(MAX_AUDIO_RETENTION_DAYS);
    }
  });

  it("refuse l'activation sans acceptation de la charte", () => {
    expect(canEnableRecording(base)).toBe(false);
    expect(isRecordingActive({ ...base, recording_enabled: true })).toBe(false);
  });

  it("autorise l'activation apres acceptation", () => {
    const accepted = { ...base, recording_policy_accepted_at: "2026-09-07T10:00:00Z" };
    expect(canEnableRecording(accepted)).toBe(true);
    expect(isRecordingActive({ ...accepted, recording_enabled: true })).toBe(true);
  });

  it("calcule la date de purge", () => {
    const recorded = new Date("2026-09-07T10:00:00Z");
    expect(purgeDate(recorded, 30).toISOString()).toBe("2026-10-07T10:00:00.000Z");
    // Six mois, le plafond, tombe au 6 mars.
    expect(purgeDate(recorded, 180).toISOString()).toBe("2027-03-06T10:00:00.000Z");
    // Une valeur hors plafond est ramenee a six mois, jamais au-dela.
    expect(purgeDate(recorded, 365).toISOString()).toBe("2027-03-06T10:00:00.000Z");
  });
});

describe("annonce téléphonique et autorisation d'enregistrer", () => {
  const ready: RecordingPolicy = {
    ...base,
    recording_enabled: true,
    recording_policy_accepted_at: "2026-09-07T10:00:00Z",
  };
  const validated: ResolvedNotice = {
    body: "…",
    isLegallyValidated: true,
    source: "FR/fr",
  };
  const placeholder: ResolvedNotice = { ...validated, isLegallyValidated: false };

  it("refuse l'enregistrement réel tant que l'annonce n'est pas validée", () => {
    expect(isRealRecordingAllowed(ready, placeholder)).toBe(false);
    expect(isRealRecordingAllowed(ready, null)).toBe(false);
  });

  it("autorise l'enregistrement réel une fois l'annonce validée", () => {
    expect(isRealRecordingAllowed(ready, validated)).toBe(true);
  });

  it("n'exige pas d'annonce si le pays ne l'impose pas", () => {
    expect(
      isRealRecordingAllowed({ ...ready, recording_notice_required: false }, placeholder),
    ).toBe(true);
  });

  it("énumère précisément ce qui bloque", () => {
    expect(recordingBlockers(base, null)).toHaveLength(3);
    expect(recordingBlockers(ready, validated)).toEqual([]);
    expect(recordingBlockers(ready, placeholder)[0]).toContain("NON VALIDÉ JURIDIQUEMENT");
  });
});

describe("organisations d'essai", () => {
  const real: RecordingPolicy = {
    ...base,
    recording_enabled: true,
    recording_policy_accepted_at: "2026-09-07T10:00:00Z",
  };
  const test: RecordingPolicy = { ...real, is_test_organization: true };

  it("ignore le drapeau de test dans une organisation normale", () => {
    // Le cœur de la protection : marquer un appel réel comme test ne suffit pas.
    expect(callIsTest(real, true)).toBe(false);
  });

  it("reconnaît un appel de test dans une organisation d'essai", () => {
    expect(callIsTest(test, true)).toBe(true);
  });

  it("un appel non marqué n'est jamais un test", () => {
    expect(callIsTest(test, false)).toBe(false);
    expect(callIsTest(real, false)).toBe(false);
  });

  it("signale clairement qu'une organisation d'essai n'accueille aucun tiers réel", () => {
    expect(recordingBlockers(test, null)[0]).toContain("essai");
  });
});
