# ☐ V4-122 — Appel de familier : une forme choisie parmi les bêtes du wiki · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Suite de [V4-117](117-les-convocations-en-formules.md), demandée par l'auteur le 9 décembre. Appel de familier ne se joue pas encore comme sort : seul le Compagnon sauvage du druide convoque une chouette. Le SRD 5.2.1 donne une liste fermée de formes (chauve-souris, chat, grenouille, faucon, lézard, pieuvre, chouette, rat, corbeau, araignée, belette, ou une autre bête de FP 0), et chacune a déjà sa fiche de bête au wiki. Une fois le ticket fait, le sort se lance, la personne choisit une forme dans cette liste, et la fiche du sort montre les formes possibles, chacune avec son lien.

**À faire.**
- **Esquisses d'abord** : l'esquisse A de V4-117 (`fiche-de-sort/esquisses-creature-convoquee.html`) montre déjà une rangée de formes ; il faut décider comment la carte et le lancer présentent le choix.
- **Une convocation à choix de forme** : l'effet `summon` accepte une liste de créatures possibles, résolue par le choix fait au lancer (un choix contraint, comme `variants`).
- **Les données SRD** : l'activation d'Appel de familier dans `playable-2024.json` (type Céleste, Fée ou Fiélon, le familier remplacé s'il en existe un).
- Tests dans le noyau sur le SRD.

**Critères d'acceptation**
- [ ] Appel de familier lancé à la table pose la forme choisie, et une seule à la fois.
- [ ] La fiche du sort montre la liste des formes, avec un lien vers chaque fiche.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-117.

**Ce qui a été fait** (à remplir à la clôture).
