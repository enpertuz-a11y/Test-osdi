"""Genera la narración con un TTS local (Kokoro vía sherpa-onnx<1.13) y tiempos.json.
Uso: python voz.py <carpeta kokoro-multi-lang-v1_0> [salida_dir] [id_voz: 28 Dora, 29 Alex]"""
import json, sys, pathlib, numpy as np, sherpa_onnx as s, soundfile as sf
here = pathlib.Path(__file__).parent
d = pathlib.Path(sys.argv[1]); out = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else here / "audio"
SID = int(sys.argv[3]) if len(sys.argv) > 3 else 28
tts = s.OfflineTts(s.OfflineTtsConfig(model=s.OfflineTtsModelConfig(
    kokoro=s.OfflineTtsKokoroModelConfig(model=str(d/"model.onnx"), voices=str(d/"voices.bin"), tokens=str(d/"tokens.txt"),
                                         data_dir=str(d/"espeak-ng-data"), lang="es-419"), num_threads=2)))
PRE, LINE_GAP, TAIL = 0.7, 0.32, 3.2
buf, scenes, t, sr = [], [], 0.0, tts.sample_rate
def add(x):
    global t
    buf.append(x.astype(np.float32)); t += len(x) / sr
add(np.zeros(int(PRE * sr)))
for sc in json.loads((here/"guion.json").read_text()):
    if scenes: add(np.zeros(int(sc["gap"] * sr)))
    item = {"id": sc["id"], "t": t, "lines": []}
    for i, l in enumerate(sc["lines"]):
        if i: add(np.zeros(int(LINE_GAP * sr)))
        a = np.array(tts.generate(l, sid=SID, speed=1.0).samples)
        on = np.where(np.abs(a) > 0.01)[0]
        a = a[max(0, on[0] - 400): on[-1] + 1200]
        t0 = t; add(a)
        item["lines"].append({"text": l.replace("pe hache", "pH"), "a": round(t0, 3), "b": round(t, 3)})
    item["t"] = round(item["t"], 3); item["end"] = round(t, 3); scenes.append(item)
add(np.zeros(int(TAIL * sr)))
x = np.concatenate(buf); out.mkdir(exist_ok=True, parents=True)
sf.write(out/"voz.wav", x / np.abs(x).max() * 0.9, sr)
(out/"tiempos.json").write_text(json.dumps({"dur": round(t, 3), "scenes": scenes}, ensure_ascii=False, indent=1))
print("dur", t, [(q["id"], q["t"]) for q in scenes])
