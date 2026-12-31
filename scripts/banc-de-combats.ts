/**
 * V5-24 — le banc de combats des règles sans classes (`npm run banc:combats`).
 *
 * Des personnages types, dont les nombres viennent de la vraie fiche, contre
 * eux-mêmes puis contre des blocs du SRD de dangers croissants : mille combats
 * chacun, à graine fixe, sans base. Imprime les tableaux du rapport
 * `docs/audit/2026-12-31-banc-de-combats.md`.
 */
import { readFileSync } from "node:fs";
import { CARACS, CHEMISE, CUIR, HARNOIS, HARNOIS_BOUCLIER, mesurerLeCombat, personnageDuBanc, TYPES_DU_BANC, type Combattant, type TypeDuBanc } from "@/src/core/rules/bancDeCombats";
import { nombresDeLaCreature, roundDAttaques, sauvegardesDeFond } from "@/src/core/rules/creatureSansClasse";
import { npcSaveActionFromText } from "@/src/core/rules/actionsDeSauvegarde";
import { attaquesDeLaFiche } from "@/src/core/rules/multiattaque";
import { monsterSaveBonus } from "@/src/core/rules/targeting";
import type { Ability } from "@/src/core/rules/abilities";
import type { StatBlockBlockData } from "@/src/core/schemas/rule-blocks";

const COMBATS = 1000;
const GRAINE = 24;
interface MonstreSrd {
  index: string;
  name: string;
  armor_class: { value: number }[];
  hit_points: number;
  challenge_rating: number;
  strength: number;
  dexterity: number;
  constitution: number;
  intelligence: number;
  wisdom: number;
  charisma: number;
  proficiencies?: { value: number; proficiency: { index: string } }[];
  actions: { name: string; desc: string }[];
}
const SRD = (JSON.parse(readFileSync("data/srd/srd-2024.json", "utf8")) as { Monsters: MonstreSrd[] }).Monsters;
const ADVERSAIRES = ["bandit", "ogre", "hill-giant", "young-red-dragon", "adult-red-dragon", "ancient-red-dragon"];

function creature(cle: string): Combattant & { fp: number } {
  const m = SRD.find((x) => x.index === cle);
  if (!m) throw new Error(`Bloc du SRD introuvable : ${cle}`);
  const bloc = sauvegardesDeFond({
    armor_class: m.armor_class[0]!.value,
    hit_points: m.hit_points,
    abilities: { str: m.strength, dex: m.dexterity, con: m.constitution, int: m.intelligence, wis: m.wisdom, cha: m.charisma },
    saving_throws: (m.proficiencies ?? []).flatMap((p) => (p.proficiency.index.startsWith("saving-throw-") ? [{ ability: p.proficiency.index.slice(13), bonus: p.value }] : [])),
  } as unknown as StatBlockBlockData);
  const actions = m.actions.map((a) => ({ name: a.name, text: a.desc }));
  const { attaques, multiattaque } = attaquesDeLaFiche(actions);
  const zone = actions.map((a) => npcSaveActionFromText(a)).find((z) => z?.failDamage);
  const n = nombresDeLaCreature(bloc, { actions: m.actions.map((a) => ({ name: a.name, description: a.desc })) });
  return {
    nom: m.name,
    fp: m.challenge_rating,
    pv: n.pv,
    ca: n.ca,
    initiative: Math.floor((m.dexterity - 10) / 2),
    round: roundDAttaques(attaques, multiattaque),
    sauvegardes: Object.fromEntries(CARACS.map((a) => [a, monsterSaveBonus(bloc, a)])) as Record<Ability, number>,
    ...(zone ? { zone } : {}),
  };
}

const pc = (x: number) => `${Math.round(x * 100)} %`;
const personnages = TYPES_DU_BANC.map(personnageDuBanc);
const reglage = { combats: COMBATS, graine: GRAINE };

