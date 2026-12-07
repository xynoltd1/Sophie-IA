"use client";

import { useEffect, useRef, useState } from "react";
import Vapi from "@vapi-ai/web";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { preparerEssai } from "./actions";

type Etat = "repos" | "preparation" | "connexion" | "en_cours" | "fini";

interface Ligne {
  qui: "zeli" | "vous";
  texte: string;
}

/**
 * Essayer Zeli depuis l'application, avec les vraies données de l'entreprise.
 *
 * Tout ce que Zeli reçoit vient du serveur, par la même fonction qui répond à
 * un vrai appel. Le navigateur ne choisit rien : il reçoit des consignes
 * toutes faites et un identifiant d'essai opaque.
 */
export function EssaiZeli() {
  const [etat, setEtat] = useState<Etat>("repos");
  const [erreur, setErreur] = useState<string | null>(null);
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const vapi = useRef<Vapi | null>(null);

  // Un appel qui continuerait après la fermeture de l'écran coûterait de
  // l'argent et laisserait un micro ouvert.
  useEffect(() => {
    return () => {
      vapi.current?.stop();
      vapi.current = null;
    };
  }, []);

  async function demarrer() {
    setErreur(null);
    setLignes([]);
    setEtat("preparation");

    const pret = await preparerEssai();

    if (pret.error || !pret.clePublique || !pret.assistantId) {
      setErreur(pret.error ?? "L’essai n’a pas pu être préparé.");
      setEtat("repos");
      return;
    }

    try {
      const client = new Vapi(pret.clePublique);
      vapi.current = client;

      client.on("call-start", () => setEtat("en_cours"));
      client.on("call-end", () => setEtat("fini"));

      client.on("message", (message: unknown) => {
        const m = message as {
          type?: string;
          role?: string;
          transcriptType?: string;
          transcript?: string;
        };
        if (m.type !== "transcript" || m.transcriptType !== "final") return;
        setLignes((avant) => [
          ...avant,
          {
            qui: m.role === "assistant" ? "zeli" : "vous",
            texte: m.transcript ?? "",
          },
        ]);
      });

      client.on("error", () => {
        setErreur(
          "La connexion au fournisseur vocal a échoué. Vérifiez la clé publique et votre micro.",
        );
        setEtat("repos");
      });

      setEtat("connexion");
      await client.start(pret.assistantId, pret.overrides);
    } catch {
      setErreur(
        "L’essai n’a pas pu démarrer. Autorisez le micro dans votre navigateur, puis réessayez.",
      );
      setEtat("repos");
    }
  }

  function raccrocher() {
    vapi.current?.stop();
    setEtat("fini");
  }

  const occupe = etat === "preparation" || etat === "connexion";

  return (
    <div className="flex flex-col gap-4">
      <Sheet>
        <div className="flex flex-col gap-3">
          <p className="text-sm leading-relaxed text-ink-soft">
            Vous allez parler à Zeli depuis ce navigateur, avec les vraies
            données de votre entreprise : votre nom, vos services, votre
            agenda. C’est le même chemin qu’un vrai appel.
          </p>
          <p className="text-sm leading-relaxed text-ink-soft">
            L’appel est marqué comme essai. Il ne déclenche aucune alerte.
          </p>

          {etat === "en_cours" || etat === "connexion" ? (
            <Button type="button" variant="danger" onClick={raccrocher}>
              Raccrocher
            </Button>
          ) : (
            <Button type="button" onClick={demarrer} disabled={occupe}>
              {occupe ? "Connexion…" : "Appeler Zeli"}
            </Button>
          )}

          {etat === "connexion" ? (
            <p role="status" className="text-sm text-ink-soft">
              Autorisez le micro si votre navigateur le demande.
            </p>
          ) : null}

          {etat === "en_cours" ? (
            <p role="status" className="text-sm text-signal">
              En ligne. Parlez.
            </p>
          ) : null}

          {erreur ? (
            <p role="alert" className="text-sm text-urgent">
              {erreur}
            </p>
          ) : null}
        </div>
      </Sheet>

      {lignes.length > 0 ? (
        <Sheet>
          <h2 className="mb-3 font-display text-base font-semibold">
            Ce qui s’est dit
          </h2>
          <ul className="flex flex-col gap-2">
            {lignes.map((ligne, i) => (
              <li key={i} className="text-sm leading-relaxed">
                <span
                  className={
                    ligne.qui === "zeli"
                      ? "font-medium text-signal"
                      : "font-medium"
                  }
                >
                  {ligne.qui === "zeli" ? "Zeli" : "Vous"}
                </span>{" "}
                — {ligne.texte}
              </li>
            ))}
          </ul>
        </Sheet>
      ) : null}

      {etat === "fini" ? (
        <p className="text-sm text-ink-soft">
          Essai terminé. L’enregistrement, le résumé et la transcription
          arrivent dans <strong>Appels</strong> d’ici une minute.
        </p>
      ) : null}
    </div>
  );
}
