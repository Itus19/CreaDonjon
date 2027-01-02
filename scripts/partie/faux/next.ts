/**
 * V4-262 — Ce que les routes demandent à Next, hors de Next : la réponse JSON,
 * le travail d'après la réponse, la langue. Le banc appelle ainsi les vraies
 * routes du jeu, sans serveur web.
 */
export class NextResponse extends Response {
  static json(corps: unknown, init?: ResponseInit): NextResponse {
    return new NextResponse(JSON.stringify(corps), { ...init, headers: { "Content-Type": "application/json" } });
  }
}
export type NextRequest = Request;

const apres: (() => unknown)[] = [];
export function after(travail: (() => unknown) | Promise<unknown>): void {
  apres.push(typeof travail === "function" ? travail : () => travail);
}
/** Joue ce que la route a remis à après sa réponse : ces requêtes comptent dans le tour. */
export async function finirLaRoute(): Promise<void> {
  while (apres.length > 0) await apres.shift()!();
}

export const getLocale = async (): Promise<string> => "fr";
/** `src/i18n/request.ts` se charge pour son type de langue ; sa configuration ne sert à aucune route. */
export const getRequestConfig = <T>(config: T): T => config;
export const revalidatePath = (): void => undefined;
export const redirect = (vers: string): never => {
  throw new Error(`redirection vers ${vers}`);
};
export const cookies = async (): Promise<never> => {
  throw new Error("Le banc n'a pas de cookies : la session vient de `scripts/partie/base.ts`.");
};
/** Le banc joue comme le portail, jamais comme un poste à deux bases : aucun en-tête (V5-72). */
export const headers = async (): Promise<Headers> => new Headers();
