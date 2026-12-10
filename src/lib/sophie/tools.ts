import "server-only";

/**
 * Combien de fois l'agenda peut être consulté pendant une conversation.
 *
 * Trois suffisent à un échange normal : un premier jour, un deuxième si le
 * client change d'avis, une heure précise ensuite. Au-delà, c'est une boucle,
 * et chaque tour coûte un aller-retour serveur, un appel au modèle et une
 * synthèse vocale — pendant que le client entend la même phrase.
 */
const TOURS_MAX_AGENDA = 4;

/**
 * Combien de temps on accepte de faire attendre un appelant pour Google.
 *
 * Le defaut de `ensureCalendarFresh` est de six secondes. C est raisonnable
 * pour un ecran, pas au telephone : six secondes de silence font raccrocher.
 * Ce budget ne sert que de filet, la synchronisation principale partant au
 * debut de l appel pendant la phrase d accueil (0.39.0).
 */
const BUDGET_SYNCHRO_PENDANT_APPEL_MS = 1_200;

/**
 * Au-dela de combien d horaires on renonce a donner la liste entiere.
 *
 * Une journee de travail decoupee au quart d heure fait au plus une
 * cinquantaine d horaires, soit quelques centaines de caracteres : il n y a
 * aucune raison de les cacher au modele, et les cacher lui a deja fait
 * refuser des heures libres deux fois (ADR-059).
 *
 * La limite n existe que pour le cas pathologique — une entreprise ouverte
 * jour et nuit avec un pas de cinq minutes. On revient alors a un
 * echantillon, en le disant.
 */
const HORAIRES_MAX_ENONCES = 60;

/**
 * Deux noms de service rapprochés sans se soucier des accents ni des
 * majuscules.
 *
 * Le modèle répète ce qu'il a entendu : « detartrage », « Détartrage »,
 * « DÉTARTRAGE ». Comparer les chaînes brutes ferait échouer la lecture de la
 * durée une fois sur deux, et l'agenda retomberait sur la durée standard sans
 * que rien ne le signale.
 */
function comparable(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

import { createAdminClient } from "@/lib/supabase/admin";
import { ensureCalendarFresh } from "@/lib/providers/calendar/service";
import type { VoiceToolDefinition } from "@/lib/providers/voice/types";
import { CRM_TOOLS } from "./tools-crm";
import { texte, type ZeliTool as ZeliToolType } from "./tool-types";
import { heureEnMots } from "./heures";

/**
 * Outils métier de Zeli (section 11).
 *
 * Principe directeur : **Zeli ne produit aucune vérité métier**. Elle mène la
 * conversation ; les disponibilités, les tarifs, les services et l'identité des
 * clients viennent d'ici, où ils sont vérifiés contre la base.
 *
 * Chaque outil valide l'organisation, les données reçues et les règles métier
 * avant de répondre. Un outil ne fait jamais confiance à ce que le modèle lui
 * transmet.
 *
 * Ces endpoints sont neutres vis-à-vis du fournisseur de voix : ils survivront
 * à un changement de prestataire (ADR-020).
 */

export type {
  ToolContext,
  ToolOutcome,
  ToolHandler,
  ZeliTool,
} from "./tool-types";

/** Formate une heure pour être prononcée en français. */
function heureParlee(iso: string, timezone: string): string {
  return new Date(iso).toLocaleTimeString("fr-BE", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: timezone,
  });
}

function jourParle(iso: string, timezone: string): string {
  return new Date(iso).toLocaleDateString("fr-BE", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: timezone,
  });
}

/**
 * check_availability — l'outil du spike technique.
 *
 * Non destructif : il lit, il n'écrit rien. C'est ce qui en fait le bon
 * candidat pour valider la chaîne complète sans risque.
 *
 * Règle appliquée ici, et non dans les instructions du modèle : si l'agenda
 * externe n'est pas à jour, **aucun créneau n'est proposé** (sections 19 et
 * 43). Zeli annonce alors que le professionnel confirmera. Laisser cette
 * règle au modèle reviendrait à espérer qu'il s'en souvienne.
 */
