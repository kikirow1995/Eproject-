# How the four films were made

Each film under **Films and builds** is in `public/films/<film>/` twice: `best.mp4`, which the app and the film's own page play, and `film.mp4`, smaller, which is the one that is sent and what any phone or browser too old for the other is given. Everything in them was made by the code in this folder: the buildings come out of the app itself, the takes are the app really being used, and the rooms and streets, the music, the sounds and the voice are all made by code. Nobody real is in them, and neither is any real company, address or number.

| Film | For | Says |
| --- | --- | --- |
| `home` | customers at home | Your home, made clear |
| `trade` | electricians and engineers | Draw it once |
| `site` | site developers | Walk it before you build it |
| `work` | commercial customers | Know your building |

You only need any of this to change a film. The app doesn't use it.

## What to change for what

- **The words**: `make/words.py`. A `|` in a line is where a breath is taken. When each part of a line is said: `make/<film>_said.py`; `python make/spoken.py <film>` lists them, with the pause after each.
- **What is on the screen, and when**: `make/<film>_film.py`.
- **The music and sounds**: `make/<film>_sound.py`, played by `make/snd.py`. The first three films take their effects from `make/soft.py`, which has no noise in it: what goes with the light in the cables is played, not hissed. The fourth keeps the ones in `snd.py`.
- **What the app is shown doing**: `takes/`. The made-up house, site and offices it is shown doing it in: `world/`. The finished build under each film in the app is not one of those: it is in `src/model/examples/`.
- **The rooms and streets**: `scenes/`.
- **How fast a film goes**: `make/clock.py`. The scenes are written in seconds of their own, and each film is run about a quarter slower than that, so that what is said has room. Everything follows from there: the picture, the music and the voice.
- **The pictures, captions and link picture beside a film**: `make/web.py`.
- **A new voice**: change `voice` in `make/words.py`, or put other readings where `make/voice.py` puts them: `say/<film>/<line>.<part>.wav`, with when each word of them is said in `say/<film>/words.json`. Then do the sound again, and `ONLY=words bash make/make.sh <film>`: the words on the screen follow the voice, and nothing else has to be drawn again.

## What it needs

A computer with Linux, node, ffmpeg (with `libsvtav1` in it, as most have) and room for about 15 GB. No graphics card is needed, but the scenes then take some hours to draw. Everything it makes goes in one folder of your choosing, outside the app:

```bash
export FILMS=$HOME/films-work        # every script here asks for this
mkdir -p $FILMS && cp -r films/between/. $FILMS/
apt-get install fluidsynth fluid-soundfont-gm musescore-general-soundfont poppler-utils
uv venv --python 3.13 $FILMS/py
VIRTUAL_ENV=$FILMS/py uv pip install numpy scipy numba soundfile soxr pyloudnorm pillow skia-python opencv-python-headless pedalboard mido OpenEXR opencolorio onnx kokoro-onnx misaki num2words spacy phonemizer-fork espeakng-loader
uv venv --python 3.13 $FILMS/blender
VIRTUAL_ENV=$FILMS/blender uv pip install bpy==5.3.1 scipy pillow
```

- **The voice**: `kokoro-v1.0.onnx` and `voices-v1.0.bin` from the kokoro-onnx project's releases go in `$FILMS/voice/`, and spaCy's `en_core_web_sm` is installed into `$FILMS/py`. `python films/make/paced.py`, once, then makes `kokoro-paced.onnx` out of it, which is the one that is read with: it says how long each sound lasts, can be asked to dwell on one, which is how a line is said without hurrying, and can be made to keep quite still between two phrases. (Left to itself it hums there, and "First fix." ends up as "First fixie.")
- **The lettering**: Inter 4.1 from github.com/rsms/inter; its `InterDisplay-*.ttf` files go in `$FILMS/fonts/inter/`.
- **To check what is said** (`hear.py`, `mixhear.py`, `hearbit.py`): `sherpa-onnx` and its `sherpa-onnx-whisper-small.en` model, in `$FILMS/judge/asr/`.

