import { requirePlatformAdmin } from "@/lib/auth/platform";
import { createServerSupabase } from "@/lib/supabase/server";
import { Sheet } from "@/components/ui/sheet";
import { AnnonceEditor, type LigneAnnonce } from "./editor";

export const dynamic = "force-dynamic";
export const metadata = { title: "Annonces d'enregistrement — Plateforme" };

/**
 * Les textes lus à l'appelant avant un enregistrement (sections 42 et 13).
 *
 * `recording_allowed()` refuse d'enregistrer un appel RÉEL tant que l'annonce
 * du pays n'est pas marquée validée. C'est le dernier verrou avant qu'un
 * enregistrement parte, et il est au bon endroit : la Belgique et la France
 * n'ont pas le même régime, et un texte faux ne se rattrape pas après coup.
 *
 * Jusqu'ici la table n'avait aucun écran. Le seul moyen de lever ce verrou
 * était un UPDATE en SQL : un acte juridique posé par une commande anonyme.
 * Cet écran le remplace par un geste qui porte un nom et une date.
 */
export default async function AnnoncesPage() {
  await requirePlatformAdmin();
  const supabase = await createServerSupabase();

  const { data } = await supabase
    .from("recording_notice_templates")
    .select(
      "id, country_code, locale, body, is_legally_validated, validated_by, validated_at, validation_reference",
    )
    .eq("is_active", true)
    .order("country_code")
    .order("locale");

  const annonces = (data ?? []) as LigneAnnonce[];

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-xl font-semibold">Annonces d’enregistrement</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Ce que Zeli dit à l’appelant avant d’enregistrer. Un texte par pays et
          par langue.
        </p>
      </div>

      <Sheet>
        <p className="text-sm">
          Un texte non validé n’empêche aucun appel : Zeli répond normalement.
          Il empêche seulement de <strong>conserver l’audio</strong> des appels
          réels dans ce pays.
        </p>
        <p className="mt-2 text-sm text-ink-soft">
          Valider engage l’entreprise qui enregistre. La demande à faire à un
          juriste n’est pas « ce texte convient-il » mais{" "}
          <strong>« quelle est la version la plus courte qui soit en règle »</strong>{" "}
          : plus l’annonce est longue, plus l’appel ressemble à une notice.
        </p>
      </Sheet>

      {annonces.length === 0 ? (
        <Sheet tone="attention">
          <p className="text-sm">
            Aucun modèle actif. Aucun appel réel ne peut être enregistré.
          </p>
        </Sheet>
      ) : (
        annonces.map((annonce) => (
          <AnnonceEditor key={annonce.id} annonce={annonce} />
        ))
      )}
    </div>
  );
}
