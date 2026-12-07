"""Centro del primer campo de texto de la pantalla de perfil.
WebView no expone los campos vacíos al volcado de uiautomator, así que se calcula desde el texto de arriba
(«Antes de entrar…») y el botón «Crear perfil» (50 px CSS de alto, que da la escala). El primer campo empieza 10 px CSS debajo del texto."""
import re
import sys

nodos = re.findall(r'<node [^>]*>', open(sys.argv[1], encoding='utf-8').read())
def caja(texto):
    for n in nodos:
        if texto in n:
            a, b, c, d = map(int, re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n).groups())
            if c > a and d > b:
                return a, b, c, d
sub, boton = caja('text="Antes de entrar'), caja('text="Crear perfil"')
if sub and boton:
    escala = (boton[3] - boton[1]) / 50
    print((boton[0] + boton[2]) // 2, int(sub[3] + escala * 34))
