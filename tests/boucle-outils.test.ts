import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Une boucle d outil s arrete cote serveur, jamais par consigne.
 *
 * ## Ce qui s est passe le 7 decembre 2026 a 11h52
 *
 * L appelant demande « neuf heures ». La transcription le coupe en morceaux :
 * « 91. », « 9. », « Heures. ». Le modele appelle `check_availability`,
 * recoit la liste, n y trouve pas son compte, et rappelle. **Sept fois en
 * quatorze secondes**, en disant a chaque tour « Je consulte l agenda. Un
 * instant. »
 *
 * Le client entend la meme phrase sept fois. Chaque tour coute un
 * aller-retour serveur, un appel au modele et une synthese vocale.
 *
 * ## Pourquoi pas une consigne dans le prompt
 *
 * La 0.41.0 l a deja montre : une consigne se neglige. `preferred_time`
 * etait ecrit noir sur blanc dans la reponse de l outil, et le modele l a
 * ignore. Une boucle coute de l argent a chaque tour : elle doit etre
 * arretee par le serveur.
 *
 * C est le meme principe que la section 20 pour la double reservation :
 * **l IA n est jamais le verrou.**
 */
const SQL = readFileSync(
  "supabase/migrations/20261207180000_0050_boucle_outils.sql",
  "utf8",
);
const OUTILS = readFileSync("src/lib/sophie/tools.ts", "utf8");
const SCENARIO = readFileSync("scripts/base-locale/06_boucle_outils.sql", "utf8");

describe("boucle d appels d outil", () => {
  it("le compteur s incremente et se lit en une seule operation", () => {
    // Deux appels simultanes ne doivent pas lire le meme chiffre.
    expect(SQL).toContain("on conflict (call_id, tool) do update");
    expect(SQL).toContain("returning n into total");
  });

  it("le compteur est reserve au serveur", () => {
    expect(SQL).toContain("enable row level security");
    expect(SQL).toContain("revoke all on function public.compter_appel_outil(uuid, text) from anon");
    expect(SQL).toContain("grant execute on function public.compter_appel_outil(uuid, text) to service_role");
  });

  it("il disparait avec la conversation", () => {
    expect(SQL).toContain("references public.calls (id) on delete cascade");
  });

  it("l agenda refuse de repondre au-dela de la limite", () => {
    expect(OUTILS).toContain("TOURS_MAX_AGENDA");
    expect(OUTILS).toContain('p_tool: "check_availability"');
    expect(OUTILS).toContain("N'appelez plus check_availability");
  });

  it("et il dit quoi faire a la place, au lieu de laisser le modele seul", () => {
    // Un refus sans issue relancerait la boucle sous une autre forme.
    const bloc = OUTILS.slice(OUTILS.indexOf("prep.tours > TOURS_MAX_AGENDA"));
    expect(bloc.slice(0, 700)).toContain("create_lead");
    expect(bloc.slice(0, 700)).toContain("le professionnel le rappellera");
  });

  it("la limite laisse passer un echange normal", () => {
    // Un premier jour, un deuxieme si le client change d avis, une heure
    // precise ensuite : trois suffisent. La limite doit etre au-dessus.
    const ligne = OUTILS.match(/const TOURS_MAX_AGENDA = (\d+)/);
    expect(ligne).not.toBeNull();
    expect(Number(ligne?.[1])).toBeGreaterThanOrEqual(4);
    expect(Number(ligne?.[1])).toBeLessThanOrEqual(6);
  });

  it("le compteur est prouve sur une vraie base, pas suppose", () => {
    expect(SCENARIO).toContain("le compteur doit aller de 1 a 7");
    expect(SCENARIO).toContain("FAILLE : anon a pu incrementer le compteur");
    expect(SCENARIO).toContain("le compteur disparait avec la conversation");
  });
});
