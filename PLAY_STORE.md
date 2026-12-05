# Publicar MusicV en Google Play

## Lo que tienes que hacer tú
1. Crear la cuenta de desarrollador en https://play.google.com/console (pago único y verificación de identidad).
2. Con cuenta personal nueva: prueba cerrada con **12 personas** inscritas **14 días seguidos** antes de pedir producción.
   https://support.google.com/googleplay/android-developer/answer/14151465
3. Completar los formularios: seguridad de los datos, clasificación de contenido, público objetivo y
   servicio en primer plano (reproducción multimedia).
4. Publicar la política de privacidad (PRIVACIDAD.md con tu nombre y correo) en una dirección web.

## Llave de firma
El archivo para Play es un `.aab` firmado. La llave NO va en el repositorio. Se guarda en
Settings > Secrets and variables > Actions con estos nombres:
`MUSICV_KEYSTORE_BASE64`, `MUSICV_STORE_PASSWORD`, `MUSICV_KEY_ALIAS`.
Con eso, la construcción genera además el artefacto **MusicV-AAB**.

## Antes de enviar
- Decidir sobre las letras de LRCLIB: no está garantizado que tengan licencia.
- Material de la ficha: icono 512x512, gráfico 1024x500, capturas del teléfono, descripción.
- Revisar que el nombre "MusicV" no esté registrado por otra persona.

Requisito de API: Android 16 (36), ya configurado.
https://support.google.com/googleplay/android-developer/answer/11926878
