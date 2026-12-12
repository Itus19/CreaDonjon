# ☑ V4-156 — Lancer par le moteur les tests d'un monstre à la table, et y offrir les réactions des PJ · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Sorti de V4-154. En solo, le test d'un PNJ (se dégager d'une lutte) ouvre la fenêtre du personnage (V4-150). À la table, le moteur ne lance encore aucun test de monstre : le MJ le fait à la main, et les Mots cinglants d'un barde ne s'y offrent pas.

**À faire.**
- Un geste du MJ pour faire tenter à un monstre un test lancé par le serveur (s'échapper d'une lutte, se libérer d'un Entravé, une opposition), avec ses états et ses règles.
- Sur un test réussi, la fenêtre des PJ qui peuvent réagir (Mots cinglants à 18 m), chacun à sa joueuse ou son joueur, sans lire la fiche d'un autre (comme `reactionsDesAllies`, V4-153).
- Esquisses avant de coder si l'écran change, choix de l'auteur.

**Critères d'acceptation**
- [x] À la table, un monstre empoigné par un PJ tente de s'échapper ; s'il réussit, le barde à 18 m peut jouer les Mots cinglants, et la prise tient si le test retombe sous le DD.
- [x] Tests d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-154, V4-68.

## Ce qui a été fait

Sur la branche de V4-145 (PR 331), à la demande de l'auteur (« Compléter d'abord », 11 décembre). Esquisse A choisie par l'auteur le 12 décembre (`/mnt/project-files/barde-complet/esquisses-test-de-monstre.html`).

- **Moteur** (`degagementALaTable.ts`) : un monstre ou un PNJ du wiki empoigné tente de se dégager. Comme en solo, il prend Athlétisme ou Acrobaties, le meilleur, contre le DD de lutte de qui le tient (8 + Force + maîtrise, d'après sa fiche). Ses états pèsent sur le test, et le serveur lance le dé (règle 8). Réussi, `fenetreSurTestDeMonstre` ouvre la fenêtre de la table pour tous les PJ du combat (Mots cinglants à 18 m), avec le MJ pour auteur. La reprise (origine `table_monster_check`, `reprendreDegagementALaTable`) tranche avec le jet modifié, sans relancer de dé. Réussi, l'état Empoigné et l'effet qui le tient partent (écriture annulable au journal).
- **Toile et zones qui entravent** (`liberationDeZone.ts`, V4-108) : le test réussi d'un monstre que le MJ fait se libérer ouvre la même fenêtre ; la reprise fait tomber les états de la zone.
- **Écran, esquisse A** : la rangée « Se dégager » (`RangeeDegager.tsx`) parmi les actions d'un monstre ou d'un PNJ du wiki empoigné. Elle porte la pastille « Empoigné par … », le détail lu au serveur (« Athlétisme +6 contre DD 13 ») et le bouton « Tenter ▸ ». Le résultat s'affiche sous la rangée. Route `…/participants/[id]/escape` : GET pour l'aperçu (une lecture quand la rangée s'affiche), POST pour le test. Elle est réservée au MJ (`guardCombatRoute`, revérifié par le service), et l'adresse est validée par Zod. Catalogue : section `lancer-monstre`.
- Pas de migration. Coût : au geste du MJ, et une lecture d'aperçu pour un monstre empoigné dont les actions sont dépliées ; aucun sondage.
- Tests : `degagementALaTable.test.ts` ; `degagementALaTable.integration.test.ts` contre la vraie base (MJ et deux joueuses : la fenêtre est offerte à la joueuse de la barde, la réaction fait retomber le test, la prise tient).

## Limites

- Une empoignade sans source (posée sans « par qui », ou par une attaque de monstre, V4-107) n'a ni DD ni agrippeur : la rangée le dit, et le MJ tranche à la main.
- Les autres tests de monstre (une porte à forcer, une opposition libre) restent faits à la main, sans fenêtre.
