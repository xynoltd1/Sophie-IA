import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { reponseAssistant } from "@/lib/sophie/assistant-response";

/**
 * Le prompt du fournisseur vocal et le code doivent parler des memes variables.
 *
 * ## Le bug que ce test empeche
 *
 * Les mots que Zeli prononce vivaient a deux endroits : le depot, et une zone
 * de texte tapee a la main chez le fournisseur. Rien ne liait les deux. Le
 * serveur a envoye `lieuRendezVous` pendant des jours sans que le prompt s en
 * serve, et `langue` etait lue en base puis jetee.
 *
 * Une variable envoyee et jamais lue ne provoque aucune erreur : elle produit
 * seulement un comportement faux, qu on ne decouvre qu en appelant.
 */
const PROMPT = readFileSync("docs/VAPI_PROMPT.md", "utf8");

/** Le bloc a coller, pas les explications qui l entourent. */
const TEXTE = (() => {
  const blocs = PROMPT.split("```");
  const bloc = blocs.find((b) => b.includes("Tu es {{assistante}}"));
  if (!bloc) throw new Error("bloc du prompt introuvable dans docs/VAPI_PROMPT.md");
  // Les apostrophes typographiques et droites disent la meme chose. Comparer
  // sur leur difference ferait echouer un test pour un caractere invisible.
  return bloc.replace(/[\u2019\u02bc]/g, "'");
})();

/**
 * Le meme texte, sur une seule ligne.
 *
 * Une phrase coupee par un retour a la ligne reste la meme phrase. Chercher
 * « jamais qu'un rendez-vous » echouait parce que la coupure tombait au
 * milieu : un test qui depend de la largeur des lignes ne teste rien d utile.
 */
const SUITE = TEXTE.replace(/\s+/g, " ");

const ENVOYEES = Object.keys(
  reponseAssistant("asst_1", {
    premierMessage: "Martin Plomberie, bonjour.",
    accueil: "Martin Plomberie, bonjour.",
    annonce: null,
    entreprise: "Martin Plomberie",
    assistante: "Zeli",
    metier: "Plombier",
    comportement: null,
    consigneLieu: "Le professionnel se déplace chez l’appelant.",
    langue: "fr",
    aujourdhui: "lundi 7 décembre 2026 (2026-12-07)",
    professionnel: "le docteur Dizer",
    voiceId: null,
    voiceProvider: "azure",
  }).assistantOverrides.variableValues,
);

