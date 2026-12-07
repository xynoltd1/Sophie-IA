import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { jobAutorise } from "@/lib/jobs/auth";
import { syncCalendar } from "@/lib/providers/calendar/service";
import { signalerErreurFournisseur } from "@/lib/platform/errors";
import { noterEchangeReussi } from "@/lib/platform/errors";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Synchronisation périodique des agendas.
 *
 * ## Ce qui rafraîchit réellement l'agenda, au 7 décembre 2026
 *
 * 1. Ce travail planifié, **une fois par jour**. Un compte Vercel Hobby
 *    n'autorise pas mieux : un déploiement portant une fréquence supérieure
 *    est refusé avant même la compilation (ADR-024).
 * 2. `ensureCalendarFresh`, au début de chaque appel (0.39.0), pendant que la
 *    phrase d'accueil se joue.
 *
 * Et c'est tout.
 *
 * ## Ce qui n'existe PAS, malgré les apparences
 *
 * `GoogleCalendarProvider.watch()` est écrit, et `calendar_connections` porte
 * une colonne `channel_expires_at`. On pourrait croire que Google prévient
 * l'application à chaque changement. **Rien n'appelle `watch()`, aucune route
 * ne reçoit ces notifications, et `channel_expires_at` n'est jamais écrite.**
 *
 * Une capacité à moitié construite est pire qu'une absence : elle se lit comme
 * une garantie. Tant que ces trois pièces manquent, l'agenda peut avoir
 * jusqu'à vingt-quatre heures de retard entre deux appels.
 *
 * ## La sortie, sans changer de forfait
 *
 * `JOB_RUNNER_SECRET` existe pour qu'un autre ordonnanceur appelle cette
 * adresse. `pg_cron` chez Supabase peut la déclencher toutes les quinze
 * minutes, gratuitement. Voir `docs/DEPLOYMENT.md`.
 *
 * Déclenché par Vercel Cron. Protégé par un secret partagé, sinon n'importe qui
 * pourrait le déclencher en boucle et épuiser le quota Google.
 */
export async function GET(request: NextRequest) {
  if (!jobAutorise(request.headers)) {
    return new NextResponse("non autorisé", { status: 401 });
  }

  const admin = createAdminClient();
  // Une heure, pas trente minutes : ce qui est juste « un peu » périmé sera
  // rafraîchi à la demande de toute façon. Ici on vise ce que personne ne
  // consulte.
  const seuil = new Date(Date.now() - 60 * 60 * 1000).toISOString();

  const { data: connexions } = await admin
    .from("calendar_connections")
    .select("organization_id, consecutive_failures")
    .eq("is_active", true)
    .or(`last_synced_at.is.null,last_synced_at.lt.${seuil}`)
    // Une connexion qui échoue systématiquement ne doit pas monopoliser le job.
    .lt("consecutive_failures", 10)
    .limit(50);

  const resultats = [];
  for (const connexion of connexions ?? []) {
    const resultat = await syncCalendar(connexion.organization_id as string);
    resultats.push({
      organization: connexion.organization_id,
      ok: resultat.ok,
    });

    // Un agenda qui ne se synchronise plus se voit d'abord ici : l'artisan,
    // lui, ne constate rien tant qu'il ne propose pas de créneau.
    if (resultat.ok) {
      await noterEchangeReussi("GOOGLE_CALENDAR", "syncCalendar");
    }

    if (!resultat.ok) {
      await signalerErreurFournisseur({
        provider: "GOOGLE_CALENDAR",
        operation: "syncCalendar",
        message: resultat.error ?? "synchronisation échouée",
        organizationId: connexion.organization_id as string,
      });
    }
  }

  return NextResponse.json({
    processed: resultats.length,
    failed: resultats.filter((r) => !r.ok).length,
  });
}