const checkAvailability: ZeliToolType = {
  definition: {
    name: "check_availability",
    description:
      "Donne les créneaux réellement disponibles pour une date. À utiliser avant de " +
      "proposer un rendez-vous. Ne jamais proposer d'horaire sans avoir appelé cet outil.",
    parameters: {
      type: "object",
      properties: {
        date: {
          type: "string",
          description: "Date souhaitée au format AAAA-MM-JJ.",
        },
        service: {
          type: "string",
          description:
            "Nom exact du service demandé par le client, tel qu'il figure " +
            "dans la liste des services. La durée du rendez-vous en dépend : " +
            "un soin court laisse passer des créneaux qu'un soin long ne " +
            "permet pas. À renseigner dès que le client dit ce qu'il veut.",
        },
        duration_minutes: {
          type: "number",
          description:
            "Durée en minutes. À n'utiliser que si aucun service ne correspond : " +
            "sinon renseignez « service », et la durée sera lue dans la fiche.",
        },
        preferred_time: {
          type: "string",
          description:
            "Heure précise demandée par le client, au format HH:MM. À utiliser " +
            "DÈS QUE le client nomme une heure, même si elle ne figure pas " +
            "dans les créneaux déjà annoncés. Ne refusez jamais une heure de " +
            "mémoire : rappelez cet outil avec cette heure.",
        },
      },
      required: ["date"],
    },
  },

  async handler(args, context) {
    const date = typeof args.date === "string" ? args.date.trim() : "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return {
        error: "Date invalide. Demandez au client de préciser le jour.",
      };
    }

    const jour = new Date(`${date}T12:00:00Z`);
    if (Number.isNaN(jour.getTime())) {
      return { error: "Date invalide." };
    }

    // Une date passée ne peut pas accueillir un rendez-vous, quelle que soit
    // la confiance du modèle dans ce qu'il a compris.
    //
    // Le message rappelle la date du jour, et ce n'est pas du confort : un
    // modèle de langage n'a pas d'horloge. Interprété seul, « lundi prochain »
    // est calculé à partir d'une date imaginaire, souvent celle de son
    // entraînement, et tombe dans le passé. Sans cette précision, Zeli
    // répète la même erreur indéfiniment parce que rien ne la contredit.
    //
    // La date du jour est normalement injectée dans ses instructions par le
    // fournisseur de voix. Ceci est le filet : si cette injection manque ou
    // échoue, l'outil rattrape au lieu de boucler.
    const aujourdHui = new Date();
    aujourdHui.setUTCHours(0, 0, 0, 0);
    if (jour < aujourdHui) {
      return {
        error:
          `Cette date est déjà passée. Nous sommes aujourd'hui le ` +
          `${aujourdHui.toISOString().slice(0, 10)}. Recalculez la date demandée ` +
          `à partir d'aujourd'hui, puis rappelez cet outil.`,
      };
    }

    // Un an est une limite de bon sens pour un artisan. Au-delà, c'est presque
    // toujours une erreur d'année du modèle, pas une vraie demande.
    const limite = new Date(aujourdHui);
    limite.setUTCFullYear(limite.getUTCFullYear() + 1);
    if (jour > limite) {
      return {
        error:
          `Cette date est trop lointaine. Nous sommes aujourd'hui le ` +
          `${aujourdHui.toISOString().slice(0, 10)}. Vérifiez l'année avec le client.`,
      };
    }

    const admin = createAdminClient();

    // TOUT ce qu'il faut savoir avant de consulter l'agenda, en UN aller-retour.
    //
    // Mesure du 8 décembre 2026, sur un vrai appel téléphonique : cet outil
    // prenait 1,9 seconde, et l'appelant entendait le silence. Aucune requête
    // n'était lente — il y en avait sept, l'une après l'autre. Le fuseau,
    // l'état de l'agenda, les services et le compteur de boucle ne dépendent
    // pas l'un de l'autre : la migration 0054 les rend ensemble.
    const { data: prepBrut, error: prepErreur } = await admin.rpc(
      "prepare_agenda",
      {
        p_org: context.organizationId,
        p_call_id: context.callId,
        p_tool: "check_availability",
      },
    );

    const prep = (Array.isArray(prepBrut) ? prepBrut[0] : prepBrut) as
      | {
          fuseau: string | null;
          agenda_connecte: boolean | null;
          agenda_frais: boolean | null;
          tours: number | null;
          services: { name: string; duration_minutes: number }[] | null;
        }
      | null
      | undefined;

    if (prepErreur || !prep) {
      return {
        error:
          "Impossible de consulter l'agenda. N'appelle plus check_availability pendant " +
          "cet appel. Prends les coordonnées du client avec save_caller_details, " +
          "enregistre sa demande avec create_lead, et dis-lui que le professionnel " +
          "le rappellera.",
      };
    }

    const timezone = prep.fuseau ?? "Europe/Brussels";

    // Garde-fou contre la boucle, vérifié AVANT tout le reste.
    //
    // Vu le 7 decembre 2026 : sept appels d affilee en quatorze secondes, et
    // « Je consulte l agenda. Un instant. » dit sept fois a l appelant. Le
    // modele recevait la meme reponse et rappelait.
    //
    // Le compteur est tenu par la base (migrations 0050 et 0054), pas par le
    // modele : une boucle coute de l argent a chaque tour, et l IA n est
    // jamais le verrou (section 20).
    if (
      typeof prep.tours === "number" &&
      prep.tours > TOURS_MAX_AGENDA
    ) {
      return {
        result:
          "Vous avez déjà consulté l'agenda plusieurs fois pendant cet appel. " +
          "N'appelez plus check_availability. Demandez au client quels jours et " +
          "quelles heures l'arrangeraient, enregistrez sa demande avec create_lead, " +
          "et dites-lui que le professionnel le rappellera pour fixer l'heure.",
      };
    }

    // Fraîcheur de l'agenda AVANT de proposer quoi que ce soit.
    //
    // Google ne doit JAMAIS faire attendre un appelant. Jusqu'à la 0.54.0,
    // cet outil appelait `ensureCalendarFresh` sans limite utile : le délai
    // par défaut était de six secondes, et six secondes de silence au
    // téléphone font raccrocher.
    //
    // Désormais la fraîcheur est déjà connue — elle vient de la requête
    // ci-dessus, sans aller-retour supplémentaire. On ne touche à Google que
    // si l'agenda est réellement périmé, et avec un budget court. La
    // synchronisation principale part au début de l'appel (route assistant,
    // 0.39.0), pendant que la phrase d'accueil se joue ; ceci n'est que le
    // filet.
    if (prep.agenda_connecte && !prep.agenda_frais) {
      const rattrapage = await ensureCalendarFresh(context.organizationId, {
        timeoutMs: BUDGET_SYNCHRO_PENDANT_APPEL_MS,
      });

      if (rattrapage.reason !== "SYNCED" && rattrapage.reason !== "FRESH") {
        // La consigne d'ARRÊTER compte autant que le message lui-même. Sans elle,
        // le modèle relance l'outil en boucle — observé 61 fois sur un seul appel :
        // il reçoit une réponse inutilisable et réessaie, ce qui allonge l'appel,
        // brûle des crédits et donne au client l'impression d'une machine bloquée.
        return {
          result:
            "Les disponibilités ne sont pas vérifiables en ce moment. " +
            "N'appelle plus check_availability pendant cet appel. Demande au client " +
            "quels jours et quelles heures l'arrangeraient, enregistre sa demande avec " +
            "create_lead, et dis-lui que le professionnel le rappellera pour confirmer.",
        };
      }
    }

    // La durée vient du SERVICE demandé, et c'est le serveur qui la lit.
    //
    // Un détartrage prend 45 minutes, une urgence 30, une couronne 60. Si
    // l'agenda est toujours interrogé avec la durée standard, un créneau de
    // 30 minutes est refusé parce qu'il n'en contient pas 60 — et le client
    // s'entend dire « je n'ai rien à 10 h » alors que son soin y tiendrait.
    //
    // La durée n'est pas demandée au modèle : il la devinerait. Il nomme le
    // service, le serveur lit la durée en base. Le modèle ne calcule jamais
    // une vérité métier (section 62).
    //
    // La correspondance reste ici, en TypeScript, et n'est pas descendue en
    // SQL avec le reste : la recopier créerait deux règles qui divergent le
    // jour où l'une change. La base rend les faits, le serveur rapproche.
    const serviceDemande = texte(args, "service");
    let duree =
      typeof args.duration_minutes === "number" && args.duration_minutes > 0
        ? Math.min(Math.round(args.duration_minutes), 480)
        : null;
    let serviceRetenu: string | null = null;

    if (serviceDemande) {
      const services = prep.services ?? [];

      const trouve =
        services.find(
          (s) => comparable(String(s.name)) === comparable(serviceDemande),
        ) ??
        services.find((s) =>
          comparable(String(s.name)).includes(comparable(serviceDemande)),
        );

      if (trouve?.duration_minutes) {
        duree = Math.min(Math.round(Number(trouve.duration_minutes)), 480);
        serviceRetenu = String(trouve.name);
      }
    }

    const { data, error } = await admin.rpc("available_slots", {
      org_id: context.organizationId,
      jour: date,
      duree_min: duree,
      intervenant: null,
    });

    if (error) {
      return {
        error:
          "Impossible de consulter l'agenda. N'appelle plus check_availability pendant " +
          "cet appel. Prends les coordonnées du client avec save_caller_details, " +
          "enregistre sa demande avec create_lead, et dis-lui que le professionnel " +
          "le rappellera.",
      };
    }

    const creneaux = ((data ?? []) as { creneau: string }[]).map(
      (ligne) => ligne.creneau,
    );

    if (creneaux.length === 0) {
      return {
        result:
          `Aucun créneau libre le ${jourParle(`${date}T12:00:00Z`, timezone)}. ` +
          "Propose un autre jour au client, puis rappelle cet outil avec cette " +
          "nouvelle date. Ne rappelle jamais cet outil avec la même date.",
      };
    }

    const jourDit = jourParle(`${date}T12:00:00Z`, timezone);

    // Le client a nommé une heure.
    //
    // Sans ce chemin, Zeli ne connaît que les trois créneaux annoncés plus
    // haut et refuse tout le reste de mémoire. Observé en production : un
    // client demande 10 h, Zeli répond « pas disponible » alors que l'agenda
    // était libre, et le rendez-vous est perdu. Elle ne mentait pas — elle
    // n'avait jamais vu les autres créneaux.
    const voulue = heureDemandee(args.preferred_time);
    if (voulue) {
      const exact = creneaux.find(
        (iso) => heureParlee(iso, timezone) === voulue,
      );

      if (exact) {
        return {
          result:
            `${heureEnMots(voulue)} est libre le ${jourDit}. Confirmez cette heure au client, ` +
            "puis créez le rendez-vous.",
        };
      }

      const proches = plusProches(creneaux, voulue, timezone, 2).map((iso) =>
        heureEnMots(heureParlee(iso, timezone)),
      );

      return {
        result:
          `${heureEnMots(voulue)} n'est pas libre le ${jourDit}. ` +
          (proches.length
            ? `Le plus proche est ${proches.join(", puis ")}. Proposez-le au client.`
            : "Aucun autre créneau ce jour-là. Proposez un autre jour."),
      };
    }

    // La liste ENTIÈRE des heures libres, et non un échantillon.
    //
    // Deux tentatives ont échoué avant celle-ci, et c'est la raison du
    // changement d'approche.
    //
    // D'abord l'outil annonçait trois horaires. Appel du 7 décembre 2026 :
    // « Créneaux disponibles : 10:30, 14:30, 16:00 », la cliente demande 9 h,
    // Zeli répond « 9 h n'est pas disponible » — alors qu'elle n'avait
    // simplement jamais vu les autres créneaux.
    //
    // On a donc ajouté le nombre, le premier, le dernier, la mention
    // « cette liste n'est PAS complète » et la consigne de rappeler l'outil
    // avec `preferred_time`. Puis la même consigne dans le prompt système.
    //
    // Appel du 8 décembre 2026, prompt vérifié, consigne bien présente : le
    // modèle a appelé `check_availability` trois fois SANS `preferred_time`,
    // et a répondu « je n'ai pas de créneau libre précisément à 10 h » alors
    // que l'agenda avait trente-trois créneaux ce jour-là.
    //
    // La leçon n'est pas qu'il faut mieux écrire la consigne. C'est qu'une
    // règle métier ne doit pas reposer sur l'obéissance du modèle
    // (section 62). Un jour de travail découpé au quart d'heure fait une
    // cinquantaine d'horaires au plus, soit quelques centaines de
    // caractères : il n'y a aucune raison de les cacher.
    //
    // Le modèle ne peut plus se tromper sur ce qu'il n'a pas vu, parce qu'il
    // voit tout. `preferred_time` reste utile et reste en place, mais plus
    // rien n'en dépend.
    const toutes = creneaux.map((iso) => heureEnMots(heureParlee(iso, timezone)));
    const premier = toutes[0] as string;
    const dernier = toutes[toutes.length - 1] as string;
    const complete = toutes.length <= HORAIRES_MAX_ENONCES;

    const entete =
      `${creneaux.length} créneau${creneaux.length > 1 ? "x" : ""} libre${creneaux.length > 1 ? "s" : ""} le ${jourDit}` +
      (serviceRetenu
        ? ` pour « ${serviceRetenu} » (${duree} minutes). `
        : duree
          ? ` pour ${duree} minutes. `
          : ". ");

    // Au-delà de la limite, la liste entière deviendrait illisible. On revient
    // alors à un échantillon — mais en le DISANT, pour que le modèle sache
    // qu'il lui manque quelque chose.
    if (!complete) {
      const proposes = repartir(creneaux, 3).map((iso) =>
        heureEnMots(heureParlee(iso, timezone)),
      );

      return {
        result:
          entete +
          `Le premier est ${premier}, le dernier ${dernier}. ` +
          `Rien n'est libre avant ${premier} ce jour-là. ` +
          `Exemples à proposer : ${proposes.join(", ")}. ` +
          "Proposez-en un ou deux, jamais la liste entière. " +
          "Cette liste n'est PAS complète : pour toute autre heure demandée par " +
          "le client, rappelez cet outil avec preferred_time au lieu de refuser.",
      };
    }

    return {
      result:
        entete +
        `Liste complète des heures libres : ${toutes.join(", ")}. ` +
        "Cette liste est COMPLÈTE : une heure qui y figure est libre, une heure " +
        "qui n'y figure pas n'est pas libre. Ne refuse jamais une heure de cette " +
        "liste, et n'en invente aucune autre. " +
        `Propose-en une ou deux au client, jamais la liste entière. Commence par ${premier} ` +
        "si le client veut au plus tôt.",
    };
  },
};

