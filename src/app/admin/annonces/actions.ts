"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePlatformAdmin } from "@/lib/auth/platform";
import { createServerSupabase } from "@/lib/supabase/server";
import { journaliserAdmin } from "@/lib/platform/audit";

export interface AnnonceState {
  error?: string;
  success?: string;
}

const schema = z.object({
  id: z.string().uuid(),
  body: z
    .string()
    .trim()
    .min(20, "Le texte est trop court pour informer qui que ce soit.")
    .max(2000),
  valide: z.boolean(),
  validePar: z.string().trim().max(200).optional().default(""),
  reference: z.string().trim().max(300).optional().default(""),
});

/**
 * Enregistre un texte d'annonce, et éventuellement sa validation juridique.
 *
 * ## Pourquoi cet écran existe
 *
 * `recording_allowed()` refuse d'enregistrer un appel RÉEL tant que l'annonce
 * applicable au pays n'est pas marquée validée. C'est le dernier verrou avant
 * qu'un enregistrement parte, et il est au bon endroit.
 *
 * Mais jusqu'ici la table n'avait aucun écran : le seul moyen de lever ce
 * verrou était un UPDATE en SQL, sans trace et sans réflexion. Un acte
 * juridique fait par une commande anonyme.
 *
 * ## Les trois règles
 *
 * **1. Valider exige un nom.** La base l'impose déjà
 * (`recording_notice_validation_traceable`), et cet écran le demande en
 * clair : qui prend la responsabilité de ce texte. Pas « coché par quelqu'un,
 * un jour ».
 *
 * **2. La date n'est jamais saisie.** Elle est posée par le serveur au moment
 * où la case est cochée. Une date de validation qu'on peut taper n'est pas une
 * preuve.
 *
 * **3. Modifier le texte annule la validation.** C'est la règle qui compte le
 * plus. Un texte validé par un juriste, puis réécrit, n'est plus le texte
 * validé — et personne ne s'en apercevrait, puisque la case resterait cochée.
 * On la décoche, et il faut revalider.
 */
export async function enregistrerAnnonce(
  _prev: AnnonceState,
  formData: FormData,
): Promise<AnnonceState> {
  const { userId, email } = await requirePlatformAdmin();

  const parsed = schema.safeParse({
    id: formData.get("id"),
    body: formData.get("body"),
    valide: formData.get("valide") === "on",
    validePar: formData.get("validePar") ?? "",
    reference: formData.get("reference") ?? "",
  });

  if (!parsed.success) {
    return {
      error:
        parsed.error.issues[0]?.message ?? "Le texte n'a pas pu être enregistré.",
    };
  }

  const { id, body, valide, validePar, reference } = parsed.data;

  const supabase = await createServerSupabase();

  const { data: avant, error: lecture } = await supabase
    .from("recording_notice_templates")
    .select("body, is_legally_validated, country_code, locale")
    .eq("id", id)
    .maybeSingle();

  if (lecture || !avant) {
    return { error: "Ce modèle d'annonce est introuvable." };
  }

  const texteChange = (avant.body as string).trim() !== body;

  // Règle 3 : un texte modifié perd sa validation, même si la case reste
  // cochée dans le formulaire. Revalider est un geste volontaire.
  const resteValide = valide && !texteChange;

  if (resteValide && !validePar) {
    return {
      error:
        "Dites qui valide ce texte : un nom de cabinet ou de juriste. Sans cela, la validation n'engage personne.",
    };
  }

  if (valide && texteChange) {
    return {
      error:
        "Vous avez modifié le texte. Enregistrez-le d'abord — la validation est retirée — puis revalidez le nouveau texte.",
    };
  }

  const { data: ecrites, error } = await supabase
    .from("recording_notice_templates")
    .update({
      body,
      is_legally_validated: resteValide,
      validated_by: resteValide ? validePar : null,
      // Jamais saisie : posée par le serveur au moment où la case est cochée.
      validated_at: resteValide ? new Date().toISOString() : null,
      validation_reference: resteValide ? reference || null : null,
    })
    .eq("id", id)
    .select();

  if (error) {
    return { error: "Le texte n'a pas pu être enregistré. Réessayez." };
  }

  if (!ecrites?.length) {
    return {
      error:
        "Rien n'a été enregistré : ce modèle n'existe plus, ou vos droits ne le permettent pas.",
    };
  }

  // Un acte juridique se journalise. Qui, quand, sur quel pays, et dans quel
  // sens — on doit pouvoir répondre à ces questions des mois plus tard.
  await journaliserAdmin({
    actorUserId: userId,
    action: resteValide
      ? "RECORDING_NOTICE_VALIDATED"
      : avant.is_legally_validated
        ? "RECORDING_NOTICE_INVALIDATED"
        : "RECORDING_NOTICE_UPDATED",
    resourceType: "recording_notice_template",
    resourceId: id,
    details: {
      pays: avant.country_code,
      langue: avant.locale,
      texte_modifie: texteChange,
      valide_par: resteValide ? validePar : null,
      reference: resteValide ? reference || null : null,
      par: email,
    },
  });

  revalidatePath("/admin/annonces");

  return {
    success: resteValide
      ? `Annonce validée au nom de ${validePar}. Les appels réels peuvent être enregistrés dans ce pays.`
      : texteChange && avant.is_legally_validated
        ? "Texte enregistré. La validation a été retirée : revalidez le nouveau texte."
        : "Texte enregistré. Il n'est pas validé : aucun appel réel ne sera enregistré dans ce pays.",
  };
}
