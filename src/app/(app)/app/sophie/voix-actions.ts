"use server";

import { revalidatePath } from "next/cache";
import { requireOrganization } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { createServerSupabase } from "@/lib/supabase/server";
import { messageErreurBase } from "@/lib/db/erreurs";
import { estAdminPlateforme } from "@/lib/db/qui-voit";
import { fournisseurVoix } from "@/lib/sophie/voix";

export interface VoixState {
  error?: string;
  success?: string;
}

/**
 * Règle la voix de Zeli.
 *
 * Le fournisseur et l'identifiant s'enregistrent ensemble, parce qu'ils ne
 * valent rien séparément. Changer l'un sans l'autre donnerait une voix par
 * défaut, silencieusement.
 */
export async function reglerVoix(
  _prev: VoixState,
  formData: FormData,
): Promise<VoixState> {
  const { activeOrganization: org } = await requireOrganization();

  if (!can(org.role, "sophie:configure")) {
    return { error: "Votre rôle ne permet pas de changer la voix." };
  }

  const provider = fournisseurVoix(formData.get("provider"));
  const identifiant = String(formData.get("voice_id") ?? "").trim();

  if (identifiant.length > 120) {
    return { error: "L’identifiant de voix est trop long." };
  }

  const supabase = await createServerSupabase();

  // Voir le commentaire de `reglerReponse` : une mise à jour qui ne trouve
  // aucune ligne réussit sans rien écrire.
  const { data: ecrites, error } = await supabase
    .from("sophie_configurations")
    .upsert(
      {
        organization_id: org.organization_id,
        voice_provider: provider,
        voice_id: identifiant || null,
      },
      { onConflict: "organization_id" },
    )
    .select("organization_id");

  if (error) {
    return {
      error: messageErreurBase(error, "La voix n’a pas pu être enregistrée.", {
        pourAdmin: await estAdminPlateforme(),
      }),
    };
  }

  if (!ecrites?.length) {
    return {
      error:
        "La voix n’a pas été enregistrée, et la base n’a pas dit pourquoi. " +
        "Prévenez-nous : il n’y a rien à corriger de votre côté.",
    };
  }

  revalidatePath("/app/sophie");

  return {
    success: identifiant
      ? "Voix enregistrée. Appelez votre numéro pour l’entendre."
      : "Zeli reprend la voix réglée chez le fournisseur.",
  };
}
