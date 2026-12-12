# ☑ V4-145 — Le barde complet, niveaux 1 à 20, Collège du Savoir compris · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Classe suivante dans l'ordre de l'auteur (roublard, paladin, barde, guerrier, druide ; 10 décembre 2026). Le relevé donne 6 aptitudes jouables sur 16 (`docs/couverture-srd.md`, « Barde »). Une fois le ticket fait, un barde du Collège du Savoir se joue seul du niveau 1 au niveau 20, en solo comme à la table.

**À faire.**
- **Les règles qui manquent**, d'après le relevé : Inspiration bardique (1 : un seul dé à la fois par créature), Incantation (1), Expertise (2 et 9), Source d'inspiration (5 : rendue au repos court, un emplacement de sort rend une utilisation), Contre-charme (7 : relancer avec l'Avantage une sauvegarde ratée contre Charmé ou Effrayé, dans un rayon de 9 m), Secrets magiques (10 : préparer des sorts des listes de barde, clerc, druide et magicien), Verbe de la création (20 : Mot de pouvoir guérisseur et Mot de pouvoir mortel toujours préparés, une seconde cible à 3 m de la première) ; pour le Collège du Savoir : Maîtrises supplémentaires (3 : trois compétences), Mots cinglants (3 : aussi sur un test de caractéristique réussi, créature vue à 18 m), Compétence hors pair (14 : ajouter le dé à un test ou une attaque ratés, utilisation rendue si le jet rate encore).
- **Vérifier les règles déjà jouables** : Touche-à-tout, Découvertes magiques, Inspiration supérieure, Faveur épique.
- Toute interface neuve à la table passe par des esquisses et le choix de l'auteur avant d'être codée. En solo, la phrase choisit.

**Critères d'acceptation**
- [x] Le relevé régénéré donne le barde à 16 / 16, ou nomme chaque morceau sorti en ticket. (15 jouables attendues après l'import : Mots cinglants et Contre-charme faits par V4-150, V4-153, V4-154 et V4-156 ; Verbe de la création → V4-151)
- [ ] Un barde du Savoir de niveau 20 joue un combat solo complet : Inspiration bardique donnée, Mots cinglants, Contre-charme, Compétence hors pair, un Mot de pouvoir à deux cibles. (à vérifier en jeu après l'import ; le mot de pouvoir à deux cibles attend V4-151)
- [x] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-109, V4-133 (faits).

## Ce qui a été fait

- **Inspiration bardique** : « un seul dé à la fois » — le même effet de la même règle, reposé sur une créature qui le porte déjà, remplace l'ancien, sur le chemin direct comme sur le chemin signé (`featureActivation.ts`, `effect_remove` d'après les effets du combat lus signés). La lacune tombe.
- **Source d'inspiration** (5) : la fiche déclare la même ressource `bardic-inspiration`, rendue au repos court et regagnée par un emplacement de niveau 1 ou plus (regain ADR 0095, bouton déjà présent sur la fiche). **Règle neuve de la fiche calculée** (`computeResources`) : deux fiches qui déclarent la même clé au même maximum gardent la recharge la plus généreuse et le regain de l'une.
- **Mots cinglants** (Savoir 3) : un troisième déclencheur, le test de caractéristique **réussi** d'un ennemi (moment neuf `succeeded`, pour une sauvegarde, un test ou un d20) ; les trois exigent de voir l'auteur (`sees_roller`) à 18 m, mesurés sur le plan ou dans les zones du solo.
- **Contre-charme** (7) : Réaction sur une sauvegarde ratée, la sienne ou celle d'une créature à 9 m, **seulement contre un effet qui impose Charmé ou Effrayé** (filtre neuf `against_conditions`, lu sur `PendingRoll.conditions`), relancée **avec l'Avantage** (`reroll` prend `advantage`). À la table, la sauvegarde demandée porte désormais ses états (`etatsEnJeuDeLaDemande`).
- **Compétence hors pair** (Savoir 14) : sur son test ou son attaque ratés, une Inspiration, le dé ajouté ; l'utilisation est rendue si le jet rate encore (`refund_if_failed`).
- **Expertise** (2 et 9) et **Maîtrises supplémentaires** (Savoir 3, trois compétences) : des choix (`choices-2024.json`).
- **Secrets magiques** (10) : dès le niveau 10, les sorts préparés se choisissent aussi dans les listes du clerc, du druide et du magicien, à la création comme à la montée de niveau (`listesDesSecretsMagiques`, `budgetSorts.ts`, `SpellSelectionStep`) ; les sorts mineurs restent ceux du barde. Joué en code, comme **Incantation**.
- **Verbe de la création** (20) : mot de pouvoir guérisseur et mot de pouvoir mortel toujours préparés (`granted-spells-2024.json`).
- Aucune interface neuve : tout passe par les fenêtres de réaction, le bouton de regain et le choix des sorts existants. Aucune migration.

## Limites

- **V4-150** (fait sur la même PR) : en solo, les dégâts d'un PNJ et son dégagement d'une lutte s'arrêtent pour laisser réagir le personnage.
- **V4-153** (fait sur la même PR) : en solo, la sauvegarde qu'une capacité de PNJ impose ; à la table, le Contre-charme sur la sauvegarde d'un allié (esquisse A).
- **V4-156** (fait) : à la table, le monstre qui se dégage d'une empoignade ou d'une Toile ouvre la fenêtre (Mots cinglants sur un test). V4-154 (fait) : sauvegardes des coups et sorts de PNJ en solo, capacités de monstre sur un PJ à la table.
- **V4-151** : les mots de pouvoir n'ont pas encore de briques, ni la seconde cible du Verbe de la création.
- Secrets magiques : le moteur ouvre les quatre listes à tout sort préparé neuf ou remplacé dès le niveau 10, sans compter « l'un de vos nouveaux sorts » niveau par niveau (le texte le permet de toute façon au fil des remplacements).
- Le relevé est à régénérer après l'import (`ingest-srd.ts --only=Features,Subclasses,Classes`).
