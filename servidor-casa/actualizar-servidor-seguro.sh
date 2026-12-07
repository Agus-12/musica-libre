#!/bin/bash
set -euo pipefail
SERVIDOR="$HOME/aura-servidor/servidor.js"
PLIST="$HOME/Library/LaunchAgents/com.aura.servidor.plist"
SERVICIO="gui/$(id -u)/com.aura.servidor"
REVISION="${1:-}"
ESPERADO_ANTERIOR="${2:-}"
ESPERADO_NUEVO="${3:-}"
if [[ ! "$REVISION" =~ ^[0-9a-f]{40}$ || ! "$ESPERADO_ANTERIOR" =~ ^[0-9a-f]{64}$ || ! "$ESPERADO_NUEVO" =~ ^[0-9a-f]{64}$ ]]; then
  echo "Faltan las huellas o la revisión. No se cambió nada."; exit 1
fi
if [ ! -f "$SERVIDOR" ] || [ -L "$SERVIDOR" ] || [ ! -x /usr/local/bin/node ]; then
  echo "No se encontró la instalación esperada. No se cambió nada."; exit 1
fi
ENCONTRADO=0
for i in 0 1 2 3 4 5; do
  VALOR=$(/usr/libexec/PlistBuddy -c "Print :ProgramArguments:$i" "$PLIST" 2>/dev/null || true)
  if [ "$VALOR" = "$SERVIDOR" ]; then ENCONTRADO=1; fi
done
PID_PUERTO=$(lsof -nP -iTCP:8787 -sTCP:LISTEN -t | head -1 || true)
PID_SERVICIO=$(launchctl list | awk '$3=="com.aura.servidor" {print $1}')
if [ "$ENCONTRADO" != 1 ] || [ -z "$PID_PUERTO" ] || [ "$PID_PUERTO" != "$PID_SERVICIO" ]; then
  echo "No pude confirmar el servicio activo. No se cambió nada."; exit 1
fi
ACTUAL=$(shasum -a 256 "$SERVIDOR" | awk '{print $1}')
if [ "$ACTUAL" != "$ESPERADO_ANTERIOR" ]; then
  echo "La versión instalada es diferente. No se cambió nada."
  echo "Huella actual: $ACTUAL"; exit 1
fi
TEMP=$(mktemp "$HOME/aura-servidor/servidor-nuevo.XXXXXX")
trap 'rm -f "$TEMP"' EXIT
curl -fsSL "https://raw.githubusercontent.com/Agus-12/musica-libre/$REVISION/servidor-casa/servidor.js" -o "$TEMP"
DESCARGADO=$(shasum -a 256 "$TEMP" | awk '{print $1}')
if [ "$DESCARGADO" != "$ESPERADO_NUEVO" ]; then echo "La descarga no pasó la comprobación. No se cambió nada."; exit 1; fi
/usr/local/bin/node --check < "$TEMP"
cp "$SERVIDOR" "$SERVIDOR.respaldo-$(date +%Y%m%d-%H%M%S)"
mv "$TEMP" "$SERVIDOR"
if launchctl kickstart -k "$SERVICIO"; then
  echo "Archivo actualizado, respaldo guardado y servicio reiniciado."
else
  echo "Archivo actualizado y respaldo guardado, pero el servicio no se pudo reiniciar."; exit 1
fi
