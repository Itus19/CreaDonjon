# Backlog V4 — 13. L'interface à la taille de la fenêtre

Demande de l'auteur (29 décembre 2026, en essayant l'app installée) : « je me demande si ne pas revoir l'UI en terme d'affichage et adaptation à l'écran car la fenêtre peut être dimensionnée par l'utilisateur en fonction de ses envies ». Choix sur carte : **garder le style, adapter chaque écran**.

Le constat : la mise en place lit la largeur de la fenêtre (`md:`, `lg:`, `xl:`), pas la place qui reste une fois le rail et les volets ouverts. Et une zone qui défile coupe ce qui dépasse, dont le contour doré du survol (V3.2-207).

La règle commune est l'ADR 0192. Ordre : V4-249, V4-250 (le rail, présent partout), puis les écrans, puis V4-257.
