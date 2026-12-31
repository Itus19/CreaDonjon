"use client";

import VoletReglages, { type LectureReglages } from "@/components/solo/reglages/VoletReglages";
import type { ValeursReglagesPartie } from "@/components/solo/reglages/ReglagesPartie";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "@/components/shared/Lien";
import { useTranslations } from "next-intl";
import ListeRecents from "@/components/shell/ListeRecents";
import { filtrerWiki } from "@/lib/ui/solo";
import Tabs, { TabPanel } from "@/components/shared/Tabs";
import PlayerRulesSidebar from "@/components/rules/PlayerRulesSidebar";
import EtapesDeQuete from "@/components/solo/EtapesDeQuete";
import { ZONE_LABELS } from "@/components/solo/ScenePanel";
import { useSoloContexte } from "@/components/solo/SoloContexte";
import { AvatarPresent, NomVu, libellePerception } from "@/components/solo/RondsPresents";
import OngletChangements from "@/components/solo/OngletChangements";
import VoletCombat from "@/components/solo/VoletCombat";
import VoletCharges from "@/components/solo/VoletCharges";
import VoletReputation from "@/components/solo/VoletReputation";
import VoletNotes from "@/components/solo/VoletNotes";
import OngletCarte from "@/components/solo/OngletCarte";
import OngletPlan from "@/components/solo/OngletPlan";
import type { Calques } from "@/lib/carte/calques";
import type { QuestColumnEntry, SceneView, WikiColumnGroup } from "@/lib/solo/types";

/**
 * V3-D3 — La colonne gauche : le monde connu. Quatre onglets de classeur,
 * repris à l'identique de l'esquisse (`components/solo/esquisse/`, jetable,
 * jamais importée ici) : Wiki, Quêtes, Présents, Règles ; et depuis V3.2-27,
 * Changements (ce que la séance a écrit dans le monde, ADR 0114).
 *
 * **Aucun marqueur de découverte.** Dépend d'une donnée que rien n'écrit
 * encore — `entity_discoveries` (V3-C4). Ce composant l'omet plutôt que
 * d'inventer une marque sans donnée derrière, même principe que la météo
 * omise en V3-D2.
 *
 * **V3-C2 — les esquisses rejoignent les Présents**, avec « garder cette
 * fiche » : le seul des quatre déclencheurs d'ancrage qui est un geste du
 * joueur plutôt qu'une règle automatique (`sceneSketches.ts`).
 *
 * Le Wiki de cette colonne montre exactement ce qu'un joueur peut déjà
 * ouvrir depuis `/joueur/wiki` — la même visibilité, calculée côté serveur
 * (`buildWikiColumn`) — ni plus, ni moins.
 */

const PANNEAU = "mt-2 rounded-lg border border-edge bg-panel p-3";
const LIGNE_CLIQUABLE =
  "flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-panel-sunken";


