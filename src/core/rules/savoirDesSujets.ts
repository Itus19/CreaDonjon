import { SeededRng } from "../dice/rng";
import { deriveSeed } from "../worldgen/seed";
import { LIENS_DITS_FR, MENSONGES_FR, VIE_DITE_FR } from "@/src/i18n/conversationFr";
import { entiteDuSujet, feintDIgnorer, type CleDeSujet, type Etape, type SavoirDuSujet, type SujetFixe } from "./conversation";
import { CARREFOURS, lieuHabituel, momentDuJour, ouLaTrouver, rumeursConnues, type PresentQuiParle, type VieDeLAbsent } from "./parolesDuTour";
import { dispositionEnvers } from "../psyche/disposition";
import { confierait } from "./quetesDuTour";
import { fauxTemoignage } from "./versionsFausses";

/**
 * V4-228 (`specs/module-joueur-et-solo.md` §B4.3) — Ce qu'un présent sait d'un
 * sujet : les cercles de savoir, et les étapes de la réponse, de la plus
 * ouverte à la plus gardée. Calculé à la demande, jamais stocké ; les tirages
 * sont figés par la graine (partie, personne, entité).
 *
 * Tout ce qui sort d'ici est un secret du serveur : seule la réponse décidée
 * (`conversation.ts`) part à l'écran (règle 5).
 *
 * Module PUR.
 */
export interface EntiteDuMonde {
  id: string;
  /** Le nom que la table lui connaît, jamais un vrai nom secret. */
  name: string;
  kind: string;
}

export interface LienDuMonde {
  from: string;
  type: string;
  to: string;
  /** Réservé au MJ : c'est un secret. */
  secret: boolean;
}

/** Une intrigue en cours, telle que le moteur la connaît. */
export interface IntrigueEnCours {
  /** Ce qui s'y trame, en une phrase. */
  dit: string;
  /** Celles et ceux qui la mènent, et ont donc quelque chose à cacher. */
  meneurs: ReadonlySet<string>;
  /** Tout le monde qui y tient un rôle. */
  gens: ReadonlySet<string>;
}

export interface MondeDuSavoir {
  graine: number;
  day: number;
  hour: number;
  lieuId: string;
  cityId: string | null;
  entites: ReadonlyMap<string, EntiteDuMonde>;
  liens: readonly LienDuMonde[];
  intrigues: readonly IntrigueEnCours[];
  presentIds: ReadonlySet<string>;
}

/** Ce que porte la page de l'entité dont on parle. */
export interface PageDuSujet {
  /** Le métier que tout le monde lui connaît. */
  metier: string | null;
  /** Le premier paragraphe que la personne qui joue peut lire. */
  description: string | null;
  /** Ce que la page réserve au MJ. */
  secret: string | null;
  aspiration: string | null;
  vie: VieDeLAbsent;
}

export interface QuiRepond {
  present: PresentQuiParle;
  metier: string | null;
  /** Son vrai nom s'il est gardé secret, sinon `null`. */
  vraiNom: string | null;
  secret: string | null;
}

const FAMILLE = new Set(["parent_of", "sibling_of", "half_sibling_of", "married_to", "partner_of", "adopted_by", "step_parent_of", "ancestor_of"]);
/** Une relation assez proche pour qu'un secret s'y partage. */
const DE_CONFIANCE = new Set([...FAMILLE, "friend_of", "serves", "member_of", "leads"]);
/** Celles et ceux qu'on ne trahit pas (ADR 0173). */
const LES_SIENS = new Set([...FAMILLE, "serves", "member_of", "leads", "works_at"]);
const DANS = new Set(["part_of", "located_in"]);
const PERSONNES = new Set(["character", "npc"]);

const estUnePersonne = (e: EntiteDuMonde) => PERSONNES.has(e.kind);
const entre = (l: LienDuMonde, a: string, b: string) => (l.from === a && l.to === b) || (l.from === b && l.to === a);

