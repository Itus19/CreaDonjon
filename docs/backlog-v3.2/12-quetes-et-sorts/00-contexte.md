# Backlog V3.2 — 12. Les quêtes et les sorts en solo

Retour de l'auteur (28 novembre), après l'écran de fin : les quêtes et les sorts n'existent pas encore en solo, et les chiffres de fin de partie les attendent.

## Ce qui existe (vérifié le 28 novembre)

- **Quêtes** : le bloc `quest` (`src/core/schemas/blocks/quest.ts`) a ses états (`not_started`, `in_progress`, `succeeded`, `failed`, `abandoned`), et la colonne Quêtes du solo liste les quêtes actives du wiki (`buildQuestColumn`). Mais rien, dans un tour, ne crée une quête, ne l'accepte ni ne la fait avancer : seul le MJ le fait à la main.
- **Sorts** : la fiche jouable lance un sort par ses boutons (`characterActions.ts` : jet d'attaque de sort, emplacements, `canCastSpell`, concentration). Le tour solo, lui, ne connaît pas les sorts : « je lance Projectile magique » n'est reconnu ni par `intent.ts` ni par le catalogue du tour.

## Ordre recommandé

V3.2-96 (lancer un sort hors combat) puis V3.2-97 (en combat) : c'est du moteur, sans IA. Puis V3.2-94 et 95 (les quêtes). V3.2-98 (les chiffres de fin) en dernier, il lit ce que les autres écrivent.

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V3.2-94](094-une-quete-proposee-acceptee-suivie.md) | ☑ | Opus | **avec** | Une quête proposée, acceptée, suivie |
| [V3.2-95](095-la-quete-avance-avec-l-histoire.md) | ☑ | Opus | **avec** | La quête avance avec l'histoire |
| [V3.2-96](096-lancer-un-sort-en-solo.md) | ☑ | Opus | sans | Lancer un sort en solo |
| [V3.2-97](097-les-sorts-en-combat.md) | ☑ | Opus | sans | Les sorts en combat |
| [V3.2-98](098-les-chiffres-de-fin-de-partie.md) | ☑ | Sonnet | sans | Les chiffres de fin de partie : sorts, quêtes, repas, nuits |
| [V3.2-116](116-la-recompense-d-une-quete-se.md) | ☑ | Opus | **avec** | La récompense d'une quête se négocie |
| [V3.2-117](117-les-sorts-de-soin-du-srd.md) | ☑ | Sonnet | sans | Les sorts de soin du SRD se jouent |
| [V3.2-118](118-la-duree-d-un-sort-se.md) | ☑ | Opus | sans | La durée d'un sort se décompte en combat |
| [V3.2-119](119-annuler-ce-tour-retire-l-etat.md) | ☑ | Opus | sans | « Annuler ce tour » retire l'état posé sur un adversaire |
| [V3.2-217](217-les-sorts-du-magicien-de-niveau-1.md) | ☑ | Opus | sans | Les sorts du magicien de niveau 1 se jouent : Orbe chromatique, Simulacre de vie, Détection de la magie, Élémentalisme, Réparation |
| [V3.2-218](218-le-repos-court-en-solo.md) | ☑ | Opus | sans | Le repos court en solo, et Restauration magique |
| [V3.2-219](219-le-grimoire-du-magicien-et-les-rituels.md) | ☑ | Opus | sans | Le grimoire du magicien, les sorts préparés et les rituels |
| [V3.2-220](220-le-familier-compagnon-complet.md) | ☐ | Opus | sans | Le familier, compagnon complet (Appel de familier) |
| [V3.2-221](221-les-reactions-pendant-le-tour-des-pnj.md) | ☐ | Opus | sans | Les réactions du personnage pendant le tour des PNJ (Bouclier) |
| [V3.2-222](222-les-composantes-des-sorts.md) | ☐ | Opus | sans | Les composantes des sorts : mains et bouche libres toujours, composantes coûteuses en option de partie |

## Les règles du magicien (7 décembre)

Un magicien haut-elfe de niveau 1 montrait dix règles « pas entièrement jouables ». V3.2-217 fait les cinq sorts ; V3.2-218 (repos court, Restauration magique), 219 (grimoire, rituels), 220 (familier) et 221 (réactions pendant le tour des PNJ, Bouclier) font le reste, dans cet ordre. V3.2-222 ajoute les composantes (mains et bouche libres toujours, composantes coûteuses en option de partie).
