# El descenso: quemaduras corneales

Video vertical (1080×1920, 30 fps, 2:24) generado por código: `quemaduras-corneales.mp4`.

- `guion.json`: narración · `voz.py`: voz local (Kokoro, voz Dora) y tiempos · `sonido.py`: ambiente y mezcla
- `corte.js`, `ojo.js`, `film.js`: animación, función pura de `t` · `render.cjs`: render

Regenerar (modelo `kokoro-multi-lang-v1_0` de las releases `tts-models` de k2-fsa/sherpa-onnx):

    pip install "sherpa-onnx<1.13" soundfile numpy scipy
    python voz.py <carpeta del modelo> && python sonido.py && node render.cjs quemaduras-corneales.mp4

Fuente principal: Soleimani y Naderan, 2020, doi.org/10.2147/OPTH.S235873. Video educativo; no sustituye la atención médica.