const REPLIQUE_MAX = 260;
/** Un paragraphe de page dans une bouche : des phrases entières, pas une page. */
function enBref(texte: string): string {
  const net = texte.replace(/\s+/g, " ").trim();
  if (net.length <= REPLIQUE_MAX) return net;
  const coupe = net.slice(0, REPLIQUE_MAX);
  const fin = Math.max(coupe.lastIndexOf(". "), coupe.lastIndexOf("! "), coupe.lastIndexOf("? "));
  return fin > 60 ? coupe.slice(0, fin + 1) : `${coupe.slice(0, coupe.lastIndexOf(" "))}…`;
}
const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const sansPoint = (s: string) => s.replace(/[.\s]+$/, "");

/** Les lieux de la localité où l'on est : la ville et ce qu'elle contient ; à défaut, ce lieu seul. */
function localite(m: MondeDuSavoir): Set<string> {
  const lieux = new Set([m.lieuId, ...(m.cityId ? [m.cityId] : [])]);
  const file = [...lieux];
  while (file.length > 0) {
    const ici = file.pop()!;
    for (const l of m.liens) {
      if (l.to !== ici || !DANS.has(l.type) || lieux.has(l.from)) continue;
      const e = m.entites.get(l.from);
      if (!e || estUnePersonne(e)) continue;
      lieux.add(l.from);
      file.push(l.from);
    }
  }
  return lieux;
}

/** Le savoir de cette personne, prêt à être interrogé sur plusieurs entités (la liste des sujets en demande beaucoup). */
export function cerclesDe(present: Pick<PresentQuiParle, "id" | "archetype">, m: MondeDuSavoir): (cible: string) => 0 | 1 | 2 | 3 | null {
  const ici = localite(m);
  const travail = new Set(m.liens.filter((l) => l.from === present.id && l.type === "works_at").map((l) => l.to));
  const proches = new Set(m.liens.flatMap((l) => (l.from === present.id ? [l.to] : l.to === present.id ? [l.from] : [])));
  for (const l of m.liens) if (l.type === "works_at" && travail.has(l.to)) proches.add(l.from);
  // Mener une même affaire rapproche, pour le meilleur ou pour le pire.
  for (const i of m.intrigues) if (i.gens.has(present.id)) for (const g of i.gens) proches.add(g);
  const carrefour = present.archetype !== null && CARREFOURS.has(present.archetype);
  return (cible) => {
    if (cible === present.id) return 0;
    if (proches.has(cible)) return 1;
    const e = m.entites.get(cible);
    if (!e) return null;
    if (ici.has(cible) || m.presentIds.has(cible)) return 2;
    const attaches = m.liens.filter((l) => l.from === cible && ici.has(l.to));
    // Une personne qui travaille au vu de tous, ou qui gouverne, est connue de la localité.
    if (attaches.some((l) => (l.type === "works_at" || l.type === "leads") && !l.secret)) return 2;
    // Même mesure que « où trouver quelqu'un » (V4-22).
    const chance = (attaches.length > 0 ? 50 : 25) + (carrefour ? 35 : 0);
    return new SeededRng(deriveSeed(m.graine, "cercle", present.id, cible)).nextInt(100) < chance ? 3 : null;
  };
}

/** Cette personne, ou l'un des siens, mène une intrigue où l'entité tient un rôle. */
function aProtegerSur(presentId: string, cible: string, m: MondeDuSavoir): boolean {
  const siens = new Set([presentId, ...m.liens.flatMap((l) => (!FAMILLE.has(l.type) ? [] : l.from === presentId ? [l.to] : l.to === presentId ? [l.from] : []))]);
  return m.intrigues.some((i) => i.gens.has(cible) && [...siens].some((id) => i.meneurs.has(id)));
}

const RIEN = (renvoi: SavoirDuSujet["renvoi"] = null): SavoirDuSujet => ({ connait: false, etapes: [], renvoi, versionFausse: null });

/** Vers qui l'on renvoie : quelqu'un ou un lieu lié au sujet et que la personne connaît ; à défaut, un lieu de passage. */
function renvoiPour(present: PresentQuiParle, cible: string, m: MondeDuSavoir, cercle: (id: string) => number | null): SavoirDuSujet["renvoi"] {
  for (const l of m.liens) {
    if (l.secret || (l.from !== cible && l.to !== cible)) continue;
    const autre = m.entites.get(l.from === cible ? l.to : l.from);
    if (!autre || autre.id === present.id || m.presentIds.has(autre.id) || autre.id === m.lieuId || autre.id === m.cityId) continue;
    const c = cercle(autre.id);
    if (c !== null && c <= 2) return { id: autre.id, vers: autre.name };
  }
  return renvoiOrdinaire(present);
}

