import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Le releve « Zeli, ces sept jours » ne compte pas les essais.
 *
 * ## Le bug corrige
 *
 * Les appels excluaient deja les essais (section 45). Les prospects et les
 * rendez-vous, non. Une journee de tests produisait donc des prospects et des
 * rendez-vous comptes comme de vrais clients, sur l ecran d accueil, celui qui
 * est cense repondre a « qu est-ce qui demande mon attention maintenant ? ».
 *
 * Un chiffre faux sur cet ecran est pire qu une absence de chiffre : il se
 * croit, et il fait croire a une activite qui n existe pas.
 *
 * Le scenario `scripts/base-locale/03_activite_sans_essais.sql` l exerce sur
 * une vraie base : un appel d essai et un vrai appel, chacun avec son prospect
 * et son rendez-vous, et le releve rend 1, 1, 1.
 */
const SQL = readFileSync(
  "supabase/migrations/20261203200000_0045_activite_sans_essais.sql",
  "utf8",
);
const QUERIES = readFileSync("src/lib/crm/queries.ts", "utf8");
const ACCUEIL = readFileSync("src/app/(app)/app/page.tsx", "utf8");

describe("activite de Zeli", () => {
  it("les trois comptes excluent ce qui nait d un appel d essai", () => {
    expect(SQL).toContain("c.is_test = false");
    // Prospects et rendez-vous : exclus par leur appel d origine.
    const exclusions = SQL.match(/where c\.id = \w\.call_id and c\.is_test = true/g);
    expect(exclusions, "leads et appointments doivent exclure les essais").toHaveLength(2);
  });

  it("un prospect sans appel compte : c est une saisie manuelle", () => {
    // `not exists` et non une jointure : une jointure ferait disparaitre tout
    // ce qui n a pas d appel, c est-a-dire tout le travail saisi a la main.
    expect(SQL).toContain("not exists");
    expect(SQL).not.toMatch(/join public\.calls/i);
  });

  it("un rendez-vous refuse ne compte pas", () => {
    expect(SQL).toContain("a.status <> 'REJECTED'");
  });

  it("la fonction s execute sous les droits de l appelant", () => {
    // `security invoker` : les politiques RLS de l organisation s appliquent.
    // Un `security definer` ici rendrait le droit d execution suffisant pour
    // lire les chiffres d une autre entreprise.
    expect(SQL).toContain("security invoker");
    expect(SQL).not.toContain("security definer");
    expect(SQL).toMatch(/grant execute on function public\.activite_zeli\(uuid\) to authenticated/);
  });

  it("l ecran lit la fonction, et ne recompte pas de son cote", () => {
    expect(QUERIES).toContain('rpc("activite_zeli"');
    // L ancien comptage ligne par ligne ne doit pas revenir.
    const bloc = QUERIES.slice(QUERIES.indexOf("export async function activiteZeli"));
    expect(bloc.slice(0, bloc.indexOf("\n}\n"))).not.toContain('from("leads")');
  });

  it("une organisation en mode essai compte ses propres essais", () => {
    // La regle « les essais ne polluent pas les chiffres » protege une VRAIE
    // entreprise. Une entreprise en mode essai n a que des essais : appliquee
    // telle quelle, la regle lui laissait un accueil vide quoi qu elle fasse.
    const SQL_0048 = readFileSync(
      "supabase/migrations/20261207140000_0048_mode_essai_visible.sql",
      "utf8",
    );
    expect(SQL_0048).toContain("is_test_organization");
    expect(SQL_0048).toContain("mode_essai or c.is_test = false");
    // Les deux fonctions de l accueil, pas une seule.
    expect(SQL_0048).toContain("function public.dashboard_counts");
    expect(SQL_0048).toContain("function public.activite_zeli");
    // `create or replace` : un `drop` effacerait les droits des 0041 et 0046.
    expect(SQL_0048).not.toMatch(/drop function/);
  });

  it("l ecran des appels previent que l essai au navigateur n y figure pas", () => {
    const page = readFileSync("src/app/(app)/app/appels/page.tsx", "utf8");
    expect(page).toContain("sans numéro appelé");
  });

  it("un releve illisible ne s affiche pas comme trois zeros", () => {
    // Zero est une information : une semaine sans un seul appel. L echec de
    // lecture en est une autre, et les confondre ment au professionnel.
    expect(QUERIES).toContain("appels: null");
    expect(ACCUEIL).toContain("activite.appels === null");
    expect(ACCUEIL).toContain("n’a pas pu être lu");
  });
});
