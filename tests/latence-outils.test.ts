import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Le chemin d un appel d outil ne contient aucun aller-retour inutile.
 *
 * ## Pourquoi cela compte
 *
 * Pendant qu un outil s execute, l appelant entend le silence. Chaque
 * aller-retour vers la base s ajoute a ce silence : le serveur est a
 * Francfort, la base en Irlande, soit environ un dixieme de seconde par
 * aller-retour, et il y en avait un par outil en trop.
 *
 * Deux defauts corriges le 7 decembre 2026 :
 *
 * 1. `call_is_test` et la lecture de l appel etaient attendus l un apres
 *    l autre, alors qu ils sont independants.
 * 2. L ecriture dans l historique etait attendue AVANT la reponse, alors que
 *    personne ne l attend : ni le modele, ni l appelant.
 *
 * Et le vrai defaut, trouve le 8 decembre 2026 en mesurant un appel reel :
 * les paralleliser ne suffisait pas, il y en avait SEPT. Les migrations 0053
 * et 0054 les ramenent a trois. Le compte exact est verifie en EXECUTANT le
 * code, dans tests/agenda-un-seul-aller-retour.test.ts ; ce fichier-ci ne
 * garde que les regles de structure.
 */
const ROUTE = readFileSync("src/app/api/voice/tools/route.ts", "utf8");

/** Le corps de la fonction, sans les commentaires qui en parlent. */
const CODE = ROUTE.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^\s*\/\/.*$/gm, " ");

const ASSISTANT = readFileSync("src/app/api/voice/assistant/route.ts", "utf8");
const OUTILS = readFileSync("src/lib/sophie/tools.ts", "utf8");

describe("l agenda se rafraichit au debut de l appel", () => {
  it("la synchronisation part des la demande d assistant", () => {
    // Avant : `check_availability` synchronisait avec Google AU MILIEU de la
    // conversation. L appelant entendait le silence pendant tout ce temps.
    // C etait la plus longue attente du parcours.
    expect(ASSISTANT).toContain("after(async () => {");
    // Tout le bloc, pas ses premiers caracteres : depuis la 0.57.0 le reveil
    // de la fonction des outils passe devant, et une tranche fixe se casse
    // des qu on ajoute quelque chose.
    const bloc = ASSISTANT.slice(ASSISTANT.indexOf("after(async () => {"));
    expect(bloc).toContain("ensureCalendarFresh");
  });

  it("deplacer n est pas supprimer : l outil verifie toujours", () => {
    // Sinon un creneau pourrait etre propose sur une information ancienne,
    // ce que la section 19 interdit.
    expect(OUTILS).toContain("prep.agenda_connecte && !prep.agenda_frais");
    expect(OUTILS).toContain("ensureCalendarFresh(context.organizationId, {");
  });

  it("Google n a jamais plus de deux secondes pour repondre", () => {
    // Le defaut de `ensureCalendarFresh` est de six secondes. Au telephone,
    // six secondes de silence font raccrocher.
    const ligne = OUTILS.match(
      /const BUDGET_SYNCHRO_PENDANT_APPEL_MS = ([\d_]+)/,
    );
    expect(ligne).not.toBeNull();
    expect(Number(ligne![1]!.replace(/_/g, ""))).toBeLessThanOrEqual(2_000);
    expect(OUTILS).toContain("timeoutMs: BUDGET_SYNCHRO_PENDANT_APPEL_MS");
  });

  it("le fuseau, l agenda, les services et le compteur arrivent ensemble", () => {
    // Quatre lectures qui ne dependent pas l une de l autre : une seule
    // requete (migration 0054). Les anciennes ne doivent plus etre dans le
    // chemin de l outil.
    expect(OUTILS).toContain('await admin.rpc(\n      "prepare_agenda"');
    const bloc = OUTILS.slice(
      OUTILS.indexOf('name: "check_availability"'),
      OUTILS.indexOf('const getBusinessInformation'),
    );
    expect(bloc).not.toContain("calendar_sync_state");
    expect(bloc).not.toContain('.from("services")');
    expect(bloc).not.toContain('.select("timezone")');
  });

  it("un prechauffage rate est signale, pas avale", () => {
    const bloc = ASSISTANT.slice(ASSISTANT.indexOf("after(async () => {"));
    expect(bloc).toContain("prechauffage-appel");
  });
});

describe("latence du chemin des outils", () => {
  it("le contexte de l appel tient en un seul aller-retour", () => {
    // Organisation, mode essai, identifiant d appel et numero appelant : une
    // seule requete (migration 0053). Les trois lectures d avant ne doivent
    // plus etre dans le chemin rapide.
    const rapide = CODE.slice(
      CODE.indexOf("async function contexteDeLAppel"),
      CODE.indexOf("async function resolveOrganization"),
    );
    expect(rapide).toContain('admin.rpc("contexte_appel"');
    expect(rapide).not.toContain("call_is_test");
    expect(rapide).not.toContain("organization_for_number");
  });

  it("les recours lents ne servent qu aux essais au navigateur", () => {
    // `?org=`, session d essai et metadonnees n arrivent jamais sur un vrai
    // appel telephonique : le numero appele repond toujours (ADR-021). Les
    // redemander couterait un aller-retour pour rien.
    expect(CODE).toContain("sauterNumeroEtAppel: true");
  });

  it("l historique s ecrit apres la reponse, pas avant", () => {
    expect(CODE).toContain("after(async () => {");
    const bloc = CODE.slice(CODE.indexOf("after(async () => {"));
    expect(bloc.slice(0, 400)).toContain('.from("activities")');
    // Et surtout : rien n ecrit l historique AVANT la reponse. Le `await` a
    // l interieur de `after` est normal — il s execute apres l envoi.
    const cheminCritique = CODE.slice(0, CODE.indexOf("after(async () => {"));
    expect(cheminCritique).not.toContain('from("activities")');
  });

  it("une historisation ratee est signalee, pas perdue", () => {
    // `after` protege du travail interrompu, pas d une ecriture refusee.
    const bloc = CODE.slice(CODE.indexOf("after(async () => {"));
    expect(bloc.slice(0, 900)).toContain("signalerErreurFournisseur");
  });

  it("le travail differe passe par after, jamais par une promesse laissee seule", () => {
    // Une promesse non attendue serait interrompue avec la fonction sur
    // Vercel, et l historique mentirait par omission.
    expect(CODE).toContain('from "next/server"');
    expect(CODE).toContain("after,");
  });
});
