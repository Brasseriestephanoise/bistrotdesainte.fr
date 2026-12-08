# /app/ – outil de réservation de l'équipe (Le Bistrot de Sainté)

Zone réservée à la conversation « Moteur ». Le reste du dépôt (racine, /assets/) appartient au site.

| Dossier | Contenu |
|---|---|
| `/app/` | Pages PROD (copie de ce qui a été validé dans `/app/test/`) |
| `/app/test/` | Pages TEST, branchées sur le moteur TEST (données fictives) |
| `/app/src/` | Sources des pages ; `publier.sh` construit test puis prod |
| `/app/moteur/` | Code du moteur Apps Script ; `PUBLIER.json` dit au Déployeur quel commit publier en TEST et en PROD |
| `/app/deployeur/` | Code du Déployeur (collé une fois sur le compte Google de BBV) |
| `/app/banc/` | Banc d'essai hors ligne (`node banc/test-moteur.js`) |

Aucune donnée client, aucune clé, aucune adresse e-mail du bistrot dans ces fichiers.
**Sécurité** : toute modification de `PUBLIER.json` est publiée automatiquement sur le moteur. Les droits d'écriture sur ce dépôt sont réservés à Benjamin, avec la double authentification GitHub activée.
