# ☐ V4-67 — Se tenir prêt · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'inventaire V4-30 (§4) : l'action Se tenir prêt n'existe que comme un nom sur la fiche de créature. Une fois le ticket fait, le personnage prépare une action ou un déplacement sur un déclencheur, et le moteur la joue quand le déclencheur arrive, avec sa réaction.

**À faire.**
- **Le déclencheur, en liste fermée** (jamais lu par une IA comme une condition, règle 8) : une créature arrive à portée, une créature attaque, une créature lance un sort, une créature franchit une porte ou sort de la pièce. Le choix se fait par le lexique ou par la barre d'intention.
- **L'action préparée** : une attaque, un déplacement, un sort (l'emplacement est dépensé à la préparation, la concentration tient jusqu'au déclenchement, comme le SRD 2024).
- **Le moteur surveille** pendant le tour des PNJ (`soloNpcTurns.ts`) et ouvre la fenêtre de réaction (V3.2-221) au déclenchement ; à la table, la fenêtre l'annonce au MJ.
- Perdue au début du tour suivant si rien ne s'est passé.

**Critères d'acceptation**
- [ ] « je me tiens prêt à frapper le premier qui entre » : le PNJ qui s'approche subit l'attaque, la réaction est dépensée.
- [ ] Un sort préparé dépense son emplacement et sa concentration se rompt comme une autre.
- [ ] Rien ne se déclenche : l'action est perdue au début du tour suivant.

**Dépend de.** V4-64, V4-65 (réactions dans le tour des PNJ).

**Ce qui a été fait** (à remplir à la clôture).
