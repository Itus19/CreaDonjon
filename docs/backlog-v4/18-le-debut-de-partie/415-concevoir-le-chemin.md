# ☑ V4-415 — Concevoir le chemin du début de partie : la spec et les esquisses · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [18-le-debut-de-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une spec que les tickets de code suivent, et des esquisses des cinq marches et du résumé.

**À faire.**
- `specs/debut-de-partie.md` : la liste fermée des domaines, les sources permises pour chacun, le défaut de chaque profil (audit §3.1, corrigé par l'auteur), ce qui est fixé à la création, ce que la table saute.
- Ranger chaque réglage existant (`tableSettings.ts`, `reglagesDuMonde.ts`, `reglagesDeCarte.ts`, le temps, les peuples) dans une marche et un domaine.
- Esquisses (`/mnt/project-files/debut-de-partie/`) : au moins deux formes (marches à la suite, ou un écran à onglets avec résumé toujours visible), chacune avec un exemple SRD et un exemple « Règles CreaDonjon ».
- Forme de la grammaire des mécaniques : aucune, c'est un réglage, pas une mécanique de jeu ; le dire dans la spec.

**Sous-tâches Haiku** : recenser les clés de `messages/` des réglages existants.

**Critères d'acceptation**
- [x] Chaque réglage existant a une marche, un domaine et une mention « fixé » ou « se change en jeu ».
- [x] Les esquisses montrent le tableau des sources et le résumé.
- [x] L'ADR 0219 est acceptée ou amendée.

**Dépend de.** le oui de l'auteur sur l'ADR 0219.

**Ce qui a été fait.** L'auteur a validé l'ADR 0219 « tel quel » le 31 décembre. `specs/debut-de-partie.md` : huit domaines, trois sources (`regles`, `monde`, `sans`), trois profils déduits, les sources gardées dans `table_settings.sources` (pas de migration), chaque réglage rangé dans une marche. Esquisses interactives dans `/mnt/project-files/debut-de-partie/esquisses.html` : forme A (marches à la suite, résumé à droite) retenue par le fil, forme B (onglets) montrée pour comparer ; l'auteur corrigera après coup. Constat en passant : le prix des denrées selon l'abondance (V4-85) n'a pas de réglage, V4-417 lui en donne un.
