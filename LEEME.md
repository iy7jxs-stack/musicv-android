# MusicV para Android · 0.5.0

## Cómo obtener el APK (sin instalar programas)
1. Crea una cuenta gratis en https://github.com
2. Pulsa **New repository**, ponle `musicv-android` y créalo.
3. Pulsa **uploading an existing file** y arrastra TODO lo que está dentro de esta carpeta
   (incluida la carpeta `.github`). Pulsa **Commit changes**.
4. Abre la pestaña **Actions**, entra en **Construir APK** y espera a que salga el check verde.
5. Abajo, en **Artifacts**, descarga **MusicV-APK**. Dentro está `MusicV.apk`.

Si sale una X roja, abre el paso que falló y copia el mensaje de error.

## Instalar en el celular
1. Pasa `MusicV.apk` al teléfono (o descárgalo directamente desde el teléfono).
2. Ábrelo. Android pedirá permitir "instalar apps desconocidas" para la app desde la que lo abres.
3. Instalar.

Es un APK de prueba (firma de depuración), no para Google Play. Para instalar una versión
nueva construida así, desinstala antes la anterior (se borran los datos de la app).

## Alternativa
Abrir esta carpeta con Android Studio y usar Build > Build APK(s).

## Qué incluye
Basada en tu MusicV PC 0.4.2: menú lateral, 6 apariencias, letra continua, DJ Music Mix (con IA),
temporizador, Mi música, registro local. Navegación inferior: Inicio, Buscar, Biblioteca, Perfil.

## Internet
Solo para buscar letras en LRCLIB (envía título y artista de la canción) y abrir enlaces externos.

## Falta
Controles en la notificación y pantalla bloqueada, cuentas en internet, planes FREE/PLUS,
música en línea, firma para Google Play.
