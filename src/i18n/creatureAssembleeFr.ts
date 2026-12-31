import { accorderLAdjectif } from "@/src/core/plume/accord";

/**
 * V5-44 — le nom d'une créature assemblée : « Loup ancien et enflammé »,
 * « Karvash, goule ancienne ». Le genre d'un nom de créature se lit sur son
 * premier mot ; la liste ne dit que les féminins, le reste est masculin.
 */
const FEMININS = new Set(
  "abeille aberration âme apparition araignée armure baleine banshee belette bête chauve-souris chèvre chimère chouette créature dryade entité épée fée flamme fourmi gargouille gelée girafe gorgone goule grenouille guenaude guêpe harpie hydre hyène jument lamie larve liche licorne limace manticore méduse momie mouche mule naïade nuée nymphe ombre panthère pie pieuvre plante salamandre sentinelle sorcière statue strige stryge succube tarasque tortue vase vipère vouivre wyverne".split(" "),
);
const genreDe = (nom: string): "f" | "m" => (FEMININS.has(nom.toLowerCase().split(/[\s,(]/)[0]!) ? "f" : "m");

const enumerer = (xs: readonly string[]): string => (xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} et ${xs.at(-1)}`);

export function nomDeLAssemblage(base: string, epithetes: readonly { m: string; f: string }[]): string {
  const genre = genreDe(base);
  return [base, enumerer(epithetes.map((e) => accorderLAdjectif(e.m, e.f, genre, "s") ?? e.m))].filter(Boolean).join(" ");
}

/** « Karvash, loup ancien et enflammé ». */
export const nomComplet = (propre: string, nom: string): string => `${propre}, ${nom[0]!.toLowerCase()}${nom.slice(1)}`;
