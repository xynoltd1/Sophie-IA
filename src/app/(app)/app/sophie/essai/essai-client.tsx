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
 * Ce qu'une erreur dit d'elle-même, en une phrase lisible.
 *
 * Le fournisseur vocal renvoie tantôt une `Error`, tantôt une réponse HTTP,
 * tantôt un objet quelconque. Les afficher en « [object Object] » revient à
 * ne rien afficher.
 */
function raison(cause: unknown): string {
  if (!cause) return "raison non communiquée";
  if (typeof cause === "string") return cause;
  if (cause instanceof Error) return cause.message;

  const o = cause as { message?: unknown; error?: unknown; statusText?: unknown };
  for (const champ of [o.message, o.error, o.statusText]) {
    if (typeof champ === "string" && champ.trim()) return champ;
    if (champ && typeof champ === "object") {
      const m = (champ as { message?: unknown }).message;
      if (typeof m === "string" && m.trim()) return m;
    }
  }

  try {
    return JSON.stringify(cause).slice(0, 300);
  } catch {
    return "raison non communiquée";
  }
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

      // La vraie raison, telle que le fournisseur la donne.
      //
      // La première version affichait « la connexion a échoué, vérifiez la
      // clé et le micro » — une phrase qui n'apprend rien et laisse chercher
      // au hasard. Un message d'erreur qui cache la cause fait perdre plus de
      // temps qu'il n'en épargne.
      client.on("error", (erreurVapi: unknown) => {
        setErreur(`Le fournisseur vocal a refusé : ${raison(erreurVapi)}`);
        setEtat("repos");
      });

      // Cet événement porte l'étape exacte où la connexion a lâché.
      client.on("call-start-failed", (echec: unknown) => {
        const e = echec as { stage?: string; error?: string };
        setErreur(
          `L’appel n’a pas pu démarrer${e.stage ? ` (étape : ${e.stage})` : ""} : ${e.error ?? "raison non communiquée"}`,
        );
        setEtat("repos");
      });

      setEtat("connexion");
      await client.start(pret.assistantId, pret.overrides);
    } catch (cause) {
      setErreur(
        `L’essai n’a pas pu démarrer : ${raison(cause)}. Si votre navigateur a demandé l’accès au micro, autorisez-le puis réessayez.`,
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
