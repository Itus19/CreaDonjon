import type { RetoucheDeContree } from "../../schemas/blocks/mapEdits";
import type { Contree } from "../contree/assemblage";
import { rangDe } from "../contree/cadre";
import { EAU, OUVRAGE, SOL, VOIE } from "../contree/codes";
import type { Habitat } from "../contree/habitats";

/**
 * V5-14 (specs/generation-du-monde.md §12.5) — le palier Contrée et ses
 * retouches : la fenêtre tirée, puis chaque retouche à sa case. Pur. Une case
 * hors de la fenêtre ne dit rien : la retouche attend qu'on la regarde.
 * Une retouche dont la case ne s'y prête plus est orpheline (un pont sans
 * rivière, un village dans un lac).
 */
export interface ContreeRetouchee {
  contree: Contree;
  orphelines: string[];
  /** Les lieux qui ont une page et que le MJ a épinglés ici ; leur nom est celui de leur page. */
  epingles: { entityId: string; i: number; j: number }[];
}

export function retoucherLaContree(tiree: Contree, retouches: readonly RetoucheDeContree[]): ContreeRetouchee {
  const orphelines: string[] = [];
  const epingles: ContreeRetouchee["epingles"] = [];
  if (retouches.length === 0) return { contree: tiree, orphelines, epingles };
  const c: Contree = { ...tiree, sol: tiree.sol.slice(), voie: tiree.voie.slice(), ouvrage: tiree.ouvrage.slice(), gue: tiree.gue.slice(), habitats: [...tiree.habitats] };
  const rang = (p: { i: number; j: number }) => rangDe(c.cadre, p.i, p.j);
  const aSec = (k: number) => c.sol[k] !== SOL.hors && c.eau[k] === EAU.aucune;

  for (const r of retouches) {
    const cases = "cases" in r.cible ? r.cible.cases : [r.cible];
    const vues = cases.map(rang).filter((k) => k >= 0);
    // Rien de cette retouche n'est dans la fenêtre : on ne sait pas si elle tient encore.
    if (vues.length === 0) continue;
    const k = vues[0]!;
    let trouvee = true;
    switch (r.op) {
      case "habitat-ajouter": {
        const { i, j } = r.cible;
        const id = `${r.valeur.genre}:${i}:${j}`;
        const la = c.habitats.some((h) => h.i === i && h.j === j);
        trouvee = aSec(k) && !la;
        if (trouvee) c.habitats.push({ id, i, j, ...r.valeur } satisfies Habitat);
        break;
      }
      case "habitat-retirer": {
        const reste = c.habitats.filter((h) => h.i !== r.cible.i || h.j !== r.cible.j);
        trouvee = reste.length < c.habitats.length;
        c.habitats = reste;
        break;
      }
      case "sol-peindre": {
        const seches = vues.filter(aSec);
        trouvee = seches.length > 0;
        for (const x of seches) c.sol[x] = SOL[r.valeur.sol];
        break;
      }
      case "chemin-ajouter": {
        const libres = vues.filter((x) => aSec(x) || c.eau[x] === EAU.riviere);
        trouvee = libres.length > 0;
        for (const x of libres) if (c.voie[x] === VOIE.aucune) c.voie[x] = VOIE.chemin;
        break;
      }
      case "chemin-retirer": {
        const siennes = vues.filter((x) => c.voie[x] !== VOIE.aucune);
        trouvee = siennes.length > 0;
        for (const x of siennes) [c.voie[x], c.ouvrage[x]] = [VOIE.aucune, OUVRAGE.aucun];
        break;
      }
      case "passage-ajouter":
        trouvee = c.eau[k] === EAU.riviere;
        if (!trouvee) break;
        if (r.valeur.genre === "gue") c.gue[k] = 1;
        // Un pont porte un chemin : sans lui, on ne le verrait pas et l'on n'y passerait pas.
        c.ouvrage[k] = OUVRAGE[r.valeur.genre];
        if (c.voie[k] === VOIE.aucune) c.voie[k] = VOIE.chemin;
        break;
      case "passage-retirer":
        trouvee = c.ouvrage[k] !== OUVRAGE.aucun || c.gue[k] === 1;
        [c.ouvrage[k], c.gue[k]] = [OUVRAGE.aucun, 0];
        break;
      case "lieu-epingler":
        trouvee = c.sol[k] !== SOL.hors;
        if (trouvee) epingles.push({ entityId: r.valeur.entity.id, ...r.cible });
        break;
    }
    if (!trouvee) orphelines.push(r.id);
  }
  return { contree: c, orphelines, epingles };
}
