"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { activerRegle, enduireUneArme } from "@/lib/ui/activationApi";
import type { ObjetJeteALaTable } from "@/lib/ui/objetsALaTable";
import { estObjetDeSort } from "@/src/core/rules/targeting";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import RangeeDAction, { PASTILLE_DE_CHOIX } from "./RangeeDAction";

/**
 * V4-132 (ADR 0174), esquisse A choisie par l'auteur (14 décembre 2026) — dans le groupe « Objets », une
 * rangée par objet jeté ou posé du sac : « Lancer ▸ » ouvre les créatures du combat à viser, « Enduire ▸ » les
 * armes tenues à enduire (perforantes ou tranchantes ; une dose de poison du sac, sur le modèle de V4-94 : la dose
 * part au coup qui blesse), « Poser ▸ » joue aussitôt. Le serveur (`POST …/actions/activate`) vérifie l'objet, lance les dés (règle 8)
 * et le retire du sac ; un objet posé entre au combat comme un jeton, que l'on place ensuite sur le plan.
 *
 * Coût (docs/QUOTAS.md) : rien à l'affichage (les fiches sont celles que la ligne a déjà chargées) ; un appel par
 * geste.
 */
export default function RangeesObjetsJetes({
  objets,
  nomDe,
  armes,
  contexte,
}: {
  objets: readonly ObjetJeteALaTable[];
  nomDe: (o: ObjetJeteALaTable) => string;
  /** V4-132 : les armes tenues qu'un poison peut enduire, nommées. */
  armes: readonly { itemId: string; nom: string }[];
  contexte: { acteur: CombatParticipantRow; participants: CombatParticipantRow[]; campaignId: string; enCours: boolean; apresJet: () => void };
}) {
  const t = useTranslations("regles.objet");
  const ti = useTranslations("initiative");
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resultat, setResultat] = useState<{ id: string; texte: string; erreur: boolean } | null>(null);
  const entityId = contexte.acteur.entity_id;
  if (!entityId || objets.length === 0) return null;
  const cibles = contexte.participants.filter((p) => p.id !== contexte.acteur.id && !estObjetDeSort(p) && (p.hp_current === null || p.hp_current > 0));

  async function jouer(o: ObjetJeteALaTable, cible: string | null, arme?: string) {
    setBusy(true);
    try {
      // Une dose de poison (V4-94) s'enduit par sa route ; le reste est une activation de la fiche de l'objet.
      if (o.geste === "coat") {
        if (!arme) return;
        const fait = await enduireUneArme(entityId!, { campaignId: contexte.campaignId, doseId: o.inventoryId, armeId: arme }, t("erreurObjet"));
        setResultat({ id: o.inventoryId, texte: fait.fait, erreur: false });
        setOuvert(null);
        contexte.apresJet();
        return;
      }
      const r = await activerRegle(entityId!, { campaignId: contexte.campaignId, ruleKey: o.cle, activationId: o.activationId, variantId: null, targetParticipantIds: cible ? [cible] : [] }, t("erreurObjet"));
      const verdicts = r.targets.flatMap((c) => [
        // V4-132 (SRD 5.1) : la fiole de 2014 se lance par un jet d'attaque.
        ...(c.hit === undefined ? [] : [c.hit === null ? t("sansCa", { nom: c.label }) : c.hit ? t("touche", { nom: c.label }) : t("manque", { nom: c.label })]),
        ...(c.saved === null ? [] : [c.saved ? t("esquive", { nom: c.label }) : t("subit", { nom: c.label })]),
      ]);
      setResultat({ id: o.inventoryId, texte: [...verdicts, ...r.changes].join(" "), erreur: false });
      setOuvert(null);
      contexte.apresJet();
    } catch (e) {
      console.error("Objet jeté ou posé en échec", o.cle, e);
      setResultat({ id: o.inventoryId, texte: e instanceof Error ? e.message : t("erreurObjet"), erreur: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {objets.map((o) => {
        const choix = o.geste === "throw" ? cibles.map((c) => ({ id: c.id, nom: c.label })) : armes.map((a) => ({ id: a.itemId, nom: a.nom }));
        const titre = o.geste === "throw" ? t("surQui") : armes.length > 0 ? t("quelleArme") : t("aucuneArmeAEnduire");
        const aUnChoix = o.geste !== "place";
        const verbe = t(o.geste === "throw" ? "lancerObjet" : o.geste === "coat" ? "enduire" : "poser");
        return (
          <RangeeDAction
            key={o.inventoryId}
            nom={nomDe(o)}
            detail={[`×${o.qty}`, o.resume].filter(Boolean).join(" · ")}
            boutons={[
              {
                libelle: aUnChoix ? <>{verbe} ▸</> : verbe,
                onClick: () => (aUnChoix ? setOuvert(ouvert === o.inventoryId ? null : o.inventoryId) : void jouer(o, null)),
                inactif: !contexte.enCours || busy,
                raison: contexte.enCours ? undefined : ti("jetsApresDebut"),
                ...(aUnChoix ? { deplie: ouvert === o.inventoryId } : {}),
              },
            ]}
            titreDuChoix={titre}
            resultat={resultat?.id === o.inventoryId ? { faits: [resultat.texte], erreur: resultat.erreur } : null}
          >
            {ouvert === o.inventoryId && aUnChoix && (
              <div className="flex flex-wrap gap-1.5">
                {choix.map((c) => (
                  <button key={c.id} type="button" disabled={busy} onClick={() => void (o.geste === "throw" ? jouer(o, c.id) : jouer(o, null, c.id))} className={PASTILLE_DE_CHOIX}>
                    {c.nom}
                  </button>
                ))}
              </div>
            )}
          </RangeeDAction>
        );
      })}
    </>
  );
}
