# Pip y la estrella

Corto 3D de 30 s (1080p, 24 fps), generado por completo con código.

- `acting.py`: guion, actuación y cámara en función del tiempo
- `build.py`: escena en Blender (`bpy`) y render con Cycles
- `sky.py`: cielo analítico; `post.py`: composición, color y título
- `sound.py`: música y efectos sintetizados

Requisitos: Python 3.13, `pip install bpy scipy pillow OpenEXR`, ffmpeg y la fuente
[Fredoka](https://fonts.google.com/specimen/Fredoka) (OFL) guardada como `title.ttf`.

```bash
python build.py final 1280 720 5 0:720:1   # unas 3 h en 4 núcleos; se puede reanudar
python post.py final png
python sound.py music.wav 1.5
ffmpeg -framerate 24 -i png/%04d.png -i music.wav -c:v libx264 -crf 20 -pix_fmt yuv420p -c:a aac -shortest pip.mp4
```
