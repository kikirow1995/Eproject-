#!/bin/bash
# bash all.sh: films everything that the four films use, one after another (papers.mjs has been run already: see README.md)
: "${FILMS:?say where the films are worked on first: export FILMS=/some/folder}"
cd "$(dirname "$0")"
for x in "t-walk a" "t-walk b" t-draw t-wire t-board t-calc t-explain t-test t-price t-3d t-home t-fuse t-wrong t-propose t-quote t-certs "s-walk a" "s-walk b" "s-top a" "s-top b" s-explain "s-pages progress" "s-pages certs" "s-pages board" "s-pages assets" w-find w-asset w-fault w-quote w-sites w-pdf; do
  set -- $x; echo "== $x"; node $1.mjs ${@:2} </dev/null || exit 1
done
