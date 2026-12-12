#!/usr/bin/env bash
# MT5 + Arion Feeder زیر Wine (بدون GUI). هیچ رمز/توکنی لاگ نمی‌شه.
set -euo pipefail

log() { echo "[mt5] $*"; }
die() { echo "[mt5] ERROR: $*" >&2; exit 1; }

: "${MT5_LOGIN:?MT5_LOGIN is required}"
: "${MT5_PASSWORD:?MT5_PASSWORD is required}"
: "${MT5_SERVER:?MT5_SERVER is required}"
: "${FEED_TOKEN:?FEED_TOKEN is required}"

FEED_URL_BASE="${FEED_URL_BASE:-http://app:3000}"
MT5_CHART_SYMBOL="${MT5_CHART_SYMBOL:-EURUSD}"
MT5_SETUP_URL="${MT5_SETUP_URL:-https://download.mql5.com/cdn/web/metaquotes.software.corp/mt5/mt5setup.exe}"
MT5_VNC="${MT5_VNC:-0}"
# جلوگیری از تزریق خط در ini/set
for v in MT5_LOGIN MT5_PASSWORD MT5_SERVER FEED_TOKEN FEED_URL_BASE MT5_CHART_SYMBOL FEED_SYMBOLS FEED_SYMBOL_SUFFIX; do
  case "${!v-}" in *$'\n'*|*$'\r'*) die "$v must be a single line" ;; esac
done

export WINEPREFIX="${WINEPREFIX:-/home/mt5/.wine}"
export WINEARCH=win64 WINEDEBUG=-all DISPLAY=:99

Xvfb :99 -screen 0 1024x768x24 -nolisten tcp >/dev/null 2>&1 &
for _ in $(seq 1 50); do
  [ -e /tmp/.X11-unix/X99 ] && break
  sleep 0.2
done
[ -e /tmp/.X11-unix/X99 ] || die "Xvfb did not start"

if [ "$MT5_VNC" = "1" ]; then
  : "${MT5_VNC_PASSWORD:?MT5_VNC_PASSWORD is required when MT5_VNC=1}"
  mkdir -p /home/mt5/.vnc
  x11vnc -storepasswd "$MT5_VNC_PASSWORD" /home/mt5/.vnc/passwd >/dev/null 2>&1
  # داخل کانتینر روی همه‌ی اینترفیس‌ها گوش می‌ده تا publish داکر کار کنه؛ روی هاست فقط 127.0.0.1 (compose)
  x11vnc -display :99 -rfbauth /home/mt5/.vnc/passwd -rfbport 5900 -forever -shared -bg -o /tmp/x11vnc.log >/dev/null 2>&1
  log "VNC enabled on port 5900 (host side is bound to 127.0.0.1 only)"
fi

DEFAULT_DIR="$WINEPREFIX/drive_c/Program Files/MetaTrader 5"
DIST_DIR="/opt/mt5-dist"
DIR_FILE="$WINEPREFIX/.arion-mt5-dir"
INSTALL_LOG="$WINEPREFIX/mt5-install.log"

# مسیر پوشه‌ی ترمینال: اول مسیر ذخیره‌شده، بعد جستجو در کل drive_c
find_terminal() {
  local f
  f="$(find "$WINEPREFIX/drive_c" -iname terminal64.exe 2>/dev/null | head -n 1 || true)"
  [ -n "$f" ] && dirname "$f"
}

MT5_DIR=""
if [ -s "$DIR_FILE" ]; then
  cand="$(cat "$DIR_FILE")"
  [ -f "$cand/terminal64.exe" ] && MT5_DIR="$cand"
fi
[ -n "$MT5_DIR" ] || MT5_DIR="$(find_terminal || true)"

