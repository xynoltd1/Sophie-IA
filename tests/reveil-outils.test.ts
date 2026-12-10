import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";

/**
 * La fonction des outils doit etre debout AVANT que Zeli en ait besoin.
 *
 * ## La mesure qui a motive ce code
 *
 * Vrai appel telephonique du 10 decembre 2026 :
 *
 *   identify_caller .............. 1,45 s   fonction froide
 *   check_availability ........... 2,09 s   fonction froide
 *   get_business_information ..... 0,74 s   fonction chaude
 *   create_task .................. 0,75 s   fonction chaude
 *
 * Les deux derniers sont partis a deux secondes d intervalle. Meme code, meme
 * base, meme reseau. La seule difference est que la fonction tournait deja.
 *
 * Le travail de la 0.54.0 — sept allers-retours ramenes a trois — donne bien
 * 0,75 seconde. Le reste, environ 1,3 seconde, est le demarrage a froid, et il
 * tombe toujours sur le PREMIER outil : juste apres la premiere question du
 * client, au pire moment.
 *
 * On le paie donc pendant la phrase d accueil, qui dure deux secondes.
 */
const OUTILS = readFileSync("src/app/api/voice/tools/route.ts", "utf8");
const ASSISTANT = readFileSync("src/app/api/voice/assistant/route.ts", "utf8");

const SECRET = "secret-de-test-reveil";

beforeEach(() => {
  process.env.VOICE_WEBHOOK_SECRET = SECRET;
});

describe("la route des outils sait se faire reveiller", () => {
  it("un GET avec le bon secret repond 204 et rien d autre", async () => {
    const { GET } = await import("@/app/api/voice/tools/route");
    const requete = new Request("https://exemple.test/api/voice/tools", {
      method: "GET",
      headers: { "x-vapi-secret": SECRET },
    });

    // @ts-expect-error — la route attend un NextRequest, un Request suffit ici
    const reponse = await GET(requete);

    expect(reponse.status).toBe(204);
    // Un corps vide : ce reveil ne doit rien reveler de l entreprise.
    expect(await reponse.text()).toBe("");
  });

  it("un GET sans secret est refuse", async () => {
    const { GET } = await import("@/app/api/voice/tools/route");
    const requete = new Request("https://exemple.test/api/voice/tools", {
      method: "GET",
    });

    // @ts-expect-error — voir ci-dessus
    const reponse = await GET(requete);
    expect(reponse.status).toBe(401);
  });

  it("un GET avec un mauvais secret est refuse", async () => {
    const { GET } = await import("@/app/api/voice/tools/route");
    const requete = new Request("https://exemple.test/api/voice/tools", {
      method: "GET",
      headers: { "x-vapi-secret": "pas-le-bon" },
    });

    // @ts-expect-error — voir ci-dessus
    const reponse = await GET(requete);
    expect(reponse.status).toBe(401);
  });
});

describe("le reveil part au debut de l appel, et ne bloque rien", () => {
  it("il est lance dans after(), pendant la phrase d accueil", () => {
    const bloc = ASSISTANT.slice(ASSISTANT.indexOf("after(async () => {"));
    expect(bloc.slice(0, 1200)).toContain("reveillerLesOutils()");
  });

  it("il n est pas attendu : un reveil lent ne retarde pas l accueil", () => {
    expect(ASSISTANT).toContain("void reveillerLesOutils();");
    expect(ASSISTANT).not.toContain("await reveillerLesOutils()");
  });

  it("il frappe exactement l adresse que le fournisseur utilisera", () => {
    // Sur Vercel chaque route est sa propre fonction : reveiller le manifeste
    // ne reveille pas les outils.
    expect(ASSISTANT).toContain("/api/voice/tools`");
    expect(ASSISTANT).not.toContain("/api/voice/tools/manifest`");
  });

  it("il porte le secret, comme toute requete vers cette route", () => {
    expect(ASSISTANT).toContain('"x-vapi-secret": secret');
  });

  it("il abandonne au bout de deux secondes au plus", () => {
    const m = ASSISTANT.match(/AbortSignal\.timeout\(([\d_]+)\)/);
    expect(m).not.toBeNull();
    expect(Number(m![1]!.replace(/_/g, ""))).toBeLessThanOrEqual(2_000);
  });

  it("un reveil rate ne declenche aucune alerte", () => {
    // Ce n est pas une panne : l appel se deroule comme avant, un peu plus
    // lentement. Alerter pour ca noierait les vraies pannes.
    const i = ASSISTANT.indexOf("async function reveillerLesOutils");
    const fin = ASSISTANT.indexOf("\n}", ASSISTANT.indexOf("catch", i));
    const corps = ASSISTANT.slice(i, fin);
    expect(corps).not.toContain("signalerErreurFournisseur");
  });

  it("il ne frappe rien en developpement local", () => {
    expect(ASSISTANT).toContain('base.includes("localhost")');
  });
});
