import Link from "next/link";
import { Sheet } from "@/components/ui/sheet";
import type { MyOrganizationRow } from "@/types/database";

/**
 * Le bandeau qui demande leur accord aux entreprises déjà créées.
 *
 * ## Pourquoi il existe
 *
 * Depuis l'ADR-062, une entreprise qui s'inscrit accepte les conditions
 * d'enregistrement en créant son compte, et `create_organization` en date la
 * trace. Les entreprises créées AVANT n'ont pas cette date, et aucune
 * migration ne la leur écrira : cette colonne porte un fait, « cette
 * entreprise a accepté, ce jour-là », et y mettre une date par migration
 * serait fabriquer une acceptation.
 *
 * Mais ne rien faire les laisserait exactement dans la situation qu'on vient
 * de corriger : un logiciel qui n'enregistre rien, sans dire pourquoi.
 * Constat du 10 décembre 2026 : cinquante appels en base, aucun audio, et
 * personne ne pouvait le deviner.
 *
 * Alors on demande. Une fois, en haut de l'écran, avec le lien vers le
 * réglage. L'artisan clique, la date s'écrit, le bandeau disparaît.
 *
 * ## Pourquoi seulement le responsable
 *
 * Accepter engage l'entreprise. Un employé ne peut pas le faire à sa place, et
 * lui montrer un bandeau qu'il ne peut pas résoudre serait du bruit.
 */
export function BandeauEnregistrement({ org }: { org: MyOrganizationRow }) {
  const dejaAccepte = org.recording_policy_accepted_at !== null;
  const responsable = org.role === "OWNER" || org.role === "ADMIN";

  if (dejaAccepte || !responsable) return null;

  return (
    <div className="mx-auto max-w-2xl px-4 pt-4">
      <Sheet tone="attention">
        <p className="font-medium">Les appels ne sont pas encore enregistrés.</p>
        <p className="mt-1 text-sm text-ink-soft">
          Zeli répond, mais aucun audio n’est conservé : il manque votre accord.
          Sans lui, vous ne pouvez pas réécouter ce qu’un client a dit.
        </p>
        <Link
          href="/app/sophie/enregistrement"
          className="mt-3 inline-flex min-h-12 items-center rounded-control bg-signal px-4 text-sm font-medium text-white"
        >
          Activer l’enregistrement
        </Link>
      </Sheet>
    </div>
  );
}
