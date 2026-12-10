# ☑ V4-134 — L'ensorceleur complet, niveaux 1 à 20, Sorcellerie draconique comprise · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Après le guerrier (V4-70), le roublard (V4-125), le magicien (V4-129) et le barbare (V4-130), la classe suivante la moins bloquée : l'ensorceleur. Aucune de ses aptitudes n'attend un ticket ouvert (le moine attend V4-113, le paladin V4-131 pour l'Aura de dévotion, le rôdeur V4-107 pour la Marque du chasseur, le clerc et le druide leurs sorts). Le relevé du 10 décembre donne 4 aptitudes jouables sur 14 (Source de magie et Métamagie partielles).

**À faire.** En solo, la phrase choisit (« je lance une boule de feu accélérée », « je convertis un emplacement du niveau 2 ») ; à la table, **esquisses d'abord** pour chaque geste nouveau, et le choix de l'auteur.
- **Incantation** : sorts mineurs connus, sorts préparés selon la table, un échange à chaque niveau ; vérifier que le moteur joue l'ensorceleur comme le magicien sans grimoire.
- **Sorcellerie innée** (1) : action Bonus, 1 minute, deux fois par repos long ; DD des sorts d'ensorceleur +1, avantage aux jets d'attaque de ces sorts.
- **Source de magie** (2) : points de sorcellerie ; convertir un emplacement en points (sans action), créer un emplacement (action Bonus, coût et niveau minimum de la table, niveau 5 au plus), qui disparaît au repos long.
- **Métamagie** (2, 10, 17) : deux options choisies, puis quatre, puis six ; une seule par sort. Les dix options du SRD : Sort prudent, Sort distant, Sort renforcé, Sort étendu, Sort intensifié, Sort accéléré, Sort ciblé, Sort subtil, Sort transmuté, Sort jumelé.
- **Restauration ensorcelée** (5), **Sorcellerie incarnée** (7), **Apothéose arcanique** (20).
- **Sorcellerie draconique** : Résistance draconique (PV +3 puis +1 par niveau, CA 10 + Dex + Cha sans armure), Ailes draconiques (vol 18 m, 1 heure, une fois par repos long ou 3 points), Compagnon draconique (Convocation de dragon sans composante matérielle, une fois sans emplacement, sans Concentration au choix).
- La Faveur épique suit V4-133 (PR 318) : deux dons de Faveur épique y restent partiels (Esprit nocturne, Déplacement dimensionnel).

**Critères d'acceptation**
- [x] Le relevé régénéré donne l'ensorceleur à 13 aptitudes jouables sur 14 au moins (la Faveur épique peut rester partielle tant que deux dons de Faveur épique le sont).
- [x] Chaque aptitude se joue en solo par une phrase, et à la table selon l'esquisse choisie.
- [x] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-57 (fiches de classes), V4-55 (fiches de sorts).

**Ce qui a été fait** (branche `claude/project-thread-qn4ye6`)
- Noyau pur `src/core/rules/ensorceleur.ts` (tests d'abord) : catalogue des dix options de Métamagie, lecture de la phrase, applicabilité à un sort, validation (options connues, points, une par sort, deux avec Sorcellerie incarnée), Apothéose arcanique (l'option la plus chère offerte une fois par tour), Sort renforcé (relance des dés sous la moyenne, les plus faibles d'abord), table de création d'emplacements, conversion, Restauration ensorcelée.
- Données : Sorcellerie innée (effet : avantage aux attaques de sort, DD des sorts +1, nouvelle cible `spell_dc`), Sorcellerie incarnée (2 points, seulement sans usage de Sorcellerie innée), Restauration ensorcelée (une par repos long), choix de Métamagie (2, puis 4, puis 6), Résistance draconique, Ailes draconiques (une fois par repos long, ou 3 points), Compagnon draconique (Convocation de dragon toujours préparée, une fois sans emplacement).
- Lancer d'un sort (`castSpell`, partagé) : la Métamagie validée avant tout dé ou emplacement, les points dépensés dans la même écriture, Transmuté change le type de dégâts, Renforcé relance.
- Solo, par la phrase : « boule de feu accélérée » (le geste devient une action Bonus), subtil (ni V ni S, pas de contresort des PNJ), jumelé (une seconde cible nommée), ciblé (relance d'une attaque ratée), prudent (cibles nommées épargnées), intensifié (désavantage à la sauvegarde) ; une option non choisie ou qui ne s'applique pas est dite, pas refusée. « Je convertis un emplacement du niveau 2 en points » (sans action), « je crée un emplacement du niveau 3 » (action Bonus en combat) ; la Restauration ensorcelée s'applique d'office au repos court du récit ; Convocation de dragon sans composante matérielle avec le Compagnon draconique.
- Table, côté serveur : `metamagic` et `transmuteTo` sur un sort du jet ciblé (Zod), Sort prudent (la cible réussit d'office), Sort intensifié (désavantage), le fait de la Métamagie au journal ; `seekingReroll` relance une attaque de sort ratée ce tour-ci, une fois, sans emplacement ni Contresort (marques du tour `ciblee-ouverte` / `ciblee-prise`).
- Table, écrans (esquisses A/A/A choisies par l'auteur le 10 décembre) : les options de Métamagie choisies, avec leur coût, en pastilles du lancer (outil Initiative et fiche) ; « Relancer l'attaque · Sort ciblé · 1 pt » dans le résultat d'un raté ; Source de magie en tête de l'onglet Magie (route `font-of-magic`, action Bonus payée sur le budget de la table en combat).
- Compagnon draconique : « sans concentration » en solo, le dragon reste 1 minute ; un nom épargné se lit entier (« Gobelin 2 » n'épargne plus « Gobelin »).
- Couverture : l'incantation de l'ensorceleur et l'Apothéose arcanique comptées jouées en code ; l'import garde toutes les classes d'une aptitude fusionnée (la Faveur épique apparaît au niveau 19 de chaque classe).

**Limites connues**
- À la table, un sort de zone se lance encore cible par cible (V4-120) : la Métamagie se paie à chaque jet, et Sort jumelé n'y est pas proposé (la seconde cible se lance à part). Les sorts lancés par la carte d'activation (zone posée sur le plan) n'offrent que Sort accéléré.
- Sort renforcé se coche avant le lancer à la table (le serveur relance les dés faibles) plutôt qu'après les dégâts : ceux-ci sont déjà appliqués ou figés dans la sauvegarde demandée.
- Compagnon draconique sans Concentration : en solo seulement (à la table, le MJ rompt la Concentration à la main).
- Une Sorcellerie innée active profite aussi aux sorts d'une autre classe d'un multiclassé.

**Après fusion** (PR 321, 10 décembre) : import `Feats,Features,Subclasses,Classes` (294 fiches, 0 échec) ; relevé régénéré : Ensorceleur 14 aptitudes jouables sur 15 (la Faveur épique reste non évaluée, V4-133), Sous-classes 4 jouables sur 12.
