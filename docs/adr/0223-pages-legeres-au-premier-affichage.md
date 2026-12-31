# 0223 — Des pages légères au premier affichage (V6-18)

**Contexte.** Chaque page portait tous les libellés (340 Ko), la fiche préchargeait 54 routes et chargeait plus de 3 Mo de JavaScript.

**Décisions.**
1. Les libellés voyagent dans un fichier JavaScript gardé par le navigateur (`components/i18n/`), pas dans la page. Écarté : les découper par écran, car les fenêtres ouvrent n'importe quel outil depuis n'importe quelle page.
2. Un lien passe par `components/shared/Lien` : la page visée n'est préchargée qu'au survol. Un test le vérifie.
3. Ce qui ne s'ouvre que sur un geste (dés, assistant, éditeur) ou n'existe que sur certaines fiches se charge à la demande (`next/dynamic`).
4. Le navigateur n'importe jamais `src/i18n/fr.ts` à travers un module qui tire le moteur du monde : `splitCp` vit dans `currency.ts`.
5. Un flou posé dans un panneau déjà flouté est retiré (`app/globals.css`) : il ne se voit pas.

**Conséquences.** Le premier chargement d'un navigateur télécharge le même volume de libellés, une seule fois. Un écran ouvert à la demande apparaît avec un instant de retard la première fois.
