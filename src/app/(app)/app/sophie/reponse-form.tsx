"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { InputMemoire } from "@/components/ui/champ-memoire";
import { Sheet } from "@/components/ui/sheet";
import { MODES_REPONSE, type ModeReponse } from "@/lib/sophie/reponse";
import { reglerReponse, type ReponseState } from "./actions";

/**
 * Le seul interrupteur de Zeli.
 *
 * Il réunit « est-elle active » et « quand répond-elle » en une question, parce
 * que ce sont la même : « jamais » est la pause. Les séparer avait produit un
 * état où elle était réglée pour toujours répondre, et muette quand même.
 */
export function FormulaireReponse({
  mode,
  transfert,
}: {
  mode: ModeReponse;
  transfert: string | null;
}) {
  const [state, action, pending] = useActionState<ReponseState, FormData>(
    reglerReponse,
    {},
  );
  const [choisi, setChoisi] = useState<ModeReponse>(mode);

  return (
    <Sheet>
      <form action={action} className="flex flex-col gap-4">
        <p className="font-display text-lg font-semibold">
          Quand Zeli décroche
        </p>

        <div className="flex flex-col gap-2">
          {MODES_REPONSE.map((option) => (
            <label
              key={option.valeur}
              className="flex cursor-pointer gap-3 rounded-control border border-line p-3"
            >
              <input
                type="radio"
                name="mode"
                value={option.valeur}
                checked={choisi === option.valeur}
                onChange={() => setChoisi(option.valeur)}
                className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-signal)]"
              />
              <span className="min-w-0">
                <span className="block font-medium">{option.libelle}</span>
                <span className="block text-sm text-ink-soft">
                  {option.detail}
                </span>
              </span>
            </label>
          ))}
        </div>

        {choisi === "WHEN_UNAVAILABLE" ? (
          <Field label="Votre numéro, celui qui sonne en premier" htmlFor="transfert">
            <InputMemoire
              id="transfert"
              name="transfert"
              type="tel"
              valeurInitiale={transfert ?? ""}
              placeholder="+32 470 00 00 00"
            />
          </Field>
        ) : (
          <input type="hidden" name="transfert" value={transfert ?? ""} />
        )}

        {state.error ? (
          <p
            role="alert"
            className="rounded-control bg-urgent-soft px-3 py-2 text-sm"
          >
            {state.error}
          </p>
        ) : null}
        {state.success ? (
          <p className="rounded-control bg-signal-soft px-3 py-2 text-sm">
            {state.success}
          </p>
        ) : null}

        <div>
          <Button type="submit" loading={pending}>
            Enregistrer
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