diagnose() {
  {
    echo "[mt5] --- diagnostics ---"
    echo "[mt5] running installer processes:"
    (pgrep -af 'mt5setup|setup.*\.exe|terminal64' || echo "  (none)") 2>&1 | sed 's/^/  /'
    echo "[mt5] drive_c/Program Files:"
    ls -la "$WINEPREFIX/drive_c/Program Files" 2>&1 | sed 's/^/  /'
    du -sh "$WINEPREFIX/drive_c/Program Files"/* 2>&1 | sed 's/^/  /'
    echo "[mt5] AppData/Roaming/MetaQuotes:"
    for d in "$WINEPREFIX"/drive_c/users/*/AppData/Roaming/MetaQuotes; do
      [ -d "$d" ] && { ls -la "$d" 2>&1; du -sh "$d" 2>&1; } | sed 's/^/  /'
    done
    echo "[mt5] last 40 lines of $INSTALL_LOG:"
    tail -n 40 "$INSTALL_LOG" 2>&1 | sed 's/^/  /'
    echo "[mt5] MT5 installer could not download the terminal. Copy an installed MetaTrader 5 folder to deploy/mt5/dist (see docs/mt-feeder.md)"
  } >&2
}

if [ -z "$MT5_DIR" ] || [ -f "$DIST_DIR/terminal64.exe" ]; then
  if [ ! -d "$WINEPREFIX/drive_c" ]; then
    log "first run: initializing wine prefix"
    wineboot -u >/dev/null 2>&1 || true
    wineserver -w || true
  fi
fi

if [ -f "$DIST_DIR/terminal64.exe" ]; then
  # نصب آفلاین: پوشه‌ی ترمینال از قبل نصب‌شده
  if [ -z "$MT5_DIR" ] || [ "$DIST_DIR/terminal64.exe" -nt "$MT5_DIR/terminal64.exe" ]; then
    log "using pre-installed terminal from deploy/mt5/dist"
    [ -n "$MT5_DIR" ] || MT5_DIR="$DEFAULT_DIR"
    mkdir -p "$MT5_DIR"
    cp -a "$DIST_DIR"/. "$MT5_DIR"/ || die "could not copy $DIST_DIR into $MT5_DIR"
  fi
elif [ -z "$MT5_DIR" ]; then
  wine reg add 'HKEY_CURRENT_USER\Software\Wine' /v Version /t REG_SZ /d win10 /f >>"$INSTALL_LOG" 2>&1 || true
  log "downloading MT5 installer"
  wget -q -T 60 -t 3 -O /tmp/mt5setup.exe "$MT5_SETUP_URL" || die "could not download the MT5 installer (check MT5_SETUP_URL / network)"
  log "installing MT5 (silent), log: $INSTALL_LOG"
  wine /tmp/mt5setup.exe /auto >>"$INSTALL_LOG" 2>&1 &
  ok=0
  for _ in $(seq 1 180); do
    found="$(find_terminal || true)"
    if [ -n "$found" ]; then MT5_DIR="$found"; ok=1; break; fi
    sleep 5
  done
  if [ "$ok" != "1" ]; then
    diagnose
    echo "[mt5] ERROR: terminal64.exe did not appear after 15 minutes (sleeping 10 minutes before exit)" >&2
    sleep 600
    exit 1
  fi
  sleep 20
  # ترمینالی که خود نصب‌کننده بالا آورده رو ببند
  pkill -f terminal64.exe || true
  pkill -f mt5setup.exe || true
  wineserver -k || true
  sleep 3
  rm -f /tmp/mt5setup.exe
  log "MT5 installed"
fi

[ -n "$MT5_DIR" ] && [ -f "$MT5_DIR/terminal64.exe" ] || { diagnose; die "terminal64.exe is missing"; }
echo "$MT5_DIR" > "$DIR_FILE"
TERMINAL="$MT5_DIR/terminal64.exe"
EDITOR="$(find "$MT5_DIR" -maxdepth 1 -iname metaeditor64.exe | head -n 1)"