## The order

1. **The app to film.** `bash films/up.sh` starts a copy of the app with the films' buildings in place of its example house and site, on port 5194. The takes with people signed in also need a copy with accounts, on port 5197: give it `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` of a **test** copy of the account system (never the live one), and in `$FILMS/people.json` the sign-ins of its made-up people. `bash films/up.sh stop` ends both.
2. **The buildings.** `node films/takes/buildings.mjs house`, then `site` and `office`. `python films/world/drawing.py` draws the plan that is traced over.
3. **Surfaces.** `python films/make/tex.py` and `tex2.py`.
4. **The paperwork and the board.** `node films/takes/papers.mjs`, `bash films/takes/pictures.sh board`, `scenes/board.py`, then `pictures.sh photo`.
5. **The voice.** `voice.py all`, then `hear.py` to check it. Each line is read whole, so that it is said as one, and then kept in its parts, with a pause of its own after each. `hear.py` writes down what it hears: a word too many at the end of a phrase is a sound that should not be there. A word that still comes out oddly can be given the length of each of its sounds by hand: `shape`, in `words.py`.
6. **The scenes.** `bash films/scenes/all.sh`. Add `look` to any one of them to see a few moments of it quickly. Only every few frames are rendered: `make/plate.py` makes all those between out of the picture before and the one after, by how far away everything is. So when a scene has its pictures it goes round once more for the distances alone, straight through any glass (`0120.deep.exr`, a few seconds each). Where something close goes by quickly, or a wall is seen through, more pictures are needed: give `roll(…)`, on the scene's last lines, a smaller step, or name the frames in `more=`, and run it again. It renders only what is missing. The switches in the engineers' film are drawn a second time where they are part of the way over: `python films/make/trade_film.py swings` lists those pictures, and `cu.py swing`, in `films/scenes`, draws them. If the moments they go over at are changed (`CLICKS` and `MAIN` in `trade_said.py`), empty `$FILMS/plates/cu-swing` and do both again.
7. **The takes.** `through.py asks <film>` first writes down which moments of each take the film will show, sixty to a second, and the takes are then filmed at exactly those: so everything on the screen moves evenly, whatever speed a take is run at. `bash films/takes/all.sh`, `pictures.sh pages`, and `swaps.py all`, which finds where the app puts up a whole new page, so that the film can melt from one to the next. Add `look` to any one of them for a rough quick go. `through.py steady <film>` then lists anything that would still start, stop or jump too suddenly, `through.py behind <film>` does the same for the room or street behind it, and `through.py covers <film>` says which words land on top of a phone, a tablet or a laptop: hard to read, unless the picture is darkened under them.
8. **The sound.** `python films/make/<film>_sound.py`, then `mixhear.py <film>`: every line has to be understood over the music.
9. **The film.** `python films/make/<film>_film.py looks 12.5 30` draws single moments. `bash films/make/make.sh <film>` draws all of it, puts the words over it in a second go, puts the sound on and makes both files (`make/pack.sh`). The one for sending comes out just under 16 MB, which is what every phone and WhatsApp will take as a film. To put right a few seconds of it, `python films/make/<film>_film.py again 9.3 11.9` draws just those, and `ONLY=words bash films/make/make.sh <film>` puts them in. `python films/make/odd.py <film.mp4>` goes through what comes out and lists every single picture that is unlike the ones on either side of it: anything that would be seen as a jump is there.
10. **Into the app.** `python films/make/web.py <film>`, then `bash films/put.sh <film>`. If its length has changed, change `long` in `src/films/films.ts` as well: a test says so.

`between/` holds the small pieces that join these steps: the way the camera goes in each shot, when every word is said, which lines of a building are drawn as light, and where each breaker is in the photograph.

## Whose work it stands on

The voice is Kokoro (Apache 2.0). The lettering is Inter (SIL Open Font Licence, kept beside the films). The instruments are FluidR3 and MuseScore General (MIT). The scenes are drawn with Blender. All of them may be used in films like these.
