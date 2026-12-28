import type { LoisDeLaVille } from "@/src/server/services/loisConnues";

/**
 * V4-47 (esquisse A) — Les lois d'une ville que le personnage connaît, dans le
 * wiki d'une partie solo : une ligne par peine, de la plus lourde à la plus
 * légère, en mots. Le serveur n'envoie que les délits appris
 * (`loisConnues.ts`) ; la dernière ligne dit qu'il en reste, sans dire
 * lesquels. V4-87 : puis ce qu'il sait du commerce réglé par l'État, une phrase par denrée. Mêmes titres et filets que les blocs du wiki.
 */
export default function PublicLawsView({ view: { lois, commerce, resteAApprendre } }: { view: LoisDeLaVille }) {
  return (
    <div className="border-b border-edge/60 py-4 last:border-b-0">
      <h3 className="block-title mb-2">Lois</h3>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        {lois.map(({ peine, delits }) => (
          <div key={peine} className="contents">
            <dt className="text-xs font-semibold uppercase leading-5 tracking-wide text-ink-muted">{peine}</dt>
            <dd className="text-ink">{delits.join(", ")}</dd>
          </div>
        ))}
      </dl>
      {commerce.length > 0 && (
        <ul aria-label="Ce que l'État règle du commerce" className="mt-2 space-y-0.5 text-sm text-ink">
          {commerce.map((phrase) => (
            <li key={phrase}>{phrase}</li>
          ))}
        </ul>
      )}
      {resteAApprendre && <p className="mt-2 text-xs text-ink-muted">Le reste s&apos;apprend sur place : en demandant la loi à quelqu&apos;un, ou en l&apos;enfreignant.</p>}
    </div>
  );
}