/** Vers un lieu de passage ; qui en tient déjà un n'a personne vers qui renvoyer. */
const renvoiOrdinaire = (present: PresentQuiParle): SavoirDuSujet["renvoi"] =>
  present.archetype !== null && CARREFOURS.has(present.archetype) ? null : { id: null, vers: "l'auberge la plus proche, où tout se raconte" };

function savoirSurUneEntite(qui: QuiRepond, id: string, page: PageDuSujet, m: MondeDuSavoir): SavoirDuSujet {
  const { present } = qui;
  const cible = m.entites.get(id);
  if (!cible) return RIEN();
  const cercleDe = cerclesDe(present, m);
  const cercle = cercleDe(id);
  if (cercle === null || cercle === 0) return RIEN(renvoiPour(present, id, m, cercleDe));

  const nomDe = (x: string) => m.entites.get(x)?.name ?? null;
  const personne = estUnePersonne(cible);
  const aProteger = aProtegerSur(present.id, id, m) ? ({ aProteger: true } as const) : {};
  const liens = m.liens.filter((l) => l.from === id || l.to === id);

  const travail = personne ? liens.find((l) => l.from === id && l.type === "works_at" && !l.secret && nomDe(l.to)) : undefined;
  const situe = personne ? undefined : liens.find((l) => l.from === id && DANS.has(l.type) && !l.secret && nomDe(l.to));
  const attache = travail ?? situe;
  const morceaux = [
    page.metier ? `${majuscule(sansPoint(page.metier))}.` : null,
    page.description && !page.metier ? enBref(page.description) : null,
    travail ? `Cette personne travaille ${travail.to === m.lieuId ? "ici même" : `à cet endroit : ${nomDe(travail.to)}`}.` : null,
    situe ? `Cela se trouve à cet endroit : ${nomDe(situe.to)}.` : null,
    personne && !m.presentIds.has(id) ? ouLaTrouver({ day: m.day, hour: m.hour, vie: page.vie }) : null,
  ].filter((x): x is string => x !== null);
  const etapes: Etape[] = [
    {
      rang: 0,
      couche: "ouverte",
      sorte: cercle === 3 ? "oui_dire" : "renseigner",
      dit: `${cible.name} ? ${morceaux.length > 0 ? morceaux.join(" ") : "Je connais le nom, guère plus."}`,
      nomme: attache ? [attache.to] : [],
      ...aProteger,
    },
  ];

  if (cercle === 1) {
    const raconte = (l: LienDuMonde) => LIENS_DITS_FR[l.type]?.(nomDe(l.from)!, nomDe(l.to)!) ?? null;
    // Ce qui les lie tous deux se dit de soi ; ici, on parle d'elle et des autres.
    const autres = liens.filter((l) => l !== attache && !DANS.has(l.type) && !entre(l, id, present.id) && nomDe(l.from) && nomDe(l.to) && raconte(l));
    const prive = autres.find((l) => !l.secret);
    const reserve = prive ? raconte(prive) : page.aspiration ? `Ce que ${cible.name} désire : ${sansPoint(page.aspiration)}.` : null;
    if (reserve) etapes.push({ rang: 1, couche: "reservee", sorte: "renseigner", dit: reserve, nomme: prive ? [prive.from, prive.to].filter((x) => x !== id) : [], ...aProteger });

    const communs = m.intrigues.find((i) => i.gens.has(present.id) && i.gens.has(id));
    const deConfiance = m.liens.some((l) => entre(l, id, present.id) && (DE_CONFIANCE.has(l.type) || l.type === "works_at"));
    const initie = communs !== undefined || (deConfiance && new SeededRng(deriveSeed(m.graine, "secret", present.id, id)).nextInt(2) === 0);
    const cache = autres.find((l) => l.secret);
    const garde = communs ? enBref(communs.dit) : page.secret ? enBref(page.secret) : cache ? raconte(cache) : null;
    if (initie && garde) {
      const desSiens = m.liens.some((l) => entre(l, id, present.id) && LES_SIENS.has(l.type));
      etapes.push({ rang: 2, couche: "gardee", sorte: "se_confier", dit: garde, nomme: !communs && !page.secret && cache ? [cache.from, cache.to].filter((x) => x !== id) : [], ...(desSiens ? { trahit: true as const } : {}), ...aProteger });
    }
  }

  const versionFausse = versionFausseSur(present, cible, page, m);
  // Feindre l'ignorance se dit comme une ignorance vraie, renvoi compris (§B4.10).
  return { connait: true, etapes, renvoi: versionFausse === null ? renvoiOrdinaire(present) : null, versionFausse };
}

