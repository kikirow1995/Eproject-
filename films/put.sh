#!/bin/bash
# bash put.sh <film>: puts a finished film, its captions and its pictures where the app has them, and checks them
: "${FILMS:?say where the films are worked on first: export FILMS=/some/folder}"
F=$1; cd "$(dirname "$0")/.."; cp "$FILMS/out/$F/$F.mp4" public/films/$F/film.mp4 && cp "$FILMS/out/$F/$F-best.mp4" public/films/$F/best.mp4 && cp "$FILMS/web/$F"/* public/films/$F/ && npx vitest run src/films