function OngletWiki({ worldSlug, groups }: { worldSlug: string; groups: WikiColumnGroup[] }) {
  const [ouverteId, setOuverteId] = useState<string | null>(null);
  // ADR 0120 (V3.2-57) : dans le volet de jeu, une entrée est un lien vers la fiche, que la coquille ouvre en entier dans le volet.
  const { voletDeJeu } = useSoloContexte();
  const ouverte = groups.flatMap((g) => g.entries.map((e) => ({ ...e, groupLabel: g.label }))).find((e) => e.id === ouverteId);

  if (groups.length === 0) {
    return <p className="text-sm text-ink-muted">Rien n&apos;est encore visible dans ce monde.</p>;
  }

  if (ouverte) {
    return (
      <div className="flex flex-col gap-2">
        <button type="button" onClick={() => setOuverteId(null)} className="self-start py-1 text-xs text-ink-muted hover:text-ink">
          ← {ouverte.groupLabel}
        </button>
        <span className="font-chrome text-base font-medium text-ink">{ouverte.name}</span>
        <p className="text-sm leading-snug text-ink-soft">{ouverte.excerpt ?? "Rien d'écrit pour l'instant."}</p>
        <Link href={`/m/${worldSlug}/joueur/wiki/${ouverte.slug}`} className="mt-1 text-xs text-link-entity hover:underline">
          ouvrir la fiche entière
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {groups.map((group) => (
        <div key={group.kind} className="flex flex-col gap-0.5">
          <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{group.label}</span>
          {group.entries.map((entry) =>
            voletDeJeu ? (
              <Link key={entry.id} href={`/m/${worldSlug}/joueur/wiki/${entry.slug}`} prefetch={false} className={LIGNE_CLIQUABLE}>
                <span className="truncate text-sm text-ink">{entry.name}</span>
              </Link>
            ) : (
              <button key={entry.id} type="button" onClick={() => setOuverteId(entry.id)} className={LIGNE_CLIQUABLE}>
                <span className="truncate text-sm text-ink">{entry.name}</span>
              </button>
            )
          )}
        </div>
      ))}
    </div>
  );
}

function OngletQuetes({ quests, campaignId }: { quests: QuestColumnEntry[]; campaignId?: string }) {
  if (quests.length === 0) {
    return <p className="text-sm text-ink-muted">Aucune quête en cours.</p>;
  }
  return (
    <div className="flex flex-col gap-3">
      {quests.map((q) => {
        const faits = q.objectives.filter((o) => o.done).length;
        return (
          <div key={q.id} className="flex flex-col gap-1 rounded-md border border-edge p-2">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-medium text-ink">{q.title}</span>
              <span className="shrink-0 text-xs text-ink-muted">
                {faits}/{q.objectives.length}
              </span>
            </div>
            {q.giverName && <span className="text-xs text-ink-muted">donnée par {q.giverName}</span>}
            <EtapesDeQuete quete={q} {...(campaignId ? { campaignId } : {})} />
            {q.rewardText && <span className="mt-1 text-xs text-ink-muted">Récompense : {q.rewardText}</span>}
          </div>
        );
      })}
    </div>
  );
}

/**
 * V4-180 (esquisse C) : ce que le personnage a lâché ici (« Lâche » d'une
 * conduite imposée), avec « Ramasser » qui le remet en main.
 */
function AuSolIci({ auSol, entityId, campaignId }: { auSol: NonNullable<SceneView["auSol"]>; entityId: string; campaignId: string }) {
  // docs/CABLAGE.md C5 : seule cette ligne change, l'objet ramassé disparaît localement (pas de `router.refresh()`) ;
  // la scène relue au tour suivant ne le porte plus.
  const [ramasses, setRamasses] = useState<ReadonlySet<string>>(new Set());
  const [enCours, setEnCours] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  async function ramasser(itemId: string) {
    setEnCours(itemId);
    setErreur(null);
    try {
      const res = await fetch(`/api/entities/${entityId}/actions/ramasser`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId, itemId }),
      });
      if (res.ok) {
        setRamasses((avant) => new Set([...avant, itemId]));
      } else {
        const corps: unknown = await res.json().catch(() => null);
        const message = corps && typeof corps === "object" && "error" in corps && typeof corps.error === "string" ? corps.error : null;
        setErreur(message ?? "Impossible de ramasser cet objet.");
      }
    } finally {
      setEnCours(null);
    }
  }

  const restants = auSol.filter((o) => !ramasses.has(o.itemId));
  if (restants.length === 0) return null;
  return (
    <section aria-label="Au sol, ici" className="flex flex-col gap-1.5">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Au sol, ici</h3>
      {restants.map((o) => (
        <div key={o.itemId} className="flex items-center justify-between gap-2 rounded-md border border-edge p-2">
          <span className="min-w-0 text-sm text-ink">
            {o.label} <span className="text-xs text-ink-muted">(lâché par toi)</span>
          </span>
          <button
            type="button"
            onClick={() => void ramasser(o.itemId)}
            disabled={enCours !== null}
            className="shrink-0 rounded-md border border-accent px-2 py-0.5 text-xs text-accent hover:bg-panel-sunken disabled:opacity-50"
          >
            {enCours === o.itemId ? "…" : "Ramasser"}
          </button>
        </div>
      ))}
      {erreur && <p className="text-xs text-danger">{erreur}</p>}
    </section>
  );
}

