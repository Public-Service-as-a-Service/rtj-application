#!/bin/sh
# Skapar nginx-filerna för åtkomstskydd ur miljövariabler. Körs av nginx-bildens startskript före mallarna.
#   SITE_PASSWORD   lösenord för hela prototypen (minst 16 tecken). Obligatoriskt.
#   SITE_USER       användarnamn, standard "prototyp"
#   ADMIN_USER / ADMIN_PASSWORD   registrets admin (samma som behovsregistret). Läggs också in som användare här, så
#                   att registrets egen admin-inloggning släpps igenom av nginx.
#   ALLOWED_CIDRS   valfritt: adresser som släpps in, kommaseparerade. Tom = ingen adressbegränsning.
# Containern startar inte om något är ogiltigt, så att skyddet aldrig blir av av misstag.
set -eu
set -f   # inga jokertecken-expansioner i listorna nedan

ACCESS=/etc/nginx/access.conf
AUTH=/etc/nginx/auth.conf
HT=/etc/nginx/.htpasswd

valid_user() { case "$1" in ""|*[!A-Za-z0-9._-]*) return 1 ;; esac; }

# --- Adresser (valfritt) ---
: > "$ACCESS"
if [ -n "${ALLOWED_CIDRS:-}" ]; then
  for c in $(echo "$ALLOWED_CIDRS" | tr ',' ' '); do
    case "$c" in
      *[!0-9a-fA-F:./]*) echo "[åtkomst] Ogiltig adress i ALLOWED_CIDRS: '$c'" >&2; exit 1 ;;
    esac
    echo "allow $c;" >> "$ACCESS"
  done
  echo "deny all;" >> "$ACCESS"
  echo "[åtkomst] Släpper bara in: $ALLOWED_CIDRS"
else
  echo "allow all;" >> "$ACCESS"
  echo "[åtkomst] Ingen adressbegränsning (ALLOWED_CIDRS är tom). Lösenordet är det enda skyddet."
fi

# --- Lösenord (obligatoriskt) ---
if [ -z "${SITE_PASSWORD:-}" ]; then
  echo "[åtkomst] SITE_PASSWORD saknas." >&2; exit 1
fi
if [ "${#SITE_PASSWORD}" -lt 16 ]; then
  echo "[åtkomst] SITE_PASSWORD måste vara minst 16 tecken." >&2; exit 1
fi
user="${SITE_USER:-prototyp}"
valid_user "$user" || { echo "[åtkomst] SITE_USER får bara innehålla bokstäver, siffror, punkt, bindestreck och understreck." >&2; exit 1; }
printf '%s\n' "$SITE_PASSWORD" | htpasswd -i -c -m "$HT" "$user" > /dev/null 2>&1

if [ -n "${ADMIN_PASSWORD:-}" ]; then
  admin="${ADMIN_USER:-admin}"
  valid_user "$admin" || { echo "[åtkomst] ADMIN_USER är ogiltigt." >&2; exit 1; }
  [ "$admin" != "$user" ] || { echo "[åtkomst] ADMIN_USER och SITE_USER måste vara olika." >&2; exit 1; }
  printf '%s\n' "$ADMIN_PASSWORD" | htpasswd -i -m "$HT" "$admin" > /dev/null 2>&1
  echo "[åtkomst] Användare: $user och $admin (registrets admin)."
else
  echo "[åtkomst] Användare: $user."
fi
chmod 640 "$HT"
chgrp nginx "$HT" 2> /dev/null || chmod 644 "$HT"
# Kaka efter inloggning: när lösenordet har godkänts en gång sätts en kaka, och anrop med kakan släpps
# igenom utan att webbläsaren behöver skicka lösenordet igen. Kakans värde räknas fram ur lösenordet,
# så den slutar gälla när SITE_PASSWORD byts. Utan "always" sätts kakan bara på godkända svar, aldrig på 401.
TOKEN=$(printf '%s:%s:rtjp-access' "$user" "$SITE_PASSWORD" | sha256sum | cut -c1-48)
printf 'map_hash_bucket_size 128;\nmap $cookie_rtjp_access $rtjp_realm {\n  "%s" off;\n  default "Under utveckling";\n}\n' "$TOKEN" > /etc/nginx/conf.d/00-access-map.conf
printf 'auth_basic $rtjp_realm;\nauth_basic_user_file %s;\nadd_header Set-Cookie "rtjp_access=%s; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax";\n' "$HT" "$TOKEN" > "$AUTH"
echo "[åtkomst] Lösenordsskydd är på (med kaka efter inloggning)."
