import "server-only";

import { signalerErreurFournisseur } from "@/lib/platform/errors";

/**
 * Pourquoi une requête entrante a été refusée.
 *
 * ## Le défaut que ce fichier répare
 *
 * Les routes du fournisseur vocal rendaient 401 sans rien écrire nulle part.
 * Vu de l'extérieur, deux situations très différentes se ressemblaient :
 *
 * - une requête forgée, qu'il faut refuser sans bruit ;
 * - **notre propre secret absent ou différent du sien**, qui refuse tous les
 *   appels de tous les clients.
 *
 * Le second cas s'est produit en production. L'appelant entendait le message
 * d'erreur du fournisseur, en anglais, puis la ligne raccrochait. Et pendant
 * ce temps l'écran de santé affichait « Opérationnel », parce que le test
 * manuel n'exerce que la clé d'API — pas le secret des webhooks. Deux vérités
 * sur la même intégration, et celle qui comptait était invisible.
 *
 * Désormais chaque refus laisse une trace, et l'écran de santé passe « En
 * panne ». Le détail distingue les deux causes sans jamais écrire le secret.
 */
export async function consignerRefusWebhook(params: {
  operation: string;
  headers: Record<string, string>;
  cause: unknown;
  correlationId?: string | null;
}): Promise<void> {
  const manquant =
    params.cause instanceof Error &&
    params.cause.message.includes("VOICE_WEBHOOK_SECRET manquante");

  const presente = Object.keys(params.headers).some((nom) =>
    /^x-vapi-(secret|signature)$/i.test(nom),
  );

  const message = manquant
    ? "VOICE_WEBHOOK_SECRET absente de l’environnement : toutes les requêtes du " +
      "fournisseur sont refusées. À renseigner sur Vercel, puis redéployer."
    : presente
      ? "Le secret envoyé par le fournisseur ne correspond pas à " +
        "VOICE_WEBHOOK_SECRET. Un secret est bien arrivé : il est donc réglé " +
        "quelque part, mais pas avec la même valeur. Chez le fournisseur, le " +
        "numéro, l’assistant et CHAQUE outil ont leurs propres en-têtes — " +
        "l’oubli porte presque toujours sur les outils. Recopier la même " +
        "valeur partout depuis une seule source, puis redéployer."
      : "Requête sans secret ni signature : refusée.";

  await signalerErreurFournisseur({
    provider: "VOICE",
    operation: params.operation,
    message,
    correlationId: params.correlationId ?? null,
  });
}
