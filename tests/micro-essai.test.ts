import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * L ecran d essai a besoin du micro, et l application l interdisait partout.
 *
 * ## Ce qui s est passe le 7 decembre 2026
 *
 * L ecran « Essayer Zeli » affichait « la connexion au fournisseur vocal a
 * echoue ». La clé etait bonne, l assistant aussi.
 *
 * En faisant tourner le greffon vocal dans un vrai navigateur, l echec
 * apparait a l etape `microphone-preflight` :
 *
 *   TypeError: Cannot read properties of undefined (reading 'getUserMedia')
 *
 * L en-tete `Permissions-Policy` de l application disait `microphone=()` :
 * micro interdit sur toutes les pages. Le greffon ne pouvait donc jamais
 * demarrer, quelle que soit la configuration.
 *
 * ## Deux lecons
 *
 * Ajouter une fonctionnalite qui a besoin d une permission du navigateur
 * oblige a relire la politique de permissions. Elle est ecrite une fois, loin
 * du code concerne, et personne n y pense.
 *
 * Et l exception doit venir **apres** la regle generale : Next applique
 * toutes les regles qui correspondent, et c est la derniere qui l emporte
 * pour un meme en-tete. Verifie en lancant le serveur et en lisant l en-tete,
 * pas en le supposant.
 */
const CONFIG = readFileSync("next.config.ts", "utf8");

describe("micro sur l ecran d essai", () => {
  it("le micro est autorise sur la page d essai", () => {
    expect(CONFIG).toContain('source: "/app/sophie/essai"');
    expect(CONFIG).toContain("microphone=(self)");
  });

  it("et interdit partout ailleurs", () => {
    expect(CONFIG).toContain("microphone=()");
  });

  it("l exception vient apres la regle generale, sinon elle est ecrasee", () => {
    const generale = CONFIG.indexOf('source: "/:path*"');
    const exception = CONFIG.indexOf('source: "/app/sophie/essai"');
    expect(generale).toBeGreaterThan(0);
    expect(exception).toBeGreaterThan(generale);
  });

  it("l exception ne vaut que pour notre propre origine", () => {
    // `(self)` : un script tiers injecte dans la page n a toujours pas acces
    // au micro, et le navigateur demande de toute facon l accord.
    expect(CONFIG).not.toContain("microphone=*");
    expect(CONFIG).not.toMatch(/microphone=\("https?:/);
  });

  it("la camera reste interdite partout", () => {
    expect(CONFIG).not.toContain("camera=(self)");
    expect(CONFIG.match(/camera=\(\)/g)?.length).toBeGreaterThanOrEqual(2);
  });
});
