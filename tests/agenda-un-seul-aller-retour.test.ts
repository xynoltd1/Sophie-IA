import { beforeEach, describe, expect, it, vi } from "vitest";
import { heureEnMots } from "@/lib/sophie/heures";

/**
 * Combien de fois l'agenda parle-t-il a la base avant de repondre ?
 *
 * ## Pourquoi un test qui EXECUTE, et pas un test qui relit le code
 *
 * Les tests de latence precedents cherchaient des mots dans le fichier source.
 * Ils passaient au vert tant que les mots etaient la, meme si le nombre
 * d allers-retours doublait. Le 8 decembre 2026, un vrai appel telephonique a
 * montre `check_availability` a 1,95 seconde — pendant que ces tests etaient
 * verts.
 *
 * Mesure du journal Vapi, appel 01a254e5-d8fa-7001-b271-df32ce8540cd :
 *
 *   identify_caller ............. 1,46 s
 *   get_business_information .... 0,85 s
 *   check_availability .......... 1,95 s / 1,76 s / 1,86 s
 *
 * Aucune requete n etait lente. Il y en avait SEPT, l une apres l autre, et le
 * serveur est loin de la base : environ 270 ms par aller-retour.
 *
 * Ce fichier remplace donc le client Supabase par un faux qui COMPTE. Le
 * chiffre est l assertion. Si quelqu un rajoute une lecture dans le chemin,
 * ce test tombe, meme si tous les mots sont encore la.
 */

type AppelRpc = { nom: string; params: Record<string, unknown> };

const appels: AppelRpc[] = [];
let reponses: Record<string, unknown> = {};
let synchro = { synced: false, reason: "FRESH" as string };
let synchroAppelee = 0;

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc: (nom: string, params: Record<string, unknown>) => {
      appels.push({ nom, params });
      return Promise.resolve({
        data: reponses[nom] ?? null,
        error: nom in reponses ? null : { message: `pas de reponse pour ${nom}` },
      });
    },
    from: (table: string) => {
      throw new Error(
        `Lecture directe de « ${table} » dans le chemin de l'agenda : ` +
          "c'est un aller-retour de plus, donc du silence de plus au telephone.",
      );
    },
  }),
}));

vi.mock("@/lib/providers/calendar/service", () => ({
  ensureCalendarFresh: (_org: string, options?: { timeoutMs?: number }) => {
    synchroAppelee += 1;
    // Le budget doit etre court : six secondes de silence font raccrocher.
    expect(options?.timeoutMs).toBeLessThanOrEqual(2_000);
    return Promise.resolve(synchro);
  },
}));

const { findTool } = await import("@/lib/sophie/tools");

const CONTEXTE = {
  organizationId: "bbbbbbbb-8888-8888-8888-888888888888",
  providerCallId: "vitesse-1",
  isTest: false,
  callerNumber: "+32470111222",
  callId: "dddddddd-8888-8888-8888-888888888888",
};

/** Demain, pour que la date ne soit jamais dans le passe. */
function demain(): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** Des creneaux a des heures fixes, le jour demande. */
function creneaux(jour: string, heures: string[]) {
  return heures.map((h) => ({ creneau: `${jour}T${h}:00.000Z` }));
}

function prepare(over: Record<string, unknown> = {}) {
  return [
    {
      fuseau: "UTC",
      agenda_connecte: true,
      agenda_frais: true,
      tours: 1,
      services: [
        { name: "Détartrage", duration_minutes: 45 },
        { name: "Urgence dentaire", duration_minutes: 30 },
      ],
      ...over,
    },
  ];
}

beforeEach(() => {
  appels.length = 0;
  synchroAppelee = 0;
  synchro = { synced: false, reason: "FRESH" };
  reponses = {};
});

