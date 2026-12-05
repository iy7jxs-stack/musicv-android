#!/usr/bin/env bash
# Instala MusicV, reproduce, la manda a segundo plano y comprueba sesión y notificación.
P=com.musicv.app
mkdir -p capturas
FALLOS=0
nota() { echo "::notice title=prueba::$*"; }
mal() { echo "::error title=prueba::$*"; FALLOS=1; }
sesion() { adb shell dumpsys media_session | grep -A14 "$P/" ; }
estado() { sesion | grep -o "state=PlaybackState {state=[^,]*" | head -1 | sed 's/.*state=//' | grep -o "[0-9]\+" | tail -1; }
cancion() { sesion | grep -o "description=.*" | head -1 | cut -c13-80; }
posicion() { sesion | grep -o "position=[0-9]*" | head -1 | cut -d= -f2; }
captura() { adb exec-out screencap -p > "capturas/$1.png"; }

# El emulador recién encendido va muy lento: se le deja asentarse y se ocultan sus avisos
adb shell settings put global hide_error_dialogs 1
sleep 90
adb install -r app/build/outputs/apk/debug/app-debug.apk || { mal "no se pudo instalar"; exit 1; }
adb shell pm grant $P android.permission.POST_NOTIFICATIONS
adb logcat -c
adb shell am start -W -n $P/.MainActivity
sleep 20
captura 1-inicio
anr() {
  adb logcat -d | grep -q "ANR in $P" || return 1
  nota "ANR: $(adb logcat -d | grep -A22 "ANR in $P" | sed -E 's/^.*ActivityManager: //' | tr '\n' ';' | cut -c1-1400)"
  nota "hilo principal: $(adb shell 'su 0 sh -c "cat /data/anr/anr_* 2>/dev/null"' | grep -m1 -A28 '"main" ' | grep -E 'main|at |native:' | head -22 | sed 's/^ *//' | tr '\n' ';' | cut -c1-1500)"
}
if anr; then nota "la app mostró 'no responde' al abrir"; B=""; adb shell uiautomator dump /sdcard/a.xml >/dev/null 2>&1; adb pull /sdcard/a.xml capturas/a.xml >/dev/null 2>&1; B=$(python3 pruebas/boton.py capturas/a.xml 'text="Wait"'); [ -n "$B" ] && adb shell input tap $B; sleep 20; fi

XY=""
for intento in 1 2 3 4; do
  adb shell rm -f /sdcard/ui.xml
  SALIDA=$(adb shell uiautomator dump /sdcard/ui.xml 2>&1)
  adb pull /sdcard/ui.xml capturas/ui.xml >/dev/null 2>&1
  [ -f capturas/ui.xml ] && XY=$(python3 pruebas/boton.py capturas/ui.xml "Reproducir o pausar")
  [ -n "$XY" ] && break
  sleep 10
done
if [ -z "$XY" ]; then
  nota "volcado: $SALIDA"
  nota "ventana: $(adb shell dumpsys window | grep -m2 -E 'mCurrentFocus|mFocusedApp' | tr '\n' ' ')"
  [ -f capturas/ui.xml ] && nota "textos: $(grep -oE '(text|content-desc)="[^"]+"' capturas/ui.xml | head -40 | tr '\n' ' ' | cut -c1-900)"
  nota "log: $(adb logcat -d | grep -E 'chromium|FATAL|AndroidRuntime|com.musicv' | grep -iE 'error|exception|console|fatal' | head -8 | cut -c1-220 | tr '\n' ' ')"
  mal "no se encontró el botón de reproducir"; exit 1
fi
adb shell input tap $XY
sleep 6
captura 2-sonando
[ "$(estado)" = "3" ] && nota "reproduce: $(cancion)" || mal "no reproduce (estado $(estado))"

adb shell input keyevent KEYCODE_HOME
sleep 3
A=$(posicion)
adb shell input keyevent KEYCODE_SLEEP
sleep 60
adb shell dumpsys media_session > capturas/sesion.txt
[ "$(estado)" = "3" ] && nota "tras 60 s con pantalla apagada sigue sonando: posición $A -> $(posicion), $(cancion)" || mal "se detuvo en segundo plano (estado $(estado))"
adb shell dumpsys audio | grep -q "state:started" && nota "el sistema registra audio activo" || mal "no hay audio activo"
adb shell dumpsys notification --noredact | grep -q "pkg=$P" && nota "notificación presente" || mal "sin notificación"

ordenes() { adb logcat -d | grep -c "MusicV *: orden $1"; }
prueba() { # comando del sistema, orden esperada, estado esperado, nombre
  N=$(ordenes $2); adb shell cmd media_session dispatch $1; sleep 4
  if [ "$(ordenes $2)" -gt "$N" ] && [ "$(estado)" = "$3" ]; then nota "control $4 funciona ($(cancion))"; else mal "control $4 no responde (órdenes $N->$(ordenes $2), estado $(estado))"; fi
}
prueba pause pause 2 pausa
prueba play play 3 reproducir
prueba next next 3 siguiente
prueba previous prev 3 anterior

adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard; sleep 2
adb shell cmd statusbar expand-notifications; sleep 4; captura 3-notificacion
# Toca el botón real de la tarjeta multimedia
rm -f capturas/ui.xml
for i in 1 2 3; do adb shell uiautomator dump /sdcard/n.xml >/dev/null 2>&1 && adb pull /sdcard/n.xml capturas/ui.xml >/dev/null 2>&1; [ -f capturas/ui.xml ] && break; sleep 5; done
B=""
for etiqueta in 'content-desc="Pause"' 'content-desc="Pausar"'; do [ -z "$B" ] && [ -f capturas/ui.xml ] && B=$(python3 pruebas/boton.py capturas/ui.xml "$etiqueta"); done
if [ -n "$B" ]; then
  N=$(ordenes ""); adb shell input tap $B; sleep 4
  [ "$(estado)" = "2" ] && [ "$(ordenes "")" -gt "$N" ] && nota "botón Pausa tocado en la notificación: funciona" || mal "el botón de la notificación no pausó (estado $(estado))"
else
  nota "no pude localizar el botón en la notificación: $(grep -oE 'content-desc="[^"]+"' capturas/ui.xml 2>/dev/null | head -25 | tr '\n' ' ')"
fi
adb shell cmd statusbar collapse
adb shell am start -n $P/.MainActivity; sleep 3; captura 4-regreso
adb logcat -d | grep -E "FATAL EXCEPTION|CONSOLE.*Uncaught" | grep -v lrclib | head -5 > capturas/errores.txt
[ -s capturas/errores.txt ] && mal "errores: $(head -2 capturas/errores.txt | cut -c1-200)" || nota "sin cierres ni errores de JavaScript"
anr && mal "hubo avisos de la app sin responder"
exit $FALLOS
