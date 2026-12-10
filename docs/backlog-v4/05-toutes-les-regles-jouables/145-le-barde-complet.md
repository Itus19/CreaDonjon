# ☐ V4-145 — Le barde complet, niveaux 1 à 20, Collège du Savoir compris · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Classe suivante dans l'ordre de l'auteur (roublard, paladin, barde, guerrier, druide ; 10 décembre 2026). Le relevé donne 6 aptitudes jouables sur 16 (`docs/couverture-srd.md`, « Barde »). Une fois le ticket fait, un barde du Collège du Savoir se joue seul du niveau 1 au niveau 20, en solo comme à la table.

**À faire.**
- **Les règles qui manquent**, d'après le relevé : Inspiration bardique (1 : un seul dé à la fois par créature), Incantation (1), Expertise (2 et 9), Source d'inspiration (5 : rendue au repos court, un emplacement de sort rend une utilisation), Contre-charme (7 : relancer avec l'Avantage une sauvegarde ratée contre Charmé ou Effrayé, dans un rayon de 9 m), Secrets magiques (10 : préparer des sorts des listes de barde, clerc, druide et magicien), Verbe de la création (20 : Mot de pouvoir guérisseur et Mot de pouvoir mortel toujours préparés, une seconde cible à 3 m de la première) ; pour le Collège du Savoir : Maîtrises supplémentaires (3 : trois compétences), Mots cinglants (3 : aussi sur un test de caractéristique réussi, créature vue à 18 m), Compétence hors pair (14 : ajouter le dé à un test ou une attaque ratés, utilisation rendue si le jet rate encore).
- **Vérifier les règles déjà jouables** : Touche-à-tout, Découvertes magiques, Inspiration supérieure, Faveur épique.
- Toute interface neuve à la table passe par des esquisses et le choix de l'auteur avant d'être codée. En solo, la phrase choisit.

**Critères d'acceptation**
- [ ] Le relevé régénéré donne le barde à 16 / 16, ou nomme chaque morceau sorti en ticket.
- [ ] Un barde du Savoir de niveau 20 joue un combat solo complet : Inspiration bardique donnée, Mots cinglants, Contre-charme, Compétence hors pair, un Mot de pouvoir à deux cibles.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-109, V4-133 (faits).
