import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * La fonction SQL et le type qui la lit doivent dire la meme chose.
 *
 * ## Le bug qui a motive ce test
 *
 * 10 decembre 2026. L artisan coche « conserver l enregistrement de mes
 * appels », choisit une duree, clique. Le message confirme : « Les appels
 * seront conserves chez vous pendant 30 jours ». Les cases reviennent
 * decochees. Il actualise la page : toujours decochees.
 *
 * L ecriture en base marchait. C est la LECTURE qui etait fausse.
 *
 * `my_organizations()` rendait six colonnes. `MyOrganizationRow` en declarait
 * dix-sept. Les onze autres valaient `undefined` depuis le premier jour.
 *
 * ## Pourquoi le compilateur n a rien dit
 *
 * Le resultat de l appel est converti avec `as MyOrganizationRow[]`. Une
 * conversion de ce genre n est pas une verification : c est une affirmation.
 * TypeScript croit le developpeur sur parole et ne peut rien verifier — la
 * forme reelle n existe qu a l execution, dans PostgreSQL.
 *
 * ## Et pourquoi le bug etait pire que « des cases qui ne se cochent pas »
 *
 * `undefined !== null` vaut VRAI. Donc `canEnableRecording()`, qui teste
 * `recording_policy_accepted_at !== null`, repondait « acceptee » pour TOUTES
 * les entreprises, y compris celles qui n avaient jamais rien accepte. Un
 * garde-fou juridique retournait la mauvaise reponse, sans la moindre erreur.
 *
 * Ce test compare les deux listes de colonnes et tombe des qu elles divergent.
 */
const MIGRATION = readFileSync(
  "supabase/migrations/20261210120000_0056_my_organizations_complete.sql",
  "utf8",
);
const TYPES = readFileSync("src/types/database.ts", "utf8");

/** Les colonnes que la fonction SQL declare rendre. */
function colonnesSQL(): string[] {
  const debut = MIGRATION.indexOf("returns table (");
  const fin = MIGRATION.indexOf(")", debut);
  return MIGRATION.slice(debut + "returns table (".length, fin)
    .split("\n")
    .map((l) => l.trim().replace(/,$/, ""))
    .filter((l) => l.length > 0 && !l.startsWith("--"))
    .map((l) => l.split(/\s+/)[0] as string);
}

/** Les champs que le type TypeScript declare recevoir. */
function champsTS(): string[] {
  const debut = TYPES.indexOf("export interface MyOrganizationRow {");
  const fin = TYPES.indexOf("\n}", debut);
  return TYPES.slice(debut, fin)
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => /^[a-z_]+\??:/.test(l))
    .map((l) => l.split(/\??:/)[0] as string);
}

describe("my_organizations() et MyOrganizationRow", () => {
  it("rendent exactement les memes colonnes", () => {
    const sql = colonnesSQL();
    const ts = champsTS();

    expect(sql.length).toBeGreaterThan(6);
    // Les deux listes, triees : un ecart devient lisible dans le message
    // d echec au lieu d apparaitre a l execution, six semaines plus tard.
    expect([...sql].sort()).toEqual([...ts].sort());
  });

  it("la politique d enregistrement en fait partie", () => {
    // Ce sont ces quatre-la qui manquaient, et dont dependent un reglage, un
    // bandeau et un garde-fou juridique.
    const sql = colonnesSQL();
    for (const colonne of [
      "recording_enabled",
      "audio_retention_days",
      "recording_policy_accepted_at",
      "is_test_organization",
    ]) {
      expect(sql).toContain(colonne);
    }
  });

  it("le drop est present, et les droits redonnes apres", () => {
    // Changer le type de retour exige un drop ; un drop efface les droits.
    // Sans le GRANT qui suit, la fonction existe et personne ne peut
    // l appeler : l application se vide sans message d erreur.
    expect(MIGRATION).toContain("drop function if exists public.my_organizations()");
    const apresDrop = MIGRATION.slice(
      MIGRATION.indexOf("drop function if exists public.my_organizations()"),
    );
    expect(apresDrop).toContain("grant execute on function public.my_organizations() to authenticated");
  });
});

describe("le piege undefined", () => {
  it("une colonne absente passe le test !== null, et c est tout le probleme", () => {
    // Ce test ne verifie pas notre code : il fige la raison pour laquelle le
    // bug etait invisible, pour qui lira ce fichier dans six mois.
    const absente = ({} as { valeur?: string | null }).valeur;
    expect(absente).toBeUndefined();
    expect(absente !== null).toBe(true); // <- le garde-fou repondait OUI
    expect(null !== null).toBe(false); // <- ce qu il aurait du repondre
  });
});
