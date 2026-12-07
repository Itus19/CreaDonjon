# ☑ V3.2-187 — Le climat et les récoltes : siècles froids, sécheresses, hivers volcaniques · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Rien ne simule le climat : une sécheresse ou un siècle froid ne peut pas affamer un royaume. La carte Azgaar donne pourtant la température et les précipitations de chaque cellule, et ses volcans.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) · ADR 0137.

**À faire.**
- Import Azgaar : température, précipitations, altitude, fleuve et côte de chaque ville, provinces (régions), volcans (`markers`). Champs facultatifs du monde abstrait : un monde fait à la main tourne sans.
- `sim/climat.ts` : anomalie globale lente, anomalie régionale, éruptions (spec §5.1).
- `sim/recoltes.ts` : récolte par région selon le biome et l'écart au climat, réserves et famine (§5.2).
- Le climat du présent est rendu dans la chronique pour la météo (branchement dans V3.2-195).

**Lignes directrices (Fable, 7 décembre).** Règles communes : spec §12.

*Point de départ.* Le brouillon est sur la branche `claude/project-thread-mw4jnl` (commit `3f16be65`) et dans `/mnt/project-files/histoire-du-monde/v3.2-187-brouillon.patch`. On le garde et on le corrige ; on ne repart pas de zéro. Ce qui est bon : l'import (température, précipitations, latitude, altitude, côte, fleuve, provinces, volcans, tous facultatifs), le découpage `climat.ts` / `recoltes.ts`, la fonction pure `bilanAlimentaire`, les tests.

*Ce que la mesure sur Anteau a montré (681 villes, 2 000 ans).*

