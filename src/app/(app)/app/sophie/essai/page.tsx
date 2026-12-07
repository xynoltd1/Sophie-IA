import Link from "next/link";
import { redirect } from "next/navigation";
import { requireOrganization } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { SectionTitle } from "@/components/ui/sheet";
import { EssaiZeli } from "./essai-client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Essayer Zeli — Zelicall" };

/**
 * Essayer Zeli avant de la laisser décrocher.
 *
 * Un essai lancé depuis la console du fournisseur vocal ne passe par aucun
 * numéro : Zeli n'y a ni le nom de l'entreprise, ni celui du professionnel,
 * ni la date, ni l'agenda. Tout cela est attaché au numéro appelé.
 *
 * Une journée entière a été passée à essayer ainsi et à conclure, à chaque
 * fois, que les corrections ne marchaient pas. Elles marchaient. L'essai ne
 * pouvait rien prouver.
 *
 * Ici, les consignes viennent du serveur, par la même fonction qui répond à un
 * vrai appel. Ce qui s'entend est ce que les clients entendront.
 */
export default async function EssaiPage() {
  const { activeOrganization: org } = await requireOrganization();

  if (!can(org.role, "organization:update")) {
    redirect("/app/sophie");
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/app/sophie" className="text-sm text-ink-soft underline">
          ← Zeli
        </Link>
        <SectionTitle>Essayer Zeli</SectionTitle>
      </div>

      <EssaiZeli />
    </div>
  );
}
