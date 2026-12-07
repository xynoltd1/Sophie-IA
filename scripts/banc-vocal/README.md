# Banc d'essai du greffon vocal

Fait tourner le greffon web du fournisseur vocal dans un **vrai navigateur**,
sans compte ni clé valable, pour voir ce qu'il répond.

## Pourquoi il existe

Le 7 décembre 2026, l'écran « Essayer Zeli » a été livré sans avoir jamais été
exécuté. Il affichait « la connexion au fournisseur vocal a échoué », et trois
allers-retours ont été nécessaires pour comprendre.

Ce banc a donné la réponse en une minute :

```
stage: "microphone-preflight"
error: "Cannot read properties of undefined (reading 'getUserMedia')"
```

L'en-tête `Permissions-Policy` de l'application interdisait le micro sur
toutes ses pages. Aucune configuration n'aurait pu y changer quoi que ce soit.

## Ce qu'il prouve, et ce qu'il ne prouve pas

**Il prouve** que le greffon se charge, que `start()` est appelable avec nos
paramètres, et quelle erreur revient quand quelque chose manque.

**Il ne prouve pas** qu'un appel aboutit : cela demande une vraie clé, un vrai
assistant et un vrai micro. Pour cela, il faut l'écran, dans un navigateur, sur
le site déployé.

## Le lancer

```
node_modules/.bin/esbuild scripts/banc-vocal/entree.js --bundle --format=iife \
  --outfile=/tmp/banc.js --define:process.env.NODE_ENV='"production"'
node scripts/banc-vocal/essayer.mjs
```

Playwright et Chromium doivent être disponibles.
