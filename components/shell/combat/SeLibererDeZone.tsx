"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import RangeeDAction, { type ResultatDeRangee } from "@/components/shell/initiative/RangeeDAction";
import { enflammer, eteindre, lireSecours, ramasser, retendre, secouer, seLiberer } from "@/lib/ui/planCombatApi";

type Secours = Awaited<ReturnType<typeof lireSecours>>;

/** Une rangée : ce qu'elle dit, ce qu'elle appelle, et si la réponse la fait disparaître. */
interface GesteDeSecours {
  cle: string;
  nom: string;
  detail: string;
  verbe: string;
  erreur: string;
  jouer: () => Promise<{ phrase: string; over: boolean; fini: boolean }>;
}

/**
 * V4-108, sur la rangée commune depuis V4-206 — les gestes de secours d'une créature, chacun quand il est possible :
 * se libérer d'une zone (la Toile) ou en libérer un allié (V4-193), éteindre ses flammes, retendre un piège, ramasser
 * un objet posé (V4-132), secouer un allié endormi ou hébété, mettre le feu à une toile (V4-195). Chez la joueuse
 * (son PJ) et dans le suivi du MJ. Le serveur paie l'action et lance le dé ; la phrase du journal s'écrit dessous.
 *
 * Une seule lecture pour tous, quand la créature porte un état ou à son tour (`sonTour` : « en feu » n'est pas un
 * état de la ligne), et à nouveau quand ses états ou le tour changent (`cle`) : jamais en boucle (docs/QUOTAS.md).
 */
export default function SeLibererDeZone({
  campaignId,
  combatId,
  participantId,
  etats,
  cle,
  sonTour = false,
  onFait,
}: {
  campaignId: string;
  combatId: string;
  participantId: string;
  /** Les états de la créature : sans état, rien à lire ni à offrir. */
  etats: readonly string[];
  /** Ce qui fait relire (le tour, les états). */
  cle: string;
  /** V4-132 : c'est le tour de la créature (s'éteindre se lit alors même sans état). */
  sonTour?: boolean;
  onFait?: () => void;
}) {
  const t = useTranslations("combatJoueur");
  const [secours, setSecours] = useState<Secours | null>(null);
  const [faites, setFaites] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [resultat, setResultat] = useState<(ResultatDeRangee & { cle: string; nom: string }) | null>(null);
  const aLire = etats.length > 0 || sonTour;

  useEffect(() => {
    if (!aLire) return;
    let vivant = true;
    void lireSecours(campaignId, combatId).then((l) => {
      if (!vivant) return;
      setSecours(l);
      setFaites(new Set());
    });
    return () => {
      vivant = false;
    };
  }, [campaignId, combatId, aLire, cle]);

  async function jouer(g: GesteDeSecours) {
    setBusy(true);
    setResultat(null);
    const montrer = (fait: string, erreur: boolean) => setResultat({ cle: g.cle, nom: g.nom, faits: [fait], erreur });
    try {
      const r = await g.jouer();
      montrer(r.over ? `${r.phrase} ${t("horsBudget")}` : r.phrase, false);
      if (r.fini) setFaites((f) => new Set(f).add(g.cle));
      onFait?.();
    } catch (e) {
      console.error("Geste de secours en échec", g.cle, e);
      montrer(e instanceof Error ? e.message : g.erreur, true);
    } finally {
      setBusy(false);
    }
  }

  const sienne = (x: { participantId: string }) => x.participantId === participantId;
  const action = t("secours.action");
  const gestes: GesteDeSecours[] = !secours
    ? []
    : [
        ...secours.retensions.filter(sienne).map((p) => ({
          cle: `retendre:${p.zoneId}`,
          nom: p.label,
          detail: action,
          verbe: t("secours.retendre"),
          erreur: t("erreurRetendre"),
          jouer: () => retendre(campaignId, combatId, { participantId, zoneId: p.zoneId }, t("erreurRetendre")).then((r) => ({ ...r, fini: r.retendu })),
        })),
        ...secours.ramassages.filter(sienne).map((o) => ({
          cle: `ramasser:${o.zoneId}`,
          nom: o.label,
          detail: action,
          verbe: t("secours.ramasser"),
          erreur: t("erreurRamasser"),
          jouer: () => ramasser(campaignId, combatId, { participantId, zoneId: o.zoneId }, t("erreurRamasser")).then((r) => ({ ...r, fini: r.ramasse })),
        })),
        ...secours.extinctions
          .filter(sienne)
          .slice(0, 1)
          .map(() => ({
            cle: "eteindre",
            nom: t("secours.enFeu"),
            detail: action,
            verbe: t("secours.eteindre"),
            erreur: t("erreurEteindre"),
            jouer: () => eteindre(campaignId, combatId, participantId, t("erreurEteindre")).then((r) => ({ ...r, fini: r.eteint })),
          })),
        ...secours.liberations.filter(sienne).map((l) => ({
          cle: `liberer:${l.zoneId}`,
          nom: l.allie ? t("libererAllie", { allie: l.allie, zone: l.zone ?? l.label }) : t("seLiberer", { zone: l.label }),
          detail: t("secours.actionDd", { dd: l.dc }),
          verbe: t("secours.tenter"),
          erreur: t("erreurSeLiberer"),
          jouer: () => seLiberer(campaignId, combatId, { participantId, zoneId: l.zoneId }, t("erreurSeLiberer")).then((r) => ({ ...r, fini: r.reussi === true })),
        })),
        ...secours.reveils.filter(sienne).map((r) => ({
          cle: `secouer:${r.allieId}`,
          nom: t("secours.allieAReveiller", { allie: r.allie, dort: String(r.dort) }),
          detail: action,
          verbe: t("secours.secouer"),
          erreur: t("erreurSecouer"),
          jouer: () => secouer(campaignId, combatId, { participantId, allieId: r.allieId }, t("erreurSecouer")).then((x) => ({ ...x, fini: x.reveille })),
        })),
        ...secours.incendies.filter(sienne).map((i) => ({
          cle: `feu:${i.zoneId}`,
          nom: t("enflammer", { toile: i.toile }),
          detail: action,
          verbe: t("secours.enflammer"),
          erreur: t("erreurEnflammer"),
          jouer: () => enflammer(campaignId, combatId, { participantId, zoneId: i.zoneId }, t("erreurEnflammer")).then((r) => ({ ...r, fini: r.enflamme })),
        })),
      ];
  // Un piège ramassé ne se retend plus.
  const offerts = gestes.filter((g) => !faites.has(g.cle) && !(g.cle.startsWith("retendre:") && faites.has(g.cle.replace("retendre:", "ramasser:"))));
  // Le geste réussi n'est plus offert : sa rangée reste, sans bouton, le temps de lire ce qu'il a donné.
  const orphelin = resultat && !offerts.some((g) => g.cle === resultat.cle) ? resultat : null;

  if (!aLire || (offerts.length === 0 && !orphelin)) return null;
  return (
    <ul className="flex flex-col gap-1.5" aria-label={t("secours.titre")}>
      {offerts.map((g) => (
        <RangeeDAction key={g.cle} nom={g.nom} detail={g.detail} boutons={[{ libelle: g.verbe, onClick: () => void jouer(g), inactif: busy }]} resultat={resultat?.cle === g.cle ? resultat : null} />
      ))}
      {orphelin && <RangeeDAction key={orphelin.cle} nom={orphelin.nom} boutons={[]} resultat={orphelin} />}
    </ul>
  );
}
