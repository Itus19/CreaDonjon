import { phraseDeLaDepense, phraseDeLImpot, phraseDesArmesIci } from "@/src/i18n/financesFr";
import { phraseDuSecours, phraseDuTravail } from "@/src/i18n/travailFr";
import { doctrineDeLaFoi } from "@/src/i18n/doctrineFr";
import { phraseDesSorts } from "@/src/i18n/recettesFr";
import { phraseDesLettres } from "@/src/i18n/etudesFr";
import { phraseDuSavoir } from "@/src/i18n/savoirsFr";
import { savoirsDeLaPage } from "@/src/core/worldgen/savoirsEnVille";
import { travailDeLaPage } from "@/src/core/worldgen/travailEnVille";
import { direLaFoi, direLesEcarts } from "@/src/core/worldgen/courants";
import { coutumesParCran, coutumesVivantes } from "@/src/core/worldgen/coutumesEnVille";
import { fetesDeLAnnee } from "@/src/core/worldgen/culture/fetes";
import { singulariteDeLaVille } from "@/src/core/worldgen/culture/singularite";
import { tenueDeLaVille } from "@/src/core/worldgen/culture/tenue";
import { portraitsDe } from "@/src/core/worldgen/portraits";
import { CRAN_FR, phraseDeLaTenueDIci, phrasesDesFetesUneAUne, PRATIQUE_FR, traitsDesValeurs } from "@/src/i18n/coutumesFr";
import { phrasesDeLaSingularite, PORTRAIT_FR } from "@/src/i18n/cultureFr";
import { useTranslations } from "next-intl";
import DoctrineDeLaFoi from "@/components/blocks/DoctrineDeLaFoi";
import { phraseDuTrone, phraseDuTrouble } from "@/src/core/worldgen/succession";
import { NOM_DE_RESSOURCE, RUINES_DE_TERRE } from "@/src/core/worldgen/milieu";
import { phrasesDesUsages, usagesDeLIntime } from "@/src/core/worldgen/intime";
import { axesSinguliers } from "@/src/core/worldgen/parente";
import { parenteDeLaPage } from "@/src/core/worldgen/parenteEnVille";
import { phrasesDeLaParente } from "@/src/i18n/parenteFr";
import { traitsDesMoeurs } from "@/src/core/worldgen/moeurs";
import { direLaPuissance, direLaTerreMarquee, PHRASE_DE_LA_MAGIE } from "@/src/core/worldgen/puissances";
import { origineDeLaTrace, TRACES } from "@/src/core/worldgen/reponses";
import { formesMarquees, marqueEnMots, motDeLaViolence, nomCourtDeLaForme, violenceDeLaVille } from "@/src/core/worldgen/violenceEnVille";
import { classesEnMots, nomDeLInstitution, origineDeLInstitution } from "@/src/core/worldgen/societeEnVille";
import { direLeCorpsPresent, direLePactePresent } from "@/src/core/worldgen/diplomatieEnVille";
import { languesDeLaVille } from "@/src/core/worldgen/history/pageDUneLangue";
import { langueIciFr, titreDeLaLangue } from "@/src/i18n/languesFr";
import { servitudeEnMots } from "@/src/core/worldgen/servitudeEnVille";
import { loiDeLaVille, nomDuDelit, peineEnMots, peinesGroupees, phraseDeLaGarde } from "@/src/core/worldgen/loi";
import { phraseDeLEdit } from "@/src/core/economie/politiques";
import { politiquesDeLaVille, type SettlementBlockData, type SettlementShare } from "@/src/core/schemas/blocks/settlement";

/**
 * G-3 — le bloc « Ville » en lecture : des paires clé/valeur, sans la graine
 * (un détail de tirage, pas une information du lieu). V4-35 (esquisse B) :
 * les mœurs en puces, trois au plus, en doré quand un trait est très marqué ;
 * pas de ligne pour une ville aux mœurs mesurées, ni avant V4-35. V4-36 : ce
 * que ses crises lui ont laissé, une ligne par trace, avec son origine. V4-40 :
 * ce que donne sa terre, et sa terre à bout, sur deux lignes ordinaires.
 * V4-50 : la violence de la ville en un mot, ses formes marquées et leur cause, puis ce qui l'a marquée.
 * V4-44 : le trône dont elle dépend, sa loi et ce qui s'y passe, sur une ligne.
 * V4-87 : ce que son État, ou le MJ, règle du commerce, une ligne par denrée.
 * V4-42 : la puissance qui tient le pays, la place de la magie et la terre marquée, sur trois lignes ordinaires.
 * V4-219 : ce que la loi y fait de la servitude, les gens tenus et le marché, en mots.
 * V4-49 : ses usages des couples et des unions, une phrase par ligne.
 * V4-39 : ce qui frappe dans ses classes, puis ses institutions, une ligne chacune, avec leur origine et leur poids en mots.
 * V4-279 : les pactes de son pays et les corps qu'on y trouve, une ligne chacun.
 * V4-271 : là où les coutumes vivent, ses valeurs en puces, ses coutumes groupées par jugement, son portrait, sa tenue, ses fêtes et ce qu'elle a de propre.
 * V4-47 : ses peines, une ligne par peine, puis sa garde.
 */
