"""Devuelve el centro del elemento cuyo texto contiene la etiqueta, según el volcado de uiautomator."""
import re
import sys

for node in re.findall(r'<node [^>]*>', open(sys.argv[1], encoding='utf-8').read()):
    if sys.argv[2] in node:
        a, b, c, d = map(int, re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node).groups())
        if c > a and d > b:
            print((a + c) // 2, (b + d) // 2)
            break
