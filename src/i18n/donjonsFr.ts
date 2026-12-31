import { laLangue } from "@/src/i18n/languesFr";
import { MOTIF_FR } from "@/src/i18n/cultureFr";
import type { Mecanisme } from "@/src/core/rules/mecanismes";
import type { Batisseur, SigneDeLOccupant, TraceDeLaChute } from "@/src/core/worldgen/history/donjons/batisseurs";
import type { Alerte } from "@/src/core/worldgen/history/donjons/danger";
import type { AuFond, Besoin } from "@/src/core/worldgen/history/donjons/ecologie";
import type { Niveau, Salle } from "@/src/core/worldgen/history/donjons/niveau";
import type { SourceDeTresor } from "@/src/core/worldgen/history/donjons/tresors";
import type { NiveauVivant } from "@/src/core/worldgen/history/donjons/vie";
import type { Manieres } from "@/src/core/worldgen/coutumes";
import type { Room } from "@/src/core/schemas/blocks/rooms";

/**
 * V4-356 (`specs/histoire-du-monde.md` §32.3) — les salles d'un niveau, en
 * phrases : ce qu'on y voit, jamais ce qu'elles cachent. Le piège, un passage
 * caché, un occupant et ce qu'une salle garde restent dans le `Niveau`, côté
 * serveur (règle absolue 5).
 */

interface Texte {
  /** Un nom par salle de ce genre dans un même niveau : autant que `BATISSEURS_DEF[…].max`. */
  noms: readonly [string, ...string[]];
  /** Ce qu'on y voit, un texte par nom : deux salles du même genre ne se décrivent pas pareil. */
  vues: readonly [string, ...string[]];
  /** Ce que le plan doit montrer, un objet par nom. */
  objets?: readonly string[];
}

export const SALLES_FR: Readonly<Record<Batisseur, Texte>> = {
  corridor: { noms: ["Le couloir", "Le couloir coudé", "Le long passage"], vues: ["Un passage de pierre où les pas résonnent.", "Le passage tourne deux fois ; on n'entend plus ce qu'on laisse derrière soi.", "Tout droit, sans une porte, plus loin que la lumière ne porte."] },
  stair: { noms: ["Le bas des marches"], vues: ["Des marches usées descendent jusqu'ici ; le jour ne les suit pas."], objets: ["les marches"] },
  guard_room: { noms: ["Le poste de garde", "Le second poste"], vues: ["Un banc de pierre, des crochets au mur, une vue droite sur qui arrive.", "Une table, deux tabourets, une meurtrière dans l'épaisseur du mur."], objets: ["un banc de pierre", "une meurtrière"] },
  store: { noms: ["La réserve", "La réserve du fond"], vues: ["Des étagères, des caisses, une odeur de renfermé.", "Des jarres enterrées jusqu'au col, des bouchons de cire."], objets: ["des étagères", "des jarres"] },
  chapel: { noms: ["La chapelle basse", "L'oratoire"], vues: ["Un autel étroit, des coupes noircies.", "Un agenouilloir usé, une niche vide."], objets: ["un autel étroit", "un agenouilloir"] },
  crypt: { noms: ["Le caveau", "Le caveau ancien"], vues: ["Le plafond est bas, l'air ne bouge pas.", "Les voûtes sont plus grossières ici, et plus anciennes."] },
  well: { noms: ["La salle du puits", "La citerne"], vues: ["Une margelle basse. Une pierre qu'on y jette met longtemps à répondre.", "Un bassin carré, une marche mouillée, un trait de calcaire où l'eau montait."], objets: ["la margelle", "le bassin"] },
  collapse: { noms: ["L'éboulis", "La salle affaissée"], vues: ["Le plafond a cédé. On passe entre les blocs, de biais.", "Le sol penche vers un angle. Il faut se tenir au mur."], objets: ["un éboulis", "un sol qui penche"] },
  flooded: { noms: ["La salle noyée", "Le boyau inondé"], vues: ["Une eau noire, dont on ne voit pas le fond.", "L'eau prend toute la largeur ; le plafond descend presque jusqu'à elle."], objets: ["l'eau noire", "l'eau noire"] },
  nest: { noms: ["La tanière", "Le creux aux os"], vues: ["Une litière tassée, des os, une odeur de bête.", "Un creux dans la roche, tapissé d'os cassés."] },
  cell: { noms: ["Les cellules", "La cellule du fond"], vues: ["Des portes étroites, avec un judas à hauteur d'œil.", "Un anneau au mur, des traits comptés à la pointe."], objets: ["une porte à judas", "un anneau au mur"] },
  barracks: { noms: ["Le dortoir", "Le second dortoir"], vues: ["Des couchettes en rangs, les coffres au pied.", "Des paillasses roulées, des noms taillés dans le bois."], objets: ["des couchettes", "des paillasses roulées"] },
  forge: { noms: ["La forge", "La petite forge"], vues: ["Un foyer froid, un bac de trempe vide.", "Une enclume étroite, des moules, du laitier par terre."], objets: ["un foyer froid", "une enclume"] },
  archive: { noms: ["La salle des registres", "Le scriptorium"], vues: ["Des casiers du sol au plafond, des feuilles que l'humidité a collées.", "Des pupitres en rangs, de l'encre sèche au fond des godets."], objets: ["des casiers", "des pupitres"] },
  kitchen: { noms: ["La cuisine", "L'office"], vues: ["Une cheminée large, une table entaillée.", "Des crochets, un évier de pierre, une rigole."], objets: ["une cheminée large", "un évier de pierre"] },
  great_hall: { noms: ["La grande salle basse", "La salle aux piliers"], vues: ["Des piliers se perdent dans le noir. La voix revient de loin.", "Deux rangées de piliers, et entre elles un sol usé par les pas."], objets: ["des piliers", "des piliers"] },
  vault: { noms: ["La chambre forte", "Le caveau aux coffres"], vues: ["Une porte épaisse, des murs sans une fissure.", "Des coffres scellés au sol, les couvercles relevés."], objets: ["une porte épaisse", "des coffres scellés"] },
  shaft: { noms: ["Le pied du puits de mine", "Le second puits"], vues: ["Un treuil, une benne, et le vide au-dessus.", "Des échelles de fer, dont il manque des barreaux."], objets: ["un treuil", "des échelles de fer"] },
  gallery: { noms: ["La galerie étayée", "La galerie de taille"], vues: ["Des étais noirs, des traces de pics dans la roche.", "Le filon court dans la paroi ; on s'est arrêté au milieu."], objets: ["un étai", "le filon"] },
  sanctum: { noms: ["Le fond"], vues: ["Rien ne descend plus bas. Le silence, ici, a une épaisseur."] },
};

