# ☐ V4-129 — Le magicien complet, niveaux 1 à 20, Évocateur compris · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Troisième classe rendue jouable de bout en bout, après le guerrier (V4-70) et le roublard (V4-125), demandée par l'auteur le 10 décembre. D'après le relevé, 6 aptitudes sur 14 sont jouables (`docs/couverture-srd.md`, « Magicien »). Une fois le ticket fait, un magicien Évocateur se joue du niveau 1 au niveau 20, en solo comme à la table, et le relevé le donne à 14 / 14. Les sorts du magicien restent comptés à part (57 jouables sur 214) : ils avancent avec les briques (V4-106 à V4-108, V4-112 à V4-116) et le sort joué par l'exécuteur unique (V4-120).

**À faire.**
- **Les aptitudes qui manquent**, d'après le relevé :
  - pour la classe : Érudition (2), Mémorisation de sort (5), Maîtrise des sorts (18), Sorts de prédilection (20), et Faveur épique (19) par un choix de don ;
  - pour l'Évocateur : Sort mineur appuyé (3), Façonneur de sorts (6), Évocation améliorée (10), Surcharge magique (14).
- **Le lancer gratuit d'un sort accordé** (`grantedSpells[].freeCast`) : il était porté par la fiche mais jamais dépensé (Initié à la magie et les autres dons le promettaient sans le tenir). Ce ticket le fait vivre une fois pour toutes, à volonté ou compté, rechargé au repos.
- Aucune des huit n'attend V4-106 à V4-108. Façonneur de sorts est joué en code par l'aptitude : la brique générale B3 (« exclure des créatures choisies d'une zone ») reste à V4-107.
- Toute interface neuve passe par des esquisses et le choix de l'auteur avant d'être codée (`/mnt/project-files/magicien-complet/esquisses.html`).

**Critères d'acceptation**
- [ ] Le relevé régénéré donne le magicien à 14 / 14.
- [ ] Un Évocateur de niveau 20 joue un combat solo complet : Boule de feu surchargée deux fois (contrecoup la seconde), en épargnant un allié ; un sort mineur raté qui inflige la moitié de ses dégâts ; un sort de prédilection sans emplacement, puis le même avec un emplacement ; un sort maîtrisé à volonté ; après un repos court, un sort préparé échangé.
- [ ] Tests du noyau d'abord.

**Dépend de.** V4-64 à V4-68, V4-57 (faits).

**Ce qui a été fait** (à remplir à la clôture).
