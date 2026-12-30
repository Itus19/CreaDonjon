import type { Condition } from "@/src/core/plume/conditions";
import type { Lot } from "@/src/core/plume/grammaire";

/** Un lot écrit à deux tons, aux mêmes conditions. Le registre `sobre` est la tournure ordinaire : elle n'a pas de condition de registre. */
export interface LotADeuxTons<S extends string> {
  lot: string;
  symbole: S;
  si?: readonly Condition[];
  apre: readonly string[];
  soutenu: readonly string[];
}

/** « moment-nuit » donne « moment-nuit-apre » et « moment-nuit-soutenu ». */
export const deuxRegistres = <S extends string>(lots: readonly LotADeuxTons<S>[]): Lot<S>[] =>
  lots.flatMap(({ lot, symbole, si = [], ...tons }) => (["apre", "soutenu"] as const).map((ton) => ({ lot: `${lot}-${ton}`, symbole, si: [...si, `registre:${ton}` as const], textes: tons[ton] })));
