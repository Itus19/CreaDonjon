# ☐ V4-87 — Les États règlent les prix : prix fixés, monopoles, taxes, interdits · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [09-l-economie-des-denrees](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'auteur veut des États qui règlent le prix de certains objets, ou de tous (9 décembre 2026). Une fois le ticket fait, un État peut fixer un prix, tenir un monopole, taxer, interdire ou réquisitionner une famille de denrées, pour une cause lisible, et la personne qui joue le sent au comptoir.

**À faire.**
- **Fable d'abord** : la section de `specs/histoire-du-monde.md` (quand un État prend quelle politique, ses effets, comment elle finit), dans les règles communes du §12.
- La liste fermée des politiques et leurs effets (`specs/economie-des-denrees.md` §6) dans le noyau.
- **Dans l'histoire** : un État choisit une politique d'après son régime (`src/core/worldgen/regime.ts`), son trésor et la crise ; c'est une des réponses de V4-36, jamais un dé nu. L'édit entre au journal avec sa cause ; il peut nourrir une révolte contre l'impôt (V4-48) ou enrichir une ville.
- **Au présent** : les politiques en vigueur se lisent sur la page de l'État (ce que le personnage en sait), et le moteur les applique : prix officiel, étals vides sous un plafond quand la denrée manque, vendeur unique, octroi à la porte d'une ville, péage sur une route.
- Un interdit retire la famille de la vente libre ; le marché noir est V4-88.
- **Encadrer ou tenir soi-même** (décision de l'auteur du 20 décembre, V4-217) : la liste gagne la forme « encadré » (permis, quartier réservé, contrôle) et un État peut tenir lui-même un commerce (régie) ; elles valent aussi pour les drogues et les commerces du vice.
- La table menée par une personne : le MJ peut poser ou lever une politique à la main ; si un écran change, esquisses d'abord.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Sur vingt graines, chaque édit du journal a une cause (famine, dette, guerre) et un régime qui l'explique (test).
- [ ] Sous un prix fixé, le prix ne dépasse pas le plafond ; si la denrée est en pénurie, elle n'est plus en vente libre (test).
- [ ] Un monopole renchérit la denrée et augmente la recette de l'État (test).
- [ ] Le budget de temps de la simulation tient (§12.9), chiffres notés.

**Dépend de.** V4-85 ; V4-36 pour les réponses aux crises ; V4-48 pour la dette et l'impôt.

**Ce qui a été fait** (à remplir à la clôture).