/** Le mensonge tient d'une fois sur l'autre : le lieu prétendu ne dépend pas de l'heure de la question. */
function versionFausseSur(present: PresentQuiParle, cible: EntiteDuMonde, page: PageDuSujet, m: MondeDuSavoir): string | null {
  if (feintDIgnorer({ graine: m.graine, pnj: present.id, cle: `ent-${cible.id}` })) return null;
  const rng = new SeededRng(deriveSeed(m.graine, "mensonge", present.id, cible.id));
  if (!estUnePersonne(cible)) return MENSONGES_FR.chose[rng.nextInt(MENSONGES_FR.chose.length)]!;
  return `${cible.name} ? ${fauxTemoignage(rng, { vrai: lieuHabituel(page.vie.archetype, 14), moment: momentDuJour(m.hour) })}`;
}

/** Ce que porte la scène pour les sujets fixes. */
export interface FaitsDesSujetsFixes {
  lieu: { description: string | null; secret: string | null };
  /** Les phrases des nouvelles que le lieu raconte, la plus récente à la fin. */
  nouvelles: readonly { id: string; phrase: string; genre?: string }[];
  /** V4-347 : ce que la ville ne dit qu'à qui a sa confiance, la version vraie de ce qui blesse le pouvoir. `tu` : il est interdit d'en parler. */
  confidences?: readonly { id: string; phrase: string; tu: boolean }[];
  /** `null` : pas de légende ici. */
  legende: string | null;
  /** Ce qui est à la carte du lieu. */
  offres: readonly string[];
  /** Les proches calculés de cette personne (V4-238). */
  proches: readonly { id: string; label: string }[];
  /** V4-387 : ce qu'elle dit de ses enfants ; absent là où la parenté est restée simple. */
  siens?: { enfants: string | null; perdus: string | null; cache: string | null };
  /** V4-325 : qui gouverne et la loi du trône, tels qu'on les sait ici, et la page de l'État qui reçoit ce qu'on en apprend ; absent sans trône. */
  trone?: { dit: string; etat: { id: string; label: string } | null };
}

/** Le rang d'une étape dont l'ordre change (une nouvelle, une rumeur, un proche) : tiré de ce qu'elle dit. */
const rangDe = (quoi: string) => deriveSeed(0, "etape", quoi) % 1_000_000;

const NOUVELLES_MAX = 3;
const CONFIDENCES_MAX = 2;
const OFFRES_DITES = 4;

/** Le lieu où cette personne travaille : une relation du wiki, ou le lieu présent quand la scène l'y fait travailler. */
function sonTravail(present: PresentQuiParle, m: MondeDuSavoir): LienDuMonde | undefined {
  return m.liens.find((l) => l.from === present.id && l.type === "works_at" && !l.secret && m.entites.has(l.to));
}

/** Son métier tel qu'elle le dit, en une phrase : celui de sa fiche, sinon ce qu'elle dit de sa façon de vivre. */
const metierDit = (qui: QuiRepond): string | null => (qui.metier ? `${majuscule(sansPoint(qui.metier))}.` : ((qui.present.archetype && VIE_DITE_FR[qui.present.archetype]) || null));