function OngletPresents({
  present,
  sketches,
  worldSlug,
  campaignId,
  auSol = [],
  entityId,
}: {
  present: SceneView["present"];
  sketches: SceneView["sketches"];
  worldSlug: string;
  campaignId: string;
  auSol?: NonNullable<SceneView["auSol"]>;
  entityId?: string;
}) {
  const router = useRouter();
  const [ancrageEnCours, setAncrageEnCours] = useState<string | null>(null);
  // V3.2-60 : dans le volet de jeu, une carte ouvre le volet de cette personne.
  const { voletDeJeu, ouvrirPersonne, relireFil, parlerA } = useSoloContexte();
  const tConversation = useTranslations("solo.conversation");
  /** V4-230 : sur téléphone et sans volet, on aborde quelqu'un d'ici ; avec le volet, sa carte ouvre la personne, qui porte le bouton. */
  const boutonParler = (id: string, nom: string) =>
    parlerA && (
      <button type="button" onClick={() => parlerA({ id, nom })} aria-label={tConversation("parlerA", { nom })} className="min-h-11 shrink-0 rounded-full border border-edge-strong px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised md:min-h-8">
        {tConversation("parler")}
      </button>
    );
  const Carte = voletDeJeu ? "button" : "div";

  // `ColonneMonde` reçoit sa scène du composant serveur (`page.tsx`), pas
  // d'un état local partagé avec `SoloScreen` (une colonne voisine, un arbre
  // React distinct) — `router.refresh()` la relit fraîche, même geste que
  // `ScenePanel.onChanged` pour la même raison.
  async function garder(sketchId: string) {
    setAncrageEnCours(sketchId);
    try {
      const res = await fetch(`/api/solo/scene/sketches/${sketchId}/garder`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId, worldSlug }),
      });
      if (res.ok) {
        router.refresh();
        // V3.2-245 : garder une esquisse l'annonce au fil (« Ajouté au wiki ») ; le fil ne sonde plus, il se relit.
        relireFil();
      }
    } finally {
      setAncrageEnCours(null);
    }
  }

  const sol = entityId && auSol.length > 0 ? <AuSolIci auSol={auSol} entityId={entityId} campaignId={campaignId} /> : null;
  if (present.length === 0 && sketches.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-ink-muted">Personne d&apos;autre dans la scène pour l&apos;instant.</p>
        {sol}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {present.map((p) => (
        // V3.2-14 : le même rond que dans la bande du Monde replié — ouvert ou fermé, une personne a la même tête.
        <Carte
          key={p.entityId}
          {...(voletDeJeu ? { type: "button" as const, onClick: () => ouvrirPersonne(p.entityId) } : {})}
          className={`flex w-full items-center gap-2 rounded-md border border-edge p-2 text-left ${voletDeJeu ? "transition-colors hover:bg-panel-sunken" : ""}`}
        >
          <AvatarPresent nom={p.name} perception={p.perception ?? null} esquisse={false} inconnu={p.inconnu === true} />
          <div className="flex min-w-0 flex-col gap-0.5">
            <NomVu nom={p.name} inconnu={p.inconnu === true} className="text-sm text-ink" />
            <span className="text-xs text-ink-muted">
              {libellePerception(p.perception ?? null) ?? p.disposition ?? ""}
              {(p.perception || p.disposition) && " · "}
              {ZONE_LABELS[p.zone]}
            </span>
          </div>
          {!voletDeJeu && <span className="ml-auto">{boutonParler(p.entityId, p.name)}</span>}
        </Carte>
      ))}
      {sketches.map((s) => (
        <div key={s.id} className="flex flex-col gap-1 rounded-md border border-dashed border-edge p-2">
          <span className="flex items-center gap-2 text-sm text-ink">
            <AvatarPresent nom={s.name} perception={null} esquisse inconnu={s.inconnu} />
            <NomVu nom={s.name} inconnu={s.inconnu} />
            <span className="ml-auto">{boutonParler(s.id, s.name)}</span>
          </span>
          <span className="text-xs text-ink-muted">
            {s.trait} · {ZONE_LABELS[s.zone]}
          </span>
          <button
            type="button"
            onClick={() => void garder(s.id)}
            disabled={ancrageEnCours === s.id}
            className="self-start text-xs text-link-entity hover:underline disabled:opacity-50"
          >
            {ancrageEnCours === s.id ? "…" : "garder cette fiche"}
          </button>
        </div>
      ))}
      {sol && <div className="mt-1">{sol}</div>}
    </div>
  );
}

