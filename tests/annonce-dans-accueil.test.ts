import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  MODELE_PAR_DEFAUT,
  MODELE_HORS_HORAIRES,
  VARIABLES,
  composerAccueil,
  porteAnnonce,
  premierMessage,
} from "@/lib/sophie/greeting";

/**
 * La mention d enregistrement se place DANS la phrase d accueil.
 *
 * ## Le probleme
 *
 * Le texte de repli faisait vingt-trois mots, environ neuf secondes ajoutees a
 * l accueil. Mesure sur de vrais appels : l appelant coupe la parole au bout
 * de deux secondes. Neuf secondes de notice juridique avant de pouvoir dire
 * pourquoi on telephone, c est un raccroche.
 *
 * Et la mention ne pouvait aller qu AVANT ou APRES l accueil. Apres, on pose
 * « comment puis-je vous aider ? » puis on continue de parler — l appelant ne
 * sait plus si c est son tour. Avant, on ouvre un appel sur du juridique.
 *
 * ## Ce qui a ete refuse
 *
 * Ecrire la phrase en dur dans l accueil de chaque artisan. Trois raisons :
 * un artisan qui reecrit son accueil l efface sans comprendre et enregistre
 * sans prevenir ; l accueil continuerait de dire « cet appel est enregistre »
 * apres extinction de l enregistrement ; et le jour ou le juriste change un
 * mot, il faudrait rouvrir chaque fiche sans jamais savoir lesquelles ont ete
 * oubliees.
 *
 * ## La solution
 *
 * Une variable `{annonce}`, comme `{entreprise}`. L artisan decide OU la
 * phrase tombe ; le systeme decide LAQUELLE, et SI elle tombe.
 */
const GREETING = readFileSync("src/lib/sophie/greeting.ts", "utf8");

const BASE = {
  entreprise: "Cabinet dentaire Dupont",
  assistante: "Zeli",
  moment: "MATIN" as const,
};

const MENTION = "Cet appel est enregistré ; dites-le-moi si vous préférez que non.";

describe("la variable {annonce}", () => {
  it("se place exactement ou l artisan l a mise", () => {
    const phrase = composerAccueil({
      ...BASE,
      modele:
        "{entreprise}, {moment}. {assistante} à l'appareil, assistante virtuelle. {annonce} Que puis-je pour vous ?",
      annonce: MENTION,
    });

    expect(phrase).toBe(
      "Cabinet dentaire Dupont, bonjour. Zeli à l'appareil, assistante virtuelle. " +
        "Cet appel est enregistré ; dites-le-moi si vous préférez que non. Que puis-je pour vous ?",
    );
  });

  it("disparait proprement quand l enregistrement est eteint", () => {
    const phrase = composerAccueil({
      ...BASE,
      modele:
        "{entreprise}, {moment}. {assistante} à l'appareil, assistante virtuelle. {annonce} Que puis-je pour vous ?",
      annonce: null,
    });

    // Ni double espace, ni trou, ni ponctuation orpheline.
    expect(phrase).toBe(
      "Cabinet dentaire Dupont, bonjour. Zeli à l'appareil, assistante virtuelle. Que puis-je pour vous ?",
    );
    expect(phrase).not.toContain("  ");
    expect(phrase).not.toContain("{annonce}");
  });

  it("Zeli ne dit JAMAIS qu un appel est enregistre quand il ne l est pas", () => {
    const phrase = composerAccueil({
      ...BASE,
      modele: "{entreprise}, {moment}. {assistante}, assistante virtuelle. {annonce}",
      annonce: "",
    });
    expect(phrase.toLowerCase()).not.toContain("enregistr");
  });
});