function etapesFixes(qui: QuiRepond, cle: SujetFixe, f: FaitsDesSujetsFixes, m: MondeDuSavoir): Etape[] {
  const { present } = qui;
  const nomDe = (x: string) => m.entites.get(x)?.name ?? null;
  const travail = sonTravail(present, m);
  const metier = metierDit(qui);
  switch (cle) {
    case "self": {
      const affaire = m.intrigues.find((i) => i.gens.has(present.id));
      const secret = affaire ? enBref(affaire.dit) : qui.secret ? enBref(qui.secret) : null;
      const aveu = present.confidences[0];
      return [
        // Une esquisse n'a que son allure pour nom : elle ne se nomme pas.
        { rang: 0, couche: "ouverte", sorte: "se_presenter", dit: [present.aUneFiche || qui.vraiNom ? `Je m'appelle ${qui.vraiNom ?? present.name}.` : null, metier ?? "Je fais ce qu'il y a à faire."].filter((x) => x !== null).join(" "), nomme: [] },
        ...(aveu ? [{ rang: 1, couche: "reservee" as const, sorte: "se_confier" as const, dit: enBref(aveu.texte), brut: true as const, nomme: [], effet: { genre: "aveu" as const, repere: aveu.repere } }] : []),
        ...(secret ? [{ rang: 2, couche: "gardee" as const, sorte: "se_confier" as const, dit: secret, brut: true as const, nomme: [], ...(affaire?.meneurs.has(present.id) ? { aProteger: true as const } : {}) }] : []),
      ];
    }
    case "job": {
      if (!metier) return [];
      const maitre = m.liens.find((l) => l.from === present.id && (l.type === "serves" || l.type === "member_of" || l.type === "leads") && m.entites.has(l.to));
      return [
        { rang: 0, couche: "ouverte", sorte: "renseigner", dit: `${metier}${travail ? ` Je travaille ${travail.to === m.lieuId ? "ici même" : `à cet endroit : ${nomDe(travail.to)}`}.` : ""}`, nomme: travail && travail.to !== m.lieuId ? [travail.to] : [] },
        ...(maitre
          ? [
              {
                rang: 1,
                couche: maitre.secret ? ("gardee" as const) : ("reservee" as const),
                sorte: "se_confier" as const,
                dit: maitre.type === "serves" ? `Je suis au service de ${nomDe(maitre.to)}.` : maitre.type === "leads" ? `C'est moi qui dirige ce groupe : ${nomDe(maitre.to)}.` : `Je fais partie de ce groupe : ${nomDe(maitre.to)}.`,
                nomme: [maitre.to],
                // Dire qui l'on sert en secret, c'est livrer les siens.
                ...(maitre.secret ? { trahit: true as const } : {}),
              },
            ]
          : []),
      ];
    }
    case "place": {
      const gens = m.liens.filter((l) => l.type === "works_at" && l.to === m.lieuId && !l.secret && l.from !== present.id && nomDe(l.from)).slice(0, 3);
      const nom = nomDe(m.lieuId);
      return [
        { rang: 0, couche: "ouverte", sorte: "renseigner", dit: [nom ? `Cet endroit ? ${nom}.` : null, f.lieu.description ? enBref(f.lieu.description) : null].filter((x) => x !== null).join(" ") || "C'est un endroit comme un autre.", nomme: [m.lieuId] },
        ...(gens.length > 0 ? [{ rang: 1, couche: "ouverte" as const, sorte: "renseigner" as const, dit: `Ici travaillent aussi : ${gens.map((l) => nomDe(l.from)).join(", ")}.`, nomme: gens.map((l) => l.from) }] : []),
        ...(f.lieu.secret && travail?.to === m.lieuId ? [{ rang: 2, couche: "gardee" as const, sorte: "se_confier" as const, dit: enBref(f.lieu.secret), nomme: [] }] : []),
      ];
    }
    case "news":
      return [
        ...[...f.nouvelles].reverse().slice(0, NOUVELLES_MAX).map((n): Etape => ({ rang: rangDe(n.id), couche: "ouverte", sorte: "nouvelle", dit: enBref(n.phrase), nomme: [], ...(n.genre ? { genre: n.genre } : {}) })),
        ...[...(f.confidences ?? [])].reverse().slice(0, CONFIDENCES_MAX).map((n): Etape => ({ rang: rangDe(`confidence-${n.id}`), couche: "reservee", sorte: "se_confier", dit: enBref(n.phrase), nomme: [], effet: { genre: "confidence", faitId: n.id, tu: n.tu } })),
        // V4-325 : qui gouverne, depuis quand ; cela s'écrit sur la page de l'État, que le personnage connaît désormais.
        ...(f.trone ? [{ rang: rangDe("trone"), couche: "ouverte" as const, sorte: "nouvelle" as const, genre: "trone", dit: f.trone.dit, nomme: f.trone.etat ? [f.trone.etat.id] : [], ...(f.trone.etat ? { surLaPage: f.trone.etat } : {}) }] : []),
        ...(f.legende ? [{ rang: rangDe("legende"), couche: "ouverte" as const, sorte: "oui_dire" as const, dit: f.legende, nomme: [], longue: true as const }] : []),
      ];
    case "trade":
      return f.offres.length === 0 ? [] : [{ rang: 0, couche: "ouverte", sorte: "montrer_carte", dit: `On trouve ici : ${f.offres.slice(0, OFFRES_DITES).join(", ")}${f.offres.length > OFFRES_DITES ? ", et le reste est à la carte" : ""}.`, nomme: [] }];
    case "me":
      return rumeursConnues(present, new Set()).map((r): Etape => ({ rang: rangDe(r.deedId), couche: "ouverte", sorte: "oui_dire", dit: `Voici le bruit qui court : ${r.claim}.`, nomme: [], effet: { genre: "reputation", deedId: r.deedId } }));
    case "family":
      return [
        ...(f.siens?.enfants ? [{ rang: rangDe("enfants"), couche: "ouverte" as const, sorte: "renseigner" as const, dit: f.siens.enfants, nomme: [] }] : []),
        ...f.proches.map((k, i): Etape => ({ rang: rangDe(k.id), couche: i === 0 ? "ouverte" : "reservee", sorte: i === 0 ? "renseigner" : "se_confier", dit: `J'ai ma famille ici : ${k.label}.`, nomme: [], proche: k })),
        ...(f.siens?.perdus ? [{ rang: rangDe("enfants-perdus"), couche: "reservee" as const, sorte: "se_confier" as const, dit: f.siens.perdus, nomme: [] }] : []),
        ...(f.siens?.cache ? [{ rang: rangDe("enfants-cache"), couche: "gardee" as const, sorte: "se_confier" as const, dit: f.siens.cache, nomme: [], aProteger: true as const }] : []),
      ];
    case "offer":
    case "ask":
      // V4-275 : `monnaieDuSavoir.ts` en dresse la liste et y répond.
      return [];
    case "quest":
      // Aucune réponse de conversation : demander du travail joue le tour, et `quetesDuTour` (V4-24) offre, refuse ou n'a rien.
      return [];
  }
}

