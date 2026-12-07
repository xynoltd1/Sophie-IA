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
    const bloc = ASSISTANT.slice(ASSISTANT.indexOf("after(async () => {"));
    expect(bloc.slice(0, 500)).toContain("ensureCalendarFresh");
  });

  it("deplacer n est pas supprimer : l outil verifie toujours", () => {
    // Sinon un creneau pourrait etre propose sur une information ancienne,
    // ce que la section 19 interdit.
    expect(OUTILS).toContain("ensureCalendarFresh(context.organizationId)");
  });

  it("le fuseau et l agenda sont lus ensemble", () => {
    const bloc = OUTILS.slice(OUTILS.indexOf("const [{ data: org }] = await Promise.all(["));
    const parallele = bloc.slice(0, bloc.indexOf("]);"));
    expect(parallele).toContain('.select("timezone")');
    expect(parallele).toContain("ensureCalendarFresh");
  });

  it("un prechauffage rate est signale, pas avale", () => {
    const bloc = ASSISTANT.slice(ASSISTANT.indexOf("after(async () => {"));
    expect(bloc.slice(0, 900)).toContain("prechauffage-appel");
  });
});

describe("latence du chemin des outils", () => {
  it("les deux lectures independantes partent ensemble", () => {
    expect(CODE).toContain("await Promise.all([");
    const bloc = CODE.slice(CODE.indexOf("await Promise.all(["));
    const parallele = bloc.slice(0, bloc.indexOf("]);"));
    expect(parallele).toContain("call_is_test");
    expect(parallele).toContain('.from("calls")');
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
