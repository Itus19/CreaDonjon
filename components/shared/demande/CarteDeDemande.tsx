"use client";

import { useId, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import SaisieDeLaTable from "@/components/shell/SaisieDeLaTable";
import SaisieVraiDe from "@/components/shell/sauvegarde/SaisieVraiDe";
import {
  basculer,
  choixARendre,
  choixVisibles,
  cochesDeDepart,
  etatDuChoix,
  vraiDeOffert,
  type ChoixDeDemande,
  type RefusDOption,
  type ReponseChoisie,
  type ReponseDeDemande,
  type VraiDeDeDemande,
  type VraiDeSaisi,
  type VueDeDemande,
} from "@/lib/ui/demande";

const FORME = "min-h-11 rounded-full px-4 py-1 text-sm transition-colors disabled:opacity-50";
const PLEIN = `${FORME} bg-accent font-medium text-accent-ink hover:bg-accent-hover`;
const FANTOME = `${FORME} border border-accent text-accent hover:bg-accent/10`;
const SECONDAIRE = `${FORME} border border-edge text-ink hover:bg-panel-raised`;

const CADRE = {
  fenetre: "flex flex-col gap-3",
  fil: "flex w-full max-w-md flex-col gap-2 self-start rounded-2xl border bg-panel p-3",
};

/**
 * V4-202 — la carte de toute question posée par le jeu (specs/grammaire-des-mecaniques.md §2.1), quatre étages
 * toujours dans le même ordre : le genre et la personne ; ce qui est en jeu, avec le jet ; la réponse à gauche et
 * le refus à droite ; la saisie du vrai dé, que son bouton déplie à côté de la réponse.
 *
 * Elle ne charge rien et n'envoie rien : la demande vient de `lib/ui/demande.ts`, la réponse repart par
 * `onRepondre`, et c'est l'appelant qui appelle la route (le serveur lance les dés, règle 8).
 * `forme="fenetre"` : dans `FenetreDeDemande` (voir `PileDeDemandes`), qui fait le cadre ; `forme="fil"` : la carte
 * du fil solo, qui garde sa réponse en pastille une fois répondue.
 */
export default function CarteDeDemande({
  demande,
  forme,
  onRepondre,
  occupe = false,
  erreur = null,
  children,
}: {
  demande: VueDeDemande;
  forme: "fenetre" | "fil";
  onRepondre: (reponse: ReponseChoisie) => void;
  occupe?: boolean;
  erreur?: string | null;
  /** Entre la phrase et les réponses : ce qu'un seul genre montre (le dé qui roule d'un jet solo). */
  children?: ReactNode;
}) {
  const t = useTranslations("demande");
  const idTitre = useId();
  // Seulement ce que la personne a touché : des options lues après l'ouverture gardent ainsi leur choix d'office.
  const [touches, setTouches] = useState<Record<string, string[]>>({});
  const [saisie, setSaisie] = useState(false);
  const coches = { ...cochesDeDepart(demande.choix), ...touches };
  const vraiDe = vraiDeOffert(demande, coches);
  const genre = t(`genres.${demande.genre}`);

  const repondre = (cle: string, de?: VraiDeSaisi) => onRepondre({ cle, choix: choixARendre(demande.choix, coches), ...(de ? { vraiDe: de } : {}) });
  const bouton = (r: ReponseDeDemande, classe: string) => (
    <button key={r.cle} type="button" disabled={occupe || Boolean(r.refus)} title={r.refus ?? undefined} onClick={() => repondre(r.cle)} className={classe}>
      {r.libelle}
      {(r.detail || r.refus) && <span className="ml-1.5 text-xs opacity-80">{[r.detail, r.refus].filter(Boolean).join(" · ")}</span>}
    </button>
  );

  return (
    <section aria-labelledby={idTitre} aria-busy={occupe} className={forme === "fil" ? `${CADRE.fil} ${demande.repondue === null ? "border-accent" : "border-edge"}` : CADRE.fenetre} data-testid="carte-demande">
      <h3 id={idTitre} className="text-xs font-medium uppercase tracking-wider text-ink-muted">
        {demande.qui ? t("genreEtQui", { genre, qui: demande.qui }) : genre}
      </h3>

      <div className="flex flex-col gap-0.5">
        <p className="text-sm font-medium text-ink">{demande.phrase}</p>
        {demande.repondue === null && demande.jet && <p className="font-mech text-sm text-ink-soft">{demande.jet}</p>}
        {demande.repondue === null && demande.changeraitLIssue && <p className="text-xs font-semibold text-accent">{t("changeraitLIssue")}</p>}
        {demande.repondue === null && demande.detail && <p className="text-xs text-ink-muted">{demande.detail}</p>}
      </div>

      {demande.repondue !== null ? (
        <span className="self-start rounded-full border border-edge bg-panel-sunken px-2 py-0.5 text-xs text-ink-soft">{demande.repondue}</span>
      ) : (
        <>
          {children}
          {choixVisibles(demande.choix, coches).map((c) => (
            <RangeeDeChoix key={c.cle} choix={c} cochees={coches[c.cle] ?? []} desactive={occupe} onChange={(liste) => setTouches((avant) => ({ ...avant, [c.cle]: liste }))} />
          ))}
          <div className="flex flex-wrap items-center gap-2">
            {demande.reponses.map((r) => bouton(r, demande.reponses.length === 1 ? PLEIN : FANTOME))}
            {vraiDe && (
              <button type="button" aria-expanded={saisie} disabled={occupe} onClick={() => setSaisie((s) => !s)} className={SECONDAIRE}>
                {t("mots.vraiDe")}
              </button>
            )}
            {demande.autres.map((r) => bouton(r, SECONDAIRE))}
            {demande.renoncer && bouton(demande.renoncer, `${SECONDAIRE} ml-auto`)}
          </div>
          {vraiDe && saisie && <SaisieDuVraiDe vraiDe={vraiDe} aide={demande.genre === "sauvegarde"} desactive={occupe} onValider={(de) => repondre(vraiDe.pour, de)} />}
        </>
      )}

      {erreur && (
        <p role="alert" className="text-xs text-danger">
          {erreur}
        </p>
      )}
    </section>
  );
}

function RangeeDeChoix({ choix, cochees, desactive, onChange }: { choix: ChoixDeDemande; cochees: readonly string[]; desactive: boolean; onChange: (liste: string[]) => void }) {
  const t = useTranslations("demande");
  const { reste, options } = etatDuChoix(choix, cochees);
  const faces = choix.reserve?.faces ?? 6;
  const raison = (r: RefusDOption) => (r.genre === "raison" ? r.texte : t(r.genre === "maximum" ? "refus.too_many" : "refus.not_enough_dice"));
  // Une raison propre à l'option s'écrit aussi : un téléphone n'a pas de survol.
  const expliquees = options.flatMap((o) => (o.grisee && o.grisee.genre !== "maximum" ? [{ cle: o.cle, texte: t("choix.raison", { nom: o.libelle, raison: raison(o.grisee) }) }] : []));
  return (
    <div role="group" aria-label={choix.libelle} className="flex flex-col gap-1.5">
      <p className="text-xs text-ink-muted">
        {choix.libelle}
        {choix.reserve && reste !== null && <span className="ml-1.5 font-mech">{t("choix.reserve", { des: choix.reserve.des, reste, faces })}</span>}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={o.cle}
            type="button"
            aria-pressed={o.cochee}
            disabled={desactive || o.grisee !== null}
            title={o.grisee ? raison(o.grisee) : undefined}
            onClick={() => onChange(basculer(choix, cochees, o.cle))}
            className={`min-h-11 rounded-full border px-3 py-1 text-xs transition-colors disabled:opacity-50 md:min-h-9 ${o.cochee ? "border-accent bg-accent/10 text-accent" : "border-edge text-ink hover:bg-panel-raised"}`}
          >
            {o.libelle}
            {o.detail && <span className="ml-1 text-ink-soft">{o.detail}</span>}
            {o.cout !== undefined && <span className="ml-1 font-mech text-ink-muted">{t("choix.cout", { cout: o.cout, faces })}</span>}
          </button>
        ))}
      </div>
      {expliquees.length > 0 && (
        <ul className="text-xs text-ink-muted">
          {expliquees.map((e) => (
            <li key={e.cle}>{e.texte}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** `aide` : la phrase de `SaisieVraiDe` ne parle que du modificateur de sauvegarde. */
function SaisieDuVraiDe({ vraiDe, aide, desactive, onValider }: { vraiDe: VraiDeDeDemande; aide: boolean; desactive: boolean; onValider: (de: VraiDeSaisi) => void }) {
  if (vraiDe.genre === "nu") return <SaisieDeLaTable saisie={{ faces: vraiDe.faces, nombre: vraiDe.nombre, d20: vraiDe.faces === 20 }} avantage="normal" desactive={desactive} onValider={(des) => onValider({ genre: "nu", des })} />;
  if (vraiDe.genre === "d20") return <SaisieVraiDe aide={aide} desactive={desactive} onValider={(natural, modificateurInclus) => onValider({ genre: "d20", natural, modificateurInclus })} />;
  return <SaisieDuTotal min={vraiDe.min} max={vraiDe.max} desactive={desactive} onValider={(total) => onValider({ genre: "total", total })} />;
}

function SaisieDuTotal({ min, max, desactive, onValider }: { min: number; max: number; desactive: boolean; onValider: (total: number) => void }) {
  const t = useTranslations("demande");
  const [texte, setTexte] = useState("");
  const total = Number(texte);
  const valide = /^\d{1,3}$/.test(texte.trim()) && total >= min && total <= max;
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (valide && !desactive) onValider(total);
      }}
    >
      <label className="flex items-center gap-2 text-xs font-semibold text-ink-soft">
        {t("total")}
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={texte}
          onChange={(e) => setTexte(e.target.value)}
          placeholder={`${min}–${max}`}
          className="h-9 w-20 rounded-full border border-edge bg-panel-sunken px-2 text-center font-mech text-sm text-ink outline-none placeholder:text-ink-muted focus:border-accent"
        />
      </label>
      <button type="submit" disabled={!valide || desactive} className="ml-auto rounded-full border border-accent px-3 py-1.5 text-xs font-semibold text-accent transition-colors hover:bg-accent/10 disabled:opacity-40">
        {t("mots.valider")}
      </button>
    </form>
  );
}