describe("check_availability ne parle a la base que deux fois", () => {
  it("deux allers-retours, pas plus, quand l agenda est a jour", async () => {
    const jour = demain();
    reponses = {
      prepare_agenda: prepare(),
      available_slots: creneaux(jour, ["08:00", "10:00", "14:00"]),
    };

    const sortie = await findTool("check_availability")!.handler(
      { date: jour },
      CONTEXTE,
    );

    expect(appels.map((a) => a.nom)).toEqual([
      "prepare_agenda",
      "available_slots",
    ]);
    expect(synchroAppelee).toBe(0);
    expect(sortie.result).toContain("3 créneaux libres");
  });

  it("le compteur de boucle est demande dans le MEME aller-retour", async () => {
    const jour = demain();
    reponses = {
      prepare_agenda: prepare(),
      available_slots: creneaux(jour, ["08:00"]),
    };

    await findTool("check_availability")!.handler({ date: jour }, CONTEXTE);

    const premier = appels[0]!;
    expect(premier.nom).toBe("prepare_agenda");
    expect(premier.params.p_tool).toBe("check_availability");
    expect(premier.params.p_call_id).toBe(CONTEXTE.callId);
  });

  it("au-dela de la limite, il s arrete sans meme consulter l agenda", async () => {
    const jour = demain();
    reponses = { prepare_agenda: prepare({ tours: 99 }) };

    const sortie = await findTool("check_availability")!.handler(
      { date: jour },
      CONTEXTE,
    );

    // Un seul aller-retour : la boucle ne doit rien couter de plus.
    expect(appels.map((a) => a.nom)).toEqual(["prepare_agenda"]);
    expect(sortie.result).toContain("N'appelez plus check_availability");
    expect(sortie.result).toContain("create_lead");
  });
});

describe("Google ne fait jamais attendre un appelant", () => {
  it("un agenda a jour ne declenche aucun appel a Google", async () => {
    const jour = demain();
    reponses = {
      prepare_agenda: prepare({ agenda_frais: true }),
      available_slots: creneaux(jour, ["09:00"]),
    };

    await findTool("check_availability")!.handler({ date: jour }, CONTEXTE);
    expect(synchroAppelee).toBe(0);
  });

  it("un agenda perime donne une seule tentative, courte", async () => {
    const jour = demain();
    synchro = { synced: true, reason: "SYNCED" };
    reponses = {
      prepare_agenda: prepare({ agenda_frais: false }),
      available_slots: creneaux(jour, ["09:00"]),
    };

    const sortie = await findTool("check_availability")!.handler(
      { date: jour },
      CONTEXTE,
    );

    expect(synchroAppelee).toBe(1);
    expect(sortie.result).toContain("1 créneau libre");
  });

  it("si la synchronisation echoue, aucun creneau n est invente", async () => {
    const jour = demain();
    synchro = { synced: false, reason: "TIMEOUT" };
    reponses = {
      prepare_agenda: prepare({ agenda_frais: false }),
      available_slots: creneaux(jour, ["09:00"]),
    };

    const sortie = await findTool("check_availability")!.handler(
      { date: jour },
      CONTEXTE,
    );

    // Section 19 : Zeli ne doit jamais inventer une disponibilite.
    expect(appels.map((a) => a.nom)).toEqual(["prepare_agenda"]);
    expect(sortie.result).toContain("ne sont pas vérifiables");
    expect(sortie.result).toContain("N'appelle plus check_availability");
    expect(sortie.result).toContain("create_lead");
  });

  it("sans agenda connecte, on ne touche pas a Google du tout", async () => {
    const jour = demain();
    reponses = {
      prepare_agenda: prepare({ agenda_connecte: false, agenda_frais: false }),
      available_slots: creneaux(jour, ["09:00"]),
    };

    await findTool("check_availability")!.handler({ date: jour }, CONTEXTE);
    expect(synchroAppelee).toBe(0);
  });
});

describe("la duree vient du service, et le serveur la lit", () => {
  it("le nom du service fixe la duree envoyee a l agenda", async () => {
    const jour = demain();
    reponses = {
      prepare_agenda: prepare(),
      available_slots: creneaux(jour, ["08:00"]),
    };

    const sortie = await findTool("check_availability")!.handler(
      { date: jour, service: "detartrage" },
      CONTEXTE,
    );

    const agenda = appels.find((a) => a.nom === "available_slots")!;
    expect(agenda.params.duree_min).toBe(45);
    expect(sortie.result).toContain("Détartrage");
    expect(sortie.result).toContain("45 minutes");
  });

  it("les accents et les majuscules n empechent pas de trouver le service", async () => {
    const jour = demain();
    reponses = {
      prepare_agenda: prepare(),
      available_slots: creneaux(jour, ["08:00"]),
    };

    await findTool("check_availability")!.handler(
      { date: jour, service: "URGENCE DENTAIRE" },
      CONTEXTE,
    );

    expect(
      appels.find((a) => a.nom === "available_slots")!.params.duree_min,
    ).toBe(30);
  });

  it("un service inconnu ne fait pas inventer de duree", async () => {
    const jour = demain();
    reponses = {
      prepare_agenda: prepare(),
      available_slots: creneaux(jour, ["08:00"]),
    };

    await findTool("check_availability")!.handler(
      { date: jour, service: "greffe de cheveux" },
      CONTEXTE,
    );

    expect(
      appels.find((a) => a.nom === "available_slots")!.params.duree_min,
    ).toBeNull();
  });

  it("l heure demandee par le client est verifiee, jamais refusee de memoire", async () => {
    const jour = demain();
    reponses = {
      prepare_agenda: prepare(),
      available_slots: creneaux(jour, ["08:00", "10:00", "14:00"]),
    };

    const sortie = await findTool("check_availability")!.handler(
      { date: jour, preferred_time: "10:00" },
      CONTEXTE,
    );

    expect(sortie.result).toContain("dix heures est libre");
  });
});

