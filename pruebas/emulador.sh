#!/usr/bin/env bash
# Instala el APK final y comprueba: permiso, biblioteca, segundo plano, controles, descargas nuevas y DJ.
P=com.musicv.app
mkdir -p capturas /tmp/mus
FALLOS=0
nota() { echo "::notice title=prueba::$*"; }
mal() { echo "::error title=prueba::$*"; FALLOS=1; }
sesion() { adb shell dumpsys media_session | grep -A14 "$P/" ; }
estado() { sesion | grep -o "state=PlaybackState {state=[^,]*" | head -1 | sed 's/.*state=//' | grep -o "[0-9]\+" | tail -1; }
cancion() { sesion | grep -o "description=.*" | head -1 | cut -c13-60; }
posicion() { sesion | grep -o "position=[0-9]*" | head -1 | cut -d= -f2; }
captura() { adb exec-out screencap -p > "capturas/$1.png"; }
registro() { adb logcat -d | grep -c "MusicV *: $1"; }
volcado() { rm -f capturas/ui.xml; adb shell rm -f /sdcard/ui.xml; adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb pull /sdcard/ui.xml capturas/ui.xml >/dev/null 2>&1; [ -f capturas/ui.xml ]; }
quitar_avisos() { # cierra avisos del sistema que tapan la app (el emulador de CI es lento y a veces muestra «no responde»)
  for t in "Wait" "Got it"; do XY=$(python3 pruebas/boton.py capturas/ui.xml "text=\"$t\""); [ -n "$XY" ] && { adb shell input tap $XY; sleep 2; }; done
}
tocar() { # etiqueta: toca el elemento cuyo texto la contiene
  for i in 1 2 3 4 5 6; do volcado && quitar_avisos; volcado && XY=$(python3 pruebas/boton.py capturas/ui.xml "$1") && [ -n "$XY" ] && { adb shell input tap $XY; return 0; }; sleep 5; done
  nota "en pantalla: $(grep -oE '(text|content-desc)="[^"]+"' capturas/ui.xml 2>/dev/null | head -30 | tr '\n' ' ' | cut -c1-700)"; return 1
}
copiar() { adb push "/tmp/mus/$1.wav" "/sdcard/Music/$1.wav" >/dev/null && adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d "file:///sdcard/Music/$(printf '%s' "$1" | sed 's/ /%20/g').wav" >/dev/null; }

python3 pruebas/canciones.py /tmp/mus
adb shell settings put global hide_error_dialogs 1
sleep 90
adb install -r MusicV.apk || { mal "no se pudo instalar"; exit 1; }
adb logcat -c
for c in "Alfa Uno" "Beta Dos" "Gamma Tres"; do copiar "$c"; done
adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1
adb shell am start -W -n $P/.MainActivity >/dev/null
sleep 12
adb shell dumpsys activity activities | grep -m1 ResumedActivity | grep -q com.musicv.app || { nota "la app no estaba al frente; se vuelve a abrir"; adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 10; }
volcado && quitar_avisos; adb shell dumpsys activity activities | grep -m1 ResumedActivity | grep -q com.musicv.app || adb shell am start -n $P/.MainActivity >/dev/null; sleep 4
captura 0-perfil
volcado && nota "textos: $(grep -oE ' text="[^"]+"' capturas/ui.xml | sed 's/ text=//' | tr '\n' ' ' | tail -c 1500)"
adb root >/dev/null 2>&1; sleep 3
adb shell 'f=$(ls /data/anr/anr_* | tail -1); awk "/^\"main\"/{p=1} p{print} /^$/{if(p)exit}" $f | head -40' 2>&1 | cut -c1-170 | sed 's/^/anr| /' | tr '\n' '~' | fold -w 900 | while read -r l; do nota "anr: $l"; done
adb logcat -b crash -d | tail -25 | cut -c1-230 | while read -r l; do nota "crash: $l"; done
adb logcat -d | grep -E "Force finishing|Process com.musicv|has died|ANR|am_crash|am_proc_died|Fatal signal|Abort message" | cut -c1-230 | tail -8 | while read -r l; do nota "muerte: $l"; done
adb logcat -d | grep -E 'CONSOLE' | grep -v "gate:" | tail -8 | cut -c1-250 | while read -r l; do nota "consola: $l"; done
nota "actividad: $(adb shell dumpsys activity activities | grep -m1 -E 'ResumedActivity' | cut -c1-160)"
adb logcat -d | grep -E -A14 'FATAL EXCEPTION' | head -30 | cut -c1-200 | while read -r l; do nota "fatal: $l"; done
adb logcat -d | grep -B14 'Force finishing activity com.musicv' | grep -v uiautomator | cut -c1-230 | while read -r l; do nota "antes: $l"; done
adb logcat -d | grep -E 'MusicV|chromium.*(ERROR|Uncaught)|Force finishing|has died|Process com.musicv' | grep -v uiautomator | tail -12 | cut -c1-220 | while read -r l; do nota "log: $l"; done
campo() { # texto: toca el primer campo del perfil y escribe
  XY=""
  for i in 1 2 3 4; do volcado && quitar_avisos; volcado && XY=$(python3 pruebas/campos.py capturas/ui.xml); [ -n "$XY" ] && break; sleep 4; done
  if [ -z "$XY" ]; then # respaldo: el primer campo queda hacia el 45 % de la altura
    read -r W H < <(adb shell wm size | grep -oE '[0-9]+x[0-9]+' | tail -1 | tr x ' '); XY="$((W/2)) $((H*45/100))"; nota "campo por posición aproximada: $XY"
  fi
  adb shell input tap $XY; sleep 1; adb shell input text "$1"; sleep 1
}
campo Tester && for v in test@musicv.app Clave1234 Clave1234; do adb shell input keyevent KEYCODE_TAB; sleep 1; adb shell input text "$v"; sleep 1; done || mal "no se pudo llenar el perfil"
captura 0b-perfil-lleno
adb shell input keyevent KEYCODE_ENTER; sleep 4
captura 0c-permiso-previo
tocar 'Permitir acceso' && nota "después del perfil aparece la pantalla de permiso" || mal "no apareció la pantalla de permiso tras crear el perfil"
sleep 3
adb shell dumpsys window | grep -q "GrantPermissionsActivity" && nota "Android pide el permiso" || mal "no apareció la petición de permiso"
tocar 'text="Allow"' || mal "no se pudo aceptar el permiso"
sleep 3; tocar 'text="Allow"' >/dev/null 2>&1; sleep 8
captura 1-inicio
[ "$(registro 'biblioteca 3')" -gt 0 ] && nota "lee las 3 canciones del teléfono" || mal "biblioteca: $(adb logcat -d | grep 'MusicV' | tail -5 | cut -c30-200 | tr '\n' ';')"

tocar 'Reproducir o pausar' || { mal "no se encontró el botón de reproducir"; adb logcat -d | grep -iE 'chromium|FATAL|MusicV' | tail -8 | cut -c1-200 | while read -r l; do nota "$l"; done; exit 1; }
sleep 3
[ "$(estado)" = "3" ] && nota "reproduce: $(cancion)" || mal "no reproduce (estado $(estado))"
adb shell input keyevent KEYCODE_HOME; adb shell input keyevent KEYCODE_SLEEP
sleep 25
adb shell cmd media_session dispatch pause; sleep 3
POS=$(posicion)
[ "$(estado)" = "2" ] && [ "${POS:-0}" -ge 24000 ] && nota "segundo plano con pantalla apagada: avanzó hasta ${POS} ms" || mal "segundo plano: estado $(estado), posición ${POS}"
adb shell dumpsys notification --noredact | grep -q "pkg=$P" && nota "notificación presente" || mal "sin notificación"
prueba() { adb shell cmd media_session dispatch $1; sleep 4; [ "$(estado)" = "$2" ] && nota "control $1 funciona ($(cancion))" || mal "control $1 (estado $(estado))"; }
prueba play 3
T1=$(cancion); prueba next 3; T2=$(cancion); [ "$T1" != "$T2" ] || mal "siguiente no cambió de canción"
prueba previous 3
# las canciones se terminan solas: debe pasar a otra con la pantalla apagada
T1=$(cancion); sleep 60; T2=$(cancion)
[ "$(estado)" = "3" ] && [ "$T1" != "$T2" ] && nota "pasa sola a la siguiente: $T1 -> $T2" || mal "no pasó a la siguiente ($T1 / $T2, estado $(estado))"

adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard; sleep 2
adb shell am start -n $P/.MainActivity >/dev/null; sleep 4
copiar "Delta Nueva"; sleep 10
[ "$(registro 'biblioteca 4')" -gt 0 ] && nota "una canción nueva aparece sola" || mal "no apareció la canción nueva"

tocar 'Menú lateral' && sleep 2 && tocar 'DJ Music Mix' && sleep 2 && tocar 'DJ con IA' || mal "no se pudo abrir el DJ"
captura 2-dj
sleep 75
captura 3-dj
[ "$(registro 'mezcla ')" -gt 0 ] && [ "$(estado)" = "3" ] && nota "DJ con IA mezcló: $(adb logcat -d | grep 'MusicV *: mezcla' | tail -1 | sed 's/.*: mezcla/mezcla/')" || mal "el DJ no mezcló (estado $(estado))"
nota "voz: $(adb logcat -d | grep 'MusicV *: voz' | tail -1 | sed 's/.*: voz//')"
[ "$(registro 'dice ')" = "1" ] && nota "el DJ habló una sola vez" || mal "el DJ habló $(registro 'dice ') veces (debía ser 1)"

adb logcat -d | grep -E "FATAL EXCEPTION|CONSOLE.*Uncaught|ANR in $P|MusicV *: (error|orden inv|no se pudo)" | head -5 > capturas/errores.txt
[ -s capturas/errores.txt ] && mal "errores: $(cut -c20-260 capturas/errores.txt | tr '\n' ';')" || nota "sin cierres, bloqueos ni errores"
adb shell cmd statusbar expand-notifications; sleep 4; captura 4-notificacion
exit $FALLOS
