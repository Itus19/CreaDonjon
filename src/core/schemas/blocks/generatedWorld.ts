import { z } from "zod";
import { zAbstractWorld } from "../../worldgen/world";
import { zHistorySummary } from "./historySummary";
import { zInstantaneGarde } from "../../worldgen/history/sim/instantane";

/** Une fiche du wiki, par la même forme que `zBlockReference` : l'import d'un monde la recale (`remapEntityIds`). */
const zEntityRef = z.object({ kind: z.literal("entity"), id: z.string().min(1) });

/**
 * G-7b (ADR 0109) — « Monde généré » : toute la carte d'un monde créé depuis
 * Azgaar, gardée pour que ses villes naissent à la découverte (choix de
 * l'auteur, 26 novembre 2026). Posé une fois, à la création du monde, sur la
 * fiche système de la frise (réservée au MJ par la RLS), en visibilité MJ.
 *
 * `places` et `factions` disent quelles villes et quels États ont déjà leur
 * page : une ville n'en reçoit jamais deux.
 */
export const zGeneratedWorldBlockData = z
  .object({
    __v: z.literal(1),
    world: zAbstractWorld,
    places: z.array(z.object({ siteId: z.string().min(1), entity: zEntityRef })).default([]),
    factions: z.array(z.object({ stateId: z.string().min(1), entity: zEntityRef })).default([]),
    /** V3.2-225 — les pages des routes déjà parcourues, par lien (`a|b|genre`) : une route n'en reçoit jamais deux. */
    roads: z.array(z.object({ key: z.string().min(1).max(200), entity: zEntityRef, /** V4-214 — ses relais déjà nés en page, par rang. */ relais: z.array(z.object({ rang: z.number().int().positive(), nom: z.string().min(1).max(120), entity: zEntityRef })).max(200).optional() })).max(40_000).optional(),
    /** V3.2-194 — les ruines déjà nées en page (par leur emplacement) : une ruine n'en reçoit jamais deux. */
    ruinPages: z.array(z.object({ siteId: z.string().min(1).max(120), entity: zEntityRef })).max(5_000).optional(),
    /** V3.2-194 — les royaumes disparus déjà nés en page : un royaume n'en reçoit jamais deux. */
    fallenStates: z.array(z.object({ stateId: z.string().min(1).max(120), entity: zEntityRef })).max(2_000).optional(),
    /** V3.2-200 — les figures de l'histoire déjà nées en page (par leur identifiant `figure:…`) : une figure n'en reçoit jamais deux. */
    figurePages: z.array(z.object({ figureId: z.string().min(1).max(220), entity: zEntityRef })).max(2_000).optional(),
    /** V3.2-199 — les artefacts déjà nés en page (par leur identifiant `artefact:…`) : un artefact n'en reçoit jamais deux. */
    artefactPages: z.array(z.object({ artefactId: z.string().min(1).max(240), entity: zEntityRef })).max(2_000).optional(),
    /** V4-43 — les lieux d'aventure dont le personnage a entendu parler (par leur identifiant `lieu:…`), et leur page. */
    placePages: z.array(z.object({ placeId: z.string().min(1).max(160), entity: zEntityRef })).max(5_000).optional(),
    /** V4-45 — les récits que le personnage a entendus (le fait, ou `efface:…`), et leur page : un fait n'en reçoit jamais deux. */
    storyPages: z.array(z.object({ storyId: z.string().min(1).max(400), entity: zEntityRef })).max(5_000).optional(),
    /** V3.2-193 — le résumé compact de l'histoire simulée (spec §7.2) ; absent pour un monde créé avant. */
    history: zHistorySummary.optional(),
    /**
     * V3.2-196 — l'état de la simulation à sa dernière année (compressé) :
     * l'histoire continue de là après le présent (absences, années de jeu).
     * Absent pour un monde créé avant : ses absences ne font passer que les règnes.
     */
    simulation: zInstantaneGarde.optional(),
  })
  .superRefine((data, ctx) => {
    const sites = new Set(data.world.sites.map((s) => s.id));
    const states = new Set(data.world.states.map((s) => s.id));
    const placed = data.places.map((p) => p.siteId);
    if (new Set(placed).size !== placed.length) ctx.addIssue({ code: "custom", message: "Une ville a deux pages" });
    if (placed.some((id) => !sites.has(id))) ctx.addIssue({ code: "custom", message: "Une page renvoie à une ville inconnue" });
    if (data.factions.some((f) => !states.has(f.stateId))) ctx.addIssue({ code: "custom", message: "Une faction renvoie à un État inconnu" });
  });
export type GeneratedWorldBlockData = z.infer<typeof zGeneratedWorldBlockData>;

/** Valide mais jamais posé à la main (hors palette) : seul l'import d'une carte crée ce bloc, avec son vrai monde. */
export const DEFAULT_GENERATED_WORLD_BLOCK_DATA: GeneratedWorldBlockData = {
  __v: 1,
  world: {
    __v: 1,
    seed: 0,
    presentYear: 0,
    cultures: [],
    states: [],
    sites: [
      {
        id: "lieu",
        name: "Lieu",
        stateId: null,
        cultureId: null,
        notable: false,
        settlement: { __v: 1, seed: 0, population: 0, zone: "bourg", wealth: "modeste", biome: "grassland", peoples: [], trades: [] },
      },
    ],
    links: [],
    anchors: [],
  },
  places: [],
  factions: [],
};
