#!/bin/bash
# bash pack.sh <film> [megabytes]: joins the pieces, adds the sound, and makes the two files a film is kept in.
#   out/<film>/<film>.mp4        the one that is sent. Two goes over it, so that it comes out at the size asked for: under 16 MB is what every phone and WhatsApp takes as a film.
#   out/<film>/<film>-best.mp4   the one that is played, in the app and on the film's own page: much clearer, and equally so all the way through (BEST=33 for better and bigger, 40 for smaller). It is AV1: whatever can't play that is given the other.
# To make only one of them:  ONLY=sent  or  ONLY=best
: "${FILMS:?say where the films are worked on first: export FILMS=/some/folder}"
F=$1; MB=${2:-15.6}; O=$FILMS/out/$F; L=$O/$F-pass; t=$(date +%s)
D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 $FILMS/sound/$F.wav); V=$(python3 -c "print(int(($MB*1e6*8/$D - 160*1000)*0.985/1000))"); echo "$F: $D s, $V kb/s"
IN="-f concat -safe 0 -i $O/list.txt"; SOUND="-i $FILMS/sound/$F.wav -map 0:v -map 1:a -c:a aac -ar 48000 -shortest -movflags +faststart"
X="-c:v libx264 -pix_fmt yuv420p -profile:v high -level 4.2 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -g 240"; P="aq-mode=3:aq-strength=0.9:deblock=0,0:rc-lookahead=60"
if [ "$ONLY" != best ]; then
  X2="$X -preset slower -b:v ${V}k -maxrate $((V*5/2))k -bufsize $((V*4))k -passlogfile $L"; VF=hqdn3d=1.5:1.2:4:4
  ffmpeg -v error -y $IN -vf $VF $X2 -x264-params "$P" -pass 1 -an -f null /dev/null </dev/null || exit 1
  ffmpeg -v error -y $IN $SOUND -b:a 160k -vf $VF $X2 -x264-params "$P" -pass 2 $O/$F.mp4 </dev/null || exit 1
  rm -f $L-0.log $L-0.log.mbtree
fi
if [ "$ONLY" != sent ]; then
  SVT_LOG=1 ffmpeg -v error -y $IN $SOUND -b:a 192k -vf hqdn3d=1:0.8:3:3,format=yuv420p10le -c:v libsvtav1 -preset ${QUICK:-5} -crf ${BEST:-36} -g 240 -svtav1-params tune=0:enable-overlays=1:scd=1:film-grain=0 -colorspace bt709 -color_primaries bt709 -color_trc bt709 $O/$F-best.mp4 </dev/null || exit 1
fi
for f in $O/$F.mp4 $O/$F-best.mp4; do [ -f $f ] && echo "$(basename $f): $(ffprobe -v error -select_streams v -show_entries format=duration,size,bit_rate:stream=width,height,nb_frames -of compact $f </dev/null | tr '\n' ' ')"; done; echo "took $(( $(date +%s) - t )) s"
