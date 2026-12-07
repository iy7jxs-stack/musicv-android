"""Centro del campo de texto número N (desde 0) del volcado de uiautomator."""
import re
import sys

campos = [n for n in re.findall(r'<node [^>]*>', open(sys.argv[1], encoding='utf-8').read()) if 'android.widget.EditText' in n]
n = int(sys.argv[2])
if n < len(campos):
    a, b, c, d = map(int, re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', campos[n]).groups())
    print((a + c) // 2, (b + d) // 2)
