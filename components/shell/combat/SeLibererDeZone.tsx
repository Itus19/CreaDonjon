"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import RangeeDAction from "@/components/shell/initiative/RangeeDAction";
import { couvrir, enflammer, eteindre, lireSecours, ramasser, retendre, secouer, seLiberer, type CouvertureOfferte, type ExtinctionOfferte, type IncendieOffert, type LiberationOfferte, type RamassageOffert, type RetensionOfferte, type ReveilOffert } from "@/lib/ui/planCombatApi";

/**
 * V4-108 (esquisse A, choix de l'auteur) — « Se libérer de la Toile (DD 15) »
 * parmi les actions du tour : chez la joueuse (son PJ) et sur la ligne d'un
 * participant dans le suivi du MJ. Les libérations se lisent seulement quand
 * la créature porte un état, et à nouveau quand ses états ou le tour changent
 * (`cle`) : jamais en boucle (docs/QUOTAS.md). Le serveur paie l'action et
 * lance le dé ; la phrase du journal s'affiche dessous.
 *
 * V4-132 (esquisse A, choix de l'auteur) : à côté, « Éteindre les flammes »
 * pour une créature en feu (feu grégeois), lu dans la même réponse. « En feu »
 * n'est pas un état de la ligne : la lecture se fait aussi pendant le tour de
 * la créature (`sonTour`), une fois par tour. De même (esquisse A choisie
 * pour s'éteindre, reprise ici), « Retendre » un piège refermé à portée de main.
 *
 * V4-193 (esquisse A, choix de l'auteur) : « Libérer Brann de la Frappe piégeuse (DD 14) », un bouton par allié
 * pris à 1,50 m ; le test est celui de la créature qui agit, les états tombent de l'allié.
 *
 * V4-195 (même forme, la rangée d'action) : « Secouer Brann », un bouton par allié à 1,50 m endormi (Souffle de
 * sommeil) ou hébété (Motif hypnotique), lu dans la même réponse ; l'action se paie, l'effet tombe.
 *
 * V4-206 : chaque geste offert est une rangée d'action commune, avec son coût en puce.
 *
 * V4-195 (même forme) : « Couvrir l'objet de Ténèbres » (ou « Découvrir… ») au contact de l'objet du sort, pendant
 * son tour : une interaction avec un objet, qui bloque l'effet ou le rend.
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
  const [offertes, setOffertes] = useState<LiberationOfferte[]>([]);
  const [feux, setFeux] = useState<ExtinctionOfferte[]>([]);
  const [pieges, setPieges] = useState<RetensionOfferte[]>([]);
  const [objets, setObjets] = useState<RamassageOffert[]>([]);
  const [reveils, setReveils] = useState<ReveilOffert[]>([]);
  const [incendies, setIncendies] = useState<IncendieOffert[]>([]);
  const [couvertures, setCouvertures] = useState<CouvertureOfferte[]>([]);
  const [busy, setBusy] = useState(false);
  const [resultat, setResultat] = useState<{ cle: string; texte: string; erreur: boolean } | null>(null);
  const porteUnEtat = etats.length > 0;
  const aLire = porteUnEtat || sonTour;

  useEffect(() => {
    if (!aLire) return;
    let vivant = true;
    void lireSecours(campaignId, combatId).then((l) => {
      if (!vivant) return;
      setOffertes(l.liberations.filter((x) => x.participantId === participantId));
      setFeux(l.extinctions.filter((x) => x.participantId === participantId));
      setPieges(l.retensions.filter((x) => x.participantId === participantId));
      setObjets(l.ramassages.filter((x) => x.participantId === participantId));
      setReveils(l.reveils.filter((x) => x.participantId === participantId));
      setIncendies(l.incendies.filter((x) => x.participantId === participantId));
      setCouvertures(l.couvertures.filter((x) => x.participantId === participantId));
    });
    return () => {
      vivant = false;
    };
  }, [campaignId, combatId, participantId, aLire, cle]);

  /** Joue un geste : la phrase du journal sous sa rangée, et la rangée s'en va quand il a réussi (`apres`). */
  async function jouer<R extends { phrase: string; over: boolean }>(cle: string, erreur: string, appel: (erreur: string) => Promise<R>, apres: (r: R) => void) {
    setBusy(true);
    setResultat(null);
    try {
      const r = await appel(erreur);
      setResultat({ cle, texte: r.over ? `${r.phrase} ${t("horsBudget")}` : r.phrase, erreur: false });
      apres(r);
      onFait?.();
    } catch (e) {
      console.error("Geste de secours en échec", cle, e);
      setResultat({ cle, texte: e instanceof Error ? e.message : erreur, erreur: true });
    } finally {
      setBusy(false);
    }
  }

  const rangees: { cle: string; nom: string; detail?: string; verbe: string; puce?: string; onClick: () => void }[] = [
    ...pieges.map((r) => ({
      cle: `retendre-${r.zoneId}`,
      nom: t("retendre", { piege: r.label }),
      verbe: t("verbe.retendre"),
      onClick: () =>
        void jouer(`retendre-${r.zoneId}`, t("erreurRetendre"), (e) => retendre(campaignId, combatId, { participantId, zoneId: r.zoneId }, e), (f) => {
          if (f.retendu) setPieges((p) => p.filter((x) => x.zoneId !== r.zoneId));
        }),
    })),
    ...objets.map((o) => ({
      cle: `ramasser-${o.zoneId}`,
      nom: t("ramasser", { objet: o.label }),
      verbe: t("verbe.ramasser"),
      onClick: () =>
        void jouer(`ramasser-${o.zoneId}`, t("erreurRamasser"), (e) => ramasser(campaignId, combatId, { participantId, zoneId: o.zoneId }, e), (f) => {
          if (!f.ramasse) return;
          setObjets((p) => p.filter((x) => x.zoneId !== o.zoneId));
          setPieges((p) => p.filter((x) => x.zoneId !== o.zoneId));
        }),
    })),
    ...(feux.length > 0
      ? [
          {
            cle: "eteindre",
            nom: t("eteindre"),
            verbe: t("verbe.eteindre"),
            onClick: () =>
              void jouer("eteindre", t("erreurEteindre"), (e) => eteindre(campaignId, combatId, participantId, e), (f) => {
                if (f.eteint) setFeux([]);
              }),
          },
        ]
      : []),
    ...offertes.map((l) => ({
      cle: `liberer-${l.zoneId}`,
      nom: l.allie ? t("libererAllie", { allie: l.allie, zone: l.zone ?? l.label }) : t("seLiberer", { zone: l.label }),
      detail: t("dd", { dd: l.dc }),
      verbe: t("verbe.tenter"),
      onClick: () =>
        void jouer(`liberer-${l.zoneId}`, t("erreurSeLiberer"), (e) => seLiberer(campaignId, combatId, { participantId, zoneId: l.zoneId }, e), (f) => {
          if (f.reussi) setOffertes((o) => o.filter((x) => x.zoneId !== l.zoneId));
        }),
    })),
    ...reveils.map((r) => ({
      cle: `secouer-${r.allieId}`,
      nom: t("secouer", { allie: r.allie }),
      verbe: t("verbe.secouer"),
      onClick: () =>
        void jouer(`secouer-${r.allieId}`, t("erreurSecouer"), (e) => secouer(campaignId, combatId, { participantId, allieId: r.allieId }, e), (f) => {
          if (f.reveille) setReveils((p) => p.filter((x) => x.allieId !== r.allieId));
        }),
    })),
    ...incendies.map((i) => ({
      cle: `feu-${i.zoneId}`,
      nom: t("enflammer", { toile: i.toile }),
      verbe: t("verbe.enflammer"),
      onClick: () =>
        void jouer(`feu-${i.zoneId}`, t("erreurEnflammer"), (e) => enflammer(campaignId, combatId, { participantId, zoneId: i.zoneId }, e), (f) => {
          if (f.enflamme) setIncendies((p) => p.filter((x) => x.zoneId !== i.zoneId));
        }),
    })),
    ...couvertures.map((c) => ({
      cle: `couvrir-${c.zoneId}`,
      nom: t(c.couvert ? "decouvrirObjet" : "couvrirObjet", { objet: c.objet }),
      verbe: t(c.couvert ? "verbe.decouvrir" : "verbe.couvrir"),
      puce: t("coutInteraction"),
      onClick: () =>
        void jouer(`couvrir-${c.zoneId}`, t("erreurCouvrir"), (e) => couvrir(campaignId, combatId, { participantId, zoneId: c.zoneId }, e), (f) => {
          setCouvertures((p) => p.map((x) => (x.zoneId === c.zoneId ? { ...x, couvert: f.couvert } : x)));
        }),
    })),
  ];

  if (!aLire || (rangees.length === 0 && resultat === null)) return null;
  const reste = resultat && !rangees.some((r) => r.cle === resultat.cle) ? resultat : null;
  return (
    <ul className="flex flex-col gap-1.5">
      {rangees.map((r) => (
        <RangeeDAction
          key={r.cle}
          nom={r.nom}
          puce={r.puce ?? t("coutAction")}
          {...(r.detail ? { detail: r.detail } : {})}
          boutons={[{ libelle: r.verbe, onClick: r.onClick, inactif: busy }]}
          resultat={resultat?.cle === r.cle ? { faits: [resultat.texte], erreur: resultat.erreur } : null}
        />
      ))}
      {/* Le geste réussi a retiré sa rangée : sa phrase reste. */}
      {reste && (
        <li>
          <p role={reste.erreur ? "alert" : "status"} className={`px-2.5 text-xs ${reste.erreur ? "text-danger" : "text-ink-muted"}`}>
            {reste.texte}
          </p>
        </li>
      )}
    </ul>
  );
}