describe("une panne de base ne coupe pas l appel", () => {
  it("elle rend une erreur metier qui dit quoi faire", async () => {
    const jour = demain();
    reponses = {}; // aucune reponse : la base refuse

    const sortie = await findTool("check_availability")!.handler(
      { date: jour },
      CONTEXTE,
    );

    expect(sortie.error).toContain("Impossible de consulter l'agenda");
    expect(sortie.error).toContain("create_lead");
  });
});

describe("la liste des heures libres est complete, pas un echantillon", () => {
  it("les trente-trois heures libres sont toutes dites au modele", async () => {
    const jour = demain();
    // Une vraie journee : 08:00 a 16:00 au quart d heure.
    const heures: string[] = [];
    for (let h = 8; h <= 16; h += 1) {
      for (const m of ["00", "15", "30", "45"]) {
        if (h === 16 && m !== "00") continue;
        heures.push(`${String(h).padStart(2, "0")}:${m}`);
      }
    }
    expect(heures.length).toBe(33);

    reponses = {
      prepare_agenda: prepare(),
      available_slots: creneaux(jour, heures),
    };

    const sortie = await findTool("check_availability")!.handler(
      { date: jour },
      CONTEXTE,
    );

    // Le defaut du 8 decembre 2026 : Zeli refusait 10 h alors que 10 h etait
    // libre, parce qu elle ne voyait que trois exemples.
    expect(sortie.result).toContain("dix heures");
    for (const h of heures) expect(sortie.result).toContain(heureEnMots(h));
    // Les heures partent en mots : la synthese vocale lisait « 10:00 »
    // « dig heures » (appel du 10 decembre 2026).
    expect(sortie.result).not.toMatch(/\d{1,2}:\d{2}/);
    expect(sortie.result).toContain("COMPLÈTE");
    expect(sortie.result).not.toContain("PAS complète");
  });

  it("elle dit au modele de ne pas tout lire a voix haute", async () => {
    const jour = demain();
    reponses = {
      prepare_agenda: prepare(),
      available_slots: creneaux(jour, ["08:00", "08:15", "08:30"]),
    };

    const sortie = await findTool("check_availability")!.handler(
      { date: jour },
      CONTEXTE,
    );

    expect(sortie.result).toContain("jamais la liste entière");
    expect(sortie.result).toContain("Commence par huit heures");
  });

  it("au-dela de la limite, elle revient a un echantillon ET le dit", async () => {
    const jour = demain();
    const beaucoup = Array.from({ length: 80 }, (_, i) => {
      const minutes = 5 * i;
      const h = 6 + Math.floor(minutes / 60);
      const m = minutes % 60;
      return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    });

    reponses = {
      prepare_agenda: prepare(),
      available_slots: creneaux(jour, beaucoup),
    };

    const sortie = await findTool("check_availability")!.handler(
      { date: jour },
      CONTEXTE,
    );

    // Mentir par omission serait pire que de ne rien dire : le modele doit
    // savoir qu il lui manque des heures.
    expect(sortie.result).toContain("PAS complète");
    expect(sortie.result).toContain("preferred_time");
  });

  it("une heure demandee hors de la liste est refusee avec la plus proche", async () => {
    const jour = demain();
    reponses = {
      prepare_agenda: prepare(),
      available_slots: creneaux(jour, ["08:00", "11:00"]),
    };

    const sortie = await findTool("check_availability")!.handler(
      { date: jour, preferred_time: "10:00" },
      CONTEXTE,
    );

    expect(sortie.result).toContain("dix heures n'est pas libre");
    expect(sortie.result).toContain("Le plus proche est");
  });
});