export default function ColonneMonde({
  worldSlug,
  campaignId,
  wiki,
  quests,
  present,
  sketches,
  reglages,
  ciel,
  auSol,
  entityId,
}: {
  worldSlug: string;
  campaignId: string;
  wiki: WikiColumnGroup[];
  quests: QuestColumnEntry[];
  present: SceneView["present"];
  sketches: SceneView["sketches"];
  /** V4-180 : ce que le personnage a lâché dans cette pièce (déjà lu avec la scène). */
  auSol?: NonNullable<SceneView["auSol"]>;
  entityId?: string;
  /** V3.2-105 : les réglages de la partie, déjà lus par la page (aucune requête de plus). */
  reglages?: { valeurs: ValeursReglagesPartie; lecture: LectureReglages };
  /** V3.2-143 : le lieu, l'heure et la météo de la scène, pour les calques de la carte (aucune requête de plus). */
  ciel?: Calques;
}) {
  // V3.2-12 : l'onglet vit dans le contexte de la coquille, pour que la bande du Monde replié puisse rouvrir le volet sur un onglet.
  const { ongletMonde: onglet, choisirOngletMonde: setOnglet, voletDeJeu, combatActif, repereCombat } = useSoloContexte();

  const cleScene = `${ciel?.locationId ?? ""}|${ciel?.hour ?? ""}:${ciel?.minute ?? ""}|${present.map((p) => `${p.entityId}:${p.zone}`).join(",")}|${sketches.map((s) => `${s.id}:${s.zone}`).join(",")}`;

  const contenu = (
    <>
      {onglet === "wiki" && <OngletWiki worldSlug={worldSlug} groups={wiki} />}
      {/* V4-24 : `entityId` ne vient que de l'écran solo ; à distance, c'est le ou la MJ qui coche. */}
      {onglet === "quetes" && <OngletQuetes quests={quests} {...(entityId ? { campaignId } : {})} />}
      {onglet === "presents" && <OngletPresents present={present} sketches={sketches} worldSlug={worldSlug} campaignId={campaignId} auSol={auSol} entityId={entityId} />}
      {onglet === "regles" && <PlayerRulesSidebar worldSlug={worldSlug} />}
      {onglet === "changements" && <OngletChangements campaignId={campaignId} />}
      {onglet === "carte" && <OngletCarte campaignId={campaignId} ciel={ciel} />}
      {/* V3.2-140 : relu à chaque tour joué (l'heure, le lieu ou les présents changent). */}
      {onglet === "plan" && <OngletPlan campaignId={campaignId} ciel={ciel} cleScene={cleScene} />}
      {/* V3.2-58 : le cahier, seulement dans le volet de jeu (le rail y mène). */}
      {onglet === "notes" && voletDeJeu && <VoletNotes worldSlug={worldSlug} campaignId={campaignId} />}
      {onglet === "reglages" && voletDeJeu && reglages && <VoletReglages campaignId={campaignId} worldSlug={worldSlug} initial={reglages.valeurs} lecture={reglages.lecture} />}
      {/* V3.2-67 : le combat en cours et l'historique, seulement dans le volet de jeu. */}
      {onglet === "combat" && voletDeJeu && <VoletCombat campaignId={campaignId} combatActif={combatActif} repere={repereCombat} />}
      {/* V3.2-169 : la réputation telle que le personnage la connaît. */}
      {onglet === "reputation" && voletDeJeu && <VoletReputation campaignId={campaignId} />}
      {/* V4-299 : ce que le personnage tient ; l'entrée du rail n'existe que s'il tient quelque chose. */}
      {onglet === "charges" && voletDeJeu && <VoletCharges campaignId={campaignId} />}
    </>
  );

  // ADR 0120 (V3.2-56) : dans le volet de consultation, le rail de jeu choisit l'onglet ; plus de barre d'onglets.
  if (voletDeJeu) return <div className="min-h-0 flex-1 overflow-y-auto p-3">{contenu}</div>;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Tabs
        idPrefix="colonne-monde"
        aria-label="Colonne du monde"
        value={onglet}
        onChange={setOnglet}
        items={[
          { value: "wiki", label: "Wiki" },
          { value: "quetes", label: "Quêtes" },
          { value: "presents", label: "Présents" },
          { value: "plan", label: "Plan" },
          { value: "carte", label: "Carte" },
          { value: "regles", label: "Règles" },
          { value: "changements", label: "Changements" },
        ]}
      />
      <TabPanel idPrefix="colonne-monde" value={onglet} className={`${PANNEAU} min-h-0 flex-1 overflow-y-auto`}>
        {contenu}
      </TabPanel>
    </div>
  );
}

