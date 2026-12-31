import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ESPECE_DE_LA_LANGUE, langueDesRegles, parlerDeLEspece, parlerDesRegles, SRD_LANGUAGES } from "./languesDesRegles";

/** V4-376 — les dix-neuf langues du SRD 5.2.1, relues contre son texte. */

const SRD = readFileSync("data/srd/en-source/srd-5.2.1-en.txt", "utf-8");
const table = (debut: string, fin: string) => SRD.slice(SRD.indexOf(debut), SRD.indexOf(fin, SRD.indexOf(debut)));

describe("les langues des règles", () => {
  it("sont les dix courantes et les neuf rares du SRD, ni plus ni moins", () => {
    const courantes = table("\nStandard Languages\n1d12", "\n\n");
    const rares = table("\nRare Languages\nLanguage", "*Primordial includes");
    const de = (t: "standard" | "rare") => SRD_LANGUAGES.filter((k) => langueDesRegles(k).table === t);
    expect(de("standard")).toHaveLength(10);
    expect(de("rare")).toHaveLength(9);
    for (const k of de("standard")) expect(courantes, k).toContain(langueDesRegles(k).en);
    for (const k of de("rare")) expect(rares, k).toContain(langueDesRegles(k).en);
  });
  it("une espèce parle la sienne ; sans langue courante à elle, le commun", () => {
    expect(["dwarf", "goblin", "human", "tiefling", undefined].map((e) => parlerDeLEspece(e).key)).toEqual(["dwarvish", "goblin", "common", "common", "common"]);
    expect(ESPECE_DE_LA_LANGUE).toMatchObject({ goblin: "goblin", infernal: "tiefling" });
  });
  it("une clé inconnue n'en nomme pas", () => {
    expect(parlerDesRegles("c-vrie")).toBeNull();
    expect(parlerDesRegles("toString")).toBeNull();
  });
});
