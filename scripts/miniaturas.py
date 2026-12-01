#!/usr/bin/env python3
"""Gera versões menores das fotos em fotos/ para o site baixar menos no celular.

Para cada fotos/**/nome.jpg cria:
  nome.m.jpg  até 720 px de largura  (cartões do catálogo e detalhe no celular)
  nome.p.jpg  até 240 px de largura  (miniaturas e bolinhas)

O site (assets/app.js, fotoAttr) usa essas versões e, se alguma faltar, cai na foto original.
Rode de novo sempre que entrar foto nova:  python3 scripts/miniaturas.py
(--refazer gera todas de novo, por exemplo depois de mudar TAMANHOS)
Precisa do Pillow:  pip install Pillow
"""
import pathlib
import sys

from PIL import Image, ImageOps

RAIZ = pathlib.Path(__file__).resolve().parent.parent / 'fotos'
TAMANHOS = {'m': (720, 74), 'p': (240, 74)}


def variante(orig: pathlib.Path, sufixo: str) -> pathlib.Path:
    return orig.with_name(f'{orig.stem}.{sufixo}{orig.suffix}')


def main() -> int:
    refazer = '--refazer' in sys.argv
    feitas = puladas = 0
    for orig in sorted(RAIZ.rglob('*')):
        if orig.suffix.lower() not in ('.jpg', '.jpeg') or orig.stem.endswith(('.m', '.p')):
            continue
        with Image.open(orig) as im:
            im = ImageOps.exif_transpose(im).convert('RGB')
            for suf, (larg, qual) in TAMANHOS.items():
                dest = variante(orig, suf)
                if not refazer and dest.exists() and dest.stat().st_mtime >= orig.stat().st_mtime:
                    puladas += 1
                    continue
                v = im.copy()
                if v.width > larg:
                    v = v.resize((larg, round(v.height * larg / v.width)), Image.LANCZOS)
                v.save(dest, 'JPEG', quality=qual, optimize=True, progressive=True)
                feitas += 1
    print(f'{feitas} versões geradas, {puladas} já estavam em dia.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
