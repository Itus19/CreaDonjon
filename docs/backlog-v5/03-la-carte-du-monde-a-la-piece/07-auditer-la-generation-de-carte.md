# ☑ V5-7 — Auditer la génération de carte : Azgaar, les projets ouverts, le zoom du monde à la pièce, le relief et la météo, les routes, les retouches du MJ · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [03-la-carte-du-monde-a-la-piece](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** L'auteur se demande s'il vaut mieux garder Azgaar, écrire notre générateur, ou reprendre un projet ouvert. Il veut une carte qu'on parcourt du monde à la pièce, un relief qui fait la météo, une vie qui suit les conditions matérielles, des routes qui naissent et se fréquentent, et une carte que le MJ retouche. Une fois le ticket fait, un audit critique dit où en est le code, ce que valent les projets ouverts, comment font les jeux de référence, et propose un ordre de chantiers.

**À faire.**
- Lire ce qui fabrique ou lit de l'espace : `src/core/worldgen/azgaar/`, `world.ts`, `worldgen/ville/`, `spacePlan.ts`, `src/core/weather/`, `milieu.ts`, `src/core/nature/`, `history/sim/routes.ts`, `src/core/voyage/` ; les ADR 0109, 0116, 0132, 0133, 0139, 0191 ; l'étude V4-38.
- Chercher les projets ouverts (générateurs de monde, de ville, d'intérieurs) : licence, langage, ce qu'ils simulent, s'ils se branchent chez nous.
- Regarder Dwarf Fortress, Caves of Qud et d'autres jeux pertinents : la méthode, pas le contenu.
- Écrire `docs/audit/2026-12-30-generation-de-carte.md` : verdict, critique, options chiffrées, recommandations, ordre, choix posés à l'auteur.

**Critères d'acceptation**
- [x] L'audit est dans `docs/audit/`, avec ses sources et ses limites.
- [x] Chaque critique cite un fichier ou une mesure.
- [x] Les choix de l'auteur sont posés avec une recommandation.

**Dépend de.** Rien.

**Ce qui a été fait** (30 décembre 2026). Audit écrit, sans toucher au code. Sept constats (audit §2), sept projets comparés (§5), cinq jeux lus (§6), neuf chantiers ordonnés (§8). Recommandations : garder Azgaar pour la terre seule et lui reprendre la société (avec V4-265) ; garder le climat par cellule ; écrire le palier de la contrée, tiré à la demande ; cinq paliers plutôt qu'un zoom continu ; des routes qui naissent du commerce sur le relief ; des retouches du MJ par palier. L'auteur a rangé le thème au backlog V5. Il a choisi la voie B (Azgaar pour la terre seule) ; les paliers sont pris par défaut. Tickets ouverts : V5-8 à V5-18.
