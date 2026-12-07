import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Aucune fonction `security definer` n est appelable par un visiteur sans compte.
 *
 * ## La faille du 2026-12-04
 *
 * Le conseiller de securite Supabase a releve quatre-vingt-neuf
 * avertissements, dont trente-quatre fonctions `security definer` executables
 * par le role `anon`.
 *
 * PostgreSQL accorde EXECUTE a PUBLIC a la creation d une fonction, et PUBLIC
 * contient `anon`. Chaque fonction livree etait donc ouverte par defaut.
 * `security definer` signifie que les politiques RLS ne s appliquent pas a
 * l interieur : une fonction qui prend un identifiant d organisation sans
 * verifier l appelant rend les donnees de n importe quelle entreprise.
 *
 * Quatre fonctions etaient dans ce cas, dont `release_expired_holds`, qui
 * **ecrit** : un inconnu pouvait liberer les creneaux retenus d une
 * entreprise.
 *
 * `scripts/base-locale/04_droits_anon.sql` le prouve sur une vraie base :
 * `anon` et `authenticated` recoivent une erreur de droits, le serveur passe,
 * et deux requetes sur `pg_proc` rendent zero ligne.
 */
const SQL = readFileSync(
  "supabase/migrations/20261204120000_0046_droits_fonctions_anon.sql",
  "utf8",
);
const SCENARIO = readFileSync("scripts/base-locale/04_droits_anon.sql", "utf8");

describe("droits d execution des fonctions", () => {
  it("les quatre fonctions sans controle interne deviennent du serveur seul", () => {
    for (const nom of [
      "call_is_test",
      "recording_allowed",
      "resolve_recording_notice",
      "release_expired_holds",
    ]) {
      expect(SQL, `${nom} doit etre reserve au serveur`).toContain(`'${nom}'`);
    }
    expect(SQL).toContain("serveur_seulement");
  });

  it("les trois roles sont retires un par un, pas seulement PUBLIC", () => {
    // Retirer PUBLIC ne retire pas un droit accorde directement a un role.
    // L oubli laissait `authenticated` appeler release_expired_holds.
    expect(SQL).toContain("revoke all on function %s from public");
    expect(SQL).toContain("revoke all on function %s from anon");
    expect(SQL).toContain("revoke all on function %s from authenticated");
  });

  it("le lien de rendez-vous reste ouvert : le jeton fait l authentification", () => {
    expect(SQL).toContain("ouvertes_au_public");
    expect(SQL).toContain("'proposal_by_token'");
    expect(SQL).toContain("'respond_to_proposal'");
  });

  it("les signatures viennent de pg_proc, jamais d une recopie a la main", () => {
    // Une surcharge oubliee resterait ouverte sans que rien ne le signale.
    expect(SQL).toContain("p.oid::regprocedure");
    expect(SQL).not.toMatch(/revoke all on function public\.\w+\(/);
  });

  it("le chemin de recherche est fixe par alter, pas par une reecriture", () => {
    // `drop` puis `create` effacerait les droits qu on vient de poser, et
    // recopier un corps de fonction est une occasion de le deformer.
    expect(SQL).toContain("alter function %s set search_path = public, pg_temp");
    expect(SQL).not.toMatch(/drop function/);
  });

  it("le scenario verifie la propriete, et non la liste des fonctions", () => {
    // Une nouvelle fonction livree demain doit etre couverte sans toucher au
    // scenario. D ou une requete sur `prosecdef`, et non une liste de noms.
    expect(SCENARIO).toContain("p.prosecdef");
    expect(SCENARIO).toContain("has_function_privilege('anon', p.oid, 'execute')");
    // Et il echoue fort si un role interdit passe.
    expect(SCENARIO).toContain("FAILLE : anon a pu appeler release_expired_holds");
    expect(SCENARIO).toContain("FAILLE : authenticated a pu appeler release_expired_holds");
  });

  it("les tables fermees expres ne sont lues par aucune session utilisateur", () => {
    // RLS sans politique refuse tout, et une lecture refusee rend zero ligne
    // sans erreur. Un ecran afficherait « aucune donnee » au lieu de dire la
    // verite. Controle n°11 de l audit statique.
    const audit = readFileSync("scripts/audit.mjs", "utf8");
    expect(audit).toContain("FERMEES_EXPRES");
    expect(audit).toContain("lit « ${table} » avec une session utilisateur");
  });
});

/**
 * Les fonctions de declencheur n ont besoin d aucun droit d execution.
 *
 * Apres la 0046, le conseiller Supabase est passe de 89 a 45 avertissements.
 * Le releve a classe les restants : 31 fonctions appelables avec leur propre
 * controle d appartenance, 2 protegees par le jeton du lien de rendez-vous, et
 * 8 fonctions de declencheur.
 *
 * Les 33 premieres sont l application elle-meme : les fermer la casserait.
 * C est un etat voulu, pas un reste a traiter. Les 8 dernieres, non :
 * PostgreSQL controle le droit TRIGGER sur la table, pas EXECUTE sur la
 * fonction.
 */
const SQL_0047 = readFileSync(
  "supabase/migrations/20261207100000_0047_declencheurs_sans_droits.sql",
  "utf8",
);
const RELEVE = readFileSync("scripts/base-locale/05_definer_connectes.sql", "utf8");

describe("droits des fonctions de declencheur", () => {
  it("les huit declencheurs perdent leurs droits", () => {
    for (const nom of [
      "business_profiles_normalize_phone",
      "contacts_normalize_phone",
      "guard_test_organization_flag",
      "handle_new_user",
      "prevent_last_owner_removal",
      "quote_lines_figees",
      "quote_lines_touch",
      "sophie_normalize_transfer",
    ]) {
      expect(SQL_0047).toContain(`'${nom}'`);
    }
  });

  it("un garde-fou verifie que ce sont bien des declencheurs", () => {
    // Si l une cessait d etre un declencheur, lui retirer ses droits
    // casserait son appelant en silence.
    expect(SQL_0047).toContain("p.prorettype = 'trigger'::regtype::oid");
  });

  it("l hypothese est prouvee, pas supposee", () => {
    // Une insertion sous le role `authenticated`, sans aucun droit sur la
    // fonction, et le declencheur tourne quand meme.
    expect(RELEVE).toContain("set role authenticated;");
    expect(RELEVE).toContain("le declencheur a tourne");
    // Et l appel direct, lui, est refuse.
    expect(RELEVE).toContain("FAILLE : authenticated a pu appeler la fonction directement");
  });

  it("le releve distingue ce qui a une garde de ce qui n en a pas", () => {
    // Une fonction `appelable` sans garde serait une fuite entre entreprises :
    // RLS ne s applique pas a l interieur d une fonction `security definer`.
    expect(RELEVE).toContain("AUCUNE GARDE");
    expect(RELEVE).toContain("is_org_member|has_org_role|is_platform_admin");
  });
});
