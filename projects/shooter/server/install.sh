#!/usr/bin/env bash
# Installiert oder aktualisiert den Bruchbude-Server (Debian mit Docker).
# Aufruf als normaler Benutzer:
#   curl -fsSL https://raw.githubusercontent.com/Aenesche/aenesche.de/main/projects/shooter/server/install.sh | bash
set -euo pipefail

main() {
  local BASE="${BRUCHBUDE_BASE:-https://raw.githubusercontent.com/Aenesche/aenesche.de/main/projects/shooter}"
  local DIR="$HOME/bruchbude-server" PORT=8090 f new
  local SERVER="server.js arena-worker.js auth.js stats.js economy.js package.json Dockerfile install.sh"
  local SHARED="const.js world.js mapgen.js physics.js proto.js bots.js arena.js bodies.js skins.js statics.js modes.js"

  command -v curl >/dev/null || { echo "curl fehlt: sudo apt install -y curl"; exit 1; }
  command -v docker >/dev/null || { echo "Docker fehlt: sudo apt install -y docker.io docker-cli"; exit 1; }
  local DOCKER="docker"
  [ "$(id -u)" = 0 ] || DOCKER="sudo docker"

  echo "1/3 Dateien laden"
  new="$(mktemp -d "$HOME/.bruchbude-neu.XXXXXX")"
  trap 'rm -rf "'"$new"'"' EXIT
  mkdir -p "$new/server" "$new/shared"
  for f in $SERVER; do curl -fsSL --retry 3 "$BASE/server/$f" -o "$new/server/$f"; done
  for f in $SHARED; do curl -fsSL --retry 3 "$BASE/shared/$f" -o "$new/shared/$f"; done

  echo "2/3 Image bauen (beim ersten Mal 1-2 Minuten)"
  $DOCKER build -t bruchbude -f "$new/server/Dockerfile" "$new" </dev/null

  # Erst nach erfolgreichem Build tauschen
  if [ -e "$DIR" ]; then rm -rf "$DIR.alt"; mv "$DIR" "$DIR.alt"; fi
  chmod 755 "$new"
  mv "$new" "$DIR"
  trap - EXIT

  echo "3/3 Server starten"
  if $DOCKER container inspect bruchbude >/dev/null 2>&1; then
    $DOCKER stop -t 10 bruchbude >/dev/null; $DOCKER rm bruchbude >/dev/null
  fi
  $DOCKER run -d --name bruchbude --restart unless-stopped --init \
    --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges \
    --log-opt max-size=5m --log-opt max-file=3 \
    -v bruchbude-data:/data -p $PORT:$PORT bruchbude </dev/null >/dev/null

  local ok=""
  for _ in $(seq 1 30); do
    if curl -fsS "http://127.0.0.1:$PORT/status" >/dev/null 2>&1; then ok=1; break; fi
    sleep 1
  done
  if [ -z "$ok" ]; then
    echo; echo "Der Server antwortet nicht. Letzte Meldungen:"; $DOCKER logs --tail 30 bruchbude; exit 1
  fi

  echo; echo "Fertig, der Server läuft: http://$(hostname -I | awk '{print $1}'):$PORT"; echo
  if ! command -v tailscale >/dev/null; then
    echo "Damit das Spiel ihn erreicht, einmalig Tailscale einrichten:"
    echo "  curl -fsSL https://tailscale.com/install.sh | sh"
    echo "  sudo tailscale up"
  fi
  echo "Öffentlich machen (bleibt auch nach einem Neustart):"
  echo "  sudo tailscale funnel --bg $PORT"
  echo "Die angezeigte https://...ts.net-Adresse gehört ins Spiel."
}
main "$@"
