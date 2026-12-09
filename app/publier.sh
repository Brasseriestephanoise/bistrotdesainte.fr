#!/bin/sh
# À lancer depuis /app/ :  ./publier.sh test VERSION API_URL  → /app/test/ (pages branchées sur le moteur TEST)
#                          ./publier.sh prod VERSION API_URL  → /app/      (copie de ce qui a été validé dans /app/test/)
set -e
cd "$(dirname "$0")"
ENV="$1"; V="$2"; API="$3"
[ "$ENV" = test ] || [ "$ENV" = prod ] || { echo "usage: publier.sh test|prod VERSION API_URL"; exit 1; }
if [ "$ENV" = test ]; then DEST=test; SRC=src; else DEST=.; SRC=test; fi
mkdir -p "$DEST"
for f in index.html app.css app.js menu-gabarit.js sw.js manifest.webmanifest; do
  if [ "$ENV" = test ]; then sed "s/__V__/$V/g" "$SRC/$f" > "$DEST/$f"; else cp "$SRC/$f" "$DEST/$f"; fi
done
cp "$SRC/icone-192.png" "$SRC/icone-512.png" "$DEST/"
# Formulaire de contact du site : fichier autonome, adresse du moteur écrite dedans (le site n'appelle que /app/contact.js).
sed "s|^  var API = '[^']*', ENV = '[^']*';|  var API = '$API', ENV = '$ENV';|" "$SRC/contact.js" > "$DEST/contact.js"
# Menu du jour de la page « Le midi » : même principe.
sed "s|^  var API = '[^']*', ENV = '[^']*';|  var API = '$API', ENV = '$ENV';|" "$SRC/menu-du-jour.js" > "$DEST/menu-du-jour.js"
[ "$ENV" = test ] && cp src/contact-essai.html test/contact-essai.html
# Page d'essai « Le midi » (TEST seulement) : copie de la vraie page du site, sans la modifier, avec le script du menu branché sur TEST.
if [ "$ENV" = test ]; then
  # Depuis le bloc S14 (09/12), la vraie page charge /app/menu-du-jour.js : on le remplace par la copie TEST ; sinon on l'ajoute.
  if grep -q 'src="/app/menu-du-jour.js"' ../le-midi/index.html; then ACCROCHE='s|src="/app/menu-du-jour.js"|src="/app/test/menu-du-jour.js"|'
  else ACCROCHE='s|<div class="slot" id="menu-du-jour" aria-live="polite">|&<script src="/app/test/menu-du-jour.js" defer></script>|'; fi
  sed -e "$ACCROCHE" \
      -e 's|<link rel="canonical"[^>]*>|<meta name="robots" content="noindex, nofollow">|' \
      -e 's|<title>|<title>[ESSAI TEST] |' ../le-midi/index.html > test/le-midi-essai.html
  grep -q 'app/test/menu-du-jour.js' test/le-midi-essai.html || { echo "page d'essai Le midi : emplacement introuvable"; exit 1; }
fi
printf "window.CONFIG = { env: '%s', version: '%s', api: '%s' };\n" "$ENV" "$V" "$API" > "$DEST/config.js"
echo "Pages $ENV construites dans app/$DEST ($V)"
