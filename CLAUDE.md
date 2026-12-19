# Règles pour Claude

App de la suite Studio Dock, créée depuis le modèle d'app. Guide complet : document « Faire une app de la suite
Studio Dock » ; design system : Night Navy.

## Versions et releases

- **Ne jamais changer la version sans l'accord de la personne responsable de l'app.** Avant de lancer
  `scripts/bump_version.py` (ou de modifier `VERSION`), lui demander si les changements doivent faire une release,
  et lesquels, en lui proposant le numéro (correctif → patch, nouveauté → minor). Sans réponse : pas de changement.
- Les PR de travail ne touchent pas à `VERSION` : elles ajoutent leur ligne au CHANGELOG, section « Non publié ».
- Une release = une PR « Version X.Y.Z » qui ne fait que `python scripts/bump_version.py X.Y.Z`. Sa fusion sur `main`
  publie tout seul le tag, la release et l'exe (workflow `.github/workflows/release.yml`).
- Ne jamais créer de tag ni de release à la main : le workflow s'en charge.

## Code

- Garder le contrat de Studio Dock : `backend/launcher.py` et `/health` ne se modifient pas ; les tests de
  `tests/test_contrat.py` doivent toujours passer. `studiodock_ia` vient du paquet partagé `studiodock-contrat`
  (mis à jour par le workflow « Mises à jour de la suite ») : ne pas le recopier dans l'app.
- Interface : classes et jetons Night Navy, en-tête `nn-appbar`, titre `nn-page-head`. Seule l'icône a sa couleur.
- Ne jamais afficher ni journaliser la clé d'IA.

## PR

- Une PR par sujet, directement vers `main`, jamais empilée sur une autre.
- Tests : `python -m pytest`, et `cd frontend && npm run build`.
