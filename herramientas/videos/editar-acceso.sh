#!/bin/sh
# Monta el video del acceso con las dos tomas reales (animacion.mp4 en 4K y animacion2.mp4 a 60 cps).
# Uso: sh editar.sh carpeta-de-los-videos salida.mp4
V="$1"; OUT="$2"
GRADE1="eq=contrast=1.2:brightness=-0.02:saturation=1.2:gamma=1.02,colorbalance=rs=-0.05:gs=-0.01:bs=0.06:rh=0.07:gh=0.02:bh=-0.05"
GRADE2="eq=contrast=1.12:brightness=-0.03:saturation=0.92:gamma=0.98,colorbalance=rs=-0.03:bs=0.05:rh=0.05:bh=-0.04"
ffmpeg -v error -y -i "$V/animacion.mp4" -i "$V/animacion2.mp4" -filter_complex "
[0:v]trim=0:4.6,setpts=PTS-STARTPTS,scale=w='trunc(2160*(1+0.07*t/4.6)/2)*2':h=-2:eval=frame:flags=lanczos,crop=1920:1080:(iw-1920)*0.46:(ih-1080)*0.5,fps=30,$GRADE1,setsar=1[s1];
[1:v]trim=0.4:2.45,setpts=PTS-STARTPTS,fps=30,$GRADE2,setsar=1[s2];
[1:v]trim=2.45:3.9,setpts=(PTS-STARTPTS)*2,fps=30,$GRADE2,setsar=1[s3];
[1:v]trim=3.9:5.6,setpts=PTS-STARTPTS,fps=30,$GRADE2,setsar=1[s4];
[s1][s2][s3][s4]concat=n=4:v=1:a=0,vignette=angle=PI/5.2,unsharp=5:5:0.55:5:5:0,format=yuv420p,fade=t=in:st=0:d=0.3,fade=t=out:st=10.75:d=0.4[v]" \
 -map "[v]" -an -r 30 -c:v libx264 -preset slow -crf 20 -profile:v high -tune film -g 60 -movflags +faststart "$OUT"