export default function SettlementView({ data }: { data: SettlementBlockData }) {
  const t = useTranslations("fiche.ville");
  const liste = (parts: readonly SettlementShare[]) => (parts.length === 0 ? t("aucun") : parts.map((p) => t("poidsEntre", { cle: p.key, poids: p.share })).join(", "));
  const terre = data.history_present?.land;
  const trone = data.history_present?.throne;
  const servitude = data.history_present?.bondage;
  // V4-342 : ce qu'on paie et à qui, qui porte les armes, ce que la ville rend.
  const finances = data.history_present?.finances;
  const { power: puissance, magic: magie, hallow: marqueDeLaTerre, spells: sorts } = data.history_present ?? {};
  // V4-334 : pour qui et comment on travaille ici, puis qui aide ceux qui n'ont rien.
  const auTravail = travailDeLaPage(data);
  // V4-345 : qui tient ses savoirs, sans les livrer, et qui lit.
  const lus = savoirsDeLaPage(data);
  const savoirs = lus && [...lus.savoirs.map((x) => phraseDuSavoir(x.savoir, x.keeper)), phraseDesLettres(lus)].join(" ");
  const travail = auTravail && phraseDuTravail(Object.fromEntries(auTravail.regimes.map((r) => [r.secteur, r.regime])), auTravail.ville.poids);
  const secours = auTravail && phraseDuSecours(auTravail.portes);
  const societe = data.history_present?.society;
  const diplomatie = data.history_present?.diplomacy;
  const classes = societe ? classesEnMots(societe) : [];
  const institutions = societe?.institutions ?? [];
  const lignes: { libelle: string; valeur: string }[] = [
    { libelle: t("population"), valeur: data.population.toLocaleString("fr-FR") },
    { libelle: t("rang"), valeur: t(`zones.${data.zone}`) },
    { libelle: t("richesse"), valeur: t(`richesses.${data.wealth}`) },
    { libelle: t("biome"), valeur: t(`biomes.${data.biome}`) },
    { libelle: t("peuples"), valeur: liste(data.peoples) },
    ...(data.resources && data.resources.length > 0 ? [{ libelle: t("ressources"), valeur: data.resources.map((r) => NOM_DE_RESSOURCE[r]).join(", ") }] : []),
    ...(terre ? [{ libelle: t("terre"), valeur: `${RUINES_DE_TERRE[terre.nature].etat}, depuis l'an ${terre.since}` }] : []),
    ...(trone ? [{ libelle: t("trone"), valeur: [phraseDuTrone(trone), phraseDuTrouble(trone)].filter(Boolean).join(" ") }] : []),
    ...(finances ? [{ libelle: t("impot"), valeur: phraseDeLImpot(finances) }, { libelle: t("armes"), valeur: phraseDesArmesIci(finances) }, { libelle: t("depense"), valeur: phraseDeLaDepense(finances) }] : []),
    ...(travail ? [{ libelle: t("travail"), valeur: travail }] : []),
    ...(savoirs ? [{ libelle: t("savoirs"), valeur: savoirs }] : []),
    ...(secours ? [{ libelle: t("secours"), valeur: secours }] : []),
    ...(servitude ? [{ libelle: t("servitude"), valeur: servitudeEnMots(servitude) }] : []),
    ...(puissance ? [{ libelle: t("puissance"), valeur: `${direLaPuissance(puissance)}${puissance.seat ? ` (${t("puissanceIci")})` : ""}` }] : []),
    ...(magie ? [{ libelle: t("magie"), valeur: PHRASE_DE_LA_MAGIE[magie] }] : []),
    ...(sorts ? [{ libelle: t("sorts"), valeur: phraseDesSorts(sorts) }] : []),
    ...(marqueDeLaTerre ? [{ libelle: t("marqueDeLaTerre"), valeur: direLaTerreMarquee(marqueDeLaTerre) }] : []),
    { libelle: t("metiers"), valeur: liste(data.trades) },
    ...(classes.length > 0 ? [{ libelle: t("classes"), valeur: classes.join(" ; ") }] : []),
  ];
  const moeurs = data.history_present?.mores ? traitsDesMoeurs(data.history_present.mores) : [];
  const traces = data.history_present?.traces ?? [];
  const usages = usagesDeLIntime(data.history_present);
  // V4-331 : à la suite des usages, ce que les familles d'ici ont de singulier.
  const parente = parenteDeLaPage(data);
  const familles = parente ? phrasesDeLaParente(parente, axesSinguliers(parente)) : [];
  const loi = loiDeLaVille(data);
  // V4-271 : ses coutumes, là où elles vivent ; ce que le MJ a écrit y est déjà.
  const vivantes = coutumesVivantes(data);
  const valeurs = vivantes ? traitsDesValeurs(data.history_present?.values ?? []) : [];
  const portraits = vivantes ? portraitsDe(data) : [];
  // V4-382 : ce qu'on y parle, là où les langues comptent ; tout, puisque ce bloc est au MJ.
  const parlers = data.history_present?.languages ? languesDeLaVille(data.history_present.languages).map(({ langue, ici }) => `${titreDeLaLangue(langue)} : ${langueIciFr(ici)}`) : [];
  const vecu = [...(parlers.length > 0 ? [{ libelle: t("langues"), textes: parlers }] : []), ...(vivantes
    ? [
        { libelle: t("portrait"), textes: portraits.length > 0 ? [`Une ville ${portraits.map((p) => PORTRAIT_FR[p]).join(", ")}.`] : [] },
        { libelle: t("tenue"), textes: [phraseDeLaTenueDIci(tenueDeLaVille(data), true)] },
        { libelle: t("fetes"), textes: phrasesDesFetesUneAUne(fetesDeLAnnee(data)) },
        { libelle: t("singularite"), textes: phrasesDeLaSingularite(singulariteDeLaVille(data)) },
      ].filter((x) => x.textes.length > 0)
    : [])];
  const violence = violenceDeLaVille(data, null, loi);
  const commerce = politiquesDeLaVille(data);
  const fois = data.history_present?.faiths ?? [];
  const marques = data.history_present?.scars ?? [];
  const doctrines = new Map(fois.map((f) => [f.id, doctrineDeLaFoi(f)]));
  const libelle = "text-xs font-semibold uppercase tracking-wide text-ink-muted";
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
      {lignes.map((l) => (
        <div key={l.libelle} className="contents">
          <dt className={libelle}>{l.libelle}</dt>
          <dd className="text-ink">{l.valeur}</dd>
        </div>
      ))}
      {institutions.length > 0 && (
        <div className="contents">
          <dt className={libelle}>{t("institutions")}</dt>
          <dd>
            <ul className="space-y-0.5">
              {institutions.map((x) => (
                <li key={x.key} className="text-ink">
                  {nomDeLInstitution(x.key)} <span className="text-ink-muted">· {origineDeLInstitution(x)}</span>
                </li>
              ))}
            </ul>
          </dd>
        </div>
      )}
      {diplomatie && (
        <div className="contents">
          <dt className={libelle}>{t("alliances")}</dt>
          <dd>
            <ul className="space-y-0.5">
              {[...diplomatie.bodies.map((b) => [direLeCorpsPresent(b, diplomatie.state), b.since] as const), ...diplomatie.pacts.map((p) => [direLePactePresent(p), p.since] as const)].map(([texte, depuis]) => (
                <li key={`${texte}-${depuis}`} className="text-ink">
                  {texte} <span className="text-ink-muted">· {t("depuis", { annee: depuis })}</span>
                </li>
              ))}
            </ul>
          </dd>
        </div>
      )}
      {moeurs.length > 0 && (
        <div className="contents">
          <dt className={libelle}>{t("moeurs")}</dt>
          <dd className="flex flex-wrap items-center gap-1.5">
            {moeurs.map((m) => (
              <span key={m.mot} className={`rounded-full border px-2 py-0.5 text-xs ${m.fort ? "border-accent/60 text-accent" : "border-edge text-ink-soft"}`}>
                {m.mot}
              </span>
            ))}
          </dd>
        </div>
      )}
      {valeurs.length > 0 && (
        <div className="contents">
          <dt className={libelle}>{t("valeurs")}</dt>
          <dd className="flex flex-wrap items-center gap-1.5">
            {valeurs.map((v) => (
              <span key={v.mot} className={`rounded-full border px-2 py-0.5 text-xs ${v.fort ? "border-accent/60 text-accent" : "border-edge text-ink-soft"}`}>
                {v.mot}
              </span>
            ))}
          </dd>
        </div>
      )}
      {vivantes && (
        <div className="contents">
          <dt className={libelle}>{t("coutumes")}</dt>
          <dd>
            <ul className="space-y-0.5">
              {coutumesParCran(data, loi).map(({ cran, pratiques }) => (
                <li key={cran} className="text-ink">
                  {pratiques.map((p) => PRATIQUE_FR[p]).join(", ")} <span className="text-ink-muted">· {CRAN_FR[cran]}</span>
                </li>
              ))}
            </ul>
          </dd>
        </div>
      )}
      {vecu.map((x) => (
        <div key={x.libelle} className="contents">
          <dt className={libelle}>{x.libelle}</dt>
          <dd>
            <ul className="space-y-0.5">
              {x.textes.map((texte) => (
                <li key={texte} className="text-ink">
                  {texte}
                </li>
              ))}
            </ul>
          </dd>
        </div>
      ))}
      <div className="contents">
        <dt className={libelle}>{t("peines")}</dt>
        <dd>
          <ul className="space-y-0.5">
            {peinesGroupees(loi.peines).map(({ peine, delits }) => (
              <li key={peine} className="text-ink">
                {delits.map((d) => nomDuDelit(d)).join(", ")} <span className="text-ink-muted">· {peineEnMots(peine)}</span>
              </li>
            ))}
            <li className="text-ink-soft">{phraseDeLaGarde(loi)}</li>
          </ul>
        </dd>
      </div>
      {commerce.length > 0 && (
        <div className="contents">
          <dt className={libelle}>{t("commerce")}</dt>
          <dd>
            <ul className="space-y-0.5">
              {commerce.map((p) => (
                <li key={p.family} className="text-ink">
                  {phraseDeLEdit(p)}
                </li>
              ))}
            </ul>
          </dd>
        </div>
      )}
      <div className="contents">
        <dt className={libelle}>{t("violence")}</dt>
        <dd>
          <ul className="space-y-0.5">
            <li className="text-ink">
              {motDeLaViolence(violence)}
              {formesMarquees(violence).map((f) => (
                <span key={f} className="text-ink-muted">
                  {" "}
                  · {[nomCourtDeLaForme(f), ...violence.formes[f].causes.slice(0, 1)].join(" : ")}
                </span>
              ))}
            </li>
            {marques.map((m) => (
              <li key={`${m.form}-${m.year}`} className="text-ink">
                {marqueEnMots(m)}
              </li>
            ))}
          </ul>
        </dd>
      </div>
      {fois.length > 0 && (
        <div className="contents">
          <dt className={libelle}>{t("foi")}</dt>
          <dd>
            <ul className="space-y-0.5">
              {fois.map((f) => (
                <li key={f.id} className="text-ink">
                  {direLaFoi(f)}{" "}
                  <span className="text-ink-muted">
                    · {t(`foiStatuts.${f.status}`)}
                    {f.ways.length > 0 ? ` ; ${direLesEcarts(f.ways)}` : ""}
                  </span>
                  {doctrines.get(f.id) && (
                    <details>
                      <summary className="cursor-pointer text-xs text-ink-muted hover:text-ink">{t("doctrine")}</summary>
                      <div className="py-1">
                        <DoctrineDeLaFoi doctrine={doctrines.get(f.id)!} />
                      </div>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          </dd>
        </div>
      )}
      {usages !== null && (
        <div className="contents">
          <dt className={libelle}>{t("unions")}</dt>
          <dd>
            <ul className="space-y-0.5">
              {[...phrasesDesUsages(usages), ...familles].map((u) => (
                <li key={u} className="text-ink">
                  {u}
                </li>
              ))}
            </ul>
          </dd>
        </div>
      )}
      {traces.length > 0 && (
        <div className="contents">
          <dt className={libelle}>{t("traces")}</dt>
          <dd>
            <ul className="space-y-0.5">
              {traces.map((x) => (
                <li key={x.key} className="text-ink">
                  {TRACES[x.key].nom} <span className="text-ink-muted">· {origineDeLaTrace(x)}</span>
                </li>
              ))}
            </ul>
          </dd>
        </div>
      )}
    </dl>
  );
}
