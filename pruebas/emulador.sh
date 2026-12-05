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

adb install -r app/build/outputs/apk/debug/app-debug.apk || { mal "no se pudo instalar"; exit 1; }
adb shell pm grant $P android.permission.POST_NOTIFICATIONS
adb logcat -c
adb shell am start -W -n $P/.MainActivity
sleep 20
captura 1-inicio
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

adb shell input keyevent KEYCODE_MEDIA_PAUSE; sleep 3
[ "$(estado)" = "2" ] && nota "control de pausa funciona" || mal "pausa no responde (estado $(estado))"
adb shell input keyevent KEYCODE_MEDIA_PLAY; sleep 3
[ "$(estado)" = "3" ] && nota "control de reproducir funciona" || mal "play no responde (estado $(estado))"
T1=$(cancion); adb shell input keyevent KEYCODE_MEDIA_NEXT; sleep 5; T2=$(cancion)
[ "$T1" != "$T2" ] && nota "siguiente funciona: $T1 -> $T2" || mal "siguiente no cambia ($T1)"

adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard; sleep 2
adb shell cmd statusbar expand-notifications; sleep 3; captura 3-notificacion
adb shell cmd statusbar collapse
adb shell am start -n $P/.MainActivity; sleep 3; captura 4-regreso
nota "registro: $(adb logcat -d | grep -E 'MusicV *:|CONSOLE' | sed -E 's/^[0-9-]+ ([0-9:]+)\.[0-9]+ .*(MusicV *:|CONSOLE[^]]*\])/\1/' | tail -45 | cut -c1-90 | tr '\n' ';')"
nota "excepciones: $(adb logcat -d | grep -B2 -A6 'Uncaught remote exception' | head -9 | cut -c20-200 | tr '\n' ';')"
adb logcat -d | grep -E "FATAL EXCEPTION|CONSOLE.*Uncaught" | grep -v lrclib | head -5 > capturas/errores.txt
[ -s capturas/errores.txt ] && mal "errores: $(head -2 capturas/errores.txt | cut -c1-200)" || nota "sin cierres ni errores de JavaScript"
exit $FALLOS
