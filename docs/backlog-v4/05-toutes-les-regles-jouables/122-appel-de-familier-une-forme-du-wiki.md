# ☑ V4-122 — Appel de familier : une forme choisie parmi les bêtes du wiki · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Suite de [V4-117](117-les-convocations-en-formules.md), demandée par l'auteur le 9 décembre. Appel de familier ne se joue pas encore comme sort : seul le Compagnon sauvage du druide convoque une chouette. Le SRD 5.2.1 donne une liste fermée de formes (chauve-souris, chat, grenouille, faucon, lézard, pieuvre, chouette, rat, corbeau, araignée, belette, ou une autre bête de FP 0), et chacune a déjà sa fiche de bête au wiki. Une fois le ticket fait, le sort se lance, la personne choisit une forme dans cette liste, et la fiche du sort montre les formes possibles, chacune avec son lien.

**À faire.**
- **Esquisses d'abord** : l'esquisse A de V4-117 (`fiche-de-sort/esquisses-creature-convoquee.html`) montre déjà une rangée de formes ; il faut décider comment la carte et le lancer présentent le choix.
- **Une convocation à choix de forme** : l'effet `summon` accepte une liste de créatures possibles, résolue par le choix fait au lancer (un choix contraint, comme `variants`).
- **Les données SRD** : l'activation d'Appel de familier dans `playable-2024.json` (type Céleste, Fée ou Fiélon, le familier remplacé s'il en existe un).
- Tests dans le noyau sur le SRD.

**Critères d'acceptation**
- [x] Appel de familier lancé à la table pose la forme choisie, et une seule à la fois.
- [x] La fiche du sort montre la liste des formes, avec un lien vers chaque fiche.
- [x] `npm run typecheck && npm run lint` passent ; `test:unit` passe, et le test d'intégration des formes et invocations (la suite entière dépasse le temps permis ici).

**Dépend de.** V4-117.

**Ce qui a été fait** (10 décembre 2026).
- Esquisse A choisie par l'auteur le 9 décembre (`convocations/esquisses-variantes-et-formes.html` des fichiers du projet).
- **Noyau** : l'effet `summon` accepte `creature_choices` (`keys`, la liste fermée, et `other`, « toute créature de ce type et de FP au plus `cr_max` ») et `replaces` (une seule à la fois). `formesAuChoix`, `creatureAdmise`, `choixDesEffets`, `avecLaCreatureChoisie` dans `src/core/rules/convocation.ts`, avec tests sur l'activation du SRD.
- **Données SRD** : `find-familiar` dans `playable-2024.json` (onze formes, autre bête de FP 0, chouette par défaut pour le Compagnon sauvage, `replaces`). Le type Céleste, Fée ou Fiélon reste au récit.
- **Serveur** : `activateFeature` reçoit `creature`, la vérifie (forme listée, ou fiche de bête de FP 0) et refuse sinon (`creature_not_allowed`) ; `playFormsAndSummons` renvoie le familier précédent ; `listSummonForms` (rules.ts) et la route `POST /api/entities/[id]/actions/summon-choices` nomment les formes.
- **Écran** : `CarteFormesAuChoix` sur la fiche du sort (rangée de formes, liste « Autre bête de FP 0 », carte et lien de la forme choisie) ; dans l'onglet Actions, « Choisir la forme » charge la rangée au toucher.
- **Solo** : inchangé, Appel de familier reste joué par la boucle du tour (V3.2-220) ; la convocation V4-123 ne le prend pas.
- **Après la fusion** : réimporter les sorts du SRD (`npx tsx scripts/ingest-srd.ts --only=Spells`) pour que l'activation arrive en base.
- Limites : un familier peut encore attaquer à la table si la personne le fait agir ; le type céleste, féerique ou fiélon n'a pas d'effet de règle.
