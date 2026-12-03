"use server";

import { revalidatePath } from "next/cache";
import { requireOrganization } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { createServerSupabase } from "@/lib/supabase/server";
import { messageErreurBase } from "@/lib/db/erreurs";
import { estAdminPlateforme } from "@/lib/db/qui-voit";
import { LIEUX } from "@/lib/sophie/lieu";

export interface LieuState {
  error?: string;
  success?: string;
}

export async function enregistrerLieu(
  _prev: LieuState,
  formData: FormData,
): Promise<LieuState> {
  const { activeOrganization: org } = await requireOrganization();

  if (!can(org.role, "organization:update")) {
    return { error: "Votre rôle ne permet pas de changer ce réglage." };
  }

  const brut = String(formData.get("lieu") ?? "");

  // « Comme mon métier » s'enregistre comme une absence, pas comme une valeur.
  // C'est ce qui permet à un modèle métier corrigé plus tard de profiter aux
  // entreprises qui n'ont rien décidé.
  const valeur = brut === "" ? null : brut;

  if (valeur !== null && !LIEUX.some((l) => l.valeur === valeur)) {
    return { error: "Choix inconnu." };
  }

  const supabase = await createServerSupabase();

  // La fiche entreprise naît pendant l'inscription et porte une contrainte sur
  // le métier : on ne la crée pas ici. Mais on vérifie que la mise à jour a
  // touché quelque chose — sans erreur, une mise à jour sur zéro ligne réussit
  // en ne faisant rien, et l'écran annonce un enregistrement qui n'a pas eu
  // lieu.
  const { data: ecrites, error } = await supabase
    .from("business_profiles")
    .update({ service_location: valeur })
    .eq("organization_id", org.organization_id)
    .select("organization_id");

  if (error) {
    return {
      error: messageErreurBase(error, "Le réglage n’a pas pu être enregistré.", {
        pourAdmin: await estAdminPlateforme(),
      }),
    };
  }

  if (!ecrites?.length) {
    return {
      error:
        "Le réglage n’a pas été enregistré : la fiche de votre entreprise est " +
        "introuvable. Terminez l’inscription, ou prévenez-nous.",
    };
  }

  revalidatePath("/app/reglages/lieu");

  return {
    success:
      valeur === null
        ? "Zeli suivra ce que dit votre métier."
        : "Enregistré. Zeli en tiendra compte dès le prochain appel.",
  };
}
