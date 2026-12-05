"""Crea canciones de prueba (golpes a un tempo fijo y un tono) en la carpeta indicada."""
import math
import struct
import sys
import wave

RATE = 22050


def song(path, seconds, bpm, tone):
    beat = int(RATE * 60 / bpm)
    frames = bytearray()
    for i in range(RATE * seconds):
        k = i % beat
        v = 0.6 * math.exp(-k / 700) * math.sin(2 * math.pi * 60 * k / RATE) + 0.12 * math.sin(2 * math.pi * tone * i / RATE)
        frames += struct.pack('<h', int(max(-1, min(1, v)) * 30000))
    with wave.open(path, 'wb') as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(RATE)
        out.writeframes(bytes(frames))


folder = sys.argv[1]
for name, seconds, bpm, tone in [('Alfa Uno', 48, 120, 220), ('Beta Dos', 50, 124, 330), ('Gamma Tres', 52, 118, 262), ('Delta Nueva', 45, 122, 294)]:
    song(f'{folder}/{name}.wav', seconds, bpm, tone)
