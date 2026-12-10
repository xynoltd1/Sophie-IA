import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Valider une annonce d enregistrement est un acte juridique.
 *
 * ## Pourquoi cet ecran a ete construit
 *
 * `recording_allowed()` refuse d enregistrer un appel REEL tant que l annonce
 * du pays n est pas marquee validee. C est le dernier verrou avant qu un
 * enregistrement parte.
 *
 * Mesure du 10 decembre 2026 : « Cabinet dentaire Dupont » a l enregistrement
 * active, l acceptation datee, et pourtant `recording_status` reste a
 * NOT_APPLICABLE. La raison est celle-la, et elle est correcte.
 *
 * Mais la table n avait aucun ecran. Le seul moyen de lever le verrou etait un
 * UPDATE en SQL : un acte juridique pose par une commande anonyme, sans nom,
 * sans date reelle, sans trace.
 *
 * ## La regle qui compte le plus
 *
 * Modifier un texte valide ANNULE la validation. Un texte lu par un juriste,
 * puis reecrit, n est plus le texte qu il a lu — et sans cette regle, la case
 * resterait cochee et personne ne s en apercevrait.
 */
const ACTION = readFileSync("src/app/admin/annonces/actions.ts", "utf8");
const EDITEUR = readFileSync("src/app/admin/annonces/editor.tsx", "utf8");
const PAGE = readFileSync("src/app/admin/annonces/page.tsx", "utf8");

describe("valider une annonce", () => {
  it("modifier le texte retire la validation", () => {
    expect(ACTION).toContain("const texteChange =");
    expect(ACTION).toContain("const resteValide = valide && !texteChange;");
  });

  it("valider exige un nom, sinon la validation n engage personne", () => {
    expect(ACTION).toContain("if (resteValide && !validePar)");
    expect(ACTION).toContain("la validation n'engage personne");
  });

  it("la date n est jamais saisie, elle est posee par le serveur", () => {
    expect(ACTION).toContain("validated_at: resteValide ? new Date().toISOString() : null");
    // Aucun champ de date dans le formulaire : une date qu on peut taper
    // n est pas une preuve.
    expect(EDITEUR).not.toContain('name="validated_at"');
    expect(EDITEUR).not.toContain('type="date"');
    expect(EDITEUR).toContain("La date est posée par le serveur");
  });

  it("cocher et reecrire dans le meme geste est impossible", () => {
    // Sinon la validation porterait sur un texte que personne n a lu.
    expect(EDITEUR).toContain("{!texteChange ? (");
    expect(ACTION).toContain("if (valide && texteChange)");
  });

  it("l acte est journalise, dans les deux sens", () => {
    expect(ACTION).toContain("RECORDING_NOTICE_VALIDATED");
    expect(ACTION).toContain("RECORDING_NOTICE_INVALIDATED");
    expect(ACTION).toContain("journaliserAdmin");
  });

  it("l ecran est reserve a l administration de la plateforme", () => {
    expect(PAGE).toContain("await requirePlatformAdmin();");
    expect(ACTION).toContain("await requirePlatformAdmin();");
  });

  it("l ecran dit ce qu un texte non valide empeche, et ce qu il n empeche pas", () => {
    // Un verrou qu on ne comprend pas se contourne. Celui-la doit s expliquer.
    expect(PAGE).toContain("n’empêche aucun appel");
    expect(PAGE).toContain("conserver l’audio");
  });
});
