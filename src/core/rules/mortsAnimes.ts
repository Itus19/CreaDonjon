import type { GameTime, SceneState } from "./scene";

/**
 * V4-195 (Animation des morts, choix de l'auteur du 21 décembre) — les morts-vivants qu'un personnage anime : chacun
 * a sa page du wiki (fiche du squelette ou du zombi), suit le personnage comme un familier et se bat dans son camp.
 * Il obéit 24 heures (`jusqua`, en minutes du monde) ; relancer le sort avant l'échéance réaffirme l'emprise sur
 * quatre d'entre eux (deux de plus par niveau au-delà du 3e) au lieu d'en animer un nouveau. À l'échéance, il cesse
 * d'obéir : il quitte la suite du personnage et devient hostile. Pur.
 */
export const CONTROLE_MINUTES = 24 * 60;

export interface MortAnime {
  entityId: string;
  /** La minute du monde où l'emprise prend fin. */
  jusqua: number;
  /** La fiche de la créature du SRD (`skeleton`, `zombie`). */
  cle: string;
}

/** Os ou cadavre : la phrase dit « zombi » ou « cadavre » pour un zombi ; sinon, un squelette. */
export function creatureAnimee(texte: string): "skeleton" | "zombie" {
  return /\b(zombi\w*|zombie\w*|cadavre\w*|corps)\b/.test(sansAccents(texte)) ? "zombie" : "skeleton";
}

export function enMinutesDuMonde(t: GameTime): number {
  return t.day * 1440 + t.hour * 60 + t.minute;
}

/** Les créatures animées par un lancer : une au 3e niveau, deux de plus par niveau au-delà. */
export function nombreAAnimer(niveau: number): number {
  return Math.max(1, 1 + 2 * (niveau - 3));
}

/** Les créatures reprises par un lancer : quatre au 3e niveau, deux de plus par niveau au-delà. */
export function nombreAReprendre(niveau: number): number {
  return Math.max(4, 4 + 2 * (niveau - 3));
}

export function sousControle(m: MortAnime, maintenant: GameTime): boolean {
  return enMinutesDuMonde(maintenant) < m.jusqua;
}

/** Ceux dont l'emprise a pris fin à cette heure du monde. */
export function echusAuTemps(liste: readonly MortAnime[], maintenant: GameTime): MortAnime[] {
  return liste.filter((m) => !sousControle(m, maintenant));
}

/**
 * Relancer le sort : les créatures encore sous contrôle, les plus proches de l'échéance d'abord, jusqu'au maximum,
 * reçoivent leur nouvelle échéance.
 */
export function aReprendre(liste: readonly MortAnime[], maintenant: GameTime, max: number, nouvelleEcheance: number): MortAnime[] {
  return liste
    .filter((m) => sousControle(m, maintenant))
    .sort((a, b) => a.jusqua - b.jusqua)
    .slice(0, Math.max(0, max))
    .map((m) => ({ ...m, jusqua: nouvelleEcheance }));
}

/**
 * À la table (V4-195) : les morts animés n'ont pas de page ; chacun garde le nom de sa ligne de combat (« Squelette 2 »)
 * comme identifiant, la numérotation continuant après ceux qui obéissent déjà.
 */
export function animesALaTable(deja: readonly MortAnime[], p: { cle: string; nomDeBase: string; total: number; jusqua: number }): MortAnime[] {
  const pris = new Set(deja.map((m) => m.entityId));
  const out: MortAnime[] = [];
  let n = 1;
  while (out.length < p.total) {
    const nom = `${p.nomDeBase} ${n}`;
    if (!pris.has(nom)) out.push({ entityId: nom, jusqua: p.jusqua, cle: p.cle });
    n += 1;
  }
  return out;
}

/** Une minute du monde en clair : « jour 3, 14 h 05 ». */
export function echeanceEnClair(minute: number): string {
  const jour = Math.floor(minute / 1440);
  const reste = minute - jour * 1440;
  return `jour ${jour}, ${Math.floor(reste / 60)} h ${String(reste % 60).padStart(2, "0")}`;
}

const sansAccents = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** La phrase relance-t-elle le sort pour garder l'emprise, plutôt que pour animer un nouveau mort ? */
export function reaffirmeDansLaPhrase(texte: string): boolean {
  return /\b(reaffirm\w*|reprend\w*|prolong\w*|garde\w* (le )?controle|renouvel\w*)\b/.test(sansAccents(texte));
}

/**
 * Les morts-vivants d'un maître qui le suivent et entrent au combat dans son camp : ceux qui lui obéissent encore et sont présents.
 */
export function mortsQuiSuivent(scene: SceneState, maitreId: string): string[] {
  const presents = new Set(scene.present.map((x) => x.entityId));
  return (scene.mortsAnimes?.[maitreId] ?? []).filter((m) => enMinutesDuMonde(scene.time) < m.jusqua && presents.has(m.entityId)).map((m) => m.entityId);
}
