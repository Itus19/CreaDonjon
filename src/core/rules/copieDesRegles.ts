import { z } from "zod";

/**
 * V5-73 — copier ses règles personnelles de la table en ligne vers la machine,
 * en sens unique. Ici, la part pure : quels rulesets partent, et ce qui a
 * changé en ligne depuis la dernière copie.
 *
 * Le registre retient, par ruleset, l'empreinte EN LIGNE de chaque règle à la
 * dernière copie. Comparer la table au registre, et non à la base de la
 * machine, laisse en place une règle retouchée ici tant qu'elle n'a pas bougé
 * en ligne, et garde celles qui ne sont nées qu'ici.
 */
const zConnu = z.object({
  /** Clé de règle → empreinte de ses surcharges. */
  regles: z.record(z.string(), z.string()),
  /** Identifiant de fiche → empreinte de ses dates. */
  fiches: z.record(z.string(), z.string()),
});
export const zRegistre = z.record(z.string(), zConnu);
export type Registre = z.infer<typeof zRegistre>;
export type Connu = z.infer<typeof zConnu>;
export const RIEN_DE_CONNU: Connu = { regles: {}, fiches: {} };

export interface Ecart {
  prendre: string[];
  retirer: string[];
}

/** Ce qui est neuf ou changé en ligne depuis la dernière copie, et ce qui en a disparu. */
export function ecart(connu: Readonly<Record<string, string>>, enLigne: Readonly<Record<string, string>>): Ecart {
  return {
    prendre: Object.keys(enLigne).filter((cle) => !Object.hasOwn(connu, cle) || connu[cle] !== enLigne[cle]),
    retirer: Object.keys(connu).filter((cle) => !Object.hasOwn(enLigne, cle)),
  };
}

/** L'empreinte d'une fiche : sa date et celles de ses blocs. Un import recrée les blocs, donc leurs identifiants. */
export function empreinteDeFiche(fiche: { updated_at: string }, blocs: readonly { id: string; updated_at: string }[]): string {
  return [fiche.updated_at, ...blocs.map((b) => `${b.id}@${b.updated_at}`).sort()].join("|");
}

export interface RulesetACopier {
  id: string;
  parent_ruleset_id: string | null;
  copied_from_ruleset_id: string | null;
  is_official_base: boolean;
  created_by: string | null;
}

/**
 * Les rulesets que cette personne a créés et dont toute la chaîne est à elle
 * jusqu'à une base officielle, parents d'abord. `ecartes` : ceux qui
 * s'appuient sur les règles d'une autre personne ; on ne copie pas les siennes.
 */
export function rulesetsCopiables<T extends RulesetACopier>(tous: readonly T[], userId: string): { copies: T[]; ecartes: T[] } {
  const parId = new Map(tous.map((r) => [r.id, r]));
  const aMoi = (r: T | undefined): r is T => r !== undefined && !r.is_official_base && r.created_by === userId;
  const siens = tous.filter(aMoi);
  const chaineAMoi = (r: T): boolean => {
    const vus = new Set<string>();
    for (let ici: T | undefined = r; ; ici = parId.get(ici.parent_ruleset_id)) {
      if (ici?.is_official_base) return true;
      if (!aMoi(ici) || vus.has(ici.id)) return false;
      vus.add(ici.id);
      if (ici.parent_ruleset_id === null) return true;
    }
  };
  const gardes = new Map(siens.filter(chaineAMoi).map((r) => [r.id, r]));
  const copies = new Set<T>();
  const poser = (r: T | undefined, enCours: ReadonlySet<string>): void => {
    if (!r || copies.has(r) || enCours.has(r.id)) return;
    const suite = new Set(enCours).add(r.id);
    // La source d'une copie (ADR 0106) passe devant elle aussi : la base de la machine exige qu'elle existe.
    poser(gardes.get(r.parent_ruleset_id ?? ""), suite);
    poser(gardes.get(r.copied_from_ruleset_id ?? ""), suite);
    copies.add(r);
  };
  for (const r of gardes.values()) poser(r, new Set());
  return { copies: [...copies], ecartes: siens.filter((r) => !gardes.has(r.id)) };
}
