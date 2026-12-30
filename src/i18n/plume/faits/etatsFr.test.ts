import { describe, expect, it } from "vitest";
import { phraseParDefaut, ref, type FaitADire } from "@/src/core/plume/fait";
import { AFFLICTIONS_SRD, avancerLesAfflictions, contagionDuSrd, exposerALaContagion, exposerAuPoison, poisonDuSrd, type Jets } from "@/src/core/rules/afflictions";
import { ETATS } from "./etatsFr";

const aube = ref("pj", "Aube", { estLePersonnage: true });
const tour = ref("t", "le dragon");
const mal = (nom: string) => ({ cle: "x", nom });
const con = { sauvegarde: "Constitution", mesures: { total: 12, dd: 10 } };
const js = "JS de Constitution 12 contre DD 10";
const avec = (plus: NonNullable<FaitADire["mesures"]>) => ({ sauvegarde: "Constitution", mesures: { total: 12, dd: 10, ...plus } });

/** Chaque sorte et chaque variante, avec la phrase écrite en dur avant V4-303, au caractère près. */
const DORES: [FaitADire, string][] = [
  [{ sorte: "resiste_au_poison_basique", acteur: aube, moyen: mal("Poison basique"), mesures: { total: 12, dd: 10 } }, "Aube résiste au poison basique (sauvegarde 12 contre DD 10)."],
  [{ sorte: "subit_le_poison", acteur: aube, moyen: mal("Poison basique"), mesures: { degats: 3 } }, "Aube subit le poison basique : 3 dégâts de poison."],
  [{ sorte: "ne_craint_pas_le_poison", acteur: aube, moyen: mal("Venin de serpent") }, "Aube ne craint pas le poison : Venin de serpent reste sans effet."],
  [{ sorte: "ne_craint_pas_le_poison", acteur: aube }, "Aube ne craint pas le poison : rien ne se passe."],
  [{ sorte: "poison_differe", acteur: aube, moyen: mal("Larmes de minuit") }, "Aube a pris des larmes de minuit : rien avant les douze coups de minuit."],
  [{ sorte: "minuit_sonne" }, "Minuit sonne."],
  [{ sorte: "resiste_au_mal", acteur: aube, moyen: mal("un poison"), ...con }, `Aube résiste à un poison (${js}).`],
  [{ sorte: "resiste_au_mal", acteur: aube, moyen: mal("Venin de serpent"), ...avec({ degats: 6 }) }, `Aube résiste à Venin de serpent (${js}) : 6 dégâts de poison.`],
  [{ sorte: "succombe_au_mal", acteur: aube, moyen: mal("un poison"), ...con }, `Aube succombe à un poison (${js}).`],
  [{ sorte: "succombe_au_mal", acteur: aube, moyen: mal("Sang d'assassin"), ...avec({ degats: 7 }), texte: "Empoisonné" }, `Aube succombe à Sang d'assassin (${js}) : 7 dégâts de poison, Empoisonné.`],
  [{ sorte: "succombe_au_mal", acteur: aube, moyen: mal("Mucus de rampant"), ...con, texte: "Empoisonné, Paralysé" }, `Aube succombe à Mucus de rampant (${js}) : Empoisonné, Paralysé.`],
  [{ sorte: "se_remet_du_mal", acteur: aube, moyen: mal("le mal"), ...avec({ compte: 1 }) }, `Aube se remet du mal (${js}, 1 réussite).`],
  [{ sorte: "se_remet_du_mal", acteur: aube, moyen: mal("Venin"), ...avec({ compte: 3 }) }, `Aube se remet de Venin (${js}, 3 réussites).`],
  [{ sorte: "tient_bon_contre_le_mal", acteur: aube, moyen: mal("Venin"), ...avec({ compte: 2, sur: 3 }) }, `Aube tient bon contre Venin (${js}, 2 sur 3).`],
  [{ sorte: "souffre_du_mal", acteur: aube, moyen: mal("Venin"), ...con }, `Aube souffre encore de Venin (${js}).`],
  [{ sorte: "souffre_du_mal", acteur: aube, moyen: mal("Venin"), ...avec({ degats: 4 }) }, `Aube souffre encore de Venin (${js}) : 4 dégâts de poison.`],
  [{ sorte: "mal_dissipe", moyen: mal("le mal") }, "le mal se dissipe."],
  [{ sorte: "reprend_conscience", acteur: aube }, "Aube reprend conscience."],
  [{ sorte: "reprend_conscience", acteur: aube, circonstances: ["secoue"] }, "Aube reprend conscience, secoué·e."],
  [{ sorte: "mal_neutralise", cible: aube, moyen: mal("Venin") }, "Venin ne fait plus effet chez Aube."],
  [{ sorte: "mal_quitte", cible: aube, moyen: mal("Peur : le dragon") }, "Peur : le dragon quitte Aube."],
  [{ sorte: "echappe_au_mal", acteur: aube, moyen: mal("Fièvre rieuse"), ...con }, `Aube échappe à Fièvre rieuse (${js}).`],
  [{ sorte: "contracte_le_mal", acteur: aube, moyen: mal("Fièvre rieuse"), ...con }, `Aube contracte Fièvre rieuse (${js}).`],
  [{ sorte: "tombe_malade", acteur: aube }, "Aube tombe malade."],
  [{ sorte: "tombe_malade", acteur: aube, moyen: mal("Fièvre rieuse"), mesures: { epuisement: 1 } }, "Aube tombe malade : Fièvre rieuse (1 niveau d'Épuisement)."],
  [{ sorte: "tombe_malade", acteur: aube, moyen: mal("Pourriture oculaire"), texte: "Aveuglé" }, "Aube tombe malade : Pourriture oculaire (Aveuglé)."],
  [{ sorte: "tombe_malade", acteur: aube, mesures: { epuisement: 1 }, texte: "Empoisonné" }, "Aube tombe malade (1 niveau d'Épuisement, Empoisonné)."],
  [{ sorte: "guerit_du_mal", acteur: aube, moyen: mal("Peste"), ...con }, `Aube guérit de Peste (${js}).`],
  [{ sorte: "guerit_du_mal", acteur: aube, moyen: mal("Peste"), ...avec({ compte: 1 }) }, `Aube guérit de Peste (${js}, 1 réussite).`],
  [{ sorte: "guerit_du_mal", acteur: aube, moyen: mal("le mal"), texte: "heal" }, "Aube guérit du mal (Guérison)."],
  [{ sorte: "guerit_par_onguent", acteur: aube, moyen: mal("Pourriture") }, "Aube guérit de Pourriture : l'onguent a fait son œuvre."],
  [{ sorte: "mal_reprend", cible: aube, moyen: mal("Pourriture") }, "L'onguent ne fait plus effet : Pourriture reprend Aube."],
  [{ sorte: "va_mieux_a_l_aube", acteur: aube, ...avec({ epuisement: 1 }) }, `À l'aube, Aube va mieux (${js}) : Épuisement 1.`],
  [{ sorte: "s_affaiblit_a_l_aube", acteur: aube, ...avec({ epuisement: 0 }) }, `À l'aube, Aube s'affaiblit (${js}) : Épuisement 0.`],
  [{ sorte: "lutte_contre_le_mal", acteur: aube, moyen: mal("Peste"), ...con }, `Aube lutte encore contre Peste (${js}).`],
  [{ sorte: "gagne_sur_le_mal", acteur: aube, moyen: mal("Peste"), ...avec({ compte: 1, sur: 3 }) }, `Aube gagne du terrain sur Peste (${js}, 1 sur 3).`],
  [{ sorte: "reprime_un_fou_rire", acteur: aube, ...con }, `Aube réprime un fou rire (${js}).`],
  [{ sorte: "pris_d_un_fou_rire", acteur: aube, ...avec({ degats: 5 }), texte: "Neutralisé" }, `Aube part d'un fou rire incontrôlable (${js}) : 5 dégâts psychiques, Neutralisé.`],
  [{ sorte: "onguent_reprime", cible: aube, moyen: mal("le mal"), mesures: { heures: 24, compte: 48, sur: 72 } }, "L'onguent réprime le mal chez Aube pour 24 heures (48 heures de suite sur 72)."],
  [{ sorte: "repos_sans_dessus", acteur: aube, ...con }, `Aube se repose, sans prendre le dessus (${js}).`],
  [{ sorte: "sort_de_convalescence", acteur: aube, ...avec({ heures: 24 }) }, `Aube sort de sa convalescence avec plus de forces (${js}) : Avantage contre la maladie pendant 24 heures.`],
  [{ sorte: "epuisement_actuel", acteur: aube, mesures: { epuisement: 2 } }, "Aube : Épuisement 2."],
  [{ sorte: "enduit_une_arme", acteur: aube, moyen: mal("Venin de serpent") }, "Aube enduit son arme de venin de serpent."],
  [{ sorte: "enduit_une_arme", acteur: aube, moyen: mal("Poison basique"), mesures: { quantite: 1 } }, "Aube enduit un projectile de poison basique."],
  [{ sorte: "enduit_une_arme", acteur: aube, moyen: mal("Poison basique"), mesures: { quantite: 3 } }, "Aube enduit 3 projectiles de poison basique."],
  [{ sorte: "recueille_du_poison", acteur: aube, moyen: mal("Venin de serpent"), mesures: { total: 20, dd: 20 } }, "Aube recueille une dose de venin de serpent (Intelligence (Nature) 20 contre DD 20)."],
  [{ sorte: "se_pique_au_poison", acteur: aube, mesures: { total: 15, dd: 20 } }, "Aube se pique en voulant recueillir le poison (Intelligence (Nature) 15 contre DD 20)."],
  [{ sorte: "manque_la_recolte", acteur: aube, mesures: { total: 16, dd: 20 } }, "Aube ne parvient pas à extraire le poison (Intelligence (Nature) 16 contre DD 20)."],
  [{ sorte: "garde_son_sang_froid", acteur: aube, cible: tour, ...con }, `Aube garde son sang-froid devant le dragon (${js}).`],
  [{ sorte: "saisi_d_effroi", acteur: aube, cible: tour, ...con }, `Aube est saisi·e d'effroi devant le dragon (${js}) : Effrayé.`],
  [{ sorte: "assaut_sur_l_esprit", acteur: aube, cible: tour, ...con }, `le dragon assaille l'esprit d'Aube (${js}) : l'esprit tient bon.`],
  [{ sorte: "assaut_sur_l_esprit", acteur: aube, cible: tour, ...avec({ degats: 9 }) }, `le dragon assaille l'esprit d'Aube (${js}) : 9 dégâts psychiques.`],
  [{ sorte: "effet_court_refuse" }, "Un effet à court terme est Effrayé, Neutralisé ou Étourdi."],
  [{ sorte: "ebranle", acteur: { ...aube, genre: "f" }, texte: "Étourdi", mesures: { minutes: 4 } }, "Aube est ébranlée : Étourdi pendant 4 minutes."],
  [{ sorte: "ebranle", acteur: aube, texte: "Étourdi", mesures: { minutes: 4 } }, "Aube est ébranlé·e : Étourdi pendant 4 minutes."],
  [{ sorte: "garde_une_sequelle", acteur: aube, moyen: mal("Sagesse"), mesures: { heures: 30 } }, "Aube garde une séquelle : Désavantage aux tests de Sagesse pendant 30 heures."],
  [{ sorte: "garde_une_sequelle", acteur: aube, moyen: mal("Sagesse") }, "Aube garde une séquelle : Désavantage aux tests de Sagesse, jusqu'à Restauration suprême."],
  [{ sorte: "manque_quitte", acteur: aube }, "Le manque quitte Aube aussitôt."],
  [{ sorte: "rechute", acteur: aube, moyen: mal("Lotus") }, "Aube rechute : le sevrage de « Lotus » est à reprendre."],
  [{ sorte: "envie_sans_dependre", acteur: aube, ...con }, `Aube en a envie d'une autre, sans en dépendre (${js}).`],
  [{ sorte: "devient_dependant", acteur: aube, moyen: mal("Lotus"), ...con }, `Aube dépend maintenant de « Lotus » (${js}).`],
  [{ sorte: "ne_depend_plus", acteur: aube, moyen: mal("Lotus"), ...avec({ compte: 1 }) }, `Aube ne dépend plus de « Lotus » (${js}, 1 réussite d'affilée).`],
  [{ sorte: "ne_depend_plus", acteur: aube, moyen: mal("Lotus"), ...avec({ compte: 2 }) }, `Aube ne dépend plus de « Lotus » (${js}, 2 réussites d'affilée).`],
  [{ sorte: "ne_depend_plus", acteur: aube, moyen: mal("Lotus"), texte: "un soin magique" }, "Aube ne dépend plus de « Lotus » (un soin magique)."],
  [{ sorte: "tient_sans_sa_substance", acteur: aube, moyen: mal("Lotus"), ...avec({ compte: 1, sur: 2 }) }, `À l'aube, Aube tient sans « Lotus » (${js}, 1 sur 2).`],
  [{ sorte: "en_manque", acteur: aube, moyen: mal("Lotus"), ...con, texte: "Épuisement +1" }, `À l'aube, Aube est en manque de « Lotus » (${js}) : Épuisement +1 jusqu'à la prochaine aube.`],
  [{ sorte: "soin_apaise", acteur: aube, moyen: mal("Lotus"), mesures: { compte: 1, sur: 2 } }, "Le soin apaise Aube, qui tient mieux sans « Lotus » (1 sur 2)."],
  [{ sorte: "soins_sans_effet", acteur: aube, moyen: mal("Lotus"), mesures: { total: 8, dd: 15 } }, "Les soins n'aident pas Aube à se passer de « Lotus » (Médecine 8 contre DD 15)."],
  [{ sorte: "soins_aident", acteur: aube, moyen: mal("Lotus"), mesures: { total: 17, dd: 15 } }, "Les soins aident Aube à se passer de « Lotus » (Médecine 17 contre DD 15) : Avantage au prochain jet."],
];

