#!/usr/bin/env bash
# Coopy - Cooperation Copywriting (server lokal), launcher Linux.
# Pakai: ./start.sh        -> jalankan server (bila belum) lalu buka browser
#        ./start.sh serve  -> jalankan server saja (dipakai coopy-app.py)
#        ./start.sh stop   -> hentikan server
#        ./start.sh status -> cek status
#        ./start.sh pair   -> pasangkan halaman GitHub Pages dengan laptop ini
set -u
cd "$(dirname "$(readlink -f "$0")")" || exit 1
APP_DIR="$PWD"
PORT="${PORT:-4173}"
URL="http://127.0.0.1:${PORT}"
PIDFILE="$APP_DIR/data/coopy.pid"
OUTLOG="$APP_DIR/data/logs/server-console.log"

# PATH untuk node dan CLI AI (claude, opencode, codex, agy) saat dibuka dari menu/desktop.
export PATH="$HOME/.local/bin:$HOME/.opencode/bin:$PATH"
# CLI asli (claude, opencode, codex) terpasang lewat npm di Node nvm; wrapper di ~/.local/bin mencarinya di PATH.
NVM_BIN_DIR="$(ls -d "$HOME"/.nvm/versions/node/v24*/bin 2>/dev/null | sort -V | tail -1)"
[ -z "$NVM_BIN_DIR" ] && NVM_BIN_DIR="$(ls -d "$HOME"/.nvm/versions/node/*/bin 2>/dev/null | sort -V | tail -1)"
[ -n "$NVM_BIN_DIR" ] && export PATH="$PATH:$NVM_BIN_DIR"
if ! command -v node >/dev/null 2>&1 && [ -s "$HOME/.nvm/nvm.sh" ]; then . "$HOME/.nvm/nvm.sh" >/dev/null 2>&1; fi

running() { curl -fsS -m 2 "$URL/api/ping" 2>/dev/null | grep -q '"app":"Coopy"'; }
notify() { command -v notify-send >/dev/null 2>&1 && notify-send -i "$APP_DIR/public/coopy-logo.png" "Coopy" "$1"; echo "$1"; }

case "${1:-start}" in
  stop)
    if [ -f "$PIDFILE" ] && kill "$(cat "$PIDFILE")" 2>/dev/null; then rm -f "$PIDFILE"; notify "Server Coopy dihentikan."
    else pkill -f "node $APP_DIR/server.js" 2>/dev/null && notify "Server Coopy dihentikan." || notify "Server Coopy tidak sedang berjalan."; fi
    exit 0 ;;
  pair)
    TK="$APP_DIR/data/token"
    [ -s "$TK" ] || { echo "Jalankan ./start.sh sekali dulu."; exit 1; }
    xdg-open "${PAGES_URL:-https://biyooshi.github.io/coopy/}#pair=$(cat "$TK")" >/dev/null 2>&1 &
    echo "Halaman Coopy online dibuka dan dipasangkan dengan laptop ini. Kode: cat $TK"; exit 0 ;;
  status)
    running && echo "Coopy berjalan di $URL" || echo "Coopy tidak berjalan."; exit 0 ;;
esac

if ! running; then
  if ! command -v node >/dev/null 2>&1; then notify "Node.js tidak ditemukan. Install Node.js dulu."; exit 1; fi
  mkdir -p "$APP_DIR/data/logs"
  setsid nohup node "$APP_DIR/server.js" >>"$OUTLOG" 2>&1 < /dev/null &
  echo $! > "$PIDFILE"
  for _ in $(seq 1 40); do running && break; sleep 0.25; done
  if ! running; then notify "Server Coopy gagal jalan. Cek $OUTLOG"; exit 1; fi
fi
[ "${1:-start}" = serve ] && exit 0
xdg-open "$URL" >/dev/null 2>&1 &
