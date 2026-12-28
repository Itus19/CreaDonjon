"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { modifierParticipant } from "@/lib/ui/initiativeApi";
import { pastilles, usagesApresLegendaire, type ActionLegendaireAffichee, type AttaqueLegendaire, type LegendairesDeLaLigne } from "@/lib/ui/legendairesALaTable";
import type { Lancable } from "@/lib/ui/initiative";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import RangeesLancer from "./RangeesLancer";
import RangeeDAction from "./RangeeDAction";

/**
 * V4-115 (F3, esquisse A choisie par l'auteur le 12 décembre 2026) — les actions légendaires d'une créature,
 * en rangées « Légendaire » sous un titre qui porte son budget en pastilles. Jouables seulement hors de son
 * tour. Une action à sauvegarde ou un sort part par le moteur (« Lancer ▸ », le serveur paie le budget dans
 * la même écriture) ; une attaque paie le budget puis ouvre l'outil de dés, comme ses autres attaques ; un
 * geste que le moteur ne joue pas (se déplacer, détecter) paie seulement, et le MJ en dit l'effet. Chaque
 * dépense passe par le journal du combat : « ↶ Annuler » la rend.
 */
export default function RangeesLegendaires({
  legendaires,
  contexte,
  ouvrirAttaque,
}: {
  legendaires: LegendairesDeLaLigne;
  contexte: {
    acteur: CombatParticipantRow;
    participants: CombatParticipantRow[];
    worldSlug: string;
    campaignId: string;
    combatId: string;
    enCours: boolean;
    apresJet: () => void;
    sonTour: boolean;
  };
  ouvrirAttaque: (a: AttaqueLegendaire) => void;
}) {
  const t = useTranslations("initiative");
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  if (legendaires.actions.length === 0) return null;

  const parLeMoteur: Lancable[] = legendaires.actions.flatMap((a): Lancable[] => {
    const legendaire = { nom: a.nom, cout: a.cout, possible: a.possible, verrouillee: a.verrouillee };
    if (a.jeu.kind === "sauvegarde") return [{ kind: "sauvegarde", cle: a.nom, nom: a.nom, usages: null, reste: null, dd: a.jeu.dd, recharge: false, zone: a.jeu.zone, legendaire }];
    if (a.jeu.kind === "sort") return [{ kind: "sort", cle: a.jeu.cle, nom: a.nom, usages: null, reste: null, dd: null, recharge: false, zone: null, legendaire }];
    return [];
  });
  const aLaMain = legendaires.actions.filter((a) => a.jeu.kind === "attaque" || a.jeu.kind === "geste");

  async function jouer(a: ActionLegendaireAffichee) {
    setBusy(true);
    setErreur(null);
    try {
      await modifierParticipant(
        contexte.campaignId,
        contexte.combatId,
        contexte.acteur.id,
        { resourcesUsed: usagesApresLegendaire(contexte.acteur.resources_used, { name: a.nom, text: a.texte }) },
        t("legendaireJouee", { nom: contexte.acteur.label, action: a.nom }),
        t("erreurLancer"),
      );
      contexte.apresJet();
      const [premiere] = a.jeu.kind === "attaque" ? a.jeu.attaques : [];
      if (premiere) ouvrirAttaque(premiere);
    } catch (e) {
      console.error("Action légendaire non jouée", e);
      setErreur(e instanceof Error ? e.message : t("erreurLancer"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <li className="mt-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">
        {t("legendaire")}
        <span aria-label={t("pastillesDe", { quoi: t("legendaire"), reste: legendaires.restant, max: legendaires.budget })} className="font-mech tracking-[0.15em] text-accent">
          {pastilles(legendaires.restant, legendaires.budget)}
        </span>
      </li>
      <RangeesLancer lancables={parLeMoteur} contexte={contexte} />
      {aLaMain.map((a) => {
        const detail = [
          t("legendaireCout", { cout: a.cout }),
          a.jeu.kind === "attaque" ? a.jeu.attaques.map((x) => t("legendaireAttaque", { nom: x.nom })).join(", ") : t("legendaireGeste"),
          a.verrouillee ? t("legendaireVerrouillee") : null,
        ].filter((m): m is string => m !== null);
        return (
          <RangeeDAction
            key={a.nom}
            nom={a.nom}
            detail={detail.join(" · ")}
            boutons={[
              {
                // Une attaque ouvre l'outil de dés ; un geste joue aussitôt.
                libelle: a.jeu.kind === "attaque" ? <>{t("lancer")} ▸</> : t("lancer"),
                onClick: () => void jouer(a),
                inactif: !contexte.enCours || contexte.sonTour || !a.possible || busy,
                raison: !contexte.enCours ? t("jetsApresDebut") : contexte.sonTour ? t("legendaireSonTour") : undefined,
              },
            ]}
          />
        );
      })}
      {erreur && (
        <li role="alert" className="ml-3.5 text-xs text-danger">
          {erreur}
        </li>
      )}
    </>
  );
}
