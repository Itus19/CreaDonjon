import { compteDeSaison, graineDeSaison } from "../fonctions/comptes";
import { caractereDe } from "../fonctions/choisir";
import { intendantDUnPnj, SAISONS_D_UN_INTENDANT } from "../fonctions/deleguer";
import type { Fonction, FonctionTenue } from "../fonctions/fonction";
import { villeDesFonctions } from "../fonctions/ville";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import type { CastPerson } from "./casting";
import { wrongId, type Wrong, type WrongsBlockData } from "./wrongs";

/**
 * V4-364 (`specs/histoire-du-monde.md` §33.2 bis, `specs/societes.md` §12.8) —
 * ce que font naître les fiefs autour du personnage : une personne noble veut
 * celui qu'il tient, et l'intendance d'un domaine prend dans la caisse. Comme
 * la convoitise d'un artefact (V4-51), rien ici n'est une mécanique : ce sont
 * des torts, et les réponses ordinaires font le reste. Module PUR.
 */

interface PourLesFiefs {
  cityId: string;
  week: number;
  gens: readonly CastPerson[];
  bloc: WrongsBlockData;
}

const SEMAINES_PAR_SAISON = 13;
/** Envie un fief : qui place l'argent et le rang avant l'honneur, ou soi avant les autres (choix maison). */
const ENVIE = 0.6;
const connus = (b: WrongsBlockData): Set<string> => new Set([...b.live, ...b.past].map((t) => t.cause.id));
const nobles = (p: PourLesFiefs): CastPerson[] => p.gens.filter((g) => g.siteId === p.cityId && !g.isPlayer && !g.familyOnly && g.archetype === "noble").sort((a, b) => (a.id < b.id ? -1 : 1));
const caractere = (g: CastPerson) => caractereDe({ poles: g.poles, valeurs: g.valeurs ?? {}, lignes: g.lignes ?? [] });

/** Le fief que le personnage tient ici, vu par qui l'aurait voulu : un tort par fief, une seule fois. `null` : personne ne le veut. */
export function tortDuFiefConvoite(p: PourLesFiefs & { playerId: string; tenues: readonly FonctionTenue[] }): Wrong | null {
  const fief = p.tenues.find((t) => t.fonction.genre === "lord" && t.fonction.cityId === p.cityId && !t.usurpee);
  const cause = fief && `convoite|${fief.fonction.id}`.slice(0, 200);
  if (!cause || connus(p.bloc).has(cause)) return null;
  const envieux = nobles(p).find((g) => {
    const c = caractere(g);
    return c.gain >= ENVIE || c.bonte <= -0.4;
  });
  return envieux ? {
    id: wrongId(p.week, envieux.id, "dispossession"), kind: "dispossession", gravity: "notable", week: p.week, siteId: p.cityId,
    victimId: envieux.id, authorId: p.playerId, knownBy: [envieux.id], cause: { kind: "history", id: cause }, rank: 0, status: "live", answers: [],
  } : null;
}

/** Qui tient les comptes d'un domaine. */
const INTENDANCE: ReadonlySet<string> = new Set(["marchand_etabli", "artisan", "garde", "personnel_de_lieu"]);

/**
 * Les domaines de la noblesse d'ici sont gérés par la même règle que ceux du
 * personnage (`intendantDUnPnj`) : quand la guerre tient la personne au loin,
 * personne ne regarde les comptes, et il peut manquer de l'argent. La victime
 * le sait ; qui l'a pris, personne. Une fois par intendance.
 */
export function tortsDesIntendants(p: PourLesFiefs & { settlement: SettlementBlockData }): Wrong[] {
  const deja = connus(p.bloc);
  const v = villeDesFonctions(p.settlement);
  const saison = Math.floor(p.week / SEMAINES_PAR_SAISON);
  const pris = new Set<string>();
  return nobles(p).flatMap((g): Wrong[] => {
    const cause = `intendance|${Math.floor(saison / SAISONS_D_UN_INTENDANT)}|${g.id}`.slice(0, 200);
    if (deja.has(cause)) return [];
    const f: Fonction = { id: `lord:${g.id}`.slice(0, 160), genre: "lord", objet: "fief", nom: "Un domaine", cityId: p.cityId, quartier: "market", gens: Math.max(1, Math.round(p.settlement.population / 10)), decisions: {} };
    const r = intendantDUnPnj(f, {
      saison, page: p.settlement, graine: p.settlement.seed, loin: v.guerre, nom: () => "L'intendance",
      compte: (s) => compteDeSaison(f, { talent: "fair", absence: 0 }, v, graineDeSaison(p.settlement.seed, f, s)),
    });
    if (r.prisCp <= 0 && r.usurpeeEn === null) return [];
    const auteur = p.gens.filter((x) => x.siteId === p.cityId && !x.isPlayer && !x.familyOnly && x.id !== g.id && x.archetype !== null && INTENDANCE.has(x.archetype) && !pris.has(x.id))
      .sort((a, b) => caractere(a).bonte - caractere(b).bonte || (a.id < b.id ? -1 : 1))[0];
    if (!auteur) return [];
    pris.add(auteur.id);
    return [{
      id: wrongId(p.week, g.id, "theft"), kind: "theft", gravity: r.usurpeeEn === null ? "notable" : "marquant", week: p.week, siteId: p.cityId,
      victimId: g.id, authorId: auteur.id, knownBy: [], cause: { kind: "history", id: cause }, rank: 0, status: "live", answers: [],
    }];
  });
}

/** Les deux ensemble ; une même personne n'a qu'un tort de même nature par semaine. */
export const tortsDesFiefs = (p: PourLesFiefs & { settlement: SettlementBlockData; playerId: string | null; tenues: readonly FonctionTenue[] }): Wrong[] => {
  const convoite = p.playerId === null ? null : tortDuFiefConvoite({ ...p, playerId: p.playerId });
  return [...(convoite ? [convoite] : []), ...tortsDesIntendants(p)];
};