describe("le filet de securite", () => {
  it("un accueil sans {annonce} recoit la mention au bout", () => {
    // L artisan a reecrit sa formule et efface le mot, sans raison de savoir a
    // quoi il servait. L obligation ne peut pas dependre de ca.
    const accueil = "Garage Martin, bonjour. Zeli, assistante virtuelle.";
    const sortie = premierMessage({
      accueil,
      annonce: MENTION,
      position: "APRES_ACCUEIL",
      dejaPlacee: porteAnnonce("Garage Martin, bonjour. {assistante}."),
    });

    expect(sortie).toContain(MENTION);
    expect(sortie.endsWith(MENTION)).toBe(true);
  });

  it("un accueil AVEC {annonce} ne la recoit pas deux fois", () => {
    const modele = "{entreprise}, {moment}. {annonce} Je vous écoute.";
    const accueil = composerAccueil({ ...BASE, modele, annonce: MENTION });

    const sortie = premierMessage({
      accueil,
      annonce: MENTION,
      position: "APRES_ACCUEIL",
      dejaPlacee: porteAnnonce(modele),
    });

    expect(sortie).toBe(accueil);
    // Une seule occurrence : la deuxieme serait grotesque au telephone.
    expect(sortie.split("Cet appel est enregistré").length - 1).toBe(1);
  });

  it("porteAnnonce reconnait la variable, et rien d autre", () => {
    expect(porteAnnonce("{entreprise}. {annonce} Bonjour.")).toBe(true);
    expect(porteAnnonce("{entreprise}. Bonjour.")).toBe(false);
    expect(porteAnnonce(null)).toBe(false);
    expect(porteAnnonce("")).toBe(false);
    // Le mot seul, sans accolades, n est pas une variable.
    expect(porteAnnonce("une annonce importante")).toBe(false);
  });
});

describe("le bon reglage est celui qu on obtient en ne faisant rien", () => {
  it("les formules par defaut portent deja {annonce}", () => {
    expect(MODELE_PAR_DEFAUT).toContain("{annonce}");
    expect(MODELE_HORS_HORAIRES).toContain("{annonce}");
  });

  it("elle y est AVANT la question, jamais apres", () => {
    // Apres la question, on demande « comment puis-je vous aider ? » et on
    // continue de parler : l appelant ne sait plus si c est son tour.
    const question = MODELE_PAR_DEFAUT.indexOf("Comment puis-je");
    expect(MODELE_PAR_DEFAUT.indexOf("{annonce}")).toBeLessThan(question);
  });

  it("l artisan qui ne touche a rien obtient une phrase naturelle", () => {
    const phrase = composerAccueil({
      ...BASE,
      modele: null,
      annonce: MENTION,
    });
    expect(phrase).toBe(
      "Cabinet dentaire Dupont, bonjour. Je suis Zeli, votre assistante virtuelle. " +
        "Cet appel est enregistré ; dites-le-moi si vous préférez que non. " +
        "Comment puis-je vous aider ?",
    );
  });
});

describe("l artisan n a pas a taper les accolades", () => {
  const EDITEUR = readFileSync(
    "src/app/(app)/app/sophie/accueil/editor.tsx",
    "utf8",
  );

  it("chaque variable porte un nom en francais, pas un identifiant", () => {
    for (const v of VARIABLES) {
      expect(v.libelle.length).toBeGreaterThan(3);
      expect(v.libelle).not.toContain("{");
    }
  });

  it("un bouton ecrit la variable a la place du curseur", () => {
    expect(EDITEUR).toContain("function BoutonsVariables");
    expect(EDITEUR).toContain("zone.selectionStart");
    expect(EDITEUR).toContain("+ {v.libelle}");
  });

  it("l apercu montre la mention a sa vraie place", () => {
    // Un apercu qui ne la montre pas la ferait decouvrir au telephone.
    expect(EDITEUR).toContain("annonce: initial.annonce,");
    expect(EDITEUR).toContain("dejaPlacee: porteAnnonce(modeleActif)");
  });

  it("le module explique pourquoi la variable existe", () => {
    expect(GREETING).toContain("L'artisan décide OÙ la phrase tombe");
  });
});
