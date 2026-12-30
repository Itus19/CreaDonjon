import type { TravailEconomie } from "./economie";
import type { MonnaieSim, WorldSimState } from "./etat";
import { eventId, type Cause } from "./journal";
import type { MondeSim } from "./monde";
import type { TravailPolitique } from "./politique";
import type { HistoryEvent } from "../simulate";
import { preteAuLoin } from "./maisons";
import { effetDesInstitutions } from "./societe";
import { effetDe } from "./reponses";

/**
 * V4-48 (specs/histoire-du-monde.md §18) — La monnaie et la dette. Un État dont
 * le trésor passe sous zéro emprunte à une ville marchande ; si la dette dure,
 * il met moins de métal dans ses pièces, et les prix montent. Il finit par
 * rembourser, par faire défaut, ou par tomber sous la coupe de sa créancière ;
 * des prix trop hauts soulèvent une ville contre l'impôt.
 *
 * **Aucun dé** : chaque crise découle du trésor (guerres, tributs, famines,
 * épidémies) et des seuils ci-dessous. La couche passe après l'économie, dont
 * elle lit le trésor et les volumes du commerce, et avant la politique, qui
 * lit la stabilité et la dette.
 */

/** Une prêteuse : une ville d'au moins 2 000 âmes, reliée au commerce. */
const PRETEUSE_POPULATION = 2_000;
/** L'État s'adresse d'abord aux siens : une de ses villes compte trois fois son commerce. */
const CHEZ_SOI = 3;
/** V4-279 : une banque prête plus volontiers que personne. */
const UNE_BANQUE = 1.5;
/** Une créancière s'enrichit d'un centième par an, et perd trois dixièmes de sa richesse quand l'État fait défaut. */
const INTERET = 0.01;
const PERTE_DU_DEFAUT = 0.3;
/** Le titre des pièces (1 : bon métal) : il baisse de 0,04 par an sous ce trésor, et chaque baisse rapporte 0,1 année de recette. */
const TRESOR_ALTERATION = -0.5;
const ALTERATION = 0.04;
const TITRE_MIN = 0.5;
const SEIGNEURIAGE = 0.1;
/** La bonne monnaie revient de 0,05 par an, une fois une demi-année de recette d'avance. */
const TRESOR_REFORME = 0.5;
const REFORME = 0.05;
/** Les prix rejoignent `1 / titre` d'un quart de l'écart par an. */
const PRIX_PAS = 0.25;
/** Le défaut : une dette d'une année et demie de recette, vieille d'au moins cinq ans ; plus personne ne prête pendant trente ans. */
const TRESOR_DEFAUT = -1.5;
const DEFAUT_ANNEES = 5;
const CREDIT_FERME = 30;
const DEFAUT_STABILITE = 0.1;
const DEFAUT_RELATION = 0.3;
/** Une créancière de l'État prend le pouvoir si elle pèse au moins la moitié de la capitale. */
const PART_DE_LA_CAPITALE = 0.5;
/**
 * La révolte fiscale : des prix à 1,4 fois l'ordinaire dans un État à court dont la stabilité est sous 0,6 ; une en quarante ans.
 * L'État cède en partie : il remet du métal dans ses pièces.
 */
const REVOLTE_PRIX = 1.4;
const REVOLTE_STABILITE = 0.6;
const REVOLTE_REPOS = 40;
const REVOLTE_EFFET = 0.1;
const REVOLTE_TITRE = 0.2;
/** Une monnaie qui vaut moitié moins retire 2 % de richesse par an aux villes. */
const APPAUVRISSEMENT = 0.02;

/** V4-87 — chaque denrée taxée se sent dans tous les prix : un dixième de plus, au moment de se soulever. */
const POIDS_D_UNE_TAXE = 0.1;
const poidsDesTaxes = (state: WorldSimState, e: number): number => 1 + POIDS_D_UNE_TAXE * (state.edits?.enVigueur[e] ?? []).filter((x) => x.politique === "tax").length;

type Emit = (event: HistoryEvent, cause?: Cause) => void;

/** Une bonne monnaie partout, aucune dette. */
export function monnaieDeDepart(etats: number): MonnaieSim {
  return {
    titre: new Array<number>(etats).fill(1),
    prix: new Array<number>(etats).fill(1),
    detteEn: new Array<number | null>(etats).fill(null),
    creanciere: new Array<number>(etats).fill(-1),
    altereeEn: new Array<number | null>(etats).fill(null),
    creditFermeJusqua: new Array<number | null>(etats).fill(null),
    priseDuPouvoir: new Array<string | null>(etats).fill(null),
    revolteEn: new Array<number | null>(etats).fill(null),
  };
}

/** Le titre des pièces après un an (pur) : un État à court et endetté les rogne, un État à l'aise les refait. */
export function evoluerTitre(titre: number, tresor: number): number {
  if (tresor < TRESOR_ALTERATION) return Math.max(TITRE_MIN, titre - ALTERATION);
  if (tresor >= TRESOR_REFORME) return Math.min(1, titre + REFORME);
  return titre;
}

