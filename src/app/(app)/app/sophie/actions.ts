"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireOrganization } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { createServerSupabase } from "@/lib/supabase/server";
import { messageErreurBase } from "@/lib/db/erreurs";
import { estAdminPlateforme } from "@/lib/db/qui-voit";
import { repondAuTelephone } from "@/lib/sophie/reponse";

const schema = z
  .object({
    mode: z.enum(["OFF", "ALWAYS", "WHEN_UNAVAILABLE", "SCHEDULE"]),
    transfert: z.string().trim().max(30).optional(),
  })
  .refine((v) => v.mode !== "WHEN_UNAVAILABLE" || Boolean(v.transfert), {
    message:
      "Indiquez le numéro qui sonne avant Zeli, sinon elle ne saura pas quand prendre le relais.",
    path: ["transfert"],
  });

export interface ReponseState {
  error?: string;
  success?: string;
}

/**
 * Règle le moment où Zeli décroche — et donc si elle décroche.
 *
 * Les deux colonnes sont écrites ensemble. C'est le cœur de la correction :
 * `is_active` laissé à `false` pendant que `answer_mode` disait « toujours »
 * rendait Zeli muette sans qu'aucun écran ne le dise.
 */
export async function reglerReponse(
  _prev: ReponseState,
  formData: FormData,
): Promise<ReponseState> {
  const { activeOrganization: org } = await requireOrganization();

  if (!can(org.role, "sophie:configure")) {
    return { error: "Votre rôle ne permet pas de régler Zeli." };
  }

  const parsed = schema.safeParse({
    mode: formData.get("mode"),
    transfert: formData.get("transfert") ?? undefined,
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Réglage invalide.",
    };
  }

  const supabase = await createServerSupabase();
  const actif = repondAuTelephone(parsed.data.mode);

  // `upsert`, et non `update`.
  //
  // Une mise à jour qui ne trouve aucune ligne ne renvoie pas d'erreur : elle
  // réussit en ne faisant rien. L'écran annonçait donc « enregistré » et
  // revenait sur « Jamais » à chaque fois, sans que rien ne le dise.
  //
  // Une entreprise sans ligne de configuration est un cas normal : la ligne
  // naît au premier réglage, pas à l'inscription.
  const { data: ecrites, error } = await supabase
    .from("sophie_configurations")
    .upsert(
      {
        organization_id: org.organization_id,
        answer_mode: parsed.data.mode,
        is_active: actif,
        transfer_number: parsed.data.transfert || null,
      },
      { onConflict: "organization_id" },
    )
    .select("organization_id");

  if (error) {
    return {
      error: messageErreurBase(error, "Le réglage n’a pas pu être enregistré.", {
        pourAdmin: await estAdminPlateforme(),
      }),
    };
  }

  // Rien d'écrit, et pourtant aucune erreur : le dire, plutôt que mentir.
  if (!ecrites?.length) {
    return {
      error:
        "Le réglage n’a pas été enregistré, et la base n’a pas dit pourquoi. " +
        "Prévenez-nous : il n’y a rien à corriger de votre côté.",
    };
  }

  revalidatePath("/app/sophie");
  revalidatePath("/app");

  return {
    success: actif
      ? "Zeli décroche. Appelez votre numéro pour l’entendre."
      : "Zeli est en pause. Vos appels sonnent chez vous comme avant.",
  };
}
