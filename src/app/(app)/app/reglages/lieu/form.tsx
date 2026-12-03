"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { LIEUX } from "@/lib/sophie/lieu";
import { enregistrerLieu, type LieuState } from "./actions";

export function FormulaireLieu({
  choix,
  lieuDuMetier,
  metier,
}: {
  choix: string | null;
  lieuDuMetier: string | null;
  metier: string | null;
}) {
  const [state, action, pending] = useActionState<LieuState, FormData>(
    enregistrerLieu,
    {},
  );
  const [valeur, setValeur] = useState(choix ?? "");

  const suivantMetier = LIEUX.find((l) => l.valeur === lieuDuMetier);

  return (
    <Sheet>
      <form action={action} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <label className="flex cursor-pointer gap-3 rounded-control border border-line p-3">
            <input
              type="radio"
              name="lieu"
              value=""
              checked={valeur === ""}
              onChange={() => setValeur("")}
              className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-signal)]"
            />
            <span className="min-w-0">
              <span className="block font-medium">Comme mon métier</span>
              <span className="block text-sm text-ink-soft">
                {suivantMetier
                  ? `Aujourd’hui : ${suivantMetier.libelle.toLowerCase()}.`
                  : "Le réglage par défaut de votre métier."}{" "}
                Si nous corrigeons le métier
                {metier ? ` « ${metier} »` : ""}, vous en profitez sans rien
                faire.
              </span>
            </span>
          </label>

          {LIEUX.map((option) => (
            <label
              key={option.valeur}
              className="flex cursor-pointer gap-3 rounded-control border border-line p-3"
            >
              <input
                type="radio"
                name="lieu"
                value={option.valeur}
                checked={valeur === option.valeur}
                onChange={() => setValeur(option.valeur)}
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
