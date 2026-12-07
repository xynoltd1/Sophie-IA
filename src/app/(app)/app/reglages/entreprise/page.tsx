import Link from "next/link";
import { redirect } from "next/navigation";
import { requireOrganization } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { SectionTitle } from "@/components/ui/sheet";
import { createServerSupabase } from "@/lib/supabase/server";
import { FormulaireNom } from "./form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Entreprise — Zelicall" };

/**
 * Le nom de l'entreprise.
 *
 * Il ne se fixait qu'à la création du compte : aucun écran ne permettait de le
 * corriger ensuite. Or c'est la première chose que Zeli prononce au téléphone.
 * Une faute de frappe à l'inscription s'entendait à chaque appel.
 */
export default async function EntreprisePage() {
  const { activeOrganization: org } = await requireOrganization();

  if (!can(org.role, "organization:update")) {
    redirect("/app/reglages");
  }

  const supabase = await createServerSupabase();
  const { data: profil } = await supabase
    .from("business_profiles")
    // erreur-ignoree-volontairement : seule l'appellation est lue, et son
    // absence laisse un champ vide — ce qui se voit — au lieu d'un faux
    // réglage, qui ne se voit pas.
    .select("professional_label")
    .eq("organization_id", org.organization_id)
    .maybeSingle();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/app/reglages" className="text-sm text-ink-soft underline">
          ← Réglages
        </Link>
        <SectionTitle>Entreprise</SectionTitle>
      </div>

      <FormulaireNom
        nom={org.name ?? ""}
        professionnel={profil?.professional_label ?? ""}
      />
    </div>
  );
}
