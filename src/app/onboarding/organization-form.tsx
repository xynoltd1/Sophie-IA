"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { createOrganization, type OnboardingState } from "./actions";

const COUNTRIES = [
  { code: "BE", label: "Belgique" },
  { code: "FR", label: "France" },
];

export function OrganizationForm() {
  const [state, action, pending] = useActionState<OnboardingState, FormData>(
    createOrganization,
    {},
  );

  return (
    <form action={action} className="flex flex-col gap-5">
      {state.error ? (
        <p
          role="alert"
          className="rounded-control bg-urgent-soft px-4 py-3 text-sm text-ink"
        >
          {state.error}
        </p>
      ) : null}

      <Field
        label="Nom de l’entreprise"
        htmlFor="name"
        hint="C’est le nom que Zeli annoncera au téléphone."
        error={state.fieldErrors?.name}
      >
        <Input
          id="name"
          name="name"
          required
          autoComplete="organization"
          placeholder="Plomberie Dupont"
          invalid={Boolean(state.fieldErrors?.name)}
        />
      </Field>

      <Field
        label="Pays"
        htmlFor="countryCode"
        error={state.fieldErrors?.countryCode}
      >
        <select
          id="countryCode"
          name="countryCode"
          defaultValue="BE"
          className="min-h-12 w-full rounded-control border border-line bg-surface px-3.5 text-base text-ink"
        >
          {COUNTRIES.map((country) => (
            <option key={country.code} value={country.code}>
              {country.label}
            </option>
          ))}
        </select>
      </Field>

      {/* L'acceptation se fait en creant l'entreprise, et le texte est au-dessus
          du bouton — pas derriere un lien, pas dans un ecran separe.

          Pourquoi ici : jusqu'a l'ADR-062, l'artisan devait cocher une case
          dans un ecran qu'il ne trouvait pas, et sans cette case rien n'etait
          enregistre. Mesure du 10 decembre 2026 : cinquante appels en base,
          zero enregistrement. Le produit ne faisait pas ce pour quoi il etait
          achete, et personne ne savait pourquoi.

          Mais l'acceptation elle-meme ne disparait pas : `create_organization`
          en date la trace, et c'est cette date que `recording_allowed()` exige
          avant d'enregistrer quoi que ce soit. */}
      <p className="text-sm text-ink-soft">
        En créant votre entreprise, vous acceptez que les appels reçus par Zeli
        soient enregistrés et conservés 30 jours, puis supprimés
        automatiquement. Vous pourrez changer cette durée, ou couper
        l’enregistrement, dans Zeli → Enregistrement des appels.
      </p>

      <Button type="submit" size="lg" loading={pending}>
        Continuer
      </Button>
    </form>
  );
}
