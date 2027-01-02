import { createBrowserClient } from "@supabase/ssr";
import { estLHoteDeLaMachine } from "@/lib/poste/cote";

/**
 * Le client du navigateur : il ne sert qu'au temps réel de la table. Sur la
 * machine (V5-72), `null` : on y joue seul, rien ne change sans la page, et
 * l'écran ne doit ni connaître ni attendre la base en ligne.
 */
export function createClient() {
  if (typeof window !== "undefined" && estLHoteDeLaMachine(window.location.hostname)) return null;
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