/**
 * V3.1-36 — Le Monde du téléphone : « Présents dans la scène » en tête, puis le
 * wiki (avec sa recherche) et les fiches consultées récemment. Les Quêtes ont
 * leur propre vue (`QuetesTelephone`) et les Règles leur page : ils n'y sont plus.
 */
export function ColonneMondeTelephone({
  worldSlug,
  campaignId,
  wiki,
  present,
  sketches,
  auSol,
  entityId,
}: {
  worldSlug: string;
  campaignId: string;
  wiki: WikiColumnGroup[];
  present: SceneView["present"];
  sketches: SceneView["sketches"];
  auSol?: NonNullable<SceneView["auSol"]>;
  entityId?: string;
}) {
  const t = useTranslations("solo");
  const [recherche, setRecherche] = useState("");
  const groupes = filtrerWiki(wiki, recherche);
  const titre = "text-xs font-semibold uppercase tracking-wide text-ink-muted";

  return (
    <div className="flex flex-col gap-4">
      <section aria-label={t("presentsTitre")} className="flex flex-col gap-2">
        <h2 className={titre}>{t("presentsTitre")}</h2>
        <OngletPresents present={present} sketches={sketches} worldSlug={worldSlug} campaignId={campaignId} auSol={auSol} entityId={entityId} />
      </section>

      <section aria-label={t("wikiTitre")} className="flex flex-col gap-2">
        <h2 className={titre}>{t("wikiTitre")}</h2>
        <input
          type="search"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          placeholder={t("wikiRecherche")}
          aria-label={t("wikiRecherche")}
          className="rounded-full border border-edge bg-panel-sunken px-3 py-1.5 text-sm text-ink outline-none placeholder:text-ink-muted focus:border-accent"
        />
        {recherche.trim() !== "" && groupes.length === 0 ? (
          <p className="text-sm text-ink-muted">{t("wikiAucunResultat")}</p>
        ) : (
          <OngletWiki worldSlug={worldSlug} groups={groupes} />
        )}
      </section>

      <section aria-label={t("recentsTitre")} className="flex flex-col gap-1">
        <h2 className={titre}>{t("recentsTitre")}</h2>
        <ListeRecents worldSlug={worldSlug} espace="joueur-wiki" limite={5} messageVide={t("recentsVide")} />
      </section>
    </div>
  );
}
