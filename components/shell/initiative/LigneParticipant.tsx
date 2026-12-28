"use client";

import type { Obstacle } from "@/src/core/rules/obstaclesDuCombat";
import { useState } from "react";
import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import SeLibererDeZone from "@/components/shell/combat/SeLibererDeZone";
import SeTenirPret from "@/components/shell/combat/SeTenirPret";
import { MonsterCard } from "@/components/rules/blockContentRenderer";
import ParticipantCharacterSheet from "@/components/shell/ParticipantCharacterSheet";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import type { ActionCommune, CorrectifParticipant, ReponseActionCommune, ReponseSeCacher } from "@/lib/ui/initiativeApi";
import { CLE_ACTION, entreesDuMenu, resultatActionCommune } from "@/lib/ui/actionsCommunes";
import {
  appliquerPv,
  concentrationDe,
  estUnPj,
  etatsDe,
  formeDe,
  invocateurDe,
  aurasADire,
  fractionsAnneau,
  INITIATIVE_DE_DEPART,
  libellePv,
  pasInitiative,
} from "@/lib/ui/initiative";
import AnneauPv from "./AnneauPv";
import IconeGenre from "./IconeGenre";
import ActionsParticipant, { legendairesDesDetails, type DetailsParticipant } from "./ActionsParticipant";
import { legendairesDuProfil, pastilles } from "@/lib/ui/legendairesALaTable";
import { MARQUE_ANTRE, type ProfilLegendaire } from "@/src/core/rules/legendaires";
import { conditionLabel } from "@/src/core/rules/weaponMastery";
import { demandeUneSource } from "@/src/core/rules/etats";

const PETIT_BOUTON =
  "rounded-full border border-edge px-2.5 py-1 text-xs text-ink transition-colors hover:bg-panel-raised disabled:opacity-50";

/**
 * Une ligne de l'ordre du tour. À droite, des colonnes de largeur fixe (CA,
 * anneau de PV, PV) pour qu'elles s'alignent d'une ligne à l'autre. Toucher le
 * score le rend modifiable ; toucher la ligne la déplie.
 */
