import Link from "next/link";
import { redirect } from "next/navigation";
import { requireOrganization } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { createServerSupabase } from "@/lib/supabase/server";
import { SectionTitle, Sheet } from "@/components/ui/sheet";
import { FormulaireLieu } from "./form";
import { messageErreurBase } from "@/lib/db/erreurs";
import { estAdminPlateforme } from "@/lib/db/qui-voit";

export const dynamic = "force-dynamic";
export const metadata = { title: "Lieu des rendez-vous — Zelicall" };

/**
 * Où les rendez-vous ont lieu.
 *
 * Zeli demandait l'adresse à tout le monde, parce qu'aucun modèle de métier ne
 * disait où l'on se voit. Un cabinet dentaire s'est entendu demander où envoyer
 * le dentiste.
 *
 * Le métier propose, l'entreprise décide : un garagiste qui ne fait pas de
 * dépannage le change pour lui seul, sans que personne ne touche au métier.
 */
export default async function LieuPage() {
  const { activeOrganization: org } = await requireOrganization();

  if (!can(org.role, "organization:update")) {
    redirect("/app/reglages");
  }

  const supabase = await createServerSupabase();

  // Voir l'écran Zeli : une lecture qui échoue ne doit pas se déguiser en
  // valeurs par défaut.
  const { data: profil, error: erreurProfil } = await supabase
    .from("business_profiles")
    .select(
      "service_location, custom_profession_label, profession_templates(label, service_location)",
    )
    .eq("organization_id", org.organization_id)
    .maybeSingle();

  const modele = Array.isArray(profil?.profession_templates)
    ? profil?.profession_templates[0]
    : profil?.profession_templates;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <Link href="/app/reglages" className="text-sm text-ink-soft">
          ← Réglages
        </Link>
        <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight">
          Lieu des rendez-vous
        </h1>
      </div>

      <Sheet>
        <p className="text-sm leading-relaxed text-ink-soft">
          Ce réglage change ce que Zeli demande au téléphone. Si vous vous
          déplacez, elle demande l’adresse du client. Si le client vient chez
          vous, elle ne la demande jamais et donne votre adresse quand on la lui
          demande.
        </p>
      </Sheet>

      {erreurProfil ? (
        <Sheet tone="urgent">
          <p role="alert" className="text-sm leading-relaxed">
            {messageErreurBase(
              erreurProfil,
              "Ce réglage n’a pas pu être lu.",
              { pourAdmin: await estAdminPlateforme() },
            )}
          </p>
        </Sheet>
      ) : null}

      <SectionTitle>Votre choix</SectionTitle>

      <FormulaireLieu
        choix={profil?.service_location ?? null}
        lieuDuMetier={modele?.service_location ?? null}
        metier={modele?.label ?? profil?.custom_profession_label ?? null}
      />
    </div>
  );
}
