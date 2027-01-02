# ☑ V5-35 — Le pacte avec une puissance, et sa dette · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Une fois le ticket fait, un personnage peut tirer sa magie d'un dragon, d'un fiélon ou d'un gardien du monde, contre un service.

**À faire.**
- Le Lien de Pacte, mêmes règles que la Ferveur, dans la nature de la puissance (`puissances.ts`).
- La dette : le générateur d'intrigues la réclame ; refuser rompt le pacte et fait une ennemie.
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Un pacte avec une puissance disparue se ferme (test).
- [x] La dette donne naissance à une intrigue au plus tard dans l'année (test).

**Dépend de.** V5-34 ; V4-279 (le pacte dans la simulation).

**Ce qui a été fait**
- **Les règles du pacte** (`src/core/rules/pacte.ts`) : signer, emprunter, être réclamé, servir, rompre ; le crédit de 4 points par niveau de Lien, la dette d'un à cinq crans.
- **La dette en intrigue** (`src/core/intrigues/gabaritsDePacte.ts`, `services/detteDePacte.ts`) : réclamée entre 60 et 240 jours, offerte en quête sans argent. La refuser ou l'échouer rompt le pacte, et la puissance ne signe plus.
- **La puissance disparue**, de l'histoire ou vaincue en jeu, ferme le pacte sans rien réclamer.
- **En solo**, le moteur reconnaît dans la phrase signer, demander davantage et rompre (`psyche/gestesDePacte.ts`, `services/pacteEnJeu.ts`). À la table, le MJ signe, tient le service pour rendu ou dit que la puissance n'est plus (`/actions/pact`).
- **Les sorts prêtés** rejoignent l'onglet Actions et se paient en crédit, sans Canalisation.
- **L'écran** : un onglet « Pacte » à côté de « Foi » (`components/blocks/PacteDuPersonnage.tsx`, forme existante, pas d'esquisse).
- **Les données** : la compétence Lien de Pacte et ses sorts par nature de puissance sont dans le fichier de règles personnel, hors de Git.

**Limites**
- L'onglet n'apparaît qu'une fois le fichier de règles réimporté.
- Vu avec des données d'essai, à 420 et 760 px ; jamais dans une vraie partie.
- Le canevas publié du catalogue n'est pas republié ; sa source l'est.