export const TRACE_FR: Readonly<Record<TraceDeLaChute, string>> = {
  beds_and_bodies: "Des paillasses serrées ; sur certaines, il reste quelqu'un.",
  chalked_walls: "On a passé les murs à la chaux, en hâte.",
  barricade: "Une barricade de meubles, enfoncée d'un seul côté.",
  empty_stores: "Il ne reste rien à manger, ni rien à lancer : on a tenu jusqu'au bout.",
  tools_left: "Les outils sont posés comme à la fin d'une journée.",
  hasty_props: "On a étayé vite, avec ce qu'on avait.",
  hammered_images: "Les visages des images ont été martelés.",
  walled_niches: "Des niches ont été murées, et pas par la même main.",
  sealed_slabs: "Les dalles sont scellées au plomb ; le dernier sceau n'a pas de nom.",
  withered_wreaths: "Des couronnes de fleurs, en poussière : personne n'est venu en apporter d'autres.",
  broken_chains: "Des chaînes brisées, jetées contre le mur.",
  torched: "On a mis le feu, exprès : la suie part de plusieurs endroits.",
  polished_stone: "La pierre est polie, comme par des années de passage.",
  fused_offerings: "Des offrandes fondues ensemble, métal et cire.",
  warped_stone: "La pierre a coulé puis s'est figée de travers.",
  packed_in_haste: "On a trié à la hâte : le lourd est resté.",
  silt_and_cracks: "De la vase sèche, et une fissure qui court d'un mur à l'autre.",
  stripped_bare: "On a tout emporté, jusqu'aux gonds.",
};

export const SIGNE_FR: Readonly<Record<SigneDeLOccupant, string>> = {
  scratched_door: "Le bois est griffé, de l'intérieur.",
  opened_graves: "Des dalles sont poussées de côté. La poussière est fraîche.",
  gnawed_bones: "Des os rongés, dont certains sont encore clairs.",
  lair: "Une litière, tiède encore.",
  eaten_stone: "La pierre est rongée par endroits, comme par un acide.",
  slick_floor: "Le sol luit, et colle aux semelles.",
  swept_threshold: "Le seuil est balayé.",
  worn_rounds: "Une ronde a creusé son chemin dans la poussière, toujours le même.",
  barred_from_inside: "On a préparé de quoi barrer le passage, de l'intérieur.",
  campfire: "Des braises, des couvertures, des restes de repas.",
  painted_signs: "Des signes peints, et la peinture n'a pas séché partout.",
  fresh_candles: "Des bougies neuves, plantées dans la cire des anciennes.",
};

