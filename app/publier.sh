#!/bin/sh
# À lancer depuis /app/ :  ./publier.sh test VERSION API_URL  → /app/test/ (pages branchées sur le moteur TEST)
#                          ./publier.sh prod VERSION API_URL  → /app/      (copie de ce qui a été validé dans /app/test/)
set -e
cd "$(dirname "$0")"
ENV="$1"; V="$2"; API="$3"
[ "$ENV" = test ] || [ "$ENV" = prod ] || { echo "usage: publier.sh test|prod VERSION API_URL"; exit 1; }
if [ "$ENV" = test ]; then DEST=test; SRC=src; else DEST=.; SRC=test; fi
mkdir -p "$DEST"
for f in index.html app.css app.js sw.js manifest.webmanifest; do
  if [ "$ENV" = test ]; then sed "s/__V__/$V/g" "$SRC/$f" > "$DEST/$f"; else cp "$SRC/$f" "$DEST/$f"; fi
done
cp "$SRC/icone-192.png" "$SRC/icone-512.png" "$DEST/"
# Formulaire de contact du site : fichier autonome, adresse du moteur écrite dedans (le site n'appelle que /app/contact.js).
sed "s|^  var API = '[^']*', ENV = '[^']*';|  var API = '$API', ENV = '$ENV';|" "$SRC/contact.js" > "$DEST/contact.js"
[ "$ENV" = test ] && cp src/contact-essai.html test/contact-essai.html
printf "window.CONFIG = { env: '%s', version: '%s', api: '%s' };\n" "$ENV" "$V" "$API" > "$DEST/config.js"
echo "Pages $ENV construites dans app/$DEST ($V)"