describe("poisons, contagions, dépendances, peurs (V4-303)", () => {
  it.each(DORES)("redonne la phrase d'avant au caractère près (%#)", (f, phrase) => expect(phraseParDefaut(f)).toBe(phrase));
  it("chaque sorte de cette famille a sa phrase dorée", () => expect(new Set(DORES.map(([f]) => f.sorte))).toEqual(new Set(Object.keys(ETATS))));
});

describe("un mal ignoré ne passe pas dans le fait typé (règle 5)", () => {
  const pose = { porteur: "pj", source: "pnj", qui: "Aube", round: null, maintenant: 0, aSonInsu: true };
  const jets = (total: number): Jets => ({ sauvegarde: () => total, de: () => 1 });
  const ctx = { qui: () => "Aube", epuisement: () => 0 };

  it.each(["serpent-venom", "assassins-blood", "crawler-mucus"])("poison %s : ni sa clé ni son nom", (cle) => {
    const poison = poisonDuSrd(cle, AFFLICTIONS_SRD)!;
    for (const total of [1, 30]) {
      const c = exposerAuPoison(poison, pose, jets(total));
      const suite = avancerLesAfflictions(c.poser, { kind: "remede", porteur: "pj", remede: "heal", maintenant: 1 }, jets(total), ctx);
      const dit = JSON.stringify([...c.types, ...suite.types]);
      expect(c.types.length).toBeGreaterThan(0);
      expect(dit).not.toContain(cle);
      expect(dit).not.toContain(poison.nom);
    }
  });

  it("contagion : la maladie qui se déclare et se combat reste sans nom", () => {
    const k = contagionDuSrd("sewer-plague")!;
    const expo = exposerALaContagion(k, { ...pose, typeDeCreature: "humanoid", espece: null, dejaAtteinte: false }, jets(1));
    const declaree = avancerLesAfflictions(expo.poser, { kind: "temps", jusqua: 60 * 24 * 60 }, jets(1), ctx);
    const soignee = avancerLesAfflictions(declaree.remplacer, { kind: "repos_long", porteur: "pj", fin: 90 * 24 * 60 }, jets(30), ctx);
    const dit = JSON.stringify([...expo.types, ...declaree.types, ...soignee.types]);
    expect(declaree.types.length).toBeGreaterThan(0);
    expect(dit).not.toContain(k.cle);
    expect(dit).not.toContain(k.nom);
  });
});
