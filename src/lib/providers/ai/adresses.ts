/**
 * L'adresse de l'API de chaque fournisseur d'IA.
 *
 * ## Pourquoi ce fichier existe
 *
 * L'adresse était écrite à trois endroits qui ne disaient pas la même chose :
 * la valeur de secours du code pointait sur OpenAI, l'exemple affiché dans la
 * console pointait sur Mistral, et la base pouvait contenir une chaîne vide.
 *
 * Une chaîne vide l'emportait sur la valeur de secours — `reglages()` applique
 * son défaut quand la clé est absente, pas quand elle est vide. L'adresse
 * devenait donc « » et la requête partait sur « /chat/completions », une
 * adresse relative que `fetch` refuse : « Failed to parse URL ».
 *
 * Et même remplie par le défaut, elle aurait été fausse : une clé Mistral
 * envoyée chez OpenAI est refusée comme une clé invalide.
 *
 * Une seule table, lue par le moteur, par le test et par la console.
 */

export const ADRESSES_API: Record<string, string | undefined> = {
  mistral: "https://api.mistral.ai/v1",
  openai: "https://api.openai.com/v1",
};

export const MODELES_PAR_DEFAUT: Record<string, string | undefined> = {
  mistral: "mistral-small-latest",
  openai: "gpt-4.1-mini",
};

/** Une valeur vide ou blanche n'est pas un choix : c'est une absence. */
function saisi(valeur: unknown): string | null {
  const texte = typeof valeur === "string" ? valeur.trim() : "";
  return texte.length > 0 ? texte : null;
}

export function adresseApi(fournisseur: string, saisie?: unknown): string {
  return (
    saisi(saisie) ??
    ADRESSES_API[fournisseur.trim().toLowerCase()] ??
    "https://api.openai.com/v1"
  );
}

export function modeleParDefaut(fournisseur: string, saisie?: unknown): string {
  return (
    saisi(saisie) ??
    MODELES_PAR_DEFAUT[fournisseur.trim().toLowerCase()] ??
    "gpt-4.1-mini"
  );
}
