import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * L accueil et l agenda doivent parler des memes rendez-vous.
 *
 * ## Le defaut du 2026-12-07
 *
 * L accueil annoncait « 1 rendez-vous a valider ». On clique, on arrive sur
 * l agenda, et il repond « aucun rendez-vous a venir ».
 *
 * Les deux avaient raison : `dashboard_counts` comptait tous les rendez-vous
 * en attente d accord, quelle que soit leur date, et l agenda n affichait que
 * ceux dont l heure etait encore devant. Un rendez-vous demande pour une
 * heure passee etait donc compte sans etre montrable.
 *
 * Un chiffre qui mene a une page vide est pire qu une absence de chiffre : le
 * professionnel cherche un travail qui n existe nulle part.
 */
const SQL = readFileSync(
  "supabase/migrations/20261207160000_0049_rdv_a_valider_depasses.sql",
  "utf8",
);
const AGENDA = readFileSync("src/app/(app)/app/agenda/page.tsx", "utf8");

describe("rendez-vous a valider depasses", () => {
  it("l accueil ne compte que ceux qui ne sont pas termines", () => {
    expect(SQL).toContain("a.status = 'PENDING_APPROVAL'");
    expect(SQL).toContain("a.ends_at > now()");
  });

  it("le compte suit la fin, pas le debut", () => {
    // Un rendez-vous commence a l instant est encore a accorder : le client
    // est peut-etre devant la porte.
    expect(SQL).not.toContain("a.starts_at > now()");
  });

  it("la migration remplace la fonction au lieu de la recreer", () => {
    // Un `drop` effacerait les droits poses par les migrations 0041 et 0046.
    expect(SQL).toContain("create or replace function public.dashboard_counts");
    expect(SQL).not.toMatch(/drop function/);
  });

  it("le mode essai reste pris en compte", () => {
    // La 0048 l avait introduit : une reecriture complete de la fonction
    // pourrait le perdre en silence.
    expect(SQL).toContain("is_test_organization");
    expect(SQL).toContain("mode_essai or c.is_test = false");
  });

  it("l agenda montre les depasses au lieu de les cacher", () => {
    expect(AGENDA).toContain("Dépassés, jamais traités");
    expect(AGENDA).toContain('.lt("ends_at", maintenant)');
    expect(AGENDA).toContain('.eq("status", "PENDING_APPROVAL")');
  });

  it("et dit quoi en faire, pas seulement qu ils existent", () => {
    // Les accorder n a plus de sens : l heure est passee. La seule action
    // utile est de rappeler le client, puis de refuser la demande.
    expect(AGENDA).toContain("le client n’a pas été reçu");
    expect(AGENDA).toContain("Rappelez-le");
  });

  it("la section n apparait que s il y en a", () => {
    // Une section vide sur chaque agenda serait du bruit permanent.
    expect(AGENDA).toContain("depasses.length > 0 ?");
  });
});