/** Le niveau des prix après un an (pur) : 1 avec une bonne monnaie, 2 quand les pièces ont perdu la moitié de leur métal. */
export function evoluerPrix(prix: number, titre: number): number {
  return prix + (1 / titre - prix) * PRIX_PAS;
}

/**
 * La ville qui prête à l'État `e` : la plus commerçante de ses villes hors de la
 * capitale, ou des villes d'ailleurs reliées à l'une des siennes, si leur État
 * n'est pas en guerre contre lui. −1 : personne.
 */
function chercherPreteuse(state: WorldSimState, e: number, monde: MondeSim, t: TravailEconomie, capitale: number): number {
  const n = monde.siteIds.length;
  const S = state.states.length;
  const maitre = state.politique.maitre;
  let choisie = -1;
  let plusFort = 0;
  for (let i = 0; i < n; i++) {
    if (!state.sites[i].founded || i === capitale || state.population.pop[i] < PRETEUSE_POPULATION) continue;
    const f = maitre[i];
    // V4-279 : une guilde ou une banque de plusieurs pays prête à un trône où elle a une maison.
    const maison = preteAuLoin(state, i, e);
    if (f !== e) {
      if (f >= 0 && t.guerre[e * S + f] === 1) continue;
      let reliee = maison !== null;
      for (const j of monde.voisins[i]) if (maitre[j] === e && state.sites[j].founded) reliee = true;
      if (!reliee) continue;
    }
    let volume = 0;
    for (let v = t.debut[i]; v < t.debut[i + 1]; v++) volume += t.volume[v];
    // V4-39 : une guilde ou un temple riche prête plus volontiers, et de plus loin.
    volume *= effetDesInstitutions(state, i, "credit");
    // V4-343 : une ville qui tient des comptes prouve ses dettes, et l'on y prête plus volontiers.
    if (monde.savoirs === "alive") volume *= effetDe(state, i, "credit");
    if (f === e) volume *= CHEZ_SOI;
    if (maison === "bank") volume *= UNE_BANQUE;
    if (volume <= plusFort) continue;
    plusFort = volume;
    choisie = i;
  }
  return choisie;
}

/** Ce qui a vidé le trésor : la guerre en cours, le tribut (d'une défaite ou d'un suzerain), un fléau, sinon le commerce perdu. */
function causeDeLaDette(state: WorldSimState, e: number, year: number, t: TravailEconomie): Cause {
  const defaite = state.guerres.defaiteEn[e];
  if ((defaite !== null && year - defaite <= 1) || state.guerres.suzerain[e] >= 0) return { kind: "tribut", because: [] };
  if (t.enGuerre[e] === 1) return { kind: "guerre", because: [] };
  if (t.affamees[e] > 0) return { kind: "famine", because: [] };
  if (t.malades[e] > 0) return { kind: "epidemie", because: [] };
  return { kind: "commerce", because: [] };
}

/** La plus grande ville de l'État hors de sa capitale (−1 : il n'a qu'elle). */
function secondeVille(state: WorldSimState, e: number, capitale: number): number {
  const pop = state.population.pop;
  let choisie = -1;
  for (let i = 0; i < pop.length; i++) {
    if (i === capitale || state.politique.maitre[i] !== e || !state.sites[i].founded) continue;
    if (choisie < 0 || pop[i] > pop[choisie]) choisie = i;
  }
  return choisie;
}