/**
 * get_business_information — ce que Zeli a le droit de dire de l'entreprise.
 *
 * Elle ne récite que ce que le professionnel a saisi. Rien n'est déduit, rien
 * n'est calculé (section 9).
 */
const getBusinessInformation: ZeliToolType = {
  definition: {
    name: "get_business_information",
    description:
      "Donne les informations vérifiées de l'entreprise : services proposés, indications " +
      "de prix, zone d'intervention. À utiliser dès qu'un client pose une question sur " +
      "l'activité. Ne jamais répondre de mémoire.",
    parameters: {
      type: "object",
      properties: {
        topic: {
          type: "string",
          enum: ["services", "zone", "horaires", "autre"],
          description:
            "Sujet de la question du client. « autre » pour tout ce qui ne rentre pas " +
            "dans les trois premiers : conditions, matériel, déplacement, garantie.",
        },
        question: {
          type: "string",
          description:
            "La question du client, dans ses mots. Sert à retrouver la réponse que le " +
            "professionnel a préparée.",
        },
      },
      required: ["topic"],
    },
  },

  async handler(args, context) {
    const admin = createAdminClient();
    const topic = typeof args.topic === "string" ? args.topic : "services";

    // Les connaissances saisies par le professionnel passent avant tout le
    // reste (section 9). C'est le seul moyen qu'il a de corriger Zeli, et
    // jusqu'ici l'écran « Connaissances » existait sans que rien de ce qu'on
    // y écrivait n'atteigne un appel.
    const connue = await reponsePreparee(
      context.organizationId,
      texte(args, "question"),
      topic,
    );
    if (connue) return { result: connue };

    if (topic === "autre") {
      return {
        result:
          "Cette question n'a pas de réponse préparée. Dites au client que vous " +
          "transmettez la question au professionnel, et notez-la avec create_lead ou " +
          "create_task. N'inventez rien.",
      };
    }

    if (topic === "services") {
      const { data } = await admin
        .from("services")
        .select("name, duration_minutes, price_indication, is_urgent")
        .eq("organization_id", context.organizationId)
        .eq("is_active", true)
        .order("sort_order");

      const services = (data ?? []) as {
        name: string;
        duration_minutes: number | null;
        price_indication: string | null;
        is_urgent: boolean;
      }[];

      if (services.length === 0) {
        return {
          result:
            "Aucun service n'est enregistré. Prenez la demande du client et transmettez-la.",
        };
      }

      return {
        result: services
          .map((service) => {
            // Le tarif est un texte saisi par le professionnel. Zeli le
            // répète tel quel et ne calcule jamais un prix.
            const prix = service.price_indication
              ? ` — tarif annoncé : ${service.price_indication}`
              : " — aucun tarif communiqué, dites que le professionnel établira un devis";
            // La durée était lue en base puis jetée. Le modèle ne pouvait donc
            // pas savoir qu'un détartrage prend plus de temps qu'une urgence,
            // et interrogeait l'agenda avec la durée standard pour tout.
            const minutes = service.duration_minutes
              ? ` — ${service.duration_minutes} minutes`
              : "";
            return `${service.name}${minutes}${prix}${service.is_urgent ? " (traité en urgence)" : ""}`;
          })
          .join(" ; "),
      };
    }

    if (topic === "zone") {
      const { data } = await admin
        .from("business_profiles")
        .select("service_area_description, service_area_radius_km, city")
        .eq("organization_id", context.organizationId)
        .maybeSingle();

      const description = data?.service_area_description as string | null;
      const rayon = data?.service_area_radius_km as number | null;

      if (!description && !rayon) {
        return {
          result:
            "La zone d'intervention n'est pas renseignée. Demandez l'adresse du client et " +
            "dites que le professionnel confirmera s'il se déplace.",
        };
      }

      return {
        result:
          description ??
          `Interventions dans un rayon d'environ ${rayon} kilomètres autour de ${data?.city ?? "l'entreprise"}.`,
      };
    }

    const { data } = await admin
      .from("business_hours")
      .select("weekday, is_open, opens_at, closes_at")
      .eq("organization_id", context.organizationId)
      .is("member_id", null)
      .order("weekday");

    const jours = [
      "lundi",
      "mardi",
      "mercredi",
      "jeudi",
      "vendredi",
      "samedi",
      "dimanche",
    ];
    const ouverts = (
      (data ?? []) as {
        weekday: number;
        is_open: boolean;
        opens_at: string | null;
        closes_at: string | null;
      }[]
    )
      .filter((ligne) => ligne.is_open)
      .map(
        (ligne) =>
          `${jours[ligne.weekday - 1]} de ${ligne.opens_at?.slice(0, 5)} à ${ligne.closes_at?.slice(0, 5)}`,
      );

    return {
      result:
        ouverts.length > 0
          ? `Horaires : ${ouverts.join(", ")}.`
          : "Les horaires ne sont pas renseignés. Prenez la demande et transmettez-la.",
    };
  },
};

