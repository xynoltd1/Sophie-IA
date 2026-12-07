"use server";

import { revalidatePath } from "next/cache";
import { requireOrganization } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { createServerSupabase } from "@/lib/supabase/server";
import { messageErreurBase } from "@/lib/db/erreurs";
import { estAdminPlateforme } from "@/lib/db/qui-voit";

export interface NomState {
  error?: string;
  success?: string;
}

/**
 * Renommer l'entreprise.
 *
 * ## Pourquoi cet écran a dû être écrit
 *
 * Le nom ne se fixait qu'à la création du compte, par `create_organization`.
 * Aucun écran ne permettait de le corriger ensuite.
 *
 * Ce n'est pas un détail d'affichage : ce nom est **la première chose que Zeli
 * prononce au téléphone**. « Cabinet Martin, bonjour. » Une faute de frappe à
 * l'inscription s'entendait à chaque appel, sans aucun moyen de la réparer.
 */
export async function renommerEntreprise(
  _prev: NomState,
  formData: FormData,
): Promise<NomState> {
  const { activeOrganization: org } = await requireOrganization();

  if (!can(org.role, "organization:update")) {
    return { error: "Votre rôle ne permet pas de renommer l’entreprise." };
  }

  const nom = String(formData.get("nom") ?? "").trim();

  if (nom.length < 2) {
    return { error: "Le nom doit contenir au moins deux caractères." };
  }

  if (nom.length > 120) {
    return { error: "Le nom ne peut pas dépasser 120 caractères." };
  }

  const supabase = await createServerSupabase();

  // `.select()` après l'écriture : une mise à jour qui ne touche aucune ligne
  // réussit sans rien faire, et l'écran annoncerait un enregistrement qui n'a
  // pas eu lieu. Vu plusieurs fois sur ce projet.
  const { data: ecrites, error } = await supabase
    .from("organizations")
    .update({ name: nom })
    .eq("id", org.organization_id)
    .select("id");

  if (error) {
    return {
      error: messageErreurBase(error, "Le nom n’a pas pu être enregistré.", {
        pourAdmin: await estAdminPlateforme(),
      }),
    };
  }

  if (!ecrites?.length) {
    return {
      error:
        "Rien n’a été modifié. Votre rôle ne permet peut-être pas ce changement.",
    };
  }

  // Comment Zeli nomme le professionnel à l'oral.
  //
  // Vide, elle dit « le professionnel » — ce qu'elle a toujours dit, faute
  // d'avoir jamais reçu un nom. La fiche entreprise naît pendant
  // l'inscription : on la met à jour, on ne la crée pas ici.
  const appellation = String(formData.get("professionnel") ?? "").trim();

  if (appellation.length > 80) {
    return { error: "Cette appellation est trop longue." };
  }

  const { error: erreurProfil } = await supabase
    .from("business_profiles")
    .update({ professional_label: appellation || null })
    .eq("organization_id", org.organization_id);

  if (erreurProfil) {
    return {
      error: messageErreurBase(
        erreurProfil,
        "Le nom a été enregistré, mais pas la façon de vous nommer.",
        { pourAdmin: await estAdminPlateforme() },
      ),
    };
  }

  // Le nom se lit sur toutes les pages de l'application, et Zeli le prononce
  // au prochain appel : il ne doit rester en cache nulle part.
  revalidatePath("/app", "layout");

  return {
    success:
      `L’entreprise s’appelle maintenant « ${nom} ». ` +
      (appellation
        ? `Zeli dira « ${appellation} » en parlant de vous.`
        : "Faute d’appellation, Zeli dira « le professionnel ».") +
      " Dès le prochain appel.",
  };
}
