#!/bin/bash
# bash make.sh <film> [pieces]: draws a film in pieces side by side, joins them and puts the sound on
: "${FILMS:?say where the films are worked on first: export FILMS=/some/folder}"
HERE=$(cd "$(dirname "$0")" && pwd); cd "$HERE"; F=$1; N=${2:-3}; O=$FILMS/out/$F; mkdir -p $O; t0=$(date +%s)
ids=(); for k in $(seq 0 $((N-1))); do nice -n 6 $FILMS/py/bin/python ${F}_film.py part $k $N > $O/part$k.log 2>&1 </dev/null & ids+=($!); done
for i in "${ids[@]}"; do wait $i || { echo "a piece failed"; tail -3 $O/part*.log; exit 1; }; done
: > $O/list.txt; for k in $(seq 0 $((N-1))); do echo "file 'part$k.mkv'" >> $O/list.txt; done
echo "drawn in $(( $(date +%s) - t0 )) s"; bash "$HERE/pack.sh" $F