export default function LigneParticipant({
  participant: p,
  worldSlug,
  campaignId,
  combatId,
  obstacles,
  participants,
  porteursDAura,
  porteursDAuraContreLesEnnemis = [],
  profilLegendaire,
  actif,
  ouvert,
  enCours,
  occupe,
  nomOrigine,
  discretion,
  onSeCacher,
  actionCommune,
  onActionCommune,
  etatsDisponibles,
  etatsASource,
  details,
  onBasculer,
  onModifier,
  onRetirer,
  onRelancer,
  apresJet,
  sansActions = false,
  tourEnCours,
  enRetrait = false,
  sansSecours = false,
}: {
  participant: CombatParticipantRow;
  worldSlug: string;
  campaignId: string;
  combatId: string;
  /** V4-161 : les cases peintes du plan ; l'outil de dés en lit l'abri, même depuis la liste. */
  obstacles?: readonly Obstacle[];
  participants: CombatParticipantRow[];
  /** V4-146 (esquisse A) : les lignes de PJ porteuses d'aura du combat. */
  porteursDAura: readonly string[];
  /** V4-149 (esquisse A) : les porteurs dont le Nimbe sacré est allumé ; seuls offerts sur la ligne d'un adversaire. */
  porteursDAuraContreLesEnnemis?: readonly string[];
  /** V4-115 : son budget légendaire et ses Résistances par jour, lus pour tout le combat (pastilles sans déplier). */
  profilLegendaire?: ProfilLegendaire | undefined;
  actif: boolean;
  ouvert: boolean;
  enCours: boolean;
  occupe: boolean;
  nomOrigine: string | null;
  /** V3.1-184 : le dernier test de Discrétion rendu par le serveur. */
  discretion: ReponseSeCacher | undefined;
  onSeCacher: () => void;
  /** V4-66 : la dernière action commune rendue par le serveur pour cette ligne. */
  actionCommune: ReponseActionCommune | undefined;
  onActionCommune: (action: ActionCommune, allyParticipantId?: string) => void;
  etatsDisponibles: string[];
  /** V4-124 : les états du ruleset dont la fiche demande la source (état maison compris) ; absent : Charmé, Effrayé, Empoigné. */
  etatsASource?: readonly string[];
  details: DetailsParticipant | "chargement" | "erreur" | undefined;
  onBasculer: () => void;
  onModifier: (correctif: CorrectifParticipant, note: string) => Promise<void>;
  onRetirer: () => void;
  onRelancer: () => void;
  apresJet: () => void;
  /** V4-158 : les actions sont ailleurs (le volet de la créature) ; la ligne dépliée ne les répète pas. */
  sansActions?: boolean;
  /** V4-172 : la date du tour en cours (`round:turn_index`), pour ce qui se compte dans le tour (le Déluge du moine). */
  tourEnCours?: string;
  /** V4-188 (esquisse 1A) : une monture contrôlée, en retrait sous la ligne de son cavalier (elle n'a plus de tour à elle). */
  enRetrait?: boolean;
  /** V4-166 : l'écran de bataille montre déjà « Se libérer… » (et les autres secours) en haut du volet. */
  sansSecours?: boolean;
}) {
  const t = useTranslations("initiative");
  // V4-66 (esquisse C) : Esquiver, Se désengager, Foncer, puis Aider chaque allié du même camp.
  const menuActions = entreesDuMenu(p, participants);
  const [brouillon, setBrouillon] = useState<number | null>(null);
  const [tempOuvert, setTempOuvert] = useState(false);
  const [tempSaisie, setTempSaisie] = useState("");
  const [renommage, setRenommage] = useState<string | null>(null);
  const [fiche, setFiche] = useState(false);
  /** V4-105 (esquisse A) : l'état à source choisi, en attente de « par qui ». */
  const [parQui, setParQui] = useState<string | null>(null);

  const etats = etatsDe(p);
  const concentration = concentrationDe(p);
  const forme = formeDe(p);
  const invocateur = invocateurDe(p, participants);
  const anneau = fractionsAnneau(p);
  const pv = libellePv(p);
  const aPv = p.hp_max !== null && p.hp_max > 0;
  const horsCombat = aPv && (p.hp_current ?? 0) <= 0;
  // V4-115 (esquisse A) : le budget légendaire et les Résistances légendaires, en pastilles sur la ligne.
  // La fiche dépliée fait foi ; sinon le profil lu pour tout le combat, et les restes de la ligne.
  const legendaires = legendairesDesDetails(details, p.resources_used, p.conditions) ?? legendairesDuProfil(profilLegendaire, p.resources_used, p.conditions);
  const compteurs = [
    ...(legendaires && legendaires.budget > 0 ? [{ quoi: t("legendaire"), reste: legendaires.restant, max: legendaires.budget }] : []),
    ...(legendaires?.resistance ? [{ quoi: t("resistanceLegendaire"), reste: legendaires.resistance.reste, max: legendaires.resistance.max }] : []),
  ];
  const repereLigne = compteurs.length > 0 || etats.length > 0 || concentration || horsCombat || p.hidden_from_players || forme || p.summoned_by !== null;
  const peutRenommer = !p.is_ally && !estUnPj(p);
  // V4-146 (esquisse A) : sur un allié, une pastille par porteur d'aura quand l'un des deux n'a pas de jeton ; posés tous deux, le plan mesure.
  const dansLAura = aurasADire(p, participants, porteursDAura, porteursDAuraContreLesEnnemis);

  function basculerAura(porteur: CombatParticipantRow) {
    const actuelles = p.in_aura_of ?? [];
    const allume = actuelles.includes(porteur.id);
    const suite = allume ? actuelles.filter((id) => id !== porteur.id) : [...actuelles, porteur.id];
    void onModifier({ inAuraOf: suite }, `${allume ? t("horsDeLAuraDe", { nom: porteur.label }) : t("dansLAuraDe", { nom: porteur.label })}`);
  }

  function changerPv(delta: number) {
    const suite = appliquerPv(p, delta);
    void onModifier({ hpCurrent: suite.hpCurrent, tempHp: suite.tempHp }, `PV ${delta >= 0 ? "+" : ""}${delta}`);
  }

  function basculerEtat(nom: string) {
    const suite = etats.includes(nom) ? etats.filter((e) => e !== nom) : [...etats, nom];
    void onModifier({ conditions: suite }, `${t("etat")} : ${nom}`);
  }

  /** V4-115 (antre, esquisse A) : la créature combat dans son antre ou non ; son budget et ses Résistances en suivent. */
  function basculerAntre() {
    const dedans = etats.includes(MARQUE_ANTRE);
    const suite = dedans ? etats.filter((e) => e !== MARQUE_ANTRE) : [...etats, MARQUE_ANTRE];
    void onModifier({ conditions: suite }, t(dedans ? "horsDeSonAntre" : "dansSonAntre", { nom: p.label }));
  }

  /** Charmé, Effrayé, Empoigné (et un état maison lié à sa source, V4-124) : on demande d'abord par qui ; les autres états se posent tout de suite. */
  function choisirEtat(nom: string) {
    if (demandeUneSource(nom) || etatsASource?.includes(nom)) setParQui(nom);
    else basculerEtat(nom);
  }

  function poserAvecSource(nom: string, source: CombatParticipantRow | null) {
    setParQui(null);
    const libelle = source ? t("etatPar", { etat: nom, source: source.label }) : nom;
    void onModifier({ conditions: [...etats, nom], sourceDEtat: { etat: nom, sourceId: source?.id ?? null } }, `${t("etat")} : ${libelle}`);
  }

  return (
    <li
      className={`@container flex flex-col gap-1.5 rounded-[14px] border px-2 py-1.5 ${
        actif ? "border-accent bg-panel-raised" : "border-edge bg-panel"
      } ${horsCombat ? "opacity-70" : ""} ${enRetrait ? "ml-6 border-dashed" : ""}`}
      data-en-retrait={enRetrait || undefined}
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setBrouillon(p.initiative ?? INITIATIVE_DE_DEPART)}
          title={t("modifierInitiative")}
          aria-label={t("modifierInitiativeDe", { nom: p.label })}
          className={`flex h-9 w-10 shrink-0 items-center justify-center rounded-lg border border-dashed font-mech text-sm font-bold transition-colors hover:border-accent ${
            p.initiative === null ? "border-accent text-accent" : "border-edge-strong text-ink"
          }`}
        >
          {p.initiative ?? "…"}
        </button>

        <button
          type="button"
          onClick={onBasculer}
          aria-expanded={ouvert}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="flex items-baseline gap-1.5">
              <IconeGenre genre={p.source_kind} />
              {/* V3.1-144 : au téléphone, le nom d'origine cède sa place avant le nom (« Mons… » sinon), sans disparaître (2,5 rem au moins). */}
              <b className="min-w-0 truncate text-sm font-semibold text-ink">{p.label}</b>
              {nomOrigine && <small className="min-w-10 shrink-[8] truncate text-xs font-normal text-ink-muted">{nomOrigine}</small>}
            </span>
            {repereLigne && (
              <span className="flex flex-wrap gap-1 pt-0.5">
                {horsCombat && <span className="rounded-full border border-danger px-1.5 text-xs text-danger">{t("horsDeCombat")}</span>}
                {p.hidden_from_players && (
                  <span title={t("masqueAuxJoueuses")} className="max-w-full truncate whitespace-nowrap rounded-full border border-dashed border-gm px-1.5 text-xs text-gm">
                    {t("masqueAuxJoueuses")}
                  </span>
                )}
                {forme && <span title={forme} className="max-w-full truncate whitespace-nowrap rounded-full border border-accent/60 px-1.5 text-xs text-accent">{forme}</span>}
                {p.summoned_by !== null && (
                  <span title={t("invoqueePar", { nom: invocateur ?? "…" })} className="max-w-full truncate whitespace-nowrap rounded-full border border-edge px-1.5 text-xs text-ink-soft">
                    {t("invoqueePar", { nom: invocateur ?? "…" })}
                  </span>
                )}
                {etats.map((e) => (
                  <span key={e} className="rounded-full border border-gm px-1.5 text-xs text-gm">
                    {conditionLabel(e)}
                  </span>
                ))}
                {compteurs.map((c) => (
                  <span key={c.quoi} title={t("pastillesDe", c)} className="whitespace-nowrap rounded-full border border-accent/60 px-1.5 text-xs text-accent">
                    {c.quoi} <span className="font-mech tracking-[0.15em]">{pastilles(c.reste, c.max)}</span>
                  </span>
                ))}
                {concentration && <span className="rounded-full border border-edge px-1.5 text-xs text-ink-soft">{t("concentration", { sort: concentration })}</span>}
              </span>
            )}
          </span>

          {/* Colonnes de droite : même largeur sur toutes les lignes. */}
          <span className="flex w-9 shrink-0 justify-center" title={t("classeArmure")}>
            {p.ac !== null && (
              <span className="relative flex h-8 w-7 items-center justify-center">
                <svg viewBox="0 0 24 26" className="absolute inset-0 h-full w-full fill-panel-sunken stroke-edge-strong" strokeWidth="1.4" aria-hidden="true">
                  <path d="M12 1.5 21.5 5v7.2c0 6-4.1 10.3-9.5 12.3C6.6 22.5 2.5 18.2 2.5 12.2V5L12 1.5Z" />
                </svg>
                <span className="relative font-mech text-xs font-semibold text-ink">{p.ac}</span>
              </span>
            )}
          </span>
          <span className="flex w-8 shrink-0 justify-center">
            {anneau ? <AnneauPv fractions={anneau} /> : <span className="text-ink-muted">—</span>}
          </span>
          <span className="w-12 shrink-0 text-right font-mech text-xs text-ink-soft @md:w-14">{pv ?? ""}</span>
        </button>
      </div>

      {dansLAura.length > 0 && (
        <div className="flex flex-wrap gap-1 pl-12">
          {dansLAura.map((porteur) => {
            const allume = (p.in_aura_of ?? []).includes(porteur.id);
            return (
              <button
                key={porteur.id}
                type="button"
                disabled={occupe}
                aria-pressed={allume}
                title={t("dansLAuraDetail")}
                onClick={() => basculerAura(porteur)}
                className={`max-w-full truncate whitespace-nowrap rounded-full border px-1.5 text-xs transition-colors disabled:opacity-50 ${
                  allume ? "border-accent bg-accent/15 text-accent" : "border-dashed border-edge text-ink-muted hover:bg-panel-raised"
                }`}
              >
                {t("dansLAuraDe", { nom: porteur.label })}
              </button>
            );
          })}
        </div>
      )}

      {brouillon !== null && (
        <div className="flex items-center gap-2 rounded-lg bg-panel-sunken px-2 py-1 text-xs">
          <span className="min-w-0 flex-1 truncate text-ink-muted">{t("initiativeDe", { nom: p.label })}</span>
          <button type="button" aria-label={t("initiativeMoins")} onClick={() => setBrouillon(pasInitiative(brouillon, -1))} className={PETIT_BOUTON}>
            ▼
          </button>
          <b className="w-8 text-center font-mech text-sm text-ink">{brouillon}</b>
          <button type="button" aria-label={t("initiativePlus")} onClick={() => setBrouillon(pasInitiative(brouillon, 1))} className={PETIT_BOUTON}>
            ▲
          </button>
          <button
            type="button"
            disabled={occupe}
            onClick={() => {
              const valeur = brouillon;
              setBrouillon(null);
              if (valeur !== p.initiative) void onModifier({ initiative: valeur }, t("initiativeModifiee"));
            }}
            className="rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
          >
            {t("ok")}
          </button>
          <button type="button" onClick={() => setBrouillon(null)} className={PETIT_BOUTON}>
            {t("annuler")}
          </button>
        </div>
      )}

      {ouvert && (
        <div className="flex flex-col gap-2 border-t border-edge pt-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {aPv && (
              <>
                <span className="text-xs font-bold uppercase tracking-wide text-ink-muted">{t("pv")}</span>
                {[-5, -1, 1].map((d) => (
                  <button key={d} type="button" disabled={occupe} onClick={() => changerPv(d)} className={PETIT_BOUTON}>
                    {d > 0 ? `+${d}` : `−${-d}`}
                  </button>
                ))}
                <button type="button" onClick={() => setTempOuvert((v) => !v)} aria-expanded={tempOuvert} className={`${PETIT_BOUTON} text-ink`}>
                  {t("pvTemporaires")}
                </button>
              </>
            )}
            <Dropdown
              value=""
              onChange={(nom) => nom && choisirEtat(nom)}
              aria-label={t("ajouterEtat", { nom: p.label })}
              options={[{ value: "", label: t("plusEtat") }, ...etatsDisponibles.filter((e) => !etats.includes(e)).map((e) => ({ value: e, label: e }))]}
            />
            {peutRenommer && (
              <button type="button" onClick={() => setRenommage(p.label)} className={PETIT_BOUTON}>
                ✎ {t("renommer")}
              </button>
            )}
            {nomOrigine && (
              <button type="button" disabled={occupe} onClick={() => void onModifier({ label: nomOrigine }, t("nomOrigineRetabli"))} className={PETIT_BOUTON}>
                {t("nomOrigine")}
              </button>
            )}
            {legendaires?.aUnAntre && (
              <button type="button" disabled={occupe} onClick={basculerAntre} aria-pressed={etats.includes(MARQUE_ANTRE)} title={t("antreAide")} className={PETIT_BOUTON}>
                {t("antre")} {etats.includes(MARQUE_ANTRE) ? "●" : "○"}
              </button>
            )}
            <button type="button" onClick={() => setFiche((v) => !v)} aria-expanded={fiche} className={PETIT_BOUTON}>
              {t("fiche")} {fiche ? "▾" : "▸"}
            </button>
            {enCours && (
              <button type="button" disabled={occupe} onClick={onSeCacher} aria-label={t("seCacherPour", { nom: p.label })} className={PETIT_BOUTON}>
                {t("seCacher")}
              </button>
            )}
            {discretion && (
              <span role="status" className="text-xs text-ink-soft">
                {t(discretion.hidden ? "discretionCache" : "discretionRate", { total: discretion.total })}
              </span>
            )}
            {enCours && (
              <Dropdown
                value=""
                size="sm"
                onChange={(v) => {
                  const e = menuActions.find((x) => x.value === v);
                  if (e) onActionCommune(e.action, e.allie?.id);
                }}
                aria-label={t("actionPour", { nom: p.label })}
                options={[
                  { value: "", label: t("actionMenu") },
                  ...menuActions.map((e) => ({ value: e.value, label: e.allie ? t("aiderNom", { nom: e.allie.label }) : t(CLE_ACTION[e.action]) })),
                ]}
              />
            )}
            {actionCommune && (
              <span role="status" className="text-xs text-ink-soft">
                {t(resultatActionCommune(actionCommune).cle, { action: t(CLE_ACTION[actionCommune.action]), etat: resultatActionCommune(actionCommune).etat ?? "" })}
              </span>
            )}
            {!estUnPj(p) && (
              <button type="button" disabled={occupe} onClick={onRelancer} title={t("relancerInitiative")} className={PETIT_BOUTON}>
                {t("relancer")}
              </button>
            )}
            <button type="button" onClick={onRetirer} aria-label={t("retirer", { nom: p.label })} className="ml-auto text-xs text-danger hover:underline">
              {t("retirerCourt")}
            </button>
          </div>

          {enCours && (
            <div className="flex flex-col gap-1.5">
              {/* V4-67 (esquisse A) : Se tenir prêt pour ce participant ; le rappel s'affiche sous sa ligne au tour d'un ennemi. */}
              <ul>
                <SeTenirPret campaignId={campaignId} combatId={combatId} participantId={p.id} nom={p.label} onPrepare={apresJet} />
              </ul>
              {/* V4-108 (esquisse A) : se libérer d'une zone qui entrave (la Toile), seulement pour qui y est pris. */}
              {!sansSecours && <SeLibererDeZone campaignId={campaignId} combatId={combatId} participantId={p.id} etats={etats} cle={etats.join(",")} sonTour onFait={apresJet} />}
            </div>
          )}

          {tempOuvert && (
            <div className="flex items-center gap-2 text-xs">
              <label className="flex items-center gap-1.5 text-ink-muted">
                {t("pvTemporairesChamp")}
                <input
                  type="number"
                  min={0}
                  value={tempSaisie}
                  onChange={(e) => setTempSaisie(e.target.value)}
                  placeholder={String(p.temp_hp)}
                  className="w-16 rounded-md border border-edge bg-transparent px-2 py-1 text-center text-ink outline-none"
                />
              </label>
              <button
                type="button"
                disabled={occupe || tempSaisie === "" || !Number.isInteger(Number(tempSaisie)) || Number(tempSaisie) < 0}
                onClick={() => {
                  void onModifier({ tempHp: Number(tempSaisie) }, t("pvTemporaires"));
                  setTempSaisie("");
                  setTempOuvert(false);
                }}
                className={PETIT_BOUTON}
              >
                {t("ok")}
              </button>
            </div>
          )}

          {parQui !== null && (
            <div role="group" aria-label={t("parQui", { etat: parQui })} className="flex flex-col gap-1 rounded-xl border border-edge bg-panel-raised p-2 text-sm">
              <span className="text-xs text-ink-muted">{t("parQui", { etat: parQui })}</span>
              <div className="flex flex-wrap gap-1.5">
                {participants
                  .filter((o) => o.id !== p.id)
                  .map((o) => (
                    <button key={o.id} type="button" disabled={occupe} onClick={() => poserAvecSource(parQui, o)} className={PETIT_BOUTON}>
                      {o.label}
                    </button>
                  ))}
                <button type="button" disabled={occupe} onClick={() => poserAvecSource(parQui, null)} className={PETIT_BOUTON}>
                  {t("personneEnParticulier")}
                </button>
                <button type="button" onClick={() => setParQui(null)} className={`${PETIT_BOUTON} text-ink-muted`}>
                  {t("annuler")}
                </button>
              </div>
            </div>
          )}

          {etats.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {etats.map((e) => (
                <button key={e} type="button" onClick={() => basculerEtat(e)} title={t("retirerEtat")} className="rounded-full border border-gm px-2 py-0.5 text-xs text-gm hover:bg-panel-raised">
                  {conditionLabel(e)} ×
                </button>
              ))}
            </div>
          )}

          {renommage !== null && (
            <div className="flex items-center gap-2">
              <input
                value={renommage}
                onChange={(e) => setRenommage(e.target.value)}
                aria-label={t("nouveauNom")}
                className="min-w-0 flex-1 rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none"
              />
              <button
                type="button"
                disabled={occupe || renommage.trim() === ""}
                onClick={() => {
                  const nom = renommage.trim();
                  setRenommage(null);
                  if (nom !== p.label) void onModifier({ label: nom }, t("renomme", { nom }));
                }}
                className={PETIT_BOUTON}
              >
                {t("ok")}
              </button>
              <button type="button" onClick={() => setRenommage(null)} className={PETIT_BOUTON}>
                {t("annuler")}
              </button>
            </div>
          )}

          {!sansActions && (
            <div className="flex flex-col gap-1">
              <span className="text-xs font-bold uppercase tracking-wide text-ink-muted">{t("actions")}</span>
              <ActionsParticipant
                details={details}
                contexte={{ acteur: p, participants, worldSlug, campaignId, combatId, enCours, apresJet, sonTour: actif, ...(tourEnCours ? { tour: tourEnCours } : {}), ...(obstacles ? { obstacles } : {}) }}
              />
            </div>
          )}

          {fiche && (
            <div className="rounded-xl border border-edge bg-panel-sunken p-2.5">
              {p.source_kind === "entity" && p.entity_id ? (
                <ParticipantCharacterSheet worldSlug={worldSlug} campaignId={campaignId} entityId={p.entity_id} isWorldAdmin />
              ) : details && details !== "chargement" && details !== "erreur" && details.kind === "monstre" && details.caracteristiques.kind === "monster" ? (
                <MonsterCard
                  statBlock={details.caracteristiques.statBlock}
                  traits={details.caracteristiques.traits}
                  actions={details.caracteristiques.actions}
                  legendaryActions={details.caracteristiques.legendaryActions}
                />
              ) : (
                <p className="text-xs text-ink-muted">{t("aucuneFiche")}</p>
              )}
            </div>
          )}
        </div>
      )}
    </li>
  );
}