const MORTS_FR: Readonly<Record<Manieres, string>> = {
  bury: "Des fosses alignées, une dalle sur chacune.",
  burn: "Des urnes, rangées par lignées.",
  expose: "Des plateformes vides : on y laissait les morts à l'air, puis on descendait les os.",
  keep_home: "Les morts sont assis, tournés vers la porte, comme chez eux.",
};
const PORTES_FR = { low: "Les portes sont basses : il faut se courber.", high: "Les portes et les marches sont trop hautes d'un bon tiers." } as const;

/** V4-357 : ce qui prévient, à l'entrée d'un niveau dangereux. */
export const ALERTE_FR: Readonly<Record<Alerte, string>> = {
  tracks: "Des traces fraîches vont et viennent dans la poussière.",
  bones: "Des ossements ont été poussés contre le mur. Il y en a de toutes les tailles.",
  guild_plate: "Une plaque de guilde pend à un clou, tordue. Personne n'est revenu la prendre.",
  carved_warning: "On a gravé un avertissement, à hauteur d'yeux, d'une main pressée : qui descend ne remonte pas.",
};

const TRACE_DE_COMPAGNIE = {
  portes: "Des portes ont été forcées, il y a peu, avec de bons outils.",
  morts: "Des corps équipés pour l'aventure, une plaque au cou.",
} as const;

/** V4-358 : un mécanisme d'énigme, tel qu'on le voit en entrant. */
export const MECANISME_FR: Readonly<Record<Mecanisme, { nom: string; vue: string }>> = {
  key_lock: { nom: "Une serrure", vue: "Une seule serrure, et des clés pendues ailleurs, chacune avec un nom." },
  lever_order: { nom: "Des leviers", vue: "Des leviers sortent du mur, sous des plaques gravées. Ils tiennent en place une fois tirés." },
  weight_plate: { nom: "Une dalle", vue: "Une dalle s'enfonce un peu sous le doigt. À côté, douze pains de plomb, tous de cinq kilos." },
  symbol_match: { nom: "Des roues", vue: "Des roues de pierre, qui montrent chacune un signe à la fois." },
  light_beam: { nom: "Un miroir", vue: "Quatre vasques à huile, un miroir sur un pivot, et quatre figures gravées en face." },
  water_level: { nom: "Des vannes", vue: "Un bassin gradué, une année gravée à chaque cran, et trois vannes : une petite, une moyenne, une grande." },
  password: { nom: "Une porte qui écoute", vue: "Un pavillon de bronze sort du mur, à hauteur de bouche." },
  offering: { nom: "Une table d'offrande", vue: "Une table de pierre, creusée en son milieu." },
};

/** V4-357 : ce que garde le fond, pour le MJ et le récit, jamais dit avant d'y être. */
export const FOND_FR: Readonly<Record<AuFond, string>> = {
  buried_ruler: "La personne qu'on a enterrée là, et sa garde.",
  flooded_vein: "Une veine intacte, sous l'eau : on a fermé avant d'y toucher.",
  unearthed_thing: "Ce que l'on a mis au jour en creusant, et qu'il fallait laisser.",
  plague_pit: "La fosse où l'on a mis les morts de l'épidémie.",
  garrison_pay: "La paie de la garnison, et qui est resté dans les geôles.",
  sealed_shrine: "Le sanctuaire scellé : ce qu'une des deux fois voulait cacher à l'autre.",
  town_cistern: "La citerne de la ville, et ce qui l'a vidée de ses gens.",
  power_lair: "La couche de la puissance, et son amas.",
};

/** V4-357 : ce que veut un groupe à qui l'on peut parler. */
export const BESOIN_FR: Readonly<Record<Besoin, string>> = {
  food: "de quoi manger",
  passage: "un chemin sûr au travers du niveau",
  neighbour_dead: "la mort de ce qui vit à côté",
  left_alone: "qu'on les laisse tranquilles",
  thing_below: "une chose qui est au fond",
};

