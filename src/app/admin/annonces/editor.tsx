"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { enregistrerAnnonce, type AnnonceState } from "./actions";

export interface LigneAnnonce {
  id: string;
  country_code: string;
  locale: string;
  body: string;
  is_legally_validated: boolean;
  validated_by: string | null;
  validated_at: string | null;
  validation_reference: string | null;
}

export function AnnonceEditor({ annonce }: { annonce: LigneAnnonce }) {
  const [state, action, pending] = useActionState<AnnonceState, FormData>(
    enregistrerAnnonce,
    {},
  );

  const [texte, setTexte] = useState(annonce.body);
  const [valide, setValide] = useState(annonce.is_legally_validated);
  const texteChange = texte.trim() !== annonce.body.trim();

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="id" value={annonce.id} />

      <Sheet tone={annonce.is_legally_validated ? "done" : "attention"}>
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-medium">
            {annonce.country_code} · {annonce.locale}
          </p>
          <p className="text-sm">
            {annonce.is_legally_validated ? "Validée" : "NON VALIDÉE"}
          </p>
        </div>

        {annonce.is_legally_validated ? (
          <p className="mt-1 text-sm text-ink-soft">
            Par {annonce.validated_by}, le{" "}
            {annonce.validated_at?.slice(0, 10)}
            {annonce.validation_reference
              ? ` · ${annonce.validation_reference}`
              : ""}
          </p>
        ) : (
          <p className="mt-1 text-sm text-ink-soft">
            Tant que ce texte n’est pas validé, aucun appel réel n’est
            enregistré dans ce pays. Les appels continuent normalement.
          </p>
        )}

        <label htmlFor={`body-${annonce.id}`} className="mt-3 block text-sm font-medium">
          Ce que l’appelant entend
        </label>
        <textarea
          id={`body-${annonce.id}`}
          name="body"
          rows={4}
          value={texte}
          onChange={(e) => setTexte(e.target.value)}
          className="mt-1 w-full rounded-control border border-line bg-surface p-3 text-sm"
        />
        <p className="mt-1 text-sm text-ink-soft">
          <code>{"{{organization}}"}</code> est remplacé par le nom de
          l’entreprise au moment de l’appel.
        </p>

        {texteChange && annonce.is_legally_validated ? (
          <p className="mt-3 text-sm font-medium">
            Vous avez modifié un texte validé. En enregistrant, la validation
            est retirée : ce n’est plus le texte qu’un juriste a lu.
          </p>
        ) : null}

        {/* La validation n'apparaît que si le texte n'a pas bougé. Cocher et
            réécrire dans le même geste produirait une validation portant sur
            un texte que personne n'a lu. */}
        {!texteChange ? (
          <div className="mt-4 border-t border-line pt-3">
            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                name="valide"
                checked={valide}
                onChange={(e) => setValide(e.target.checked)}
                className="mt-1 size-5 shrink-0"
              />
              <span className="text-sm">
                Ce texte a été validé pour ce pays par une personne compétente,
                et j’enregistre son nom ci-dessous.
              </span>
            </label>

            {valide ? (
              <div className="mt-3 flex flex-col gap-2">
                <input
                  name="validePar"
                  defaultValue={annonce.validated_by ?? ""}
                  placeholder="Qui a validé : cabinet, juriste, nom complet"
                  className="min-h-12 w-full rounded-control border border-line bg-surface px-3 text-sm"
                />
                <input
                  name="reference"
                  defaultValue={annonce.validation_reference ?? ""}
                  placeholder="Référence : avis du 12/01, numéro de dossier… (facultatif)"
                  className="min-h-12 w-full rounded-control border border-line bg-surface px-3 text-sm"
                />
                <p className="text-sm text-ink-soft">
                  La date est posée par le serveur, pas saisie ici.
                </p>
              </div>
            ) : null}
          </div>
        ) : null}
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

      <Button type="submit" loading={pending}>
        Enregistrer cette annonce
      </Button>
    </form>
  );
}
