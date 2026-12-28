import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { zRollOptionsBlockData } from "../schemas/rule-blocks/rollOptions";
import { METAMAGIES } from "./ensorceleur";

/** V4-211 — `data/srd/roll-options-2024.json` est de la DONNÉE saisie à la main : ce que l'import refuserait se voit ici. */
const lire = (f: string) => JSON.parse(readFileSync(resolve(process.cwd(), `data/srd/${f}`), "utf-8"));
const RAW = lire("roll-options-2024.json") as Record<string, { _regle?: string; options?: unknown }>;
const SRD = lire("srd-2024.json") as Record<string, { index: string }[]>;
const CHOIX = lire("choices-2024.json") as Record<string, { grants?: { from: { options?: { id: string }[] } }[] }>;
const entrees = Object.entries(RAW).filter(([k]) => !k.startsWith("_"));

describe("les options au jet du SRD écrites à la main", () => {
  it("chaque fiche passe le schéma du bloc, dit sa règle, et parle les deux langues", () => {
    for (const [cle, valeur] of entrees) {
      const lu = zRollOptionsBlockData.safeParse({ options: valeur.options });
      expect(lu.success, `${cle} ${lu.error?.message}`).toBe(true);
      expect(valeur._regle, cle).toBeTruthy();
      for (const o of lu.data!.options) expect([o.label.fr, o.label.en].every(Boolean), `${cle}.${o.id}`).toBe(true);
    }
  });

  it("chaque clé est une aptitude ou un sort du SRD 2024", () => {
    const connues = new Set([...SRD.Features!.map((f) => f.index), ...Object.keys(lire("spell-effects-2024.json") as object)]);
    expect(entrees.map(([k]) => k).filter((k) => !connues.has(k))).toEqual([]);
  });

  it("chaque `if_option` est une réponse possible d'un choix de la même fiche", () => {
    for (const [cle, valeur] of entrees) {
      const reponses = new Set((CHOIX[cle]?.grants ?? []).flatMap((g) => (g.from.options ?? []).map((o) => o.id)));
      for (const o of zRollOptionsBlockData.parse({ options: valeur.options }).options) if (o.if_option) expect(reponses.has(o.if_option), `${cle}.${o.if_option}`).toBe(true);
    }
  });

  it("la Métamagie : toutes les options du moteur sauf Sort jumelé, avec leur coût dans le libellé", () => {
    const options = zRollOptionsBlockData.parse({ options: RAW["sorcerer-metamagic"]!.options }).options;
    expect(options.map((o) => o.if_option).sort()).toEqual(METAMAGIES.map((m) => m.id).filter((id) => id !== "twinned").sort());
    for (const m of METAMAGIES.filter((x) => x.id !== "twinned")) expect(options.find((o) => o.if_option === m.id)!.label.fr).toContain(`${m.cout} pt`);
  });
});
