import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Essayer Zeli depuis l application, avec les vraies donnees.
 *
 * ## Le probleme resolu
 *
 * Un essai lance depuis la console du fournisseur vocal ne passe par aucun
 * numero. Zeli n y a ni le nom de l entreprise, ni celui du professionnel, ni
 * la date, ni l agenda : tout cela est attache au numero appele.
 *
 * Le 7 decembre 2026, une journee entiere a ete passee a essayer ainsi et a
 * conclure, a chaque fois, que les corrections ne marchaient pas. Elles
 * marchaient. L essai ne pouvait rien prouver.
 *
 * ## Les deux proprietes a tenir
 *
 * 1. L essai emprunte **le meme chemin** qu un vrai appel, sinon il ne prouve
 *    rien de plus qu avant.
 * 2. Le navigateur ne choisit pas l entreprise, sinon n importe qui ecoute
 *    les donnees de n importe qui.
 */
const ACTION = readFileSync(
  "src/app/(app)/app/sophie/essai/actions.ts",
  "utf8",
);
const CLIENT = readFileSync(
  "src/app/(app)/app/sophie/essai/essai-client.tsx",
  "utf8",
);
const SQL = readFileSync(
  "supabase/migrations/20261207220000_0052_sessions_essai.sql",
  "utf8",
);
const OUTILS = readFileSync("src/app/api/voice/tools/route.ts", "utf8");
const RUNTIME = readFileSync("src/lib/sophie/runtime.ts", "utf8");

describe("essai de Zeli depuis l application", () => {
  it("les consignes viennent de la fonction qui repond aux vrais appels", () => {
    // Pas une copie : la meme. Une seconde fonction finirait par diverger,
    // et l essai cesserait de prouver quoi que ce soit.
    expect(ACTION).toContain("reponseAssistant(assistantId, accueil)");
    expect(ACTION).toContain("accueilPourOrganisation");
  });

  it("le navigateur ne recoit qu un identifiant opaque", () => {
    // Il ne designe rien par lui-meme : seule la table le relie a une
    // organisation.
    expect(ACTION).toContain("metadata: { essaiId: session.id }");
    expect(ACTION).not.toMatch(/organizationId:\s*org\.organization_id,\s*\n\s*\}\s*,\s*\n\s*\};/);
  });

  it("la session est creee par le serveur, apres verification du role", () => {
    expect(ACTION).toContain('can(org.role, "organization:update")');
    expect(ACTION).toContain('.from("voice_test_sessions")');
    expect(ACTION).toContain("created_by: user.id");
  });

  it("la session expire", () => {
    // Un jeton qui traine n a aucune raison de rester valable.
    expect(SQL).toContain("expires_at");
    expect(SQL).toContain("now() + interval '30 minutes'");
    expect(SQL).toContain("s.expires_at > now()");
  });

  it("la table et la fonction sont reservees au serveur", () => {
    expect(SQL).toContain("enable row level security");
    expect(SQL).toContain(
      "revoke all on function public.organisation_de_l_essai(uuid) from anon",
    );
    expect(SQL).toContain(
      "grant execute on function public.organisation_de_l_essai(uuid) to service_role",
    );
  });

  it("les outils reconnaissent la session avant le recours ?org=", () => {
    const essai = OUTILS.indexOf('rpc("organisation_de_l_essai"');
    const url = OUTILS.indexOf('searchParams.get("org")');
    expect(essai).toBeGreaterThan(0);
    expect(essai).toBeLessThan(url);
  });

  it("le numero appele reste la premiere source", () => {
    const numero = OUTILS.indexOf('rpc("organization_for_number"');
    const essai = OUTILS.indexOf('rpc("organisation_de_l_essai"');
    expect(numero).toBeLessThan(essai);
  });

  it("Zeli s essaie meme quand elle est en pause", () => {
    // C est precisement le moment ou l on veut l entendre : avant de la
    // laisser repondre a de vrais clients (section 45).
    expect(RUNTIME).toContain("!options.pourEssai && (!ligne.sophie_active");
  });

  it("l appel se coupe quand on quitte l ecran", () => {
    // Un appel qui continuerait couterait de l argent et laisserait un micro
    // ouvert.
    expect(CLIENT).toContain("return () => {");
    expect(CLIENT).toContain("vapi.current?.stop()");
  });

  it("l assistant se cherche aux deux endroits, comme un vrai appel", () => {
    // Un seul assistant sert toutes les entreprises (ADR-021) : son
    // identifiant vit dans la configuration de la plateforme, et la colonne
    // de la ligne ne sert qu a en imposer un autre. Ne regarder que la
    // colonne affichait « aucun assistant rattache » alors que les vrais
    // appels fonctionnaient.
    expect(ACTION).toContain('reglages("voice"');
    expect(ACTION).toContain("accueil.assistantId?.trim() || String(config.assistant_id");
  });

  it("l ecran dit quoi faire quand la cle manque", () => {
    expect(ACTION).toContain("NEXT_PUBLIC_VOICE_PUBLIC_KEY");
    expect(ACTION).toContain("puis redéployez");
  });
});