/** V4-357 : d'où vient un trésor, une fois trouvé. */
export const TRESOR_FR: Readonly<Record<SourceDeTresor, string>> = {
  garrison_pay: "la paie de la garnison",
  tomb_goods: "le mobilier du tombeau",
  temple_treasure: "le trésor du temple",
  gang_cache: "la cache d'une bande",
  buried_in_flight: "ce que des gens ont enterré avant de fuir",
  power_hoard: "un amas de rançons",
  unpaid_wages: "une paie jamais remontée",
  lost_company: "l'équipement d'une compagnie perdue",
};

type CeQueLeJourMontre = Pick<NiveauVivant, "alerte" | "traces" | "groupes"> & { enigme?: Pick<NonNullable<NiveauVivant["enigme"]>, "salle" | "mecanisme" | "cles"> | null };

/** Ce qui va avec la énième salle d'un genre dans le niveau. */
const enieme = (liste: readonly string[], numero: number): string | undefined => liste[Math.min(numero, liste.length) - 1];

/** Ce qu'on voit d'une salle ; les pièces de V4-43 gardent leur texte. `dites` : une trace ou un signe se dit une fois par niveau. */
function vueDeLaSalle(s: Salle, portes: Niveau["portes"], entree: boolean, dites: Set<string>, vivant: CeQueLeJourMontre | null): string {
  const uneFois = (phrase: string): string => {
    if (dites.has(phrase)) return "";
    dites.add(phrase);
    return phrase;
  };
  const vues = [
    s.batisseur ? enieme(SALLES_FR[s.batisseur].vues, s.numero)! : s.piece!.description,
    // La taille des portes se remarque une fois, en arrivant.
    entree && portes ? PORTES_FR[portes] : "",
    s.morts ? MORTS_FR[s.morts] : "",
    s.chute ? uneFois(TRACE_FR[s.chute]) : "",
    // Un gîte abandonné n'est plus tiède.
    s.signe && !s.etat.occupant && (vivant === null || vivant.groupes.some((g) => g.id.endsWith("-g0"))) ? uneFois(SIGNE_FR[s.signe]) : "",
    entree && vivant?.alerte ? ALERTE_FR[vivant.alerte] : "",
    entree && vivant?.traces.some((t) => t.portes) ? TRACE_DE_COMPAGNIE.portes : "",
    s.role === "trial" && vivant?.traces.some((t) => t.perdue) ? TRACE_DE_COMPAGNIE.morts : "",
    vivant?.enigme?.salle === s.id ? MECANISME_FR[vivant.enigme.mecanisme].vue : "",
    vivant?.enigme?.cles === s.id && !s.etat.videe ? "Des clés pendent à un clou, chacune avec un nom." : "",
    s.motif ? `Partout, le même signe : ${MOTIF_FR[s.motif]}.` : "",
    s.grave ? `Des mots sont gravés, dans ${laLangue(s.grave)}.` : "",
    ...(s.etat.laisse ?? []).map((x) => `On y a laissé : ${x.qty > 1 ? `${x.label} (${x.qty})` : x.label}.`),
  ];
  // Une pièce peut avoir reçu beaucoup de choses : on coupe à une phrase entière, dans la borne d'une pièce.
  let texte = "";
  for (const v of vues) if (v !== "" && texte.length + v.length + 1 <= 600) texte = texte === "" ? v : `${texte} ${v}`;
  return texte;
}

/**
 * Les salles d'un niveau en pièces de lieu : la carte, le plan et le récit les
 * lisent comme n'importe quelle pièce. `vivant` (V4-357) ajoute ce que le jour
 * montre : le signe du danger, le passage d'une compagnie.
 */
export function piecesDuNiveau(n: Niveau, vivant: CeQueLeJourMontre | null = null): Room[] {
  const dites = new Set<string>();
  return n.salles.map((s, k): Room => {
    const texte = s.batisseur ? SALLES_FR[s.batisseur] : null;
    const objet = enieme(texte?.objets ?? [], s.numero);
    const objets = s.piece?.features ?? (objet ? [objet] : []);
    return {
      id: s.id,
      name: texte ? enieme(texte.noms, s.numero)! : s.piece!.name,
      description: vueDeLaSalle(s, n.portes, k === 0, dites, vivant),
      kind: s.plan,
      ...(s.plan === "cour-ruinee" ? { exposure: "outdoor" as const } : {}),
      ...(objets.length > 0 ? { features: [...objets] } : {}),
    };
  });
}

/** « Le premier niveau », « le deuxième niveau ». */
const RANGS = ["premier", "deuxième", "troisième", "quatrième", "cinquième", "sixième"] as const;
export const nomDuNiveau = (rang: number): string => `Le ${RANGS[rang - 1] ?? `${rang}e`} niveau`;

