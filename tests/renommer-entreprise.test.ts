import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Le nom de l entreprise doit pouvoir se corriger.
 *
 * Il ne se fixait qu a la creation du compte, par `create_organization`.
 * Aucun ecran ne permettait de le changer ensuite.
 *
 * Ce n est pas un detail d affichage : ce nom est **la premiere chose que Zeli
 * prononce au telephone**. Une faute de frappe a l inscription s entendait a
 * chaque appel, sans aucun moyen de la reparer.
 */
const ACTION = readFileSync(
  "src/app/(app)/app/reglages/entreprise/actions.ts",
  "utf8",
);
const PAGE = readFileSync(
  "src/app/(app)/app/reglages/entreprise/page.tsx",
  "utf8",
);
const MENU = readFileSync("src/app/(app)/app/reglages/page.tsx", "utf8");

describe("renommer l entreprise", () => {
  it("l ecran est atteignable depuis les reglages", () => {
    expect(MENU).toContain('href: "/app/reglages/entreprise"');
  });

  it("le role est verifie des l affichage, pas seulement a l envoi", () => {
    expect(PAGE).toContain('can(org.role, "organization:update")');
    expect(ACTION).toContain('can(org.role, "organization:update")');
  });

  it("un nom vide ou trop long est refuse", () => {
    expect(ACTION).toContain("nom.length < 2");
    expect(ACTION).toContain("nom.length > 120");
  });

  it("l ecriture est verifiee, jamais supposee", () => {
    // Une mise a jour qui ne touche aucune ligne reussit sans rien faire, et
    // l ecran annoncerait un enregistrement qui n a pas eu lieu.
    expect(ACTION).toContain('.select("id")');
    expect(ACTION).toContain("!ecrites?.length");
  });

  it("le nom ne reste en cache nulle part", () => {
    // Il se lit sur toutes les pages, et Zeli le prononce au prochain appel.
    expect(ACTION).toContain('revalidatePath("/app", "layout")');
  });

  it("le champ garde ce qui a ete tape apres une erreur", () => {
    // React 19 remet le formulaire a zero apres une action serveur.
    const form = readFileSync(
      "src/app/(app)/app/reglages/entreprise/form.tsx",
      "utf8",
    );
    expect(form).toContain("InputMemoire");
    expect(form).toContain("valeurInitiale={nom}");
  });
});
