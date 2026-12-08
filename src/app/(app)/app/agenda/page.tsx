import { requireOrganization } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";
import { Sheet, SectionTitle } from "@/components/ui/sheet";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { BoutonSynchro } from "./bouton-synchro";
import { BookingPanel } from "./booking-panel";
import { AppointmentActions } from "./appointment-actions";
import {
  APPOINTMENT_STATUS_LABELS,
  formatDay,
  formatTime,
  needsApproval,
  todayISO,
} from "@/lib/crm/agenda";
import { getCalendarState, calendarMessage } from "@/lib/crm/calendar-state";
import { ensureCalendarFresh } from "@/lib/providers/calendar/service";
import Link from "next/link";
import type { AppointmentRow } from "@/types/database";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";
export const metadata = { title: "Agenda — Zelicall" };

export default async function AgendaPage() {
  const { activeOrganization } = await requireOrganization();
  const supabase = await createServerSupabase();

  // La tâche planifiee ne tourne qu'une fois par jour sur Vercel Hobby
  // (ADR-024). On rafraîchit donc ici, au moment où l'affichage en dépend.
  // Ne lève jamais : un échec se traduit par un agenda marqué « périmé ».
  await ensureCalendarFresh(activeOrganization.organization_id);

  const maintenant = new Date().toISOString();
  const CHAMPS =
    "id, title, starts_at, ends_at, status, city, contact_id, external_sync_error";

  const dansQuinzeJours = new Date(
    Date.now() + 15 * 24 * 60 * 60 * 1000,
  ).toISOString();

  const [rdvRes, depassesRes, occupeRes, agendaRes] = await Promise.all([
    supabase
      .from("appointments")
      .select(CHAMPS)
      .eq("organization_id", activeOrganization.organization_id)
      .in("status", ["PENDING_APPROVAL", "CONFIRMED", "CHANGE_PROPOSED"])
      .gte("starts_at", maintenant)
      .order("starts_at")
      .limit(50),

    // Les rendez-vous que Zeli a pris et dont l'heure est passée sans que
    // personne ne les ait traités.
    //
    // L'accueil les comptait, l'agenda ne les montrait pas : « 1 rendez-vous
    // à valider » menait à « aucun rendez-vous à venir ». Les accorder n'a
    // plus de sens — le client n'a pas été reçu — mais les cacher est pire :
    // c'est un client perdu en silence.
    supabase
      .from("appointments")
      .select(CHAMPS)
      .eq("organization_id", activeOrganization.organization_id)
      .eq("status", "PENDING_APPROVAL")
      .lt("ends_at", maintenant)
      .order("starts_at", { ascending: false })
      .limit(20),

    // Les heures occupées dans l'agenda externe du professionnel.
    //
    // Elles ne sont pas des rendez-vous : personne ne les a pris dans
    // Zelicall, et il n'y a rien à accorder. Mais ce sont elles qui expliquent
    // pourquoi Zeli ne propose pas une heure. Sans elles à l'écran, un
    // professionnel qui voit sa journée vide ne comprend pas qu'on ait refusé
    // 9 h à son client.
    //
    // Seules les occupations « opaque » comptent : un événement auquel il a
    // répondu « non » ne l'occupe pas, et l'afficher serait trompeur.
    supabase
      .from("calendar_busy_blocks")
      .select("id, summary, starts_at, ends_at, is_all_day")
      .eq("organization_id", activeOrganization.organization_id)
      .eq("transparency", "opaque")
      .gte("ends_at", maintenant)
      .lt("starts_at", dansQuinzeJours)
      .order("starts_at")
      .limit(100),

    getCalendarState(activeOrganization.organization_id),
  ]);

  const rendezVous = (rdvRes.data ?? []) as (Pick<
    AppointmentRow,
    "id" | "title" | "starts_at" | "ends_at" | "status" | "city" | "contact_id"
  > & { external_sync_error: string | null })[];

  const depasses = (depassesRes.data ?? []) as typeof rendezVous;

  const occupations = (occupeRes.data ?? []) as {
    id: string;
    summary: string | null;
    starts_at: string;
    ends_at: string;
    is_all_day: boolean;
  }[];

  const calendrier = agendaRes;

  /**
   * Une ligne de la journée : un rendez-vous, ou une heure déjà prise
   * ailleurs.
   *
   * Les deux apparaissent dans la même colonne et dans l'ordre des heures,
   * parce que c'est ainsi que se vit une journée. Ce qui les distingue est
   * visible — couleur, étiquette, absence de boutons — mais elles ne sont pas
   * reléguées dans deux listes séparées, ce qui obligerait à les recoudre de
   * tête pour savoir si l'après-midi est libre.
   */
  type Ligne =
    | { genre: "rdv"; debut: string; rdv: (typeof rendezVous)[number] }
    | { genre: "occupe"; debut: string; bloc: (typeof occupations)[number] };

  const lignes: Ligne[] = [
    ...rendezVous.map((rdv) => ({
      genre: "rdv" as const,
      debut: rdv.starts_at,
      rdv,
    })),
    ...occupations.map((bloc) => ({
      genre: "occupe" as const,
      debut: bloc.starts_at,
      bloc,
    })),
  ].sort((a, b) => a.debut.localeCompare(b.debut));

  // Regroupement par jour : un artisan raisonne en journées, pas en liste.
  const parJour = new Map<string, Ligne[]>();
  for (const ligne of lignes) {
    const cle = formatDay(ligne.debut);
    parJour.set(cle, [...(parJour.get(cle) ?? []), ligne]);
  }

  return (
    <div className="flex flex-col gap-5">
      <SectionTitle>Agenda</SectionTitle>

      {calendrier.confidence !== "FRESH" ? (
        <Sheet tone="attention" className="flex flex-col gap-2">
          <p className="font-medium">
            {calendrier.confidence === "EXPIRED"
              ? "Autorisation Google expirée"
              : calendrier.connected
                ? "Synchronisation de l\u2019agenda en retard"
                : "Agenda Google non connecté"}
          </p>
          <p className="text-sm text-ink-soft">{calendarMessage(calendrier)}</p>
          <Link
            href="/app/plus"
            className="text-sm font-medium text-signal underline underline-offset-4"
          >
            {calendrier.confidence === "EXPIRED"
              ? "Reconnecter mon agenda"
              : calendrier.connected
                ? "Vérifier dans les paramètres"
                : "Connecter mon agenda"}
          </Link>
        </Sheet>
      ) : null}

      {/* La date de la dernière vérification, et de quoi la forcer.
          Un agenda qui paraît vide peut vouloir dire « rien n'est occupé » ou
          « la synchronisation s'est arrêtée il y a trois jours ». Les deux se
          ressemblent à l'écran et n'ont rien à voir. */}
      <BoutonSynchro derniere={calendrier.lastSyncedAt} />

      <BookingPanel
        defaultDay={todayISO()}
        organizationId={activeOrganization.organization_id}
      />

      <section>
        <SectionTitle>À venir</SectionTitle>
        {rdvRes.error ? (
          <ErrorState description="Vos rendez-vous n’ont pas pu être chargés." />
        ) : lignes.length === 0 ? (
          /* `lignes`, et non `rendezVous` : une journée sans rendez-vous mais
             pleine d'occupations venues de l'agenda externe n'est pas vide.
             La déclarer vide cacherait précisément ce qui explique pourquoi
             Zeli ne propose rien. */
          <EmptyState
            title="Aucun rendez-vous à venir"
            description="Réservez un créneau ci-dessus, ou attendez que Zeli en propose."
          />
        ) : (
          <div className="flex flex-col gap-4">
            {[...parJour.entries()].map(([jour, liste]) => (
              <div key={jour}>
                {/* Un en-tête de journée est un repère de structure, pas une
                    légende : il se lit avant les rendez-vous qu'il annonce. */}
                <h3 className="mb-2 flex items-center gap-3 font-display text-base font-semibold first-letter:uppercase">
                  {jour}
                  <span aria-hidden className="h-px flex-1 bg-line" />
                </h3>
                <ul className="flex flex-col gap-2">
                  {liste.map((ligne) =>
                    ligne.genre === "occupe" ? (
                      /* Une heure prise ailleurs. Rien à accorder, rien à
                         refuser : aucun bouton. L'intitulé vient de l'agenda
                         externe quand il y en a un, sinon on dit seulement
                         « Occupé » — le contenu des événements n'est pas
                         stocké, et on n'invente pas ce qu'on ignore. */
                      <li key={`occupe-${ligne.bloc.id}`}>
                        <div className="flex items-start gap-3.5 rounded-xl border border-dashed border-line px-4 py-3 text-ink-soft">
                          <span className="tabular shrink-0 text-lg font-semibold leading-tight">
                            {ligne.bloc.is_all_day
                              ? "—"
                              : formatTime(ligne.bloc.starts_at)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="font-medium">
                              {ligne.bloc.summary?.trim() || "Occupé"}
                            </p>
                            <p className="text-sm">
                              {ligne.bloc.is_all_day
                                ? "toute la journée"
                                : `jusqu’à ${formatTime(ligne.bloc.ends_at)}`}
                              {" · votre agenda Google"}
                            </p>
                          </div>
                          <Badge ton="neutre">Pris ailleurs</Badge>
                        </div>
                      </li>
                    ) : (
                      ((rdv) => (
                    <li key={rdv.id}>
                      <Sheet
                        tone={
                          needsApproval(rdv.status) ? "attention" : "neutral"
                        }
                        className="flex flex-col gap-2"
                      >
                        {/* L'heure mène la ligne. Un artisan lit sa journée
                            par heures — « 8 h chez Dupont » — et non par
                            intitulés d'intervention. */}
                        <div className="flex items-start gap-3.5">
                          <span className="tabular shrink-0 text-lg font-semibold leading-tight">
                            {formatTime(rdv.starts_at)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="font-medium">{rdv.title}</p>
                            <p className="text-sm text-ink-soft">
                              jusqu’à {formatTime(rdv.ends_at)}
                              {rdv.city ? ` · ${rdv.city}` : ""}
                            </p>
                          </div>
                          <Badge
                            ton={
                              needsApproval(rdv.status) ? "attention" : "neutre"
                            }
                          >
                            {APPOINTMENT_STATUS_LABELS[rdv.status]}
                          </Badge>
                        </div>
                        {rdv.external_sync_error ? (
                          <p className="text-sm text-attention">
                            Pas encore écrit dans votre agenda Google.
                          </p>
                        ) : null}
                        <AppointmentActions
                          appointmentId={rdv.id}
                          status={rdv.status}
                          syncError={Boolean(rdv.external_sync_error)}
                        />
                      </Sheet>
                    </li>
                      ))(ligne.rdv)
                    ),
                  )}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      {depasses.length > 0 ? (
        <section>
          <SectionTitle>Dépassés, jamais traités</SectionTitle>
          {/* Ces rendez-vous ne sont plus accordables : l'heure est passée et
              le client n'a pas été reçu. Les cacher serait pire que les
              montrer — ce sont des clients perdus en silence. L'accueil ne
              les compte plus (migration 0049), mais ils restent ici tant que
              personne ne les a refusés. */}
          <p className="mb-3 text-sm leading-relaxed text-ink-soft">
            Zeli avait pris {depasses.length === 1 ? "ce rendez-vous" : "ces rendez-vous"}{" "}
            provisoirement. L’heure est passée sans accord de votre part, donc
            le client n’a pas été reçu. Rappelez-le, puis refusez la demande
            pour qu’elle disparaisse d’ici.
          </p>
          <ul className="flex flex-col gap-2">
            {depasses.map((rdv) => (
              <li key={rdv.id}>
                <Sheet tone="urgent" className="flex flex-col gap-2">
                  <div className="flex items-start gap-3.5">
                    <span className="tabular shrink-0 text-lg font-semibold leading-tight">
                      {formatTime(rdv.starts_at)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{rdv.title}</p>
                      <p className="text-sm text-ink-soft">
                        {formatDay(rdv.starts_at)}
                        {rdv.city ? ` · ${rdv.city}` : ""}
                      </p>
                    </div>
                    <Badge ton="urgent">Dépassé</Badge>
                  </div>
                  <AppointmentActions
                    appointmentId={rdv.id}
                    status={rdv.status}
                    syncError={Boolean(rdv.external_sync_error)}
                  />
                </Sheet>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