console.log("## Entre égaux\n\n| Personnage | Arme ou magie | PV | CA | Attaque | Touche | Rounds |\n|---|---|---|---|---|---|---|");
for (const p of personnages) {
  const m = mesurerLeCombat(p, p, reglage);
  const attaque = p.sort?.attaque.attackBonus ?? p.round[0]!.attackBonus;
  console.log(`| ${p.nom} (${p.type.tenue.nom}) | ${p.type.magie ?? p.type.arme} | ${p.pv} | ${p.ca} | +${attaque} | ${pc((m.touche.premier + m.touche.second) / 2)} | ${m.rounds} |`);
}
const creatures = ADVERSAIRES.map(creature);
console.log("\n## Contre les blocs du SRD (victoires · le personnage touche / est touché · rounds)\n");
console.log(`| Personnage | ${creatures.map((c) => `${c.nom} (${c.pv} PV, CA ${c.ca})`).join(" | ")} |\n|---|${creatures.map(() => "---").join("|")}|`);
for (const p of personnages)
  console.log(
    `| ${p.nom} | ${creatures
      .map((c) => {
        const m = mesurerLeCombat(p, c, reglage);
        return `${pc(m.victoires)} · ${pc(m.touche.premier)} / ${m.touche.second > 0 ? pc(m.touche.second) : "—"} · ${m.rounds}`;
      })
      .join(" | ")} |`
  );

// Le même kit à tous les niveaux : arme, Réflexes et armure au même niveau, sans malus.
const NIVEAUX = [3, 5, 7, 8, 10, 12, 14, 16, 18, 20];
const aNiveau = (n: number, tenue: TypeDuBanc["tenue"]): TypeDuBanc => ({ nom: `N${n}`, arme: n, vigueur: n, reflexes: n, puissance: n, volonte: n, bouclier: n, tenue, de: { count: 1, faces: 8 } });
console.log(`\n## La part de coups qui touchent, entre égaux, par tenue\n\n| Tenue | ${NIVEAUX.join(" | ")} |\n|---|${NIVEAUX.map(() => "---").join("|")}|`);
for (const [tenue, palier] of [[CUIR, 2], [CHEMISE, 5], [HARNOIS, 8], [HARNOIS_BOUCLIER, 8]] as const)
  console.log(
    `| ${tenue.nom} | ${NIVEAUX.map((n) => {
      if (n < palier) return "—";
      const p = personnageDuBanc(aNiveau(n, tenue));
      return pc(mesurerLeCombat(p, p, reglage).touche.premier);
    }).join(" | ")} |`
  );

// Les points de vie : d'autres pentes que 6 par niveau de Vigueur.
const PENTES = [4, 5, 6, 8];
const armes = personnages.filter((p) => !p.sort);
console.log(`\n## Les points de vie : rounds entre égaux, puis victoires contre l'ogre et le géant des collines\n\n| Personnage | ${PENTES.map((x) => `10 + ${x} × Vigueur`).join(" | ")} |\n|---|${PENTES.map(() => "---").join("|")}|`);
for (const p of armes)
  console.log(
    `| ${p.nom} | ${PENTES.map((x) => {
      const q: Combattant = { ...p, pv: 10 + x * p.type.vigueur };
      const contre = (i: number) => pc(mesurerLeCombat(q, creatures[i]!, reglage).victoires);
      return `${mesurerLeCombat(q, q, reglage).rounds} · ${contre(1)} · ${contre(2)}`;
    }).join(" | ")} |`
  );

// Un sort de protection : base 13, et la moitié de son intention si c'est la meilleure défense.
console.log("\n## Un mage protégé par un sort (CA 13 + moitié de la meilleure de Réflexes et de l'intention)\n\n| Personnage | CA | Touché par son égal·e |\n|---|---|---|");
for (const p of personnages.filter((x) => x.sort)) {
  const ca = 13 + Math.floor(Math.max(p.type.reflexes, p.type.magie ?? 0) / 2);
  const q: Combattant = { ...p, ca };
  console.log(`| ${p.nom} | ${ca} | ${pc(mesurerLeCombat(q, q, reglage).touche.premier)} |`);
}