/** V4-359 : ce que le jeu dit d'un pas, d'une porte, d'une fouille et d'une prise dans un niveau. */
export const EN_JEU_FR = {
  arrivee: (rang: number, piece: string) => `Le personnage est dans ${minuscule(nomDuNiveau(rang))} de ce lieu : ${piece}.`,
  passe: (piece: string, vue: string | null) => `Le personnage passe dans : ${piece}.${vue ? ` ${vue}` : ""}`,
  descend: (rang: number) => `Le personnage descend : ${minuscule(nomDuNiveau(rang))}.`,
  remonte: (rang: number) => `Le personnage remonte : ${minuscule(nomDuNiveau(rang))}.`,
  dehors: "Le personnage ressort du lieu.",
  ambigu: (noms: readonly string[]) => `Plusieurs passages répondent à la phrase (${noms.join(", ")}) : le personnage ne bouge pas. Précise lequel.`,
  rienDeNeuf: "D'ici, le personnage a déjà vu tout ce qui s'ouvre devant lui.",
  pasDeDescente: "Le personnage ne connaît aucune descente qu'il puisse rejoindre d'ici.",
  pasDeRetour: "Aucun passage connu ne ramène à l'entrée d'ici.",
  dAbordRemonter: "Le personnage est sous terre : il faut d'abord remonter au jour.",
  arrete: "Le personnage s'arrête là.",
  porteDuDedans: "De ce côté, la porte n'est tenue que par une barre : elle s'ouvre.",
  porteOuverte: { pick: "La serrure cède : la porte s'ouvre.", force: "La porte cède dans un fracas : tout le niveau l'a entendu.", spell: "Le sort a raison de la porte : elle est ouverte.", noisySpell: "La porte s'ouvre dans un grand coup sourd : tout le niveau l'a entendu.", someone: "On montre au personnage comment passer la porte : elle est ouverte." },
  traverse: "Le sort fait passer le personnage de l'autre côté de la porte.",
  bruit: "Le bruit fait venir quelqu'un.",
  descenteGardee: "La descente est gardée.",
  trouve: { passage: "En fouillant, le personnage trouve un passage caché ; il est ouvert, maintenant.", stair: "En fouillant, le personnage trouve une descente cachée.", cache: (quoi: string) => `En fouillant, le personnage trouve ${quoi}.` },
  puissanceVaincue: (nom: string) => `C'en est fini de ${nom}. Plus rien ne creuse ce lieu ni ne repeuple ce qu'on y vide ; en ville, on finira par le savoir.`,
  tresor: (quoi: string) => `Dans cette salle, sans personne pour les garder : ${quoi}.`,
  prend: (quoi: string, dont: readonly string[]) => `Le personnage prend ${quoi} : ${dont.join(", ")}.`,
  prendLesCles: (noms: readonly string[]) => `Le personnage prend : ${noms.join(", ")}.`,
  fond: (quoi: string) => `C'est ici que le lieu s'arrête. ${quoi}`,
  treve: (qui: string) => `${qui} : on laisse passer le personnage, comme convenu.`,
  parlent: (qui: string, besoin: string) => `${qui} ne frappent pas. On peut leur parler. Ce qui se dit, c'est le prix pour passer : ${besoin}.`,
  accord: (qui: string) => `L'accord est fait avec ${qui}.`,
  pasDeVivres: "Il faudrait de quoi manger pour tout ce monde, et le sac n'y suffit pas.",
  pasEncoreMort: "On attend d'abord que ce soit fait : ce qui vit à côté est encore là.",
  donneAManger: (n: number) => `Le personnage donne ${n} ration${n > 1 ? "s" : ""}.`,
  enigme: { solved: "Le mécanisme joue, et la porte s'ouvre.", reset: "Rien ne cède. Le mécanisme revient à zéro.", trap: "Ce n'était pas la réponse : quelque chose se déclenche.", pending: "Le mécanisme reste comme le personnage l'a mis ; il attend la suite." },
  indice: (texte: string) => `Le personnage comprend quelque chose : ${texte}`,
  plusDIndice: "Le mécanisme n'apprendra rien de plus au personnage.",
  pasAujourdhui: "Le personnage a déjà cherché ainsi aujourd'hui ; il faudra y revenir l'esprit reposé.",
  sansIndice: "Le personnage n'en tire rien de plus.",
  page: "La porte et son mécanisme",
  ouverte: (fait: string) => `La porte est ouverte. ${fait}`,
} as const;
const minuscule = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);
