# 0198 — La plume du moteur : romancer, c'est déduire

**Date :** 2026-12-30
**Statut :** proposée (V4-302). Prolonge l'ADR 0148, amende `specs/moteur-de-jeu.md` §7 bis.

## Contexte

L'auteur veut une application la plus complète possible sans IA (30 décembre 2026) : un moteur qui raconte et romance lui-même, sur des centaines d'heures, avec des voix et des accents écrits. Aujourd'hui le moteur dit des faits en phrases figées (environ 680) et compose un court texte de scène (V4-226) à qui tout détail d'ambiance et tout accord sont interdits, par prudence.

## Options

- **Rester au journal de faits** : fidèle, mais sec et vite répétitif.
- **Confier le récit à un modèle, même minuscule** : lent sur le poste de l'auteur, et un petit modèle invente.
- **Embarquer un réalisateur de texte** (`jsrealb`, 3,9 Mo ; `rosaenlg`, 70 Mo) : un lexique entier du français pour quelques centaines de mots employés, et rien pour choisir quoi dire.
- **Écrire la plume dans le noyau** : des briques pures qui déduisent, ordonnent, choisissent une tournure et l'accordent.

## Décision

1. **Romancer, c'est déduire.** Un détail sensible (pénombre, brouhaha, odeur) entre dans le texte si une cause le porte dans l'état du jeu, et seulement alors. Chaque déduction nomme sa cause, et un test refuse une touche sans cause. L'interdit de §7 bis (« ni odeur, ni bruit ajoutés ») devient : aucun détail **sans cause**.
2. **Huit briques, une chaîne** (`specs/plume-du-moteur.md`) : fait typé, plan du récit, déductions sensibles, grammaire de tournures, accord, registres, voix, mémoire. Toutes pures, à graine fixe, dans `src/core/plume/` ; les tournures, les champs et le lexique sont des données dans `src/i18n/plume/`.
3. **Le fait devient une donnée.** Sa phrase d'aujourd'hui reste sa tournure par défaut : une tournure qui manque ne fait jamais un trou.
4. **L'accord est permis quand le genre est connu.** Chaque symbole garde une tournure qui n'accorde personne, pour le genre inconnu ; le neutre a ses formes.
5. **Les voix ne touchent que les répliques**, par segments, sans jamais toucher un nom propre, un chiffre ni un sujet de conversation ; un réglage les coupe et les remplace par une incise.
6. **Les chiffres restent lisibles** sous le récit, et **le texte n'est jamais relu par le moteur** (ADR 0148, point 4, inchangé). Il pourra être donné à un modèle pour reformulation (V4-317), encadré comme une donnée.
7. **Aucune dépendance nouvelle.** À rouvrir pour un vérificateur de lexique en dépendance de développement si le lexique passe cinq cents mots ; le ticket s'arrêtera pour demander.
8. **« Tient trois cents heures » se mesure** : un banc de lecture donne le taux de phrases relues, et les tournures s'écrivent pendant le développement jusqu'à tenir la cible.

## Conséquences

- La mémoire du récit pèse environ 5 Ko par partie, rangés avec la scène dite ; aucune table, aucune migration.
- Les quelque 680 faits écrits en dur se convertissent famille par famille (V4-303) ; tant qu'une famille ne l'est pas, elle se lit comme aujourd'hui.
- `texteDeScene.ts` et les répliques de V4-229 passent sur la grammaire sans changer leurs textes (tests dorés), puis s'enrichissent.
- Le français est la seule langue de la plume.
- `docs/ARCHITECTURE.md` reçoit `src/core/plume/` avec le premier ticket de code.
