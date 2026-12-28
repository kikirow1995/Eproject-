#!/bin/bash
# bash pack.sh <film> [megabytes] [name]: joins the pieces, adds the sound, and makes the one file that is both played and sent.
# Two goes over it, so that it comes out at the size asked for: under 16 MB is what every phone and WhatsApp takes as a film.
: "${FILMS:?say where the films are worked on first: export FILMS=/some/folder}"
F=$1; MB=${2:-15.6}; N=${3:-$1}; O=$FILMS/out/$F; L=$O/$N-pass
D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 $FILMS/sound/$F.wav); A=${AUDIO:-160}
V=$(python3 -c "print(int(($MB*1e6*8/$D - $A*1000)*0.985/1000))"); t=$(date +%s); echo "$F: $D s, $V kb/s"
IN="-f concat -safe 0 -i $O/list.txt"; VF="hqdn3d=1.5:1.2:3:3"
X="-c:v libx264 -preset ${PRESET:-slower} -b:v ${V}k -maxrate $((V*5/2))k -bufsize $((V*4))k -pix_fmt yuv420p -profile:v high -level 4.1 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -g 90 -passlogfile $L"
P="aq-mode=3:aq-strength=0.9:deblock=0,0:rc-lookahead=60"
ffmpeg -v error -y $IN -vf $VF $X -x264-params "$P" -pass 1 -an -f null /dev/null </dev/null || exit 1
ffmpeg -v error -y $IN -i $FILMS/sound/$F.wav -map 0:v -map 1:a -vf $VF $X -x264-params "$P" -pass 2 -c:a aac -b:a ${A}k -ar 48000 -shortest -movflags +faststart $O/$N.mp4 </dev/null || exit 1
rm -f $L-0.log $L-0.log.mbtree; ls -la $O/$N.mp4; ffprobe -v error -show_entries format=duration,size,bit_rate:stream=codec_name,width,height,nb_frames -of compact $O/$N.mp4 </dev/null; echo "took $(( $(date +%s) - t )) s"