export function stepMonnaie(state: WorldSimState, year: number, monde: MondeSim, t: TravailEconomie, tp: TravailPolitique, emit: Emit): void {
  const m = state.monnaie;
  if (m === undefined) return;
  const eco = state.economie;
  const n = monde.siteIds.length;
  const maitre = state.politique.maitre;
  let alterees = false;
  for (let e = 0; e < state.states.length; e++) {
    const etat = state.states[e];
    if (!etat.founded || etat.mort !== null || t.villes[e] === 0) continue;
    const id = etat.id;
    const capitale = tp.capitale[e] ?? -1;

    // 1. La dette commence quand le trésor passe sous zéro et qu'une ville veut bien prêter ; elle finit quand il remonte.
    // On ne prête ni à un État déjà trop enfoncé, ni à celui qui a fait défaut depuis moins de trente ans.
    if (eco.tresor[e] >= 0) {
      m.detteEn[e] = null;
      m.creanciere[e] = -1;
    } else if (m.detteEn[e] === null && eco.tresor[e] > TRESOR_ALTERATION && year >= (m.creditFermeJusqua[e] ?? year)) {
      const preteuse = chercherPreteuse(state, e, monde, t, capitale);
      if (preteuse >= 0) {
        m.detteEn[e] = year;
        m.creanciere[e] = preteuse;
        emit({ kind: "debt", year, stateId: id, lenderSiteId: monde.siteIds[preteuse] }, causeDeLaDette(state, e, year, t));
      }
    }
    const depuis = m.detteEn[e];
    const dette = depuis === null ? null : eventId("debt", depuis, id);
    if (m.creanciere[e] >= 0 && !state.sites[m.creanciere[e]].founded) m.creanciere[e] = -1;
    if (m.creanciere[e] >= 0) eco.richesse[m.creanciere[e]] *= 1 + INTERET;

    // 2. Le titre des pièces : ce que l'État en retire va au trésor.
    const avant = m.titre[e];
    m.titre[e] = evoluerTitre(avant, eco.tresor[e]);
    if (m.titre[e] < avant) {
      eco.tresor[e] += SEIGNEURIAGE;
      if (avant === 1) {
        m.altereeEn[e] = year;
        // Sans prêteuse, c'est ce qui a vidé le trésor qui pousse l'État à rogner ses pièces.
        emit({ kind: "debasement", year, stateId: id }, dette !== null ? { kind: "dette", because: [dette] } : causeDeLaDette(state, e, year, t));
      }
    }
    m.prix[e] = evoluerPrix(m.prix[e], m.titre[e]);
    if (m.prix[e] > 1) alterees = true;

    // 3. Le défaut, ou la créancière qui prend le pouvoir.
    if (dette !== null && depuis !== null && year - depuis >= DEFAUT_ANNEES && eco.tresor[e] <= TRESOR_DEFAUT) {
      const c = m.creanciere[e];
      const pop = state.population.pop;
      const occupee = state.guerres.occupeePar;
      if (c >= 0 && maitre[c] === e && c !== capitale && capitale >= 0 && year < tp.convergence && occupee[c] < 0 && occupee[capitale] < 0 && pop[c] >= PART_DE_LA_CAPITALE * pop[capitale]) {
        tp.capitale[e] = c;
        m.priseDuPouvoir[e] = eventId("capital_moved", year, `${id}:${monde.siteIds[c]}`);
        etat.capitales.push([year, monde.siteIds[c]]);
        emit({ kind: "capital_moved", year, stateId: id, fromSiteId: monde.siteIds[capitale], toSiteId: monde.siteIds[c], byLender: true }, { kind: "dette", because: [dette] });
      } else {
        // Sa créancière peut être en ruine : l'État ne rend rien à personne.
        emit({ kind: "bankruptcy", year, stateId: id, lenderSiteId: c >= 0 ? monde.siteIds[c] : null }, { kind: "dette", because: [dette] });
        etat.stabilite = Math.max(0, etat.stabilite - DEFAUT_STABILITE);
        if (c >= 0) {
          eco.richesse[c] *= 1 - PERTE_DU_DEFAUT;
          const f = maitre[c];
          if (f >= 0 && f !== e) {
            const rel = state.politique.relation;
            rel[e][f] = Math.max(-1, rel[e][f] - DEFAUT_RELATION);
            rel[f][e] = Math.max(-1, rel[f][e] - DEFAUT_RELATION);
          }
        }
      }
      // Dans les deux cas, les marchands ne prêtent plus de trente ans : ils gouvernent, ou ils ont tout perdu.
      m.creditFermeJusqua[e] = year + CREDIT_FERME;
      eco.tresor[e] = 0;
      m.detteEn[e] = null;
      m.creanciere[e] = -1;
    }

    // 4. La révolte fiscale : les prix et l'impôt d'un État à court soulèvent sa plus grande ville hors de la capitale.
    const altereeEn = m.altereeEn[e];
    const derniere = m.revolteEn[e];
    if (eco.tresor[e] < 0 && altereeEn !== null && m.titre[e] < 1 && m.prix[e] * poidsDesTaxes(state, e) >= REVOLTE_PRIX && etat.stabilite < REVOLTE_STABILITE && (derniere === null || year - derniere >= REVOLTE_REPOS)) {
      const ville = secondeVille(state, e, capitale);
      if (ville >= 0) {
        m.revolteEn[e] = year;
        etat.stabilite = Math.max(0, etat.stabilite - REVOLTE_EFFET);
        m.titre[e] = Math.min(1, m.titre[e] + REVOLTE_TITRE);
        eco.richesse[ville] *= 1 - REVOLTE_EFFET;
        emit({ kind: "tax_revolt", year, stateId: id, siteId: monde.siteIds[ville] }, { kind: "alteration", because: [eventId("debasement", altereeEn, id)] });
      }
    }
  }
  // 5. Une mauvaise monnaie appauvrit les villes qui s'en servent.
  if (!alterees) return;
  for (let i = 0; i < n; i++) {
    const e = maitre[i];
    if (e >= 0 && state.sites[i].founded && m.prix[e] > 1) eco.richesse[i] *= 1 - APPAUVRISSEMENT * (m.prix[e] - 1);
  }
}
