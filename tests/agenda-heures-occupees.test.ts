import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * L agenda montre aussi les heures prises dans l agenda externe.
 *
 * ## Pourquoi
 *
 * `available_slots` refuse un creneau quand une occupation importee le
 * recouvre. Le professionnel, lui, voyait une journee vide et ne comprenait
 * pas qu on ait refuse 9 h a son client. Vu le 2026-12-07 : le premier
 * creneau libre etait 10 h 30, et rien a l ecran ne disait pourquoi.
 *
 * Ces heures ne sont pas des rendez-vous. Personne ne les a prises dans
 * Zelicall, il n y a rien a accorder ni a refuser. Elles expliquent.
 */
const PAGE = readFileSync("src/app/(app)/app/agenda/page.tsx", "utf8");

describe("heures occupees dans l agenda", () => {
  it("elles sont lues depuis la table des occupations importees", () => {
    expect(PAGE).toContain('.from("calendar_busy_blocks")');
  });

  it("seules les occupations qui bloquent vraiment sont montrees", () => {
    // Un evenement auquel le professionnel a repondu « non » ne l occupe pas,
    // et l afficher ferait croire a une journee pleine.
    expect(PAGE).toContain('.eq("transparency", "opaque")');
  });

  it("elles se melent aux rendez-vous dans l ordre des heures", () => {
    // Deux listes separees obligeraient a recoudre la journee de tete pour
    // savoir si l apres-midi est libre.
    expect(PAGE).toContain('genre: "occupe"');
    expect(PAGE).toContain("a.debut.localeCompare(b.debut)");
  });

  it("elles n offrent aucun bouton d accord ou de refus", () => {
    const bloc = PAGE.slice(PAGE.indexOf('ligne.genre === "occupe"'));
    const carte = bloc.slice(0, bloc.indexOf("</li>"));
    expect(carte).not.toContain("AppointmentActions");
    expect(carte).toContain("Pris ailleurs");
  });

  it("l intitule n est jamais invente", () => {
    // La table ne stocke pas le contenu des evenements, seulement leur
    // emprise horaire et un intitule facultatif.
    expect(PAGE).toContain('ligne.bloc.summary?.trim() || "Occupé"');
  });

  it("une journee sans rendez-vous mais occupee n est pas declaree vide", () => {
    expect(PAGE).toContain("lignes.length === 0");
    expect(PAGE).not.toContain("rendezVous.length === 0");
  });
});

/**
 * La duree du rendez-vous suit le service demande.
 *
 * ## Ce qui a ete constate le 8 decembre 2026
 *
 * « Essayez de prendre vers 10 h. »
 * « Je n ai pas de creneau libre precisement a 10 h demain. »
 *
 * C etait exact — un rendez-vous de 9 h a 10 h, plus la marge, occupait
 * jusqu a 10 h 15 — mais exact pour la mauvaise raison : l agenda etait
 * interroge avec la duree standard, quel que soit le soin demande.
 *
 * Un detartrage prend 45 minutes, une urgence 30, une couronne 60. La duree
 * de chaque service etait lue en base puis **jetee** : le modele ne
 * l apprenait jamais, et demandait donc toujours la meme chose.
 */
describe("duree du rendez-vous selon le service", () => {
  const OUTILS = readFileSync("src/lib/sophie/tools.ts", "utf8");

  it("la duree de chaque service est dite au modele", () => {
    // Elle etait selectionnee puis perdue : le modele ne pouvait pas savoir
    // qu un soin dure plus longtemps qu un autre.
    expect(OUTILS).toContain("service.duration_minutes");
    expect(OUTILS).toContain("} minutes`");
  });

  it("l outil accepte le nom du service", () => {
    expect(OUTILS).toContain("Nom exact du service demandé par le client");
  });

  it("c est le serveur qui lit la duree, pas le modele qui la devine", () => {
    // Le modele ne calcule jamais une verite metier (section 62).
    const bloc = OUTILS.slice(OUTILS.indexOf("const serviceDemande"));
    expect(bloc.slice(0, 900)).toContain('.from("services")');
    expect(bloc.slice(0, 900)).toContain("duration_minutes");
  });

  it("les accents et les majuscules n empechent pas de trouver le service", () => {
    // Le modele repete ce qu il a entendu : « detartrage », « Détartrage ».
    expect(OUTILS).toContain("function comparable");
    expect(OUTILS).toContain("normalize(\"NFD\")");
  });

  it("la reponse dit avec quelle duree elle a cherche", () => {
    // Sans cela, personne ne peut comprendre pourquoi une heure est refusee.
    expect(OUTILS).toContain("pour « ${serviceRetenu} » (${duree} minutes)");
  });
});
