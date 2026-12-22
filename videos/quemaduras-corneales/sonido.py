"""Sintetiza ambiente y efectos atados a tiempos.json, y mezcla con la voz -> audio/mezcla.wav"""
import json, pathlib, subprocess, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, resample_poly
A = pathlib.Path(__file__).parent/"audio"; SR = 48000
tm = json.loads((A/"tiempos.json").read_text()); sc = {s["id"]: s for s in tm["scenes"]}
n = int(tm["dur"]*SR); t = np.arange(n)/SR; rng = np.random.default_rng(7)
L = lambda i, k, p=0: sc[i]["lines"][k]["a"] + p*(sc[i]["lines"][k]["b"]-sc[i]["lines"][k]["a"])
bp = lambda x, lo, hi: sosfilt(butter(2, [lo, hi], "band", fs=SR, output="sos"), x)
env = lambda ks: np.interp(t, *zip(*ks))
land = L("epitelio", 0)-.15; rb = sc["rebobina"]["t"]; ag = sc["agua"]["t"]; wet = L("agua", 0, .8); gr = sc["grados"]["t"]; ci = sc["cierre"]["t"]
# altura en semitonos: baja con la profundidad, sube al rebobinar
semi = env([(0, 0), (land, 0), (sc["acido"]["t"], -2), (sc["estroma"]["t"], -3), (sc["endotelio"]["t"], -7), (rb, -10), (ag, 2), (gr, 2), (gr+2, 0), (sc["luz"]["t"], 0), (sc["luz"]["t"]+1.5, -3), (ci-.3, -3), (ci+1, 2), (tm["dur"], 2)])
pad = np.zeros((n, 2))
for k, (st, g) in enumerate([(0, 1), (7, .7), (12, .45), (14, .35), (19, .22)]):
    for ch in (0, 1):
        f = 110*2**((semi+st)/12)*(1+(ch-.5)*.004); ph = 2*np.pi*np.cumsum(f)/SR
        pad[:, ch] += g*(np.sin(ph)+.25*np.sin(2*ph))*(.75+.25*np.sin(2*np.pi*(.07+.03*k)*t+k+ch))
pad *= (.05*env([(0, 0), (1.5, 1), (tm["dur"]-2.5, 1), (tm["dur"], 0)]))[:, None]
fx = np.zeros((n, 2))
def put(at, x, g=1, pan=0):
    i = int(at*SR); x = x[:max(0, n-i)]; fx[i:i+len(x)] += np.stack([x*(1-pan)*g, x*(1+pan)*g], 1)
def plop(f0, d=.5):
    q = np.arange(int(d*SR))/SR; return np.sin(2*np.pi*np.cumsum(f0*(1+1.2*np.exp(-q*30)))/SR)*np.exp(-q*9)*np.minimum(1, q*400)
def fizz(d):
    m = int(d*SR); x = np.zeros(m); idx = rng.integers(0, m, int(d*45)); x[idx] = rng.uniform(.3, 1, len(idx)); return bp(x, 1800, 6500)*np.hanning(m)*6
for at, f in [(land, 90), (L("agua", 0, .55), 120), (L("acido", 0, .3), 105)]: put(at, plop(f), .4)
put(land, fizz(sc["acido"]["t"]-land), .5); put(L("estroma", 2), fizz(sc["estroma"]["end"]-L("estroma", 2)), .35)
m = int((ag-rb)*SR); q = np.linspace(0, 1, m); put(rb, bp(rng.normal(size=m), 400, 5000)*q**2*np.minimum(1, (1-q)*12), .16)
w = bp(rng.normal(size=n), 500, 7000)*.55+bp(rng.normal(size=n), 150, 700)
wa = env([(0, 0), (wet, 0), (wet+.6, 1), (L("agua", 1), .5), (gr-.6, .45), (gr+.4, 0), (L("cierre", 2)-.1, 0), (L("cierre", 2)+.3, .7), (L("cierre", 3), .5), (L("cierre", 3)+.5, 0), (tm["dur"], 0)])
fx += (w*wa*.045)[:, None]
for i in range(12): put(L("luz", 2)+.2+i*(L("luz", 2, 1)-L("luz", 2))/12, plop(900, .08), .06, (-1)**i*.4)
for k in (1, 2, 3): put(L("cierre", k), plop(70, .6), .32)
v, vs = sf.read(A/"voz.wav"); v = resample_poly(v, SR, vs)[:n]; v = np.pad(v, (0, n-len(v)))
v = sosfilt(butter(2, 75, "high", fs=SR, output="sos"), v)
e = np.sqrt(np.convolve(v**2, np.ones(4800)/4800, "same")); duck = 1-.45*np.clip(e/.05, 0, 1)
sf.write(A/"pre.wav", (pad+fx)*duck[:, None]+v[:, None]*.8, SR, subtype="FLOAT")
f = "loudnorm=I=-15:TP=-1.5:LRA=9"
r = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(A/"pre.wav"), "-af", f+":print_format=json", "-f", "null", "-"], capture_output=True, text=True, check=True).stderr
j = json.loads(r[r.rindex("{"):])
f += f":measured_I={j['input_i']}:measured_TP={j['input_tp']}:measured_LRA={j['input_lra']}:measured_thresh={j['input_thresh']}:offset={j['target_offset']}:linear=true"
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(A/"pre.wav"), "-af", f, "-ar", "48000", str(A/"mezcla.wav")], check=True); (A/"pre.wav").unlink()
