import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { baseDeCetteMachine, ecrire, ranger, SOURCES_ADMISES, SYSTEMES, type FichierDeTraductions } from "./traductions";

describe("les traductions officielles dans un fichier (V5-75)", () => {
  it("range par clé, et écarte ce qu'une personne a écrit dans sa variante", () => {
    const { fiches, ecartees } = ranger([
      { entry_key: "fireball", name: "Boule de feu", source: "official_srd", blocks: { description: { text: "…" } } },
      { entry_key: "a-moi", name: "À moi", source: "user", blocks: {} },
      { entry_key: "bless", name: "Bénédiction", source: "machine", blocks: null },
    ]);
    expect(Object.keys(fiches)).toEqual(["bless", "fireball"]);
    expect(fiches.bless!.blocks).toEqual({});
    expect(ecartees).toEqual(["a-moi"]);
  });

  it("s'écrit une fiche par ligne, et se relit", () => {
    const fichier = { dnd_srd_52: { bless: { name: "Bénédiction", source: "machine", blocks: {} }, bane: { name: "Fléau", source: "machine", blocks: {} } } };
    expect(JSON.parse(ecrire(fichier))).toEqual(fichier);
    expect(ecrire(fichier).split("\n")).toHaveLength(7);
  });

  it("ne se pose que sur une base de la machine", () => {
    expect(baseDeCetteMachine("http://127.0.0.1:54321")).toBe(true);
    expect(baseDeCetteMachine("https://abc.supabase.co")).toBe(false);
    expect(baseDeCetteMachine("https://localhost.exemple.fr")).toBe(false);
  });
});

describe("data/srd/traductions-fr.json", () => {
  const SRD = join(process.cwd(), "data/srd");
  const fichier = JSON.parse(readFileSync(join(SRD, "traductions-fr.json"), "utf8")) as FichierDeTraductions;
  const enCle = (texte: string) => texte.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  /** Ce que les fichiers du SRD nomment, d'où l'import tire ses clés (le SRD 2024 reprend des fiches du 2014). */
  const connues = new Set<string>();
  const recenser = (valeur: unknown): void => {
    if (Array.isArray(valeur)) valeur.forEach(recenser);
    else if (typeof valeur === "object" && valeur !== null)
      for (const [champ, v] of Object.entries(valeur)) {
        connues.add(champ);
        if ((champ === "index" || champ === "name" || champ === "key") && typeof v === "string") connues.add(v).add(enCle(v));
        recenser(v);
      }
  };
  for (const f of readdirSync(SRD)) if (/-20(14|24)\.json$/.test(f)) recenser(JSON.parse(readFileSync(join(SRD, f), "utf8")));
  /** Les fiches officielles que le projet écrit lui-même (`CLES_ECRITES_HORS_IMPORT` et les règles de personnage). */
  const DU_PROJET = ["character-rules", "encounter-budget", "commerce", "lifestyle-expenses"];
  // L'import ajoute un suffixe quand deux fiches porteraient la même clé, et un préfixe aux propriétés d'arme.
  const nue = (cle: string) => cle.replace(/^weapon-(property|mastery)-/, "").replace(/(-(monster|feature|subclass|spell|magic_item|\d+))+$/, "");

  it.each(SYSTEMES)("%s : chaque fiche vient du SRD, ou du projet", (systeme) => {
    const cles = Object.keys(fichier[systeme]!);
    expect(cles.length).toBeGreaterThan(1600);
    expect(cles.filter((c) => !connues.has(c) && !connues.has(nue(c)) && !DU_PROJET.includes(c))).toEqual([]);
  });

  it("aucun texte venu d'une variante personnelle", () => {
    const sources = new Set(Object.values(fichier).flatMap((f) => Object.values(f).map((t) => t.source)));
    expect([...sources].filter((s) => !SOURCES_ADMISES.includes(s))).toEqual([]);
  });
});
