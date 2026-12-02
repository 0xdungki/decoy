# Mixes the demo: effects from the recorder's cues (tape ticks, the copy's late quack, stamp thud, species calls)
# over a music bed with sidechain ducking. Usage: python scripts/demo/mix.py DEMO_DIR MUSIC.mp3 OUT.mp4
import json, subprocess, sys, wave, numpy as np
D, MUSIC, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
SR = 44100
A = 'D:/Claude/longtail/web/audio/' if len(sys.argv) < 5 else sys.argv[4]
def load(p):
    return np.frombuffer(subprocess.check_output(['ffmpeg', '-v', 'error', '-i', p, '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-']), dtype=np.float32).copy()
q1, q4 = load(A + 'quack1.mp3'), load(A + 'quack4.mp3')
cues = json.load(open(f'{D}/cues.json'))
V = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f'{D}/silent.mp4']).decode())
out = np.zeros(int((V + 2) * SR), dtype=np.float32)
def put(sig, t, g=1.0):
    i = int(max(0, t) * SR); n = min(len(sig), len(out) - i); out[i:i + n] += sig[:n] * g
def lp(x, fc):
    a = np.exp(-2 * np.pi * fc / SR); y = np.zeros_like(x); s = 0.0
    for i in range(len(x)): s = (1 - a) * x[i] + a * s; y[i] = s
    return y
def rs(x, r): return np.interp(np.arange(0, len(x), r), np.arange(len(x)), x).astype(np.float32)
def echo(x, d=.19, fb=.32, n=4):
    y = np.zeros(len(x) + int(d * SR * n), dtype=np.float32); y[:len(x)] += x
    for k in range(1, n + 1): s = int(d * SR * k); y[s:s + len(x)] += lp(x, 3000) * fb ** k
    return y
t = np.arange(int(.03 * SR)) / SR; tick = (np.sin(2 * np.pi * 1900 * t) * np.exp(-t * 160)).astype(np.float32)
t2 = np.arange(int(.45 * SR)) / SR; thud = (np.sin(2 * np.pi * 58 * t2) * np.exp(-t2 * 9) + .3 * np.sin(2 * np.pi * 116 * t2) * np.exp(-t2 * 14)).astype(np.float32)
for c, n in cues:
    if n == 'tick': put(tick, c, .22)
    elif n == 'stamp': put(thud, c, .9)
    elif n == 'late': put(lp(q1, 1400), c, .55)
    elif n == 'tier-DECOY': put(echo(q4), c + .05)
    elif n == 'tier-COPYABLE': put(q1, c + .05)
    elif n == 'tier-LEAKY': x = lp(rs(q4, 1.04), 1600); put(x * (.62 + .38 * np.sin(2 * np.pi * 12 * np.arange(len(x)) / SR)), c + .05, 1.1)
    elif n == 'tier-LOSING': put(lp(lp(rs(q4, .6), 700), 700), c + .05, 1.8)
out /= max(1.0, np.abs(out).max() / .95)
with wave.open(f'{D}/fx.wav', 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((out * 32767).astype(np.int16).tobytes())
fc = (f"[1:a]atrim=0:{V},afade=t=in:d=2,afade=t=out:st={V - 4}:d=4,volume=0.5,aformat=channel_layouts=stereo[mu];"
      "[2:a]aformat=channel_layouts=stereo,asplit[f1][f2];[mu][f1]sidechaincompress=threshold=0.04:ratio=6:attack=15:release=450[du];"
      "[du][f2]amix=inputs=2:normalize=0:duration=first,loudnorm=I=-14:TP=-1.2:LRA=11[a]")
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{D}/silent.mp4', '-i', MUSIC, '-i', f'{D}/fx.wav', '-filter_complex', fc,
                '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-t', str(V), OUT], check=True)
print('ok', V)
