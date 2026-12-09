import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicEnv, serviceRoleKey } from "@/lib/env";

/**
 * Client d'administration : contourne RLS.
 *
 * A n'utiliser que pour :
 *   - les webhooks entrants (aucune session utilisateur) ;
 *   - les traitements asynchrones (jobs) ;
 *   - la console d'administration de la plateforme.
 *
 * Toute utilisation doit etre precedee d'un controle d'autorisation explicite
 * cote serveur et suivie d'une ecriture dans public.audit_logs.
 * L'import de "server-only" fait echouer la compilation si ce module est
 * atteint depuis un composant client.
 */

/**
 * Le client est garde entre les appels d'une meme instance.
 *
 * Pourquoi : une seule requete d'outil vocal appelait `createAdminClient()`
 * trois fois — une fois pour resoudre l'organisation, une fois dans la route,
 * une fois dans l'outil. Chaque appel relisait l'environnement et reconstruisait
 * un client complet, qui repart sans rien savoir des connexions deja ouvertes.
 * Pendant ce temps, l'appelant entend le silence.
 *
 * La cle du cache contient l'URL et la cle de service : si l'environnement
 * change, on obtient un nouveau client au lieu d'un client perime. C'est ce
 * qui permet aux tests de changer d'environnement sans etre menti.
 */
let cache: { signature: string; client: SupabaseClient } | null = null;

export function createAdminClient() {
  const env = publicEnv();
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = serviceRoleKey();
  const signature = `${url}\u0000${key}`;

  if (cache && cache.signature === signature) return cache.client;

  const client = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  cache = { signature, client };
  return client;
}
