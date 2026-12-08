"use client";

import { useState, useTransition } from "react";
import { synchroniserAgenda } from "./synchroniser";

/**
 * « Mettre à jour depuis Google », et la date de la dernière vérification.
 *
 * Sans cette ligne, un agenda qui paraît vide peut vouloir dire deux choses :
 * rien n'est occupé, ou la synchronisation s'est arrêtée il y a trois jours.
 * Les deux se ressemblent à l'écran et n'ont rien à voir.
 */
export function BoutonSynchro({ derniere }: { derniere: string | null }) {
  const [message, setMessage] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();

  function lancer() {
    setMessage(null);
    setErreur(null);
    demarrer(async () => {
      const r = await synchroniserAgenda();
      if (r.error) setErreur(r.error);
      else setMessage(r.success ?? "Agenda mis à jour.");
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span className="text-ink-soft">
        {derniere
          ? `Agenda Google vérifié ${quand(derniere)}.`
          : "Agenda Google jamais synchronisé."}
      </span>
      <button
        type="button"
        onClick={lancer}
        disabled={enCours}
        className="font-medium text-signal underline underline-offset-4 disabled:opacity-60"
      >
        {enCours ? "Vérification…" : "Mettre à jour maintenant"}
      </button>
      {message ? (
        <span role="status" className="text-signal">
          {message}
        </span>
      ) : null}
      {erreur ? (
        <span role="alert" className="text-urgent">
          {erreur}
        </span>
      ) : null}
    </div>
  );
}

/** « il y a 4 minutes », « hier à 10:46 ». Une date brute ne se lit pas. */
function quand(iso: string): string {
  const alors = new Date(iso);
  const minutes = Math.round((Date.now() - alors.getTime()) / 60_000);

  if (minutes < 1) return "à l’instant";
  if (minutes < 60) return `il y a ${minutes} minute${minutes > 1 ? "s" : ""}`;

  const heures = Math.round(minutes / 60);
  if (heures < 24) return `il y a ${heures} heure${heures > 1 ? "s" : ""}`;

  const jours = Math.round(heures / 24);
  return `il y a ${jours} jour${jours > 1 ? "s" : ""}`;
}
