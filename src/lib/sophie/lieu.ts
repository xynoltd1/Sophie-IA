/**
 * Où le rendez-vous a lieu.
 *
 * ## Pourquoi ce fichier existe
 *
 * Un modèle de métier décrivait ses services, ses questions, ses urgences et
 * son vocabulaire — jamais l'endroit où l'on se voit. Le logiciel supposait
 * donc que tout le monde se déplace, comme un plombier.
 *
 * Au premier appel d'un cabinet dentaire, Zeli a demandé à l'appelant
 * l'adresse où il se trouvait, pour y envoyer le dentiste. Elle a suivi ses
 * instructions : le défaut était dans le modèle, qui ne portait pas la
 * question.
 *
 * Trois valeurs, parce que deux ne suffisent pas : un garagiste répare à
 * l'atelier et dépanne sur la route, un vétérinaire reçoit et se déplace.
 */

export const LIEUX = [
  {
    valeur: "CHEZ_LE_CLIENT",
    libelle: "Je me déplace chez le client",
    detail:
      "Plomberie, serrurerie, électricité. Zeli demande l’adresse complète et vérifie qu’elle est dans votre zone.",
  },
  {
    valeur: "AU_CABINET",
    libelle: "Le client vient chez moi",
    detail:
      "Cabinet, salon, atelier. Zeli ne demande jamais l’adresse de l’appelant : le rendez-vous a lieu chez vous.",
  },
  {
    valeur: "LES_DEUX",
    libelle: "Les deux",
    detail:
      "Garage avec dépannage, vétérinaire qui reçoit et se déplace. Zeli demande à l’appelant lequel des deux il souhaite.",
  },
] as const;

export type Lieu = (typeof LIEUX)[number]["valeur"];

export const LIEU_PAR_DEFAUT: Lieu = "CHEZ_LE_CLIENT";

/**
 * Le lieu retenu pour une entreprise.
 *
 * `null` chez l'entreprise veut dire « comme mon métier », jamais « inconnu ».
 * C'est cette différence qui permet à un modèle métier corrigé de profiter aux
 * entreprises qui n'ont rien décidé.
 */
export function lieuRetenu(
  choixEntreprise: string | null | undefined,
  choixMetier: string | null | undefined,
): Lieu {
  const valide = (v: unknown): v is Lieu =>
    LIEUX.some((l) => l.valeur === v);

  if (valide(choixEntreprise)) return choixEntreprise;
  if (valide(choixMetier)) return choixMetier;
  return LIEU_PAR_DEFAUT;
}

/** L'adresse de l'appelant sert-elle à quelque chose ? */
export function demandeAdresseClient(lieu: Lieu): boolean {
  return lieu !== "AU_CABINET";
}

/**
 * La consigne donnée à Zeli, en toutes lettres.
 *
 * Elle part dans les variables de l'appel. Écrire la règle en français plutôt
 * qu'en code côté fournisseur évite qu'un comportement métier vive dans un
 * texte édité à la main, hors du dépôt et hors des tests.
 */
export function consigneLieu(lieu: Lieu, adresseEntreprise: string | null): string {
  const chez = adresseEntreprise?.trim();

  switch (lieu) {
    case "AU_CABINET":
      return (
        "Le rendez-vous a toujours lieu dans les locaux du professionnel. " +
        "Ne demandez jamais l’adresse de l’appelant et ne proposez jamais de " +
        "vous déplacer. Si l’appelant demande où se rendre, donnez " +
        (chez ? `cette adresse : ${chez}.` : "l’adresse du professionnel.")
      );
    case "LES_DEUX":
      return (
        "Le professionnel reçoit dans ses locaux et se déplace aussi. " +
        "Demandez d’abord lequel des deux convient à l’appelant. S’il préfère " +
        "se déplacer, ne demandez pas son adresse" +
        (chez ? `, et donnez-lui celle-ci : ${chez}.` : ".") +
        " S’il souhaite une intervention sur place, demandez son adresse " +
        "complète et vérifiez la zone d’intervention."
      );
    default:
      return (
        "Le professionnel se déplace chez l’appelant. Demandez l’adresse " +
        "complète de l’intervention — rue, numéro, code postal, commune — et " +
        "vérifiez qu’elle est dans la zone d’intervention avant de proposer " +
        "une heure."
      );
  }
}