/**
 * Les sujets fixes qui valent pour cette personne : les trois de toujours, ceux
 * qui ont quelque chose à dire, et « Du travail » auprès de qui pourrait en
 * confier. Ce qu'elle a vraiment à offrir ne se lit pas dans la liste (règle 5).
 */
export function sujetsFixesDe(qui: QuiRepond, f: FaitsDesSujetsFixes, m: MondeDuSavoir): SujetFixe[] {
  const toujours: SujetFixe[] = ["self", "place", "news"];
  const selon: SujetFixe[] = ["job", "trade", "me", "family"];
  const travail: SujetFixe[] = confierait(dispositionEnvers(qui.present.ressenti), true) ? ["quest"] : [];
  return [...toujours, ...selon.filter((c) => etapesFixes(qui, c, f, m).length > 0), ...travail];
}

export function savoirDuSujet(p: { qui: QuiRepond; cle: CleDeSujet; page: PageDuSujet | null; fixes: FaitsDesSujetsFixes; monde: MondeDuSavoir }): SavoirDuSujet {
  const entite = entiteDuSujet(p.cle);
  const savoir =
    entite === p.qui.present.id
      ? { connait: true, etapes: etapesFixes(p.qui, "self", p.fixes, p.monde), renvoi: null, versionFausse: MENSONGES_FR.soi }
      : entite !== null
        ? p.page
          ? savoirSurUneEntite(p.qui, entite, p.page, p.monde)
          : RIEN()
        : { connait: true, etapes: etapesFixes(p.qui, p.cle as SujetFixe, p.fixes, p.monde), renvoi: null, versionFausse: MENSONGES_FR.soi };
  // Une personne sans fiche n'a rien de privé que le moteur puisse connaître : ses étapes ouvertes seules.
  return p.qui.present.aUneFiche ? savoir : { ...savoir, etapes: savoir.etapes.filter((e) => e.couche === "ouverte") };
}
