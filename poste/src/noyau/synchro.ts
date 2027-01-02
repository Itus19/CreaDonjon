/**
 * V5-5 (ADR 0241) — l'échange des parties solo entre la table et la machine,
 * mené par l'app elle-même : au lancement, de temps en temps, à la fermeture.
 * Elle suit les pas que le serveur lui dit (`/api/poste/synchro`), d'une
 * adresse à l'autre ; seuls des jetons passent ici.
 */
type Chercher = (adresse: string, options: RequestInit) => Promise<Response>;
type Suite = { fini: false; cote: "table" | "machine"; etape: string; jeton: string } | { fini: true; echanges: { sens: "descendre" | "monter"; issue: string }[] };

export const TOUTES_LES_MS = 20 * 60_000;
/** Le dernier tour s'est joué il y a au moins ce temps : il n'est plus en train de s'écrire. */
export const CALME_MS = { pendant: 120_000, fermeture: 3_000 } as const;
/** À la fermeture, on n'attend pas davantage : le reste passera au lancement suivant. */
export const PATIENCE_A_LA_FERMETURE_MS = 20_000;
/** Une garde contre une boucle, loin au-dessus de deux cents parties. */
const PAS_AU_PLUS = 2_000;

export interface Issue {
  readonly raison: "fait" | "pas-connecte" | "interrompu";
  /** Ce qui a changé sur la machine : l'accueil se relit. */
  readonly iciAChange: boolean;
  readonly resume: string;
}

export async function echanger(p: { chercher: Chercher; origines: Readonly<Record<"table" | "machine", string>>; calmeMs: number; signal?: AbortSignal }): Promise<Issue> {
  let suite: Suite = { fini: false, cote: "machine", etape: "debut", jeton: "" };
  for (let pas = 0; !suite.fini; pas++) {
    if (pas >= PAS_AU_PLUS) return { raison: "interrompu", iciAChange: true, resume: "trop de pas" };
    const reponse: Response = await p.chercher(`${p.origines[suite.cote]}/api/poste/synchro`, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ etape: suite.etape, calmeMs: p.calmeMs, ...(suite.jeton ? { jeton: suite.jeton } : {}) }),
      ...(p.signal ? { signal: p.signal } : {}),
    });
    if (reponse.status === 401) return { raison: "pas-connecte", iciAChange: false, resume: `pas de session côté ${suite.cote}` };
    if (!reponse.ok) return { raison: "interrompu", iciAChange: true, resume: `${suite.cote}, ${suite.etape} : ${reponse.status}` };
    suite = (await reponse.json()) as Suite;
  }
  const compte = new Map<string, number>();
  for (const { sens, issue } of suite.echanges) compte.set(`${sens} ${issue}`, (compte.get(`${sens} ${issue}`) ?? 0) + 1);
  return {
    raison: "fait",
    iciAChange: suite.echanges.some((e) => e.issue === "divergentes" || (e.sens === "descendre" && e.issue === "descendue")),
    resume: [...compte].map(([quoi, n]) => `${quoi} ${n}`).join(", ") || "rien à échanger",
  };
}
