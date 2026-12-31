import { z } from "zod";
import { zRetoucheDeContree, zRetoucheDeVille } from "./blocks/mapEdits";
import { BIOMES } from "../worldgen/biomes";
import { METIERS_DE_CAMPAGNE } from "../worldgen/contree/codes";
import { CASES_PAR_PINCEAU, SOLS_A_PEINDRE } from "./blocks/mapEdits";

/**
 * V5-14 — ce que le MJ demande à la carte. Ce n'est qu'une intention : le
 * serveur lit la carte et calcule le reste (la date, le pays d'une ville neuve,
 * la longueur d'un chemin, la ruine d'une ville retirée) avant de l'écrire dans
 * le bloc `map_edits`.
 */
const zId = z.string().min(1).max(160);
const zNom = z.string().trim().min(1, "Il faut un nom.").max(120);
const zIndice = z.number().int().min(0).max(100_000);
const zCase = z.object({ i: zIndice, j: zIndice });
const zPoint = z.object({ x: z.number().int(), y: z.number().int() });
const zCellules = z.array(zIndice).min(1).max(CASES_PAR_PINCEAU, "Deux cents cellules au plus d'un coup.");
const zCases = z.array(zCase).min(1).max(CASES_PAR_PINCEAU, "Deux cents cases au plus d'un coup.");
const monde = z.literal("monde");
const contree = z.literal("contree");

const zDemandeAuMonde = z.discriminatedUnion("op", [
  z.object({ palier: monde, op: z.literal("ville-ajouter"), point: zPoint, nom: zNom, population: z.number().int().min(20).max(500_000) }),
  z.object({ palier: monde, op: z.literal("ville-retirer"), siteId: zId }),
  z.object({ palier: monde, op: z.literal("ville-deplacer"), siteId: zId, point: zPoint }),
  z.object({ palier: monde, op: z.literal("ville-renommer"), siteId: zId, nom: zNom }),
  z.object({ palier: monde, op: z.literal("lien-ajouter"), a: zId, b: zId, kind: z.enum(["road", "trail", "sea"]) }),
  z.object({ palier: monde, op: z.literal("lien-retirer"), a: zId, b: zId }),
  z.object({ palier: monde, op: z.literal("lieu-ajouter"), case: zCase, genre: z.number().int().min(0).max(8), nom: zNom }),
  z.object({ palier: monde, op: z.literal("lieu-retirer"), lieuId: zId }),
  z.object({ palier: monde, op: z.literal("lieu-deplacer"), lieuId: zId, case: zCase }),
  z.object({ palier: monde, op: z.literal("lieu-renommer"), lieuId: zId, nom: zNom }),
  z.object({ palier: monde, op: z.literal("biome-peindre"), cellules: zCellules, biome: z.enum(BIOMES) }),
  z.object({ palier: monde, op: z.literal("hauteur-peindre"), cellules: zCellules, hauteur: z.number().int().min(20).max(100) }),
]);

const zDemandeALaContree = z.discriminatedUnion("op", [
  z.object({ palier: contree, op: z.literal("habitat-ajouter"), case: zCase, genre: z.enum(["village", "hameau"]), population: z.number().int().min(10).max(1_000), metier: z.enum(METIERS_DE_CAMPAGNE) }),
  z.object({ palier: contree, op: z.literal("habitat-retirer"), case: zCase }),
  z.object({ palier: contree, op: z.literal("sol-peindre"), cases: zCases, sol: z.enum(SOLS_A_PEINDRE) }),
  z.object({ palier: contree, op: z.literal("chemin-ajouter"), cases: zCases }),
  z.object({ palier: contree, op: z.literal("chemin-retirer"), cases: zCases }),
  z.object({ palier: contree, op: z.literal("passage-ajouter"), case: zCase, genre: z.enum(["pont", "gue"]) }),
  z.object({ palier: contree, op: z.literal("passage-retirer"), case: zCase }),
  z.object({ palier: contree, op: z.literal("lieu-epingler"), case: zCase, entityId: z.uuid() }),
]);
export type DemandeALaContree = z.infer<typeof zDemandeALaContree>;

const zMetres = z.number().min(-5_000).max(5_000);
const zAuPlan = z.object({ x: zMetres, y: zMetres });
const zCote = z.number().min(3).max(80);
const ville = z.literal("ville");
/** `siteId` : la ville dont on retouche le plan. */
const zDemandeALaVille = z.discriminatedUnion("op", [
  z.object({ palier: ville, siteId: zId, op: z.literal("lieu-epingler"), point: zAuPlan, entityId: z.uuid() }),
  z.object({ palier: ville, siteId: zId, op: z.literal("batiment-ajouter"), point: zAuPlan, w: zCote, d: zCote, angle: z.number().min(0).max(180) }),
  z.object({ palier: ville, siteId: zId, op: z.literal("batiment-raser"), point: zAuPlan }),
  z.object({ palier: ville, siteId: zId, op: z.literal("mur-ajouter"), points: z.array(zAuPlan).min(2, "Un mur a deux bouts.").max(40) }),
  z.object({ palier: ville, siteId: zId, op: z.literal("mur-retirer"), point: zAuPlan }),
  z.object({ palier: ville, siteId: zId, op: z.literal("porte-ajouter"), point: zAuPlan }),
  z.object({ palier: ville, siteId: zId, op: z.literal("porte-retirer"), point: zAuPlan }),
]);
export type DemandeALaVille = z.infer<typeof zDemandeALaVille>;
export type DemandeAuMonde = z.infer<typeof zDemandeAuMonde>;

export const zRetoucheDemandee = z.discriminatedUnion("palier", [zDemandeAuMonde, zDemandeALaContree, zDemandeALaVille]);
export type RetoucheDemandee = z.infer<typeof zRetoucheDemandee>;

/** Où une retouche est rangée : la carte du monde (`null`), ou la page de cette ville. */
export const zAdresseDeRetouche = z.object({ id: z.string().regex(/^[a-z0-9-]{4,40}$/), siteId: zId.nullable() });
export type AdresseDeRetouche = z.infer<typeof zAdresseDeRetouche>;

type Meta = { id: string; jour: number; annee: number };
/** La retouche de contrée qui répond à cette demande : elle ne lit rien de la carte. */
export function retoucheDeContreeDe(d: DemandeALaContree, meta: Meta) {
  const cible = "cases" in d ? { cases: d.cases } : d.case;
  const valeur =
    d.op === "habitat-ajouter"
      ? { genre: d.genre, population: d.population, metier: d.metier }
      : d.op === "sol-peindre"
        ? { sol: d.sol }
        : d.op === "passage-ajouter"
          ? { genre: d.genre }
          : d.op === "lieu-epingler"
            ? { entity: { kind: "entity" as const, id: d.entityId } }
            : undefined;
  return zRetoucheDeContree.parse({ ...meta, palier: "contree", op: d.op, cible, ...(valeur ? { valeur } : {}) });
}
export function retoucheDeVilleDe(d: DemandeALaVille, meta: Meta) {
  const cible = "points" in d ? { points: d.points } : d.point;
  const valeur = d.op === "lieu-epingler" ? { entity: { kind: "entity" as const, id: d.entityId } } : d.op === "batiment-ajouter" ? { w: d.w, d: d.d, angle: d.angle } : undefined;
  return zRetoucheDeVille.parse({ ...meta, palier: "ville", op: d.op, cible, ...(valeur ? { valeur } : {}) });
}