export const SOPHIE_TOOLS: readonly ZeliToolType[] = [
  checkAvailability,
  getBusinessInformation,
  ...CRM_TOOLS,
];

export function findTool(name: string): ZeliToolType | undefined {
  return SOPHIE_TOOLS.find((tool) => tool.definition.name === name);
}

export function toolDefinitions(): VoiceToolDefinition[] {
  return SOPHIE_TOOLS.map((tool) => tool.definition);
}

/** Répartit `n` éléments sur toute l'étendue plutôt que de prendre les premiers. */
/**
 * L'heure nommée par le client, ramenée à « HH:MM ».
 *
 * Le modèle transmet ce qu'il a entendu : « 10h », « 10:00 », « 10 h 00 ».
 * Tout ce qui n'est pas une heure valide est ignoré plutôt que deviné — une
 * heure inventée ferait refuser un créneau libre.
 */
function heureDemandee(brut: unknown): string | null {
  if (typeof brut !== "string") return null;

  const trouve = brut
    .replace(/\s/g, "")
    .match(/^(\d{1,2})(?:[h:.](\d{2}))?h?$/i);
  if (!trouve) return null;

  const heures = Number(trouve[1]);
  const minutes = Number(trouve[2] ?? "0");
  if (heures > 23 || minutes > 59) return null;

  return `${String(heures).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/** Les créneaux les plus proches d'une heure demandée. */
function plusProches(
  creneaux: string[],
  voulue: string,
  timezone: string,
  combien: number,
): string[] {
  const minutes = (hhmm: string) => {
    const [h, m] = hhmm.split(":").map(Number);
    return (h ?? 0) * 60 + (m ?? 0);
  };
  const cible = minutes(voulue);

  return [...creneaux]
    .sort(
      (a, b) =>
        Math.abs(minutes(heureParlee(a, timezone)) - cible) -
        Math.abs(minutes(heureParlee(b, timezone)) - cible),
    )
    .slice(0, combien);
}

function repartir<T>(items: T[], n: number): T[] {
  if (items.length <= n) return items;
  const pas = (items.length - 1) / (n - 1);
  return Array.from({ length: n }, (_, i) => items[Math.round(i * pas)] as T);
}

/**
 * Retrouve une réponse préparée par le professionnel.
 *
 * Recherche volontairement simple : les mots de la question contre la question
 * enregistrée et sa réponse. Pas de recherche sémantique, pas de modèle — ce
 * que Zeli dit doit venir d'une phrase écrite par un humain, et la
 * correspondance doit être explicable (section 9).
 *
 * Les consignes de comportement (`INSTRUCTION`) sont toujours jointes : elles
 * valent pour tout l'appel, pas seulement pour la question posée.
 */
async function reponsePreparee(
  organizationId: string,
  question: string | null,
  topic: string,
): Promise<string | null> {
  const admin = createAdminClient();

  const { data } = await admin
    .from("business_knowledge")
    .select("kind, question, answer")
    .eq("organization_id", organizationId)
    .eq("is_active", true)
    .order("sort_order")
    .limit(100);

  const entrees = (data ?? []) as {
    kind: string;
    question: string | null;
    answer: string;
  }[];
  if (entrees.length === 0) return null;

  const consignes = entrees
    .filter((e) => e.kind === "INSTRUCTION")
    .map((e) => e.answer);

  const mots = (question ?? "")
    .toLowerCase()
    .split(/[^a-zàâäéèêëîïôöùûüç0-9]+/i)
    .filter((mot) => mot.length > 3);

  const trouvees = mots.length
    ? entrees.filter((entree) => {
        if (entree.kind === "INSTRUCTION") return false;
        const texte = `${entree.question ?? ""} ${entree.answer}`.toLowerCase();
        return mots.some((mot) => texte.includes(mot));
      })
    : [];

  // Sans question exploitable, on ne renvoie que les consignes : deviner
  // laquelle des dix réponses préparées s'applique serait pire que rien.
  const reponses = trouvees.slice(0, 3).map((e) => e.answer);

  if (reponses.length === 0 && (consignes.length === 0 || topic !== "autre"))
    return null;

  return [...reponses, ...consignes].join(" ");
}
