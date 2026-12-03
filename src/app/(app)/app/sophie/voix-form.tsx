"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { InputMemoire } from "@/components/ui/champ-memoire";
import { Sheet } from "@/components/ui/sheet";
import { FOURNISSEURS_VOIX } from "@/lib/sophie/voix";
import { reglerVoix, type VoixState } from "./voix-actions";

export function FormulaireVoix({
  provider,
  voiceId,
}: {
  provider: string;
  voiceId: string | null;
}) {
  const [state, action, pending] = useActionState<VoixState, FormData>(
    reglerVoix,
    {},
  );
  const [choisi, setChoisi] = useState(provider);

  const connu = FOURNISSEURS_VOIX.find((f) => f.valeur === choisi);

  return (
    <Sheet>
      <form action={action} className="flex flex-col gap-4">
        <p className="font-display text-lg font-semibold">La voix de Zeli</p>

        <Field label="Fournisseur de la voix" htmlFor="provider">
          <select
            id="provider"
            name="provider"
            value={choisi}
            onChange={(e) => setChoisi(e.target.value)}
            className="min-h-12 w-full rounded-control border border-line bg-surface px-3"
          >
            {FOURNISSEURS_VOIX.map((f) => (
              <option key={f.valeur} value={f.valeur}>
                {f.libelle}
              </option>
            ))}
            {connu ? null : <option value={choisi}>{choisi}</option>}
          </select>
        </Field>

        {connu ? (
          <p className="-mt-2 text-sm text-ink-soft">{connu.detail}</p>
        ) : null}

        <Field label="Identifiant de la voix" htmlFor="voice_id">
          <InputMemoire
            id="voice_id"
            name="voice_id"
            valeurInitiale={voiceId ?? ""}
            maxLength={120}
            autoComplete="off"
            placeholder={
              choisi === "11labs" ? "Par exemple 21m00Tcm4TlvDq8ikWAM" : "fr-FR-DeniseNeural"
            }
          />
        </Field>

        <p className="text-sm leading-relaxed text-ink-soft">
          Laissez vide pour garder la voix réglée chez le fournisseur.
          L’identifiant n’a de sens que chez le fournisseur choisi juste
          au-dessus : les deux se changent ensemble.
        </p>

        {choisi === "11labs" ? (
          <p className="rounded-control bg-attention-soft px-3 py-2.5 text-sm leading-relaxed">
            Votre clé ElevenLabs doit être enregistrée chez le fournisseur
            vocal, dans ses réglages d’intégrations. Sans elle, il ne peut pas
            aller chercher votre voix clonée.
          </p>
        ) : null}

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
