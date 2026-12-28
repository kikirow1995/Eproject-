#!/bin/bash
# bash all.sh: draws every scene that the four films use, one after another. It takes hours without a graphics card
: "${FILMS:?say where the films are worked on first: export FILMS=/some/folder}"
cd "$(dirname "$0")"; mkdir -p "$FILMS/b3d/out" "$FILMS/plates"
for x in "home solid roll" "home glass hero" walk "wall off" "wall on" "landing on" "landing off" "landing photo" board "cu off" "cu on" "cu lit" "site bare open" "site built open" "site bare close" "site built close" "chase roll" "office front off" "office front on" "office front dawn" "office inside off" "office inside one" "office inside on" "office riser"; do
  set -- $x; echo "== $x"; "$FILMS/blender/bin/python" $1.py ${@:2} </dev/null 2>&1 | grep -vE "^Fra|^$|render  |Saved|CUEW"
done
