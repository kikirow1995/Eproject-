# How the four films were made

The films on the creator's Films page are `public/films/<film>/film.mp4`. Everything in them was made by the code in this folder: the buildings come out of the app itself, the takes are the app really being used, and the rooms and streets, the music, the sounds and the voice are all made by code. Nobody real is in them, and neither is any real company, address or number.

| Film | For | Says |
| --- | --- | --- |
| `home` | customers at home | Your home, made clear |
| `trade` | electricians and engineers | Draw it once |
| `site` | site developers | Walk it before you build it |
| `work` | commercial customers | Know your building |

You only need any of this to change a film. The app doesn't use it.

## What to change for what

- **The words**: `make/words.py`. When each line is said: `make/<film>_said.py`.
- **What is on the screen, and when**: `make/<film>_film.py`.
- **The music and sounds**: `make/<film>_sound.py`, played by `make/snd.py`.
- **What the app is shown doing**: `takes/`. The made-up house, site and offices it is shown doing it in: `world/`.
- **The rooms and streets**: `scenes/`.
- **The pictures, captions and link picture beside a film**: `make/web.py`.
- **A new voice**: put another reading of each line where `make/voice.py` puts them (`say/<film>/<line>.wav`), then carry on from `timing.py`.

## What it needs

A computer with Linux, node, ffmpeg and room for about 10 GB. No graphics card is needed, but the scenes then take some hours to draw. Everything it makes goes in one folder of your choosing, outside the app:

```bash
export FILMS=$HOME/films-work        # every script here asks for this
mkdir -p $FILMS && cp -r films/between/. $FILMS/
apt-get install fluidsynth fluid-soundfont-gm musescore-general-soundfont poppler-utils
uv venv --python 3.13 $FILMS/py
VIRTUAL_ENV=$FILMS/py uv pip install numpy scipy numba soundfile soxr pyloudnorm pillow skia-python opencv-python-headless pedalboard mido OpenEXR opencolorio onnx kokoro-onnx misaki num2words spacy phonemizer-fork espeakng-loader
uv venv --python 3.13 $FILMS/blender
VIRTUAL_ENV=$FILMS/blender uv pip install bpy==5.3.1 scipy pillow
```

- **The voice**: `kokoro-v1.0.onnx` and `voices-v1.0.bin` from the kokoro-onnx project's releases go in `$FILMS/voice/`, and spaCy's `en_core_web_sm` is installed into `$FILMS/py`. `kokoro-timed.onnx` is the same model that also says how long each sound is: add `/encoder/Clip_output_0` to its outputs with `onnx`.
- **The lettering**: Inter 4.1 from github.com/rsms/inter; its `InterDisplay-*.ttf` files go in `$FILMS/fonts/inter/`.
- **To check what is said** (`hear.py`, `mixhear.py`): `sherpa-onnx` and its `sherpa-onnx-whisper-small.en` model, in `$FILMS/judge/asr/`.

## The order

1. **The app to film.** `bash films/up.sh` starts a copy of the app with the films' buildings in place of its two examples, on port 5194. The takes with people signed in also need a copy with accounts, on port 5197: give it `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` of a **test** copy of the account system (never the live one), and in `$FILMS/people.json` the sign-ins of its made-up people. `bash films/up.sh stop` ends both.
2. **The buildings.** `node films/takes/buildings.mjs house`, then `site` and `office`. `python films/world/drawing.py` draws the plan that is traced over.
3. **Surfaces.** `python films/make/tex.py` and `tex2.py`.
4. **The paperwork and the board.** `node films/takes/papers.mjs`, `bash films/takes/pictures.sh board`, `scenes/board.py`, then `pictures.sh photo`.
5. **The voice.** `voice.py all`, `timing.py`, and `hear.py` to check it.
6. **The scenes.** `bash films/scenes/all.sh`. Add `look` to any one of them to see a few moments of it quickly.
7. **The takes.** `bash films/takes/all.sh`, then `pictures.sh pages`. Add `look` to any one of them for a rough quick go.
8. **The sound.** `python films/make/<film>_sound.py`, then `mixhear.py <film>`: every line has to be understood over the music.
9. **The film.** `python films/make/<film>_film.py looks 12.5 30` draws single moments. `bash films/make/make.sh <film>` draws all of it and puts the sound on. It comes out just under 16 MB, which is what every phone and WhatsApp will take as a film.
10. **Into the app.** `python films/make/web.py <film>`, then `bash films/put.sh <film>`. If its length has changed, change `long` in `src/films/films.ts` as well: a test says so.

`between/` holds the small pieces that join these steps: the way the camera goes in each shot, when every word is said, which lines of a building are drawn as light, and where each breaker is in the photograph.

## Whose work it stands on

The voice is Kokoro (Apache 2.0). The lettering is Inter (SIL Open Font Licence, kept beside the films). The instruments are FluidR3 and MuseScore General (MIT). The scenes are drawn with Blender. All of them may be used in films like these.