| Défaut | Mesure | Correction |
|---|---|---|
| Trop lent | 551 ms, contre 36 ms pour le noyau | §12.2 : tableaux indexés, rien d'alloué ni de trié par an. Cible : moins de 150 ms |
| Le climat importé n'est pas lu | la récolte ne dépend que du biome ; toundra : 0 famine, prairie : 0,8 par siècle | la sensibilité vient du climat de la ville (formule ci-dessous), le biome ne sert que de repli |
| Trop peu de famines | 0,30 par ville et par siècle (l'annonce de 1,5 ne tient pas) | régler vers 0,5 à 2 (§12.8) |
| Aucun âge froid | aucun en 2 000 ans sur la graine de la carte | seuils et bruit ci-dessous ; test sur dix graines |
| La chronique est noyée | à 300 ans, 245 sécheresses et 186 famines dans les 500 places ; il reste 9 fondations sur 681 | §12.10 : part du plafond par famille |
| Une famine s'écrit chaque année | une famine sur deux dure plus d'un an | §12.2 : un fléau qui dure s'écrit une fois, à sa fin |
| Volcan : villes coupées à 200 sans ordre | | trier par distance au volcan, la plus proche d'abord (V3.2-188 ruine les premières) |
| La famine n'a pas de cause | | §12.5 : cause structurée et `because` |

*Le climat (`sim/climat.ts`).*
- Écart lent : `lent ← 0,995 × lent + 0,05 × gauss`. Il part d'un tirage dans sa loi d'équilibre (écart type 0,5 °C, graine `plan`), pas de zéro : sinon le premier siècle est toujours neutre.
- Un seul genre d'événement, `climate_era`, avec `tone: "froid" | "doux"` : il commence quand l'écart lent passe −0,5 (ou +0,5), finit quand il repasse −0,2 (ou +0,2), et ne s'écrit que s'il a duré 30 ans au moins.
- Éruption : une année sur 350 par volcan ; refroidissement de 0,6 à 1,2 °C, divisé par deux chaque année. La couche climat tire l'éruption et note `eruptionsDeLAnnee` dans l'état ; elle ne touche pas aux villes (les morts et les ruines sont à V3.2-188, la récolte perdue à la couche récoltes).
- Région : écart de température et de pluie à mémoire courte (0,5) ; sécheresse de 2 à 6 ans, une année sur 70 par région, qui retire 35 % de pluie. Une ville sans province est sa propre région : pour ne pas écrire 400 sécheresses d'une seule ville, une sécheresse d'une ville seule ne s'écrit pas au journal (elle reste la cause d'une famine).
- `climat.annee` dit la dernière année tirée (§12.7 : le climat se tire d'avance).

*La récolte (`sim/recoltes.ts`).* `recolteDe(ville, écart)` rend un **indice** (1 = année normale), plus la marge. Avec `T` et `P` la température moyenne et les précipitations (0 à 100) de la ville, `ΔT` et `ΔP` les écarts de l'année :

```
froidure = borne((8 − T) / 10, 0, 1)      aridité = borne((40 − P) / 40, 0, 1)      humidité = borne((P − 70) / 30, 0, 1)
perte = 0,10 × (1 + 2 × froidure) × max(0, −ΔT)
      + 0,04 × (1 + aridité) × max(0, ΔT − 1)
      + 1,2 × (1 + 1,5 × aridité) × (fleuve ? 0,5 : 1) × max(0, −ΔP)
      + 0,5 × (1 + humidité) × max(0, ΔP − 0,25)
indice = borne(1 − perte, 0,1, 1,1) + 0,05 × tirage de la ville       × 0,4 si une éruption proche pèse encore
```

Sans climat importé, `T` et `P` viennent d'une table par biome (toundra −5 et 25, taïga 1 et 45, désert froid 5 et 15, forêt tempérée 9 et 60, prairie 12 et 40, savane 22 et 35, désert chaud 25 et 8, forêt tropicale 25 et 85, marais 10 et 80). Un fleuve protège de la sécheresse ; il ne protège pas du froid.

*La nourriture.* Récolte en bouches-années : `capacité × indice`, avec `capacité = 1,15 × population` (§12.3 ; tant que V3.2-189 n'a pas donné de population qui bouge, la population est celle de la carte). On sépare ce qui est ponctuel (`recolteDe`, à l'automne) de ce qui est continu (`consommer(ville, dt)`, l'usure des greniers) : §12.7. Greniers : au plus 1,5 an de besoin, 5 % d'usure par an.

*Le secours des voisins* tient lieu de commerce jusqu'à V3.2-190, qui le remplacera : l'écrire derrière une seule fonction (`secourir`), sur les tableaux de voisins du contexte, pour que V3.2-190 n'ait que cette fonction à remplacer.

*La famine.* Elle commence quand le manque d'une ville dépasse 15 % de son besoin après secours, dure tant que le manque dure, et s'écrit à sa fin : région, villes, années, force (le pire manque), cause (`secheresse`, `eruption`, `froid`, `pluies`, selon le terme de `perte` le plus lourd, avec `because`). Elle ne tue pas encore : V3.2-189 lira `famine[i]` (force et durée) pour les morts et les départs.

*La chronique.* `climate: { globalAnomalyC, centuryTrendC }` reste comme dans le brouillon (branché par V3.2-195).

*Tests à ajouter à ceux du brouillon.* Dix graines : au moins huit ont un âge froid ou doux à 2 000 ans. Une ville froide (`T` = 2) perd plus qu'une ville tempérée au même coup de froid ; une ville sur un fleuve perd moins à la même sécheresse. Une famine de trois ans est un seul événement. La chronique plafonnée d'Anteau à 300 ans garde au moins 60 fondations. Le monde d'essai, sans climat, tourne.

*Aperçu.* Colonnes : écart global moyen du siècle, sécheresses, famines, éruptions ; temps par couche.

**Sous-tâches Haiku** : rien

**Critères d'acceptation**
- [x] Sur un monde de 2 000 ans, l'anomalie globale a au moins un creux et un sommet marqués (test sur graine fixe).
- [x] Une éruption refroidit le monde un à trois ans et fait chuter les récoltes alentour (test).
- [x] Une famine naît seulement quand les réserves et le commerce manquent (test).

**Dépend de.** V3.2-186.

**Ce qui a été fait** (7 décembre, repris du brouillon `3f16be65`).
- `sim/monde.ts` (nouveau) : le monde indexé, calculé une fois (villes par identifiant trié, régions, volcans, voisins, température et pluie de chaque ville, besoin et capacité `1,15 × population`), avec la table de repli par biome.
- `sim/etat.ts` : climat et récoltes en tableaux indexés, sans `Map` ni `Set` ; l'écart lent part de sa loi d'équilibre ; les villes sont rangées par identifiant.
- `sim/climat.ts` : `climate_era` (`froid` ou `doux`), éruptions notées dans `eruptionsDeLAnnee`, sécheresses écrites à leur fin et jamais pour une ville seule, `climat.annee`.
- `sim/recoltes.ts` : `pertesDe`, `recolteDe`, `consommer`, `secourir`, `bilanAlimentaire` ; la famine de chaque ville (`famineDebut`, `famineForce`, `manque`) et celle de la région, écrite à sa fin avec sa cause (`secheresse`, `eruption`, `froid`, `pluies`, `part`, `because`).
- `sim/couches.ts` : `tirage(graine, ville, n)` et `graineDeLAnnee` ; `sim/journal.ts` : `eventId` et `idOf` (repris par la frise), le plafond par famille (`plafonnerParFamille`, faits imposés d'abord).
- Import : les villes d'un volcan, la plus proche d'abord. Aperçu : écart moyen, sécheresses, famines, éruptions par siècle, temps par couche, cibles de la §12.8.
- Mesures sur Anteau (graine de la carte) : climat 20 ms, récoltes 58 ms sur 2 000 ans (551 ms avant). Famines par ville et par siècle : 0,9 à 2 000 ans, 0,8 à 300 ans ; 49 % de plus d'un an ; six âges à 2 000 ans ; 128 fondations gardées à 2 000 ans, 170 à 300 ans.
- **Écarts aux lignes directrices**, pour tenir les cibles : l'écart lent a une mémoire de 0,99 (et non 0,995), les âges commencent à ±0,8 °C et finissent à ±0,3 °C, 40 ans au moins (le brouillon en donnait dix, dont un de 700 ans) ; la récolte retranche la perte d'une année ordinaire de la ville (`perteHabituelle`), sinon une ville aride était affamée en permanence ; les sécheresses durent 2 ou 3 ans, une année sur 42, et retirent 50 % de la pluie (avec 2 à 6 ans, plus de la moitié des famines duraient plus d'un an).
- Reste hors cible : sur dix graines, Anteau a 0,9 à 2,5 famines par ville et par siècle (les graines à long âge froid dépassent 2) et 49 à 55 % de famines de plus d'un an ; une famine de province qui passe d'une ville à l'autre dure plus d'un an. V3.2-189 et 190 (morts, départs, commerce) y reviendront.
