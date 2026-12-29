#!/bin/bash
# bash up.sh [stop]: the films' own copy of the app, its two examples swapped for the films' buildings: on port 5197 with signing in, on 5194 without
: "${FILMS:?say where the films are worked on first: export FILMS=/some/folder}"
HERE=$(cd "$(dirname "$0")" && pwd); D=$FILMS/app
for q in $(pgrep -f "vite.film.config.ts --port 519[47]"); do kill $q 2>/dev/null; done; sleep 0.6
[ "$1" = stop ] && { echo stopped; exit 0; }
mkdir -p $D; rm -rf $D/src $D/public; tar -C "$HERE/.." --exclude=./node_modules --exclude=./.git --exclude='./dist*' --exclude=./.claude --exclude=./supabase --exclude=./films --exclude=./public/films -cf - . | tar -C $D -xf -
mkdir -p $D/supabase/functions; rm -rf $D/supabase/functions/_shared; cp -r "$HERE/../supabase/functions/_shared" $D/supabase/functions/_shared   # what the app shares with the server
[ -e $D/node_modules ] || ln -s "$(cd "$HERE/.." && pwd)/node_modules" $D/node_modules
cp "$HERE/world/film.ts" $D/src/model/film.ts
cp "$HERE/world/business.ts" $D/src/tour/business.ts
python3 - $D <<'P'
import sys, re
d = sys.argv[1]; f = d + '/src/model/demo.ts'; t = open(f).read()
assert t.count('export function buildDemo(') == 1 and t.count('export function buildSiteDemo(') == 1
t = t.replace('export function buildDemo(', 'export function plainDemo(').replace('export function buildSiteDemo(', 'export function plainSite(')
t = t.replace("import { defaultRoof } from '../geom/roof'", "import { defaultRoof } from '../geom/roof'\nimport { filmHouse, filmOffice, filmSite } from './film'", 1)
t += "\nconst film = () => { try { return globalThis.localStorage?.getItem('film') } catch { return null } }\nexport const buildDemo = (): Project => { const p = filmHouse(plainDemo()); p.observations = []; fillReadings(p); return p }\nexport const buildSiteDemo = (): Project => { const p = film() === 'office' ? filmOffice() : filmSite(plainDemo()); fillReadings(p); return p }\n"
open(f, 'w').write(t)
P
python3 "$HERE/world/patch.py" $D
cat > $D/vite.film.config.ts <<Y
import base from './vite.config'
import { defineConfig } from 'vite'
export default defineConfig((env) => ({ ...(base as any)(env), cacheDir: '$FILMS/cache-' + process.env.WHICH, server: { fs: { strict: false }, hmr: false, watch: null } }) as never)
Y
cd $D && VITE_SUPABASE_URL= VITE_SUPABASE_KEY= WHICH=plain nohup npx vite --config vite.film.config.ts --port 5194 --strictPort --host 127.0.0.1 > $FILMS/plain.log 2>&1 </dev/null &
[ -n "$VITE_SUPABASE_URL" ] || { echo "the copy with signing in needs VITE_SUPABASE_URL and VITE_SUPABASE_KEY (see README.md)"; exit 1; }
cd $D && WHICH=own nohup npx vite --config vite.film.config.ts --port 5197 --strictPort --host 127.0.0.1 > $FILMS/app.log 2>&1 </dev/null &
echo $! > $FILMS/app.pid
for i in $(seq 1 24); do sleep 0.5; curl -s -o /dev/null http://127.0.0.1:5197/ && curl -s -o /dev/null http://127.0.0.1:5194/ && { echo "ready at http://127.0.0.1:5197/"; exit 0; }; done
echo "did not start:"; tail -5 $FILMS/app.log; exit 1
