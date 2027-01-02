import { getLocale } from "next-intl/server";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { Locale } from "@/src/i18n/request";
import { lireTaFoiEnVue } from "@/src/server/services/foiEnVue";
import { lireTaTenue } from "@/src/server/services/coutumes";
import { lireTesTroupeaux } from "@/src/server/services/troupeauDuPersonnage";
import { lireCeQueTuPossedes } from "@/src/server/services/biens";
import { lireCeQueTuGouvernes } from "@/src/server/services/gouverner";
import { lireCeQueTuDois } from "@/src/server/services/credit";
import { lireTesGens } from "@/src/server/services/emploi";
import { lireTesDevoirs } from "@/src/server/services/devoirs";
import { lireTaGuilde } from "@/src/server/services/guildeDuPersonnage";
import { lireTonLogis } from "@/src/server/services/logement";
import { lireTaMaison } from "@/src/server/services/maisonDuPersonnage";
import { lireTonSavoir } from "@/src/server/services/etudes";
import { lireTesBruits } from "@/src/server/services/bruits";
import { lireTesLangues } from "@/src/server/services/langues";
import { lireTonTravail } from "@/src/server/services/metier";
import { lireTesMilieux } from "@/src/server/services/milieux";
import { lireTaReputation } from "@/src/server/services/reputation";

const zParams = z.object({ campaignId: z.string().uuid() });

/**
 * V3.2-169 — « Ta réputation » : par ville, ce que le personnage a entendu
 * dire de lui et la renommée qu'il en devine. Filtré côté serveur : jamais
 * une rumeur qu'il n'a pas entendue, ni portée ni véracité (règle 5).
 * Lu quand on ouvre la rubrique (un geste), jamais en sondage (docs/QUOTAS.md).
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ campaignId: string }> }) {
  const adresse = zParams.safeParse(await params);
  if (!adresse.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const lu = await lireTaReputation(supabase, { campaignId: adresse.data.campaignId, userId: user.id });
  if ("refus" in lu) return NextResponse.json({ error: lu.refus === "introuvable" ? "Partie introuvable." : "Cette partie n'est pas la tienne." }, { status: lu.refus === "introuvable" ? 404 : 403 });
  // V4-331 : sa maison, dans la même rubrique (ses dettes, ses toits, ce qu'on lui propose).
  // V4-339 : les milieux de l'ombre qu'il a rencontrés, et jamais ceux qu'il ignore (règle 5).
  const qui = { campaignId: adresse.data.campaignId, userId: user.id };
  // V4-342 : ce que le pouvoir lui demande, et ce qu'il a promis.
  // V4-351 : son toit et ce qui se loue ici, là où les prix suivent la ville.
  // V4-335 : ce qu'il doit et ce qu'on lui doit, ardoises comprises.
  // V4-271 : comment il se montre ici, là où les coutumes vivent.
  // V4-334 : son travail, ou ce qui s'offre ici à qui en cherche.
  // V4-355 : sa place dans la guilde ; `null` dans un monde sans guilde, et l'onglet n'existe pas.
  // V4-348 : ce qu'il fait dire, ce qui se dit de lui ici, et les voix de la ville.
  // V4-375 : ce qu'il parle et ce qu'on parle ici, là où chaque peuple a sa langue.
  // V4-294 : ses murs, sa terre, ses parts, et ce qui se vend ici dans ses moyens.
  // V4-385 : ses troupeaux, dans la même liste que ses murs, et ceux qui se vendent ici.
  // V4-296 : les gens qu'il emploie, et ses établis vides.
  // V4-299 : ce qu'il tient déjà va dans « Mes charges » ; restent ici ce qui se vend, les postes à pourvoir et les charges à briguer.
  // V4-298 : la charge qu'il tient ou brigue ici, ses lois et ce qu'on en pense ; vide dans un monde simple.
  const locale = (await getLocale()) as Locale;
  const [tenue, foiEnVue, murs, betes, gens, gouverne, credit, devoirs, travail, maison, logis, milieux, guilde, savoir, bruits, langues] = await Promise.all([lireTaTenue(supabase, qui), lireTaFoiEnVue(supabase, qui), lireCeQueTuPossedes(supabase, qui), lireTesTroupeaux(supabase, qui), lireTesGens(supabase, qui), lireCeQueTuGouvernes(supabase, qui), lireCeQueTuDois(supabase, qui), lireTesDevoirs(supabase, qui), lireTonTravail(supabase, { ...qui, locale }), lireTaMaison(supabase, qui), lireTonLogis(supabase, qui), lireTesMilieux(supabase, qui), lireTaGuilde(supabase, qui), lireTonSavoir(supabase, { ...qui, locale }), lireTesBruits(supabase, qui), lireTesLangues(supabase, qui)]);
  const offres = <L extends { id?: string }>(lignes: L[]): L[] => lignes.filter((l) => l.id === undefined);
  return NextResponse.json({ ...lu, tenue: [...tenue, ...foiEnVue], biens: offres([...murs, ...betes]), gens: offres(gens), gouverne: offres(gouverne), credit, devoirs, travail, maison, logis, milieux, guilde, savoir, bruits, langues }, { status: 200 });
}
