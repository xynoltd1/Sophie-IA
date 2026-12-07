"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { InputMemoire } from "@/components/ui/champ-memoire";
import { renommerEntreprise, type NomState } from "./actions";

/**
 * Le champ garde ce qui a été tapé.
 *
 * React 19 remet un formulaire à zéro après une action serveur. Sans un champ
 * qui tient sa propre valeur, une erreur de validation effacerait la saisie et
 * obligerait à tout retaper. `InputMemoire` existe pour cela.
 */
export function FormulaireNom({
  nom,
  professionnel,
}: {
  nom: string;
  professionnel: string;
}) {
  const [state, action, pending] = useActionState<NomState, FormData>(
    renommerEntreprise,
    {},
  );

  return (
    <Sheet>
      <form action={action} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <label htmlFor="nom" className="font-medium">
            Nom de l’entreprise
          </label>
          <InputMemoire
            id="nom"
            name="nom"
            valeurInitiale={nom}
            maxLength={120}
            required
            autoComplete="organization"
            className="w-full rounded-control border border-line bg-surface px-3 py-2.5 text-base"
          />
          <p className="text-sm text-ink-soft">
            C’est le nom que Zeli prononce en décrochant. Écrivez-le comme vous
            voulez l’entendre : « Cabinet dentaire Dizer », et non « dentiste ».
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="professionnel" className="font-medium">
            Comment Zeli vous appelle
          </label>
          <InputMemoire
            id="professionnel"
            name="professionnel"
            valeurInitiale={professionnel}
            maxLength={80}
            placeholder="le docteur Dizer"
            className="w-full rounded-control border border-line bg-surface px-3 py-2.5 text-base"
          />
          <p className="text-sm text-ink-soft">
            Elle le dit en parlant de vous : « le docteur Dizer vous
            rappellera ». Laissé vide, elle dira « le professionnel », ce qui
            sonne comme un serveur vocal.
          </p>
        </div>

        {state.error ? (
          <p role="alert" className="text-sm text-urgent">
            {state.error}
          </p>
        ) : null}

        {state.success ? (
          <p role="status" className="text-sm text-signal">
            {state.success}
          </p>
        ) : null}

        <Button type="submit" disabled={pending}>
          {pending ? "Enregistrement…" : "Enregistrer"}
        </Button>
      </form>
    </Sheet>
  );
}
