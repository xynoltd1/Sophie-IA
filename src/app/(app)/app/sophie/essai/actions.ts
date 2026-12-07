"use server";

import { requireOrganization } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { accueilPourOrganisation } from "@/lib/sophie/runtime";
import { reponseAssistant } from "@/lib/sophie/assistant-response";
import { reglages } from "@/lib/config/platform";

export interface EssaiPret {
  error?: string;
  clePublique?: string;
  assistantId?: string;
  essaiId?: string;
  /** Exactement ce qu'un vrai appel enverrait, plus l'identifiant d'essai. */
  overrides?: Record<string, unknown>;
}

/**
 * Préparer un essai de Zeli depuis l'application.
 *
 * ## Pourquoi cette action existe
 *
 * Un essai lancé depuis la console du fournisseur vocal ne passe par aucun
 * numéro. Zeli n'y a ni le nom de l'entreprise, ni celui du professionnel, ni
 * la date, ni l'agenda : tout cela est attaché au numéro appelé.
 *
 * Une journée entière a été passée à essayer ainsi et à conclure, à chaque
 * fois, que les corrections ne marchaient pas. Elles marchaient ; l'essai ne
 * pouvait rien prouver.
 *
 * ## Ce qui rend cet essai vrai
 *
 * Les consignes envoyées ici sont construites par `reponseAssistant`, la même
 * fonction qui répond au fournisseur quand un vrai appel arrive. Pas une
 * copie : la même. Un essai qui emprunterait un autre chemin finirait par en
 * diverger et cesserait de prouver quoi que ce soit.
 *
 * ## Ce qui empêche d'écouter une autre entreprise
 *
 * Le navigateur ne reçoit qu'un identifiant opaque, valable trente minutes.
 * Il ne désigne rien par lui-même : seule la table le relie à une
 * organisation, et c'est le serveur qui l'a créé, après avoir vérifié le
 * compte et le rôle.
 */
export async function preparerEssai(): Promise<EssaiPret> {
  const { activeOrganization: org, user } = await requireOrganization();

  if (!can(org.role, "organization:update")) {
    return { error: "Votre rôle ne permet pas de lancer un essai." };
  }

  const clePublique = process.env.NEXT_PUBLIC_VOICE_PUBLIC_KEY?.trim();
  if (!clePublique) {
    return {
      error:
        "La clé publique du fournisseur vocal n’est pas configurée. Ajoutez NEXT_PUBLIC_VOICE_PUBLIC_KEY sur Vercel, puis redéployez.",
    };
  }

  const accueil = await accueilPourOrganisation(org.organization_id);
  if (!accueil) {
    return {
      error:
        "Aucune ligne active n’est rattachée à cette entreprise, ou la configuration de Zeli est introuvable. C’est le numéro qui porte l’assistant chez le fournisseur.",
    };
  }

  // L'assistant se cherche aux DEUX endroits, exactement comme le fait la
  // route d'appel.
  //
  // Un seul assistant sert toutes les entreprises (ADR-021) : son identifiant
  // vit donc dans la configuration de la plateforme, et la colonne de la
  // ligne ne sert qu'à en imposer un autre. Ne regarder que la colonne
  // affichait « aucun assistant rattaché » alors que les vrais appels
  // fonctionnaient — l'essai mentait, encore.
  const config = await reglages("voice", {
    assistant_id: process.env.VOICE_ASSISTANT_ID?.trim() ?? "",
  });

  const assistantId =
    accueil.assistantId?.trim() || String(config.assistant_id ?? "").trim();

  if (!assistantId) {
    return {
      error:
        "Aucun assistant n’est déclaré, ni sur votre ligne ni dans la configuration de la plateforme. C’est la même chose qui empêcherait Zeli de décrocher au téléphone.",
    };
  }

  const admin = createAdminClient();
  const { data: session, error } = await admin
    .from("voice_test_sessions")
    .insert({ organization_id: org.organization_id, created_by: user.id })
    .select("id")
    .single();

  if (error || !session) {
    return { error: "L’essai n’a pas pu être préparé. Réessayez." };
  }

  const reponse = reponseAssistant(assistantId, accueil);

  return {
    clePublique,
    assistantId,
    essaiId: session.id as string,
    overrides: {
      ...reponse.assistantOverrides,
      // C'est cette ligne que les routes reconnaissent. Le navigateur peut la
      // changer : elle ne le mènera nulle part.
      metadata: { essaiId: session.id },
    },
  };
}
