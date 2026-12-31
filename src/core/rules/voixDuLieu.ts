import { FACTEUR_DU_TU } from "../worldgen/voix";
import type { Voix } from "../worldgen/voixListe";
import { cacheLeVrai, GENRE_DE_LA_DEFAITE, jourDeLaDefaite, sujetTuIci, voixDeLaNouvelle, voixDesGroupes } from "../worldgen/paroleEnVille";
import type { Fete } from "../worldgen/culture/fetes";
import { delitAvecArticle } from "../worldgen/loi";
import { etapesDesHeures } from "../worldgen/nouvelles";
import { nomDeLaFete } from "../../i18n/cultureFr";
import { phraseDeLaDefaite, phraseEnConfidence, PHRASE_DU_GROUPE } from "../../i18n/voixFr";
import type { SceneState } from "./scene";
import { paroleDeLaScene } from "./sceneLife";
import { graviteDe, type FaitProche } from "./tamisDuPresent";

/**
 * V4-347 (`specs/societes.md` §9.6 à §9.8) — ce que les voix de la ville où
 * l'on est ajoutent aux faits de la semaine : les placards et les prêches des
 * groupes, le signalement du personnage, les villes qui viennent de changer de
 * maître. Tout se lit dans la scène ; rien au réglage `parole` simple. Module PUR.
 */

/** Une affaire dont le pouvoir affiche le signalement. */
const AFFICHEE: ReadonlySet<string> = new Set(["recherchee", "bannie"]);

/** V4-347 (`specs/societes.md` §9.6 et §9.7) — ce que les groupes et le pouvoir font dire cette semaine dans la ville où l'on est ; rien au réglage `parole` simple. Aucune lecture. */
export function voixDeLaVille(scene: SceneState, p: { cityId: string; toWeek: number; fetes: readonly Fete[] }): FaitProche[] {
  const parole = scene.life ? paroleDeLaScene(scene, p.fetes.length > 0) : null;
  if (!parole || parole.cityId !== p.cityId) return [];
  const fait = (id: string, genre: string, voix: Voix, phrase: string): FaitProche => ({ id: id.slice(0, 160), villeId: p.cityId, jour: scene.time.day, genre, gravite: graviteDe(genre), sauts: 0, trace: true, voix, phrase: phrase.slice(0, 300) });
  const fete = p.fetes.find((f) => f.genre !== "rest_day") ?? null;
  const murs = parole.voix.some((v) => v.voix === "placards");
  const signalements = !murs ? [] : Object.entries(scene.justice ?? {}).flatMap(([ville, a]) => (parole.memeEtat.has(ville) && AFFICHEE.has(a.statut) ? [fait(`signalement:${ville}:${a.depuis}`, "signalement", "placards", `Un placard du pouvoir, sur un mur, donne le signalement du personnage, que la loi poursuit pour ${delitAvecArticle(a.delit)}.`)] : []));
  return [...voixDesGroupes(parole, scene.life!.settlement, { semaine: p.toWeek, fete: fete ? nomDeLaFete(fete) : null }).map((v) => fait(v.id, v.genre, v.voix, PHRASE_DU_GROUPE[v.voix](v.phrase))), ...signalements];
}

/** V4-347 (`specs/societes.md` §9.8) — les villes qui viennent de changer de maître, dites par une voix d'ici, une fois la nouvelle arrivée. Lues dans la scène (`connaitreLesDelais`). */
export function faitsDesDefaites(scene: SceneState): FaitProche[] {
  const parole = paroleDeLaScene(scene);
  const delais = scene.delaisDeNouvelles;
  if (!parole || !delais?.parole) return [];
  return delais.parole.defaites.flatMap((d): FaitProche[] => {
    const camp = d.perdue ? "perdue" : d.gagnee ? "gagnee" : "ailleurs";
    const tue = sujetTuIci(parole, { key: GENRE_DE_LA_DEFAITE, cityId: d.cityId }) !== null;
    const jour = jourDeLaDefaite(d, delais, tue ? FACTEUR_DU_TU : 1);
    if (jour === null || jour > scene.time.day) return [];
    const heures = delais.heures[d.cityId]!;
    const id = `defaite:${d.an}:${d.cityId}`;
    const dite = voixDeLaNouvelle(parole, { id, genre: GENRE_DE_LA_DEFAITE, cityId: d.cityId, sauts: etapesDesHeures(heures) });
    const phrase = `${d.ville} est tombée ; ce pays la tient désormais : ${d.vainqueur}.`.slice(0, 300);
    const nouvelle = { id, key: GENRE_DE_LA_DEFAITE, cityId: d.cityId, ville: d.ville, phrase, heure: (jour - Math.ceil((heures * (tue ? FACTEUR_DU_TU : 1)) / 24)) * 24 };
    const cache = cacheLeVrai(dite);
    return [
      {
        id,
        villeId: parole.cityId,
        jour,
        genre: GENRE_DE_LA_DEFAITE,
        gravite: graviteDe(GENRE_DE_LA_DEFAITE),
        sauts: etapesDesHeures(heures),
        ailleurs: true,
        origine: d.cityId,
        voix: dite.voix,
        phrase: phraseDeLaDefaite({ ville: d.ville, vainqueur: d.vainqueur, camp, dite }).slice(0, 300),
        ...(cache ? { enConfidence: { phrase: phraseEnConfidence({ ville: d.ville, phrase, tu: tue }).slice(0, 300), nouvelle } } : dite.version === "fidele" ? { nouvelle } : {}),
      },
    ];
  });
}
