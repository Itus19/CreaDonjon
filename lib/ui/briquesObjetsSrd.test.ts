import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { zActivationBlockData, zRuleResourcesBlockData } from "@/src/core/schemas/rule-blocks/playable";
import { zModifiersBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { blocsVersBrouillon, brouillonVersBlocs } from "@/lib/ui/briquesRegle";

/**
 * V4-63, PR 5 — un objet magique du SRD 2024 rouvert dans l'éditeur de fiche
 * puis enregistré sans rien toucher ne perd rien : le niveau, le DD et
 * l'attaque fixes de « Lance un sort », la condition « avec cet objet » d'un
 * bonus (ADR 0157). Comparaison après validation Zod, comme le serveur l'écrit.
 */
type Entree = { resources?: unknown[]; activation?: unknown; modifiers?: unknown };
const RAW = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/objets-2024.json"), "utf-8")) as Record<string, Entree>;
const entrees = Object.entries(RAW).filter(([k, e]) => !k.startsWith("_") && (e.activation || e.modifiers));

describe("les objets du SRD 2024 font l'aller-retour dans l'éditeur", () => {
  it.each(entrees)("%s", (_cle, e) => {
    const blocs = [
      ...(e.resources ? [{ blockType: "resources", data: zRuleResourcesBlockData.parse({ resources: e.resources }) }] : []),
      ...(e.activation ? [{ blockType: "activation", data: zActivationBlockData.parse(e.activation) }] : []),
      ...(e.modifiers ? [{ blockType: "modifiers", data: zModifiersBlockData.parse(e.modifiers) }] : []),
    ];
    const r = brouillonVersBlocs(blocsVersBrouillon(blocs), {});
    if (!r.ok) throw new Error(r.erreurs.join(" ; "));
    if (e.activation) {
      const attendu = zActivationBlockData.parse(e.activation);
      const relu = zActivationBlockData.parse(r.activation);
      const effets = (b: typeof attendu) => b.activations.map((a) => a.effects);
      expect(effets(relu)).toEqual(effets(attendu));
    }
    if (e.modifiers) expect(zModifiersBlockData.parse(r.modifiers).modifiers).toEqual(zModifiersBlockData.parse(e.modifiers).modifiers);
  });
});
