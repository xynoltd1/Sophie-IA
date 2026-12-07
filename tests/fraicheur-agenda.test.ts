import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Ce qui rafraichit l agenda doit etre dit sans flatterie.
 *
 * Le commentaire de la tache planifiee affirmait : « Les notifications de
 * Google sont le chemin normal ». C etait faux. `watch()` est ecrit dans le
 * fournisseur Google, `calendar_connections` porte `channel_expires_at`, et
 * pourtant :
 *
 *   - rien n appelle `watch()` ;
 *   - aucune route ne recoit ces notifications ;
 *   - `channel_expires_at` n est jamais ecrite.
 *
 * Une capacite a moitie construite est pire qu une absence : elle se lit
 * comme une garantie, et personne ne cherche pourquoi l agenda a vingt-quatre
 * heures de retard.
 *
 * Ce test garde la description honnete. Le jour ou les notifications seront
 * reellement branchees, il echouera — et c est ce qu on veut : la description
 * devra changer en meme temps que le code.
 */
const ROUTE = readFileSync("src/app/api/jobs/calendar-sync/route.ts", "utf8");
const SOURCES = ["src/lib/providers/calendar/service.ts", "src/app/api/jobs/calendar-sync/route.ts"];

describe("fraicheur de l agenda", () => {
  it("la description ne promet pas de notifications qui n existent pas", () => {
    expect(ROUTE).not.toContain("Les notifications de Google sont le chemin normal");
    expect(ROUTE).toContain("Ce qui n'existe PAS, malgré les apparences");
  });

  it("les deux chemins reels sont nommes", () => {
    expect(ROUTE).toContain("une fois par jour");
    expect(ROUTE).toContain("ensureCalendarFresh");
  });

  it("personne n appelle watch() : les notifications ne sont pas branchees", () => {
    // `watch()` est ecrit dans le fournisseur Google. Rien ne l appelle.
    // Si un jour quelqu un le fait, ce test echoue — et la description
    // ci-dessus devra etre corrigee dans le meme changement, au lieu de
    // rester fausse pendant des mois.
    const google = readFileSync("src/lib/providers/calendar/google.ts", "utf8");
    expect(google, "watch() doit toujours exister, pret a etre branche").toContain(
      "async watch(",
    );

    // Sur le code seul : le commentaire de la route NOMME `watch()` pour
    // expliquer qu il n est pas branche. Le citer n est pas l appeler.
    for (const chemin of [...SOURCES, "src/lib/providers/calendar/google.ts"]) {
      const code = readFileSync(chemin, "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, " ")
        .replace(/^\s*\/\/.*$/gm, " ");
      expect(code, `${chemin} appelle watch()`).not.toMatch(/\.\s*watch\s*\(/);
    }
  });

  it("la sortie sans changer de forfait est documentee", () => {
    const deploiement = readFileSync("docs/DEPLOYMENT.md", "utf8");
    expect(deploiement).toContain("pg_cron");
    expect(deploiement).toContain("JOB_RUNNER_SECRET");
    // Et le secret de service n y figure jamais.
    expect(deploiement).toContain("Ne jamais y mettre la clé de service");
  });

  it("un second ordonnanceur est bien accepte par le controle d acces", () => {
    const auth = readFileSync("src/lib/jobs/auth.ts", "utf8");
    expect(auth).toContain("JOB_RUNNER_SECRET");
    expect(auth).toContain("timingSafeEqual");
  });
});