# ── اکسپرت: فایل کامپایل‌شده‌ی آماده (deploy/mt5/dist/Arion-Feeder-MT5.ex5) یا کامپایل با MetaEditor ──
EA_SRC="/opt/arion/Arion-Feeder-MT5.mq5"
EA_DIR="$MT5_DIR/MQL5/Experts/Arion"
mkdir -p "$EA_DIR" "$MT5_DIR/MQL5/Presets"
PREBUILT="/opt/mt5-dist/Arion-Feeder-MT5.ex5"
if [ -f "$PREBUILT" ]; then
  cp -f "$PREBUILT" "$EA_DIR/Arion-Feeder-MT5.ex5"
  log "using pre-compiled expert from deploy/mt5/dist"
else
  [ -n "$EDITOR" ] || die "metaeditor64.exe not found in $MT5_DIR. Compile Arion-Feeder-MT5.mq5 on Windows (MetaEditor, F7) and copy Arion-Feeder-MT5.ex5 to deploy/mt5/dist (see docs/mt-feeder.md)"
  [ -f "$EA_SRC" ] || die "EA source not mounted at $EA_SRC"
  cp -f "$EA_SRC" "$EA_DIR/Arion-Feeder-MT5.mq5"
  rm -f "$EA_DIR/Arion-Feeder-MT5.ex5" "$EA_DIR/Arion-Feeder-MT5.log"
  log "compiling the expert"
  (cd "$MT5_DIR" && wine "$EDITOR" /compile:"$(winepath -w "$EA_DIR/Arion-Feeder-MT5.mq5")" /log >/dev/null 2>&1) || true
  wineserver -w || true
  if [ ! -f "$EA_DIR/Arion-Feeder-MT5.ex5" ]; then
    echo "[mt5] compile log:" >&2
    LOGF="$EA_DIR/Arion-Feeder-MT5.log"
    if [ -f "$LOGF" ]; then iconv -f UTF-16LE -t UTF-8 "$LOGF" 2>/dev/null >&2 || cat "$LOGF" >&2; else echo "(no log produced)" >&2; fi
    die "Arion-Feeder-MT5.ex5 was not produced"
  fi
  log "expert compiled"
fi

# ── پریست اکسپرت (نام ورودی‌ها از خود EA) ──
SET_FILE="$MT5_DIR/MQL5/Presets/arion-feeder.set"
umask 077
{
  echo "ServerUrl=$FEED_URL_BASE"
  echo "FeedToken=$FEED_TOKEN"
  [ -n "${FEED_SYMBOLS:-}" ] && echo "Symbols=$FEED_SYMBOLS"
  [ -n "${FEED_SYMBOL_SUFFIX:-}" ] && echo "SymbolSuffix=$FEED_SYMBOL_SUFFIX"
} > "$SET_FILE"

# ── startup.ini ──
INI="$MT5_DIR/startup.ini"
{
  echo "[Common]"
  echo "Login=$MT5_LOGIN"
  echo "Password=$MT5_PASSWORD"
  echo "Server=$MT5_SERVER"
  echo "ProxyEnable=0"
  echo "KeepPrivate=1"
  echo "NewsEnable=0"
  echo "[Experts]"
  echo "AllowLiveTrading=0"
  echo "AllowDllImport=0"
  echo "Enabled=1"
  echo "Account=0"
  echo "Profile=0"
  echo "WebRequest=1"
  echo "WebRequestUrl=$FEED_URL_BASE"
  echo "[StartUp]"
  echo 'Expert=Arion\Arion-Feeder-MT5'
  echo "Symbol=$MT5_CHART_SYMBOL"
  echo "Period=M1"
  echo "ExpertParameters=arion-feeder.set"
} > "$INI"
umask 022

log "starting terminal (portable) for server $MT5_SERVER"
set +e
(cd "$MT5_DIR" && wine terminal64.exe /portable "/config:$(winepath -w "$INI")")
rc=$?
set -e
log "terminal exited with code $rc"
# همیشه غیرصفر تا داکر ری‌استارت کنه
[ "$rc" -ne 0 ] && exit "$rc"
exit 1
