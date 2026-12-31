import type { Pensees } from "@/src/core/psyche/pensees";
import { poleBandLabel } from "@/src/core/psyche/poles";
import type { PersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import type { WorldviewBlockData } from "@/src/core/schemas/blocks/worldview";
import { PERSONALITY_POLES_FR, WORLDVIEW_POLES_FR } from "@/src/i18n/fr";

/** V5-40 — les pensées lues, en mots : jamais un nombre. */
const ENVERS_TOI: Readonly<Record<Pensees["attitude"], string>> = {
  amicale: "du bien",
  indifferente: "rien de tranché",
  hostile: "du mal",
};

function secretFr(facette: string, p: PersonalityBlockData | null, v: WorldviewBlockData | null): string | null {
  const i = facette.indexOf(":");
  const [genre, cle] = [facette.slice(0, i), facette.slice(i + 1)];
  if (genre === "aspiration") return `aspire en secret à ${p?.aspirations.find((a) => a.id === cle)?.text ?? "quelque chose"}`;
  if (genre === "line") return `ne franchira pas cette ligne : ${p?.lines[Number(cle)] ?? ""}`;
  if (genre === "limit") return `a cette limite : ${p?.limits[Number(cle)] ?? ""}`;
  const pole = genre === "pole" ? p?.poles.find((x) => x.key === cle) : null;
  if (pole) return `a ce tempérament : ${poleBandLabel(PERSONALITY_POLES_FR[pole.key], pole.value)}`;
  const conviction = genre === "worldview" ? v?.poles.find((x) => x.key === cle) : null;
  return conviction ? `a cette conviction : ${poleBandLabel(WORLDVIEW_POLES_FR[conviction.key], conviction.value)}` : null;
}

export function penseesFr(nom: string, lu: Pensees, p: PersonalityBlockData | null, v: WorldviewBlockData | null): string {
  const secret = lu.secret ? secretFr(lu.secret, p, v) : null;
  return `Dans les pensées de ${nom} : cette personne pense ${ENVERS_TOI[lu.attitude]} du personnage${secret ? `, et ${secret}` : " ; rien d'autre que le personnage ne sache déjà"}.`;
}