describe("prompt du fournisseur vocal", () => {
  it("chaque variable envoyee par le serveur est utilisee dans le prompt", () => {
    // `accueil` et `premierMessage` disent la meme chose par deux chemins :
    // l un sert de premiere phrase, l autre reste disponible. Seul
    // `premierMessage` doit apparaitre dans le texte.
    // `premierMessage` et `accueil` ne sont pas dans le prompt systeme : la
    // premiere phrase est prononcee par le champ « First Message » de
    // l assistant, qui porte `{{premierMessage}}`. Le prompt n a donc pas a
    // la redire — c est precisement ce qui produisait un double bonjour.
    const tolerees = new Set(["accueil", "premierMessage"]);
    for (const nom of ENVOYEES) {
      if (tolerees.has(nom)) continue;
      expect(TEXTE, `{{${nom}}} est envoyee mais absente du prompt`).toContain(
        `{{${nom}}}`,
      );
    }
  });

  it("chaque variable du prompt est reellement envoyee", () => {
    const utilisees = [...TEXTE.matchAll(/\{\{([a-zA-Z]+)\}\}/g)].map((m) => m[1]);
    expect(utilisees.length).toBeGreaterThan(5);
    for (const nom of new Set(utilisees)) {
      expect(ENVOYEES, `{{${nom}}} est dans le prompt mais jamais envoyee`).toContain(
        nom,
      );
    }
  });

  it("la premiere phrase vient du champ First Message, pas du prompt", () => {
    // Si un jour quelqu un remet la salutation dans le prompt, le double
    // bonjour revient. Le fichier dit ou elle vit.
    expect(PROMPT).toContain("First Message");
    // Le champ doit porter une phrase ecrite, pas la variable : sinon l essai
    // au navigateur reste muet.
    expect(PROMPT).toContain("doit contenir une phrase écrite en clair");
  });

  it("la langue est imposee, et le changement de langue interdit", () => {
    // La consigne ne doit PAS dependre de la variable seule : dans un essai au
    // navigateur elle vaut vide, et « reponds en » n est plus une consigne.
    // Le modele s est alors mis a dire les dates en anglais.
    expect(SUITE).toContain("en français, et en français uniquement");
    expect(SUITE).toContain("{{langue}}");
    expect(SUITE).toContain("jamais de langue");
    // Et les dates, explicitement.
    expect(SUITE).toContain("Jamais en anglais");
  });

  it("la date du jour est donnee, et le modele ne calcule pas de memoire", () => {
    // Appel reel du 2026-12-07 : faute de connaitre la date, le modele a
    // appele l agenda sur une date passee. Le serveur a refuse — il a eu
    // raison, une disponibilite ne s invente pas — mais le refus a coute un
    // aller-retour complet, et l appelante a entendu « je consulte
    // l agenda » deux fois.
    expect(SUITE).toContain("Nous sommes {{aujourdhui}}");
    expect(SUITE).toContain("jamais de mémoire");
    // Et le format attendu par les outils est dit, pas devine.
    expect(SUITE).toContain("AAAA-MM-JJ");
    expect(SUITE).toContain("toujours aujourd'hui ou plus tard");
  });

  it("une heure n est jamais refusee sans avoir ete verifiee", () => {
    // Appel reel du 2026-12-07 : l outil rend trois creneaux et precise, dans
    // sa reponse, qu il en existe peut-etre d autres et qu il faut le
    // rappeler avec `preferred_time`. Le modele a ignore cette phrase et
    // repondu « 9 h n est pas disponible » sans verifier.
    //
    // Une consigne placee dans la reponse d un outil n est qu une suggestion.
    // Une consigne placee dans le prompt est une regle.
    expect(SUITE).toContain("preferred_time");
    // Le service decide de la duree, et la duree decide des creneaux.
    expect(SUITE).toContain("Tu ne calcules jamais la durée");
    // Depuis la 0.55.0 l'outil dit lui-meme si sa liste est complete. Les
    // deux cas doivent etre dans le prompt : une liste complete fait loi, une
    // liste incomplete oblige a verifier avec preferred_time. Dire seulement
    // « la liste est incomplete » ferait refuser des heures libres.
    expect(SUITE).toContain("Cette liste est COMPLÈTE");
    expect(SUITE).toContain("Cette liste n'est PAS complète");
    expect(SUITE).toContain("tu ne refuses jamais une heure de mémoire");
    expect(SUITE).toContain("sans l'avoir vérifiée");
  });

  it("le professionnel est nomme, pas designe", () => {
    // Zeli disait « le professionnel vous rappellera » parce que rien dans la
    // base ne portait de nom (migration 0051). Au telephone, « le docteur
    // Dizer vous rappellera » rassure ; l autre sonne comme un serveur vocal.
    expect(SUITE).toContain("Le professionnel s'appelle : {{professionnel}}");
    // La consigne ne depend pas de la variable seule : dans un essai au
    // navigateur elle vaut vide, et « Tu dis . » n est plus une consigne.
    // Meme defaut que pour la langue, corrige en 0.40.0 et refait ici.
    expect(SUITE).toContain("Si la ligne au-dessus est vide");
    // Et la substitution vaut aussi pour ce que les outils lui repondent.
    expect(SUITE).toContain("Chaque fois qu'un outil te répond");
  });

  it("la premiere phrase n est pas dite deux fois", () => {
    // Le serveur envoie `firstMessage`. Un prompt qui demande aussi de saluer
    // produit « Bonjour… bonjour ». Vu en vrai.
    expect(SUITE).toContain("déjà été prononcée");
    expect(SUITE).toMatch(/PAS bonjour une deuxième fois/);
  });

  it("le lieu du rendez-vous est une consigne, pas une supposition", () => {
    expect(TEXTE).toContain("{{lieuRendezVous}}");
    expect(SUITE).toContain("même si l'appelant propose autre chose");
  });

  it("aucune verite metier n est laissee au modele", () => {
    expect(SUITE).toContain("n'inventes jamais un tarif");
    expect(SUITE).toContain("viennent de tes outils");
    // Et jamais d annonce de confirmation : seul le professionnel confirme.
    expect(SUITE).toContain("jamais qu'un rendez-vous est confirmé");
  });

  it("les outils nommes dans le prompt existent dans le code", async () => {
    const { SOPHIE_TOOLS } = await import("@/lib/sophie/tools");
    // Les noms d outils ET leurs parametres : le prompt cite les deux, et un
    // parametre invente serait aussi faux qu un outil invente.
    const connus = new Set<string>();
    for (const outil of SOPHIE_TOOLS) {
      connus.add(outil.definition.name);
      const schema = outil.definition.parameters as
        | { properties?: Record<string, unknown> }
        | undefined;
      for (const parametre of Object.keys(schema?.properties ?? {})) {
        connus.add(parametre);
      }
    }
    const cites = [...TEXTE.matchAll(/\b([a-z]+_[a-z_]+)\b/g)]
      .map((m) => m[1])
      .filter((n): n is string => typeof n === "string");
    const outils = cites.filter((n) => !n.startsWith("http"));
    expect(outils.length).toBeGreaterThan(4);
    for (const nom of new Set(outils)) {
      expect(
        connus,
        `le prompt cite ${nom}, qui n est ni un outil ni un parametre du code`,
      ).toContain(nom);
    }
  });
});

describe("ce que Zeli repond sur elle-meme", () => {
  it("elle dit qu elle est une assistante virtuelle, et ne transmet pas la question", () => {
    // Appel du 10 decembre 2026 : « tu as une IA ? ». Zeli a repondu « je n ai
    // pas d informations precises sur ce sujet », a appele
    // get_business_information, puis a cree une TACHE pour que le docteur
    // rappelle le client au sujet de l intelligence artificielle.
    //
    // La regle « quand tu ne sais pas, transmets » avait avale une question
    // dont elle connaissait la reponse. Une consigne qui porte sur l entreprise
    // doit dire qu elle porte sur l entreprise.
    expect(PROMPT).toContain("CE QUE TU ES");
    expect(PROMPT).toContain("tu es une assistante virtuelle");
    expect(PROMPT).toContain("ne crée jamais de tâche");
    expect(PROMPT).toContain("Cette règle ne porte que sur l'entreprise");
  });

  it("l ordre compte : ce qu elle est vient avant ce qu elle ignore", () => {
    expect(PROMPT.indexOf("CE QUE TU ES")).toBeGreaterThan(0);
    expect(PROMPT.indexOf("CE QUE TU ES")).toBeLessThan(
      PROMPT.indexOf("CE QUE TU NE SAIS PAS"),
    );
  });
});
