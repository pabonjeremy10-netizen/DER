#!/bin/sh
# Saca los tres clips de «Cómo funciona» de los cuadros del render en 1080p (carpeta fr-trailer).
# Uso (en esta carpeta, después de grabar el tráiler):  sh cortar-metodo.sh
A=../../assets/cine; F=fr-trailer
clip() { # nombre desde hasta ida-y-vuelta crf
  rm -rf seq && mkdir seq; k=0
  for i in $(seq $2 $3); do cp $F/f$(printf %04d $i).jpg seq/s$(printf %04d $k).jpg; k=$((k+1)); done
  if [ "$4" = "1" ]; then for i in $(seq $(($3-1)) -1 $(($2+1))); do cp $F/f$(printf %04d $i).jpg seq/s$(printf %04d $k).jpg; k=$((k+1)); done; fi
  ffmpeg -v error -y -framerate 24 -i seq/s%04d.jpg -vf "scale=960:540:flags=lanczos" -c:v libx264 -preset slow -crf $5 -pix_fmt yuv420p -g 48 -movflags +faststart -an $A/metodo-$1.mp4
  ffmpeg -v error -y -i seq/s$(printf %04d $((k/3))).jpg -vf "scale=960:540" -q:v 3 $A/metodo-$1.jpg
  rm -rf seq
}
clip desarma 116 210 0 22      # despiece
clip entiende 40 103 1 22      # motor en rayos X (ida y vuelta para que el bucle no salte)
clip repara 224 318 1 25       # freno: la rueda frena y el disco se pone al rojo
