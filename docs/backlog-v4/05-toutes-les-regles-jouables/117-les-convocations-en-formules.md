# ☑ V4-117 — Les créatures convoquées dont le profil suit le niveau · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Dernier du classement de V4-54 au SRD (Convocation de dragon, Appel de destrier), mais **dix-sept fiches personnelles** de la table de l'auteur en dépendent : neuf sorts de convocation et huit esprits dont les PV, la CA et le nombre d'attaques suivent le niveau de l'emplacement. L'effet `summon` existe et pilote une créature alliée ; la fiche de la créature, elle, n'a que des nombres fixes. Une fois le ticket fait, une créature convoquée a un profil en formules, calculé au lancer.

**À faire.**
- **Lire d'abord** : `docs/briques-de-regles.md` (les lignes des briques du ticket, §1, et la règle des trois, §4), `specs/editeur-de-fiche.md` §2, l'ADR de V4-61, `.claude/rules/noyau.md`.
- **Noyau pur, tests d'abord** (`src/core`). Les dés viennent du serveur, le moteur arbitre, l'IA raconte (règle 8, ADR 0148). Une brique est de la donnée Zod dans le vocabulaire commun, jamais un champ propre à une fiche (`specs/editeur-de-fiche.md` §2.4).
- **C15, le profil en formules** : dans le bloc de stats d'une créature, les valeurs qui suivent le niveau (`slot.level`) ou le niveau de classe : PV (« 30 + 10 par niveau au-dessus du 3 »), CA (« 11 + niveau du sort »), nombre d'attaques de la multiattaque (« la moitié du niveau du sort », F2 de V4-104), bonus d'attaque et DD = ceux du lanceur. Calculé une fois au lancer par le parser fermé (`src/core/formula`, règle 7), jamais stocké comme dérivé (règle 16) au-delà de l'instance de combat.
- Les variantes d'une convocation (air, terre, eau) sont un choix contraint (`variants`).
- Exemples à faire passer en test : Convocation de dragon, Appel de destrier.
- **Affichage choisi par l'auteur (9 décembre, esquisse A de `fiche-de-sort/esquisses-creature-convoquee.html`)** : la créature convoquée est une fiche à part (bloc de stats, type créature) que le sort cite par son effet `summon` ; le profil n'est plus noyé dans la description du sort. La fiche de sort en montre une carte compacte (CA, PV, vitesse, actions, valeurs recalculées pour l'emplacement choisi par un sélecteur de niveau) et un lien vers la fiche entière, avec la mise en page des monstres. Un choix de forme (Appel de familier) montre les formes possibles, chacune étant une fiche de bête déjà au wiki.

**Sous-tâches Haiku** : vérifier que les tests ne citent que des fiches du SRD.

**Critères d'acceptation**
- [x] Convocation de dragon lancée au niveau 6 donne une créature dont les PV et la CA suivent la formule.
- [x] Le profil calculé n'existe que dans l'instance de combat.
- [x] Chaque brique du ticket a ses tests dans `src/core`, sur des règles du SRD.
- [x] `docs/briques-de-regles.md` : les briques passent à « existe », leur ticket est retiré de la colonne ; `docs/couverture-srd.md` régénéré ne baisse pas.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-61 ; V4-104 (multiattaque). Peut remonter dans l'ordre si la table de l'auteur se sert des convocations.

**Ce qui a été fait** (9 décembre 2026).
- **Noyau** : `stat_block.profile_formulas` (`zCreatureProfileFormulas` : `base_level`, CA, PV, maîtrise, bonus d'attaque, DD, nombre d'attaques de la multiattaque, en formules du parser fermé) ; `creatureProfile` (`src/core/rules/convocation.ts`) les évalue avec `slot.level` et les nombres du lanceur, dés en moyenne, CA et PV jamais sous 1, ce qui dépend d'un lanceur absent reste `null`. L'effet `summon` résolu transporte `caster_numbers`. `summonedCreatureKeys` trouve les créatures qu'une fiche convoque. Tests : `convocation.test.ts` (13), dont Convocation de dragon au niveau 6 (CA 20, PV 60, trois Saignées) et Appel de destrier au niveau 4 (CA 14, PV 45), joués par `planActivation`.
- **Table** : `playFormsAndSummons` pose sur la ligne de combat la CA et les PV calculés (la seule copie du profil, règle 16). `actorNumbersFor` fournit aussi `spell_attack_bonus`.
- **Données SRD** : `data/srd/summoned-creatures-2024.json` (Esprit draconique, Monture d'outre-monde, avec leur traduction officielle), ajoutées aux monstres par l'import ; activations de Convocation de dragon (concentration, la fin du sort renvoie l'esprit) et d'Appel de destrier dans `playable-2024.json`.
- **Fiche** (esquisse A) : `CarteCreatureConvoquee` dans la fiche du sort (sélecteur d'emplacement, CA, PV, vitesse, attaques, dégâts au niveau choisi, lien vers la fiche) ; `ProfilEnFormules` sur la fiche de la créature. `getRuleEntryPageData` lit la fiche de chaque créature citée (une lecture par créature, seulement pour une fiche qui convoque).
- **Après fusion** (PR 289) : import complet du SRD (0 échec), puis couverture régénérée : sorts jouables 90 sur 339 (27 %), monstres 319 (les deux créatures convoquées comprises). Un premier import `--only=Monsters,Spells` avait écrit des monstres par-dessus la classe Druide, l'historique Acolyte et des montures, et l'import `--only=Spells` de V4-55 le sort Bouclier par-dessus l'armure (d'où les 341 sorts comptés alors) : l'import complet a tout rétabli, et `--only` réserve désormais les clés des catégories qu'il saute.
- **Reste** : Appel de familier (choix de forme parmi les bêtes du wiki) et les 17 fiches personnelles de convocation (variantes air, terre, eau) se saisissent avec ce profil, sans code de plus ; le solo ne joue pas encore les convocations.
