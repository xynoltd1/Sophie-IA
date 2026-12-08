"use server";

import { revalidatePath } from "next/cache";
import { requireOrganization } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { ensureCalendarFresh } from "@/lib/providers/calendar/service";

export interface SynchroState {
  error?: string;
  success?: string;
}

/**
 * Mettre l'agenda à jour depuis Google, maintenant.
 *
 * ## Pourquoi ce bouton existe
 *
 * La synchronisation tourne une fois par jour (ADR-024 : un compte Vercel
 * Hobby n'autorise pas mieux) et au début de chaque appel. Entre les deux,
 * l'écran de l'agenda peut montrer des heures libres qui ne le sont plus.
 *
 * Le 8 décembre 2026, une matinée a été passée à chercher pourquoi les heures
 * de Google n'apparaissaient pas. Elles n'existaient pas : l'agenda Google
 * était vide. Mais rien à l'écran ne permettait de le savoir, ni de forcer
 * une vérification.
 *
 * Attendre le lendemain pour savoir si l'on a bien compris n'est pas une façon
 * de travailler.
 */
export async function synchroniserAgenda(): Promise<SynchroState> {
  const { activeOrganization: org } = await requireOrganization();

  if (!can(org.role, "organization:update")) {
    return { error: "Votre rôle ne permet pas de synchroniser l’agenda." };
  }

  try {
    await ensureCalendarFresh(org.organization_id, { force: true });
  } catch (cause) {
    // La vraie raison, pas une phrase passe-partout : c'est elle qui dit s'il
    // faut reconnecter Google ou attendre.
    return {
      error:
        cause instanceof Error
          ? `Google a refusé : ${cause.message}`
          : "La synchronisation a échoué, sans raison communiquée.",
    };
  }

  revalidatePath("/app/agenda");
  return { success: "Agenda mis à jour." };
}
