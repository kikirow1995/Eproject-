#!/bin/bash
# bash pictures.sh board: the drawing of the fuse board as a picture (scenes/board.py photographs it)
# bash pictures.sh photo: that photograph, the size a phone would send it (takes/t-board.mjs has the app read it)
# bash pictures.sh pages: the paperwork as pictures of its pages (make/trade_film.py and make/work_film.py show them)
: "${FILMS:?say where the films are worked on first: export FILMS=/some/folder}"
cd "$FILMS/pdf" || exit 1
case $1 in
  board) node -e "
    const { chromium } = require('playwright'); (async () => {
      const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 2000, height: 1500 }, deviceScaleFactor: 2 }), p = await c.newPage()
      await p.goto('file://$FILMS/pdf/board.svg'); await p.screenshot({ path: 'board.png' }); await b.close() })()" ;;
  photo) "$FILMS/py/bin/python" -c "
from PIL import Image
Image.open('../b3d/out/board-full.png').convert('RGB').resize((2000, 1500), Image.LANCZOS).save('board2000.jpg', quality=95, subsampling=0)" ;;
  pages) pdftoppm -r 220 -png cert-EIC-0001.pdf pg-cert; pdftoppm -r 200 -png -f 1 -l 1 invoice-INV0022.pdf pg-inv; pdftoppm -r 200 -png -f 1 -l 1 quote-Q0031.pdf pg-quote; pdftoppm -r 150 -png work-eicr.pdf work-pg ;;
  *) echo "board, photo or pages?"; exit 1 ;;
esac
