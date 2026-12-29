#!/bin/bash
# bash make.sh <film> [pieces]: draws a film in pieces side by side, puts its words on, joins them and puts the sound on.
#   what is drawn:  out/<film>/part*.mkv        with its words: out/<film>/said/part*.mkv        the film: out/<film>/<film>.mp4
# When only the voice, or the words, have changed, there is no need to draw it all again:  ONLY=words bash make.sh <film> [the same pieces]
: "${FILMS:?say where the films are worked on first: export FILMS=/some/folder}"
HERE=$(cd "$(dirname "$0")" && pwd); cd "$HERE"; F=$1; N=${2:-3}; O=$FILMS/out/$F; mkdir -p $O/said; t0=$(date +%s)
goes() { ids=(); for k in $(seq 0 $((N-1))); do nice -n 6 $FILMS/py/bin/python ${F}_film.py $1 $k $N > $O/$1$k.log 2>&1 </dev/null & ids+=($!); done
  for i in "${ids[@]}"; do wait $i || { echo "a piece failed"; for k in $(seq 0 $((N-1))); do tail -n 3 $O/$1$k.log; done; exit 1; }; done; echo "$1: $(( $(date +%s) - t0 )) s"; }
if [ "$ONLY" != words ]; then rm -f $O/again-*.mkv; goes part; fi
goes words; : > $O/list.txt; for k in $(seq 0 $((N-1))); do echo "file 'said/part$k.mkv'" >> $O/list.txt; done
bash "$HERE/pack.sh" $F
