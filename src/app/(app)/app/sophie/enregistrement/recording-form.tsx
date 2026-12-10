"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { DUREES_CONSERVATION } from "@/lib/org/recording";
import { saveRecordingPolicy, type RecordingState } from "./actions";

export function RecordingForm({
  accepteInitial,
  enregistreInitial,
  retentionInitiale,
  modifiable,
}: {
  accepteInitial: boolean;
  enregistreInitial: boolean;
  retentionInitiale: number;
  modifiable: boolean;
}) {
  const [state, action, pending] = useActionState<RecordingState, FormData>(
    saveRecordingPolicy,
    {},
  );
  // Piloté par son propre état : React vide un formulaire après une action
  // serveur, et la durée saisie disparaîtrait à chaque échec.
  const [retention, setRetention] = useState(String(retentionInitiale));

  // L'acceptation commande l'activation : on ne peut pas cocher « conserver »
  // sans avoir accepté, et décocher l'acceptation éteint la conservation.
  const [accepte, setAccepte] = useState(accepteInitial);
  const [enregistrer, setEnregistrer] = useState(enregistreInitial);

  return (
    <form action={action} className="flex flex-col gap-4">
      <Sheet className="flex flex-col gap-4">
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            name="accepte"
            checked={accepte}
            disabled={!modifiable}
            onChange={(e) => {
              setAccepte(e.target.checked);
              if (!e.target.checked) setEnregistrer(false);
            }}
            className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-signal)]"
          />
          <span className="text-sm">
            J’ai lu ce qui précède. J’accepte d’être responsable des
            enregistrements conservés par mon entreprise, et de pouvoir les
            supprimer sur demande d’un client.
          </span>
        </label>

        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            name="enregistrer"
            checked={enregistrer}
            disabled={!modifiable || !accepte}
            onChange={(e) => setEnregistrer(e.target.checked)}
            className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-signal)]"
          />
          <span className="text-sm">
            Conserver l’enregistrement de mes appels dans mon espace privé.
            {!accepte ? (
              <span className="mt-1 block text-ink-soft">
                Acceptez d’abord le paragraphe ci-dessus.
              </span>
            ) : null}
          </span>
        </label>

        {/* Trois durées, chacune avec l'usage qui la justifie.
            Un champ libre laissait choisir un chiffre sans raison, et une
            durée ne se défend pas par elle-même : elle se défend par
            l'usage annoncé (ADR-062). */}
        <fieldset disabled={!modifiable}>
          <legend className="text-sm font-medium">
            Combien de temps garder les enregistrements
          </legend>

          <div className="mt-2 flex flex-col gap-2">
            {DUREES_CONSERVATION.map((choix) => (
              <label
                key={choix.jours}
                className={
                  Number(retention) === choix.jours
                    ? "flex items-start gap-3 rounded-control border-2 border-signal bg-surface p-3"
                    : "flex items-start gap-3 rounded-control border border-line bg-surface p-3"
                }
              >
                <input
                  type="radio"
                  name="retention"
                  value={choix.jours}
                  checked={Number(retention) === choix.jours}
                  onChange={() => setRetention(String(choix.jours))}
                  className="mt-1 size-5 shrink-0"
                />
                <span>
                  <span className="block font-medium">{choix.libelle}</span>
                  <span className="block text-sm text-ink-soft">
                    {choix.usage}
                  </span>
                </span>
              </label>
            ))}
          </div>

          <p className="mt-2 text-sm text-ink-soft">
            Passé ce délai, l’enregistrement est supprimé automatiquement. La
            transcription et le résumé restent : ils ont leur propre durée, dans
            « Conservation des données ».
          </p>
        </fieldset>
      </Sheet>

      {state.error ? (
        <Sheet tone="urgent">
          <p className="text-sm">{state.error}</p>
        </Sheet>
      ) : null}
      {state.success ? (
        <Sheet tone="neutral">
          <p className="text-sm">{state.success}</p>
        </Sheet>
      ) : null}

      {modifiable ? (
        <Button type="submit" size="lg" loading={pending}>
          Enregistrer ce réglage
        </Button>
      ) : (
        <p className="text-sm text-ink-soft">
          Seul le responsable de l’entreprise peut modifier ce réglage.
        </p>
      )}
    </form>
  );
}
