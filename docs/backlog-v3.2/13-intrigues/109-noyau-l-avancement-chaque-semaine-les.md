# ☑ V3.2-109 — Noyau : l'avancement chaque semaine, les effets et les indices · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [13-intrigues](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- `advanceIntrigue(intrigue, monde, semaine)` : l'étape suivante s'applique si ses conditions tiennent encore (l'instigateur vit, la cible est là). Sinon, l'intrigue échoue ou se met en attente, selon le gabarit.
- Les effets passent par les mécanismes existants et restent bornés : agrégats du régime (V3.2-33), relations et psyché avec `applyDelta`, entrées d'agenda (V3.2-32). Une mort ou un changement durable d'un PNJ du wiki passe par l'onglet « Changements » (ADR 0114).
- Chaque étape pose ses indices dans des lieux et sur des personnes, avec les indices déjà construits (V3.2-81 à 87) : un indice caché ne part jamais au client (règles 5 et 6).
- La germination : au rattrapage hebdomadaire d'une ville (V3.2-35), s'il y a moins d'intrigues actives que la cible (densité × régime), le moteur en fait naître une avec V3.2-108. Si V3.2-35 n'existe pas encore, un rattrapage minimal propre aux intrigues, borné comme celui de la spec.

**Critères d'acceptation**
- [ ] Tests : une intrigue ignorée aboutit à la date prévue ; une intrigue dont l'instigateur meurt s'arrête ; le rattrapage d'un an d'absence reste borné.
- [ ] Le dénouement s'écrit dans la frise du monde (`world_timeline`), réservé au MJ tant qu'il n'est pas découvert.

**Dépend de.** V3.2-108, V3.2-33.

**Étape 1 faite (29 novembre) : le noyau.** `src/core/intrigues/progress.ts` : l'état d'une intrigue (`zIntrigueState`, futur contenu du bloc `intrigue`), `startIntrigue`, `advanceIntrigue` (pas bornés par le nombre d'étapes, même résultat d'un coup ou semaine par semaine), `thwartIntrigue`. Quatre états : en cours, aboutie, contrecarrée, éteinte (l'instigateur ou la cible a disparu par une autre cause, sans effet). Les effets et les indices sortent rapportés aux vraies personnes ; ceux d'un rôle facultatif vide tombent. 10 tests dans `progress.test.ts`.

**Étape 2 faite (29 novembre) : le serveur.**
- `src/core/intrigues/catchUp.ts` : le rattrapage d'une ville, semaine par semaine. Les intrigues avancent, puis une nouvelle germe sous la cible (densité × taille × régime).
  - Il est borné à 26 semaines ; une première visite donne 8 semaines d'avance.
  - Il est rejouable sans doublon après un tour annulé.
  - L'état des personnes (mort, disparition…) se relit des intrigues (`personStatesOf`, règle 16).
- `src/core/intrigues/pool.ts` : le vivier lu dans le wiki. Ce sont les PNJ `works_at` ou `located_in` d'un lieu de la ville, leur motif et leurs pôles, leurs relations, et le personnage joué.
- Bloc `intrigue` au registre, toujours réservé au MJ (`GM_ONLY_BLOCK_TYPES`), hors palette, écarté des liens publics ; lecture seule (`IntrigueView`).
- `src/server/services/intrigues.ts` (`faireVivreLesIntrigues`), appelé quand un tour solo franchit une semaine (`turnLoop.ts`) et à l'arrivée dans un lieu (`setScene`). Il écrit :
  - la fiche de l'intrigue (entité `event`, masquée) ;
  - le régime de la ville par `applyRegimeEffect`, le bloc naissant de `initialRegime` s'il manque ;
  - les attitudes par le journal de psyché ;
  - les relations, réservées au MJ ;
  - le dénouement dans la frise du monde, réservé au MJ, quand le calendrier a une date de départ.
- Semaine de jeu : `weekOfDay` (jour 1 = semaine 0). La semaine rattrapée par ville vit dans la scène (`intrigueWeeks`).
- **Les habitants calculés tiennent aussi des rôles** (décision de l'auteur, 29 novembre). Les détails :
  - `src/core/intrigues/notables.ts` tire les notables d'une ville à graine fixe : 8 à 24 selon la taille, toujours un noble, un marchand, un prêtre, un garde et un malfrat. Chacun a un motif, des pôles et un libellé, et ils sont reliés par un réseau de liens (famille, amitié, rivalité, haine, amour, service, mentorat, association).
  - Le vivier joint les PNJ du wiki et les notables sans page (`withNotables`).
  - Un notable choisi par une intrigue reçoit à sa naissance une page réservée au MJ, avec sa personnalité.
  - Son lien `located_in` vers la ville porte l'identifiant du notable. Son vrai nom est tiré au générateur PNJ et reste secret, le libellé servant de nom pour la table, comme en V3.2-45.
  - Ses liens vers les autres notables devenus pages sont écrits, réservés au MJ.
- 22 tests (`catchUp.test.ts`, `pool.test.ts`, `notables.test.ts`).

**Critères** : les trois tests sont écrits et passent (aboutissement à la date prévue, arrêt à la mort de l'instigateur, rattrapage borné). Le dénouement s'écrit dans la frise, réservé au MJ.

**Étape 3 faite (29 novembre) : les indices.** `src/core/intrigues/clues.ts`.
- Chaque indice d'une étape ouverte devient un signe dissimulé (V3.2-81) : un paragraphe `gm` avec sa difficulté (facile 10, moyen 15, difficile 20).
- Il va sur la page de la personne, sur un lieu du bon type dans la ville (taverne ou auberge, temple, marché, atelier), sinon sur la ville pour la rue et une maison.
- Son identifiant vient de l'intrigue et de l'indice : le reposer ne le double pas.
- Un jet de Perception ou d'Investigation réussi sur cette page le fait découvrir. Sans cible, quand personne d'autre n'est dans la pièce, le jet fouille le lieu lui-même (`revealCluesFromCheck`).
- 6 tests de plus (`clues.test.ts`, `checkClues.test.ts`).

**Écarts corrigés (29 novembre)** :
- ~~Une fouille sans cible depuis un lieu qui ne cache plus rien remonte à ceux qui le contiennent.~~ Retiré par V3.2-121 : un indice ne se dévoile qu'à portée des sens.
- Un sort durable (mort, prison, fuite, ruine, disparition) s'écrit sur la fiche de la personne : un paragraphe réservé au MJ (`stateSegment`), et pour une mort datée la date de mort du bloc `character`, qui la fait entrer dans la frise.
- Les réglages viennent de V3.2-113.

**Écarts restants** :
- ~~L'archétype d'un PNJ du wiki n'est pas encore connu (V3.2-37).~~ Corrigé le 5 décembre : le vivier lit l'archétype comme le radar de la fiche, choisi à la main (`routine`) ou déduit du métier de l'infobox (`archetypesOfSheets`). Un aubergiste écrit à la main peut tenir un rôle de personnel de lieu. Coût : l'infobox vient dans la même lecture que la personnalité.
- Un tour annulé ne retire pas les écritures déjà faites, comme les notes du monde.
