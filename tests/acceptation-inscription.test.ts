import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * L acceptation des conditions d enregistrement se date a l inscription.
 *
 * ## Le probleme que ca repare
 *
 * Mesure du 10 decembre 2026, sur la vraie base : cinquante appels
 * enregistres, et `recording_status` a NOT_APPLICABLE sur les cinquante.
 * Aucun audio, depuis le premier jour.
 *
 * Ce n etait pas une panne. `recording_enabled` etait faux et
 * `recording_policy_accepted_at` vide, donc `recording_allowed()` repondait
 * non, donc le serveur ne telechargeait rien — et ecrivait NOT_APPLICABLE, qui
 * veut dire « il n y avait rien a faire ».
 *
 * Correct, et invisible. L artisan devait cocher une case dans un ecran qu il
 * ne trouvait pas, et son logiciel ne faisait pas ce pour quoi il l avait
 * achete.
 *
 * ## Ce qui ne doit JAMAIS revenir
 *
 * Une migration qui remplit `recording_policy_accepted_at` pour les
 * entreprises existantes. Cette colonne porte un fait — « cette entreprise a
 * accepte, ce jour-la ». Y ecrire une date par migration serait fabriquer une
 * acceptation qui n a pas eu lieu, et c est la seule chose dans ce lot que je
 * refuserais de coder meme si on me le demandait.
 */
const MIGRATION = readFileSync(
  "supabase/migrations/20261210110000_0055_conservation_six_mois.sql",
  "utf8",
);
const ACTION = readFileSync("src/app/onboarding/actions.ts", "utf8");
const FORMULAIRE = readFileSync("src/app/onboarding/organization-form.tsx", "utf8");

/** Le SQL sans les commentaires qui racontent le pourquoi. */
const SQL = MIGRATION.replace(/^\s*--.*$/gm, " ");

describe("l inscription date l acceptation", () => {
  it("l action passe le drapeau d acceptation", () => {
    expect(ACTION).toContain("org_accepte_conditions: true");
  });

  it("le texte est montre au-dessus du bouton, pas cache", () => {
    // Passer le drapeau sans montrer le texte serait fabriquer une
    // acceptation. Les deux vont ensemble ou ne vont pas.
    expect(FORMULAIRE).toContain("En créant votre entreprise");
    expect(FORMULAIRE).toContain("enregistrés");
    expect(FORMULAIRE).toContain("supprimés");
    const avantBouton = FORMULAIRE.slice(
      0,
      FORMULAIRE.indexOf('<Button type="submit"'),
    );
    expect(avantBouton).toContain("En créant votre entreprise");
  });

  it("la fonction SQL ecrit l acceptation et l activation ENSEMBLE", () => {
    // Dans le meme insert : l etat « enregistre sans avoir accepte » devient
    // impossible a produire, meme par un futur appelant distrait.
    expect(SQL).toContain("recording_policy_accepted_at,");
    expect(SQL).toContain("recording_enabled");
    expect(SQL).toContain("case when org_accepte_conditions then now() else null end");
    expect(SQL).toContain("coalesce(org_accepte_conditions, false)");
  });

  it("le drapeau est FAUX par defaut", () => {
    // Une entreprise creee par un script d administration n a accepte nulle
    // part, et ne doit rien enregistrer.
    expect(SQL).toContain("org_accepte_conditions   boolean default false");
  });
});

describe("ce que la migration ne doit pas faire", () => {
  it("elle ne remplit l acceptation d aucune entreprise existante", () => {
    // Aucun UPDATE sur cette colonne. Une date fabriquee serait un faux dans
    // un registre juridique.
    expect(SQL).not.toMatch(/update\s+public\.organizations[\s\S]*recording_policy_accepted_at/i);
  });

  it("elle ne touche pas la contrainte qui lie activation et acceptation", () => {
    // organizations_recording_requires_policy, posee par la migration 0006.
    // C est elle qui dit en base ce que la loi dit. Ma premiere version de
    // cette migration la contredisait par un defaut de colonne, et la vraie
    // base a refuse — elle avait raison.
    expect(SQL).not.toContain("drop constraint if exists organizations_recording_requires_policy");
    expect(SQL).not.toContain("alter column recording_enabled set default true");
  });

  it("le plafond reste une contrainte en base, pas une regle de code", () => {
    expect(SQL).toContain("check (audio_retention_days between 1 and 180)");
    expect(SQL).toContain("select 180;");
  });
});

describe("les entreprises deja creees sont relancees, pas forcees", () => {
  const BANDEAU = readFileSync("src/app/(app)/bandeau-enregistrement.tsx", "utf8");
  const LAYOUT = readFileSync("src/app/(app)/layout.tsx", "utf8");

  it("le bandeau ne s affiche que si l acceptation manque", () => {
    expect(BANDEAU).toContain("org.recording_policy_accepted_at !== null");
    expect(BANDEAU).toContain("if (dejaAccepte || !responsable) return null;");
  });

  it("il ne s affiche qu au responsable, qui seul peut accepter", () => {
    // Montrer a un employe un bandeau qu il ne peut pas resoudre est du bruit.
    expect(BANDEAU).toContain('org.role === "OWNER" || org.role === "ADMIN"');
  });

  it("il mene au reglage, il ne decide rien tout seul", () => {
    // L acceptation reste un geste de l artisan. Le bandeau demande, il ne
    // signe pas a sa place.
    expect(BANDEAU).toContain('href="/app/sophie/enregistrement"');
    expect(BANDEAU).not.toContain("recording_policy_accepted_at:");
    expect(BANDEAU).not.toContain("update");
  });

  it("il est pose avant le contenu, pas enfoui dans un ecran", () => {
    const avantContenu = LAYOUT.slice(0, LAYOUT.indexOf("<main"));
    expect(avantContenu).toContain("<BandeauEnregistrement");
  });
});
