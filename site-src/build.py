"""Turn site-src/builds.json and the finished renders into site/data.js and site/img.

Run: uv run --no-project --with pillow --with numpy python build.py
Every number on the page comes from builds.json or is worked out here, never typed into the page.
"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
import ballistics as bl

SRC = Path(__file__).resolve().parent; ROOT = SRC.parent; SITE = ROOT / 'site'; IMG = SITE / 'img'; IMG.mkdir(parents=True, exist_ok=True)
RAMP = " .`:-=+*oxO#%@"; COLS = 150; STEP = 25
LABELS = dict(host='Gun', can='Suppressor', mount='Mount', optic='Optic', magnifier='Magnifier', light='Light', charging_handle='Charging handle', selector='Safety',
              trigger='Trigger', grip='Grip', foregrip='Foregrip', stock='Stock', rail_cover='Rail covers', gas_tube='Gas tube', buffer='Buffer', spring='Spring', muzzle='Muzzle device', lower='Lower', bolt='Bolt carrier')

PICS = {b['id']: b.get('pics', b['id']) for b in json.loads((SRC / 'builds.json').read_text(encoding='utf8'))['builds']}

def render(build, side):
    """The cleaned picture if there is one, otherwise the plain black render."""
    d = ROOT / 'renders' / PICS[build]; name = 'right' if side == 'r' else 'left'
    return next((p for p in (d / f'{name}-clean.png', d / f'{name}-black.png') if p.exists()), None)

def picture(build, side):
    """Crop the black studio render, then save the photo, the graded raster and its character version."""
    im = Image.open(render(build, side)).convert('RGB')
    lum = np.asarray(im.convert('L').filter(ImageFilter.GaussianBlur(1.2)))
    ys, xs = np.where(lum > 16); assert len(xs) > 5000, f'{build} {side}: nothing on the black background'
    w, h = im.size; pad = 6; box = (max(0, xs.min() - pad), max(0, ys.min() - pad), min(w, xs.max() + pad), min(h, ys.max() + pad)); im = im.crop(box)
    a = np.asarray(im).astype('f4'); keep = np.clip((np.asarray(im.convert('L').filter(ImageFilter.GaussianBlur(1.5))).astype('f4') - 5) / 9, 0, 1)
    photo = Image.fromarray(np.uint8(np.clip(a * keep[..., None], 0, 255)))
    g = np.asarray(im.convert('L')).astype('f4') / 255; soft = np.asarray(im.convert('L').filter(ImageFilter.GaussianBlur(14))).astype('f4') / 255
    lit = 1 - (1 - np.clip(g * 1.12, 0, 1)) ** 3.1; lit = np.clip(lit + (g - soft) * .85, 0, 1) * keep
    raster = Image.fromarray(np.uint8(lit * 255)); out = {}
    for name, pic in (('photo', photo), ('raster', raster)):
        f = IMG / f'{build}-{side}-{name}.webp'; pic.save(f, quality=88, method=6); out[name] = f'img/{f.name}'
    rows = max(12, round(COLS * im.height / im.width / 1.9)); t = np.asarray(raster.resize((COLS, rows), Image.Resampling.BOX)).astype('f4') / 255
    out['ascii'] = [''.join(RAMP[min(len(RAMP) - 1, int(v ** .8 * len(RAMP)))] if v > .03 else ' ' for v in r) for r in t]
    return dict(out, w=im.width, h=im.height)

def reticle(items, unit):
    k = 3.4377 if unit == 'mil' else 1.0; out = []
    for r in items:
        r = dict(r)
        for f in ('d', 'w', 'x', 'y'):
            if f in r: r[f] = round(r[f] * k, 3)
        for f in ('a', 'b'):
            if f in r: r[f] = [round(v * k, 3) for v in r[f]]
        out.append(r)
    return out

def main():
    src = json.loads((SRC / 'builds.json').read_text(encoding='utf8')); rule = src['effective']; builds = []; by = {}
    worst = max(abs(d) for *_, d in bl.check().values()); assert worst < 25, f'ballistics drifted {worst} fps from Federal table'
    for b in src['builds']:
        if not (render(b['id'], 'r') and render(b['id'], 'l')): print(b['id'], 'left out: no pictures yet'); continue
        rows = bl.trajectory(b['muzzle_fps'], bc=src['g7_bc'], sight=b['optic'].get('height_in', 2.6), max_yd=800, step=STEP)
        speed = bl.distance_at(rows, rule['floor_fps']); group = rule['circle_in'] / (b['moa'] * 1.047) * 100
        prev = by.get(b.get('prev')); old = {p['slot']: p for p in prev['parts']} if prev else {}; parts = []
        for p in b['parts']:
            q = dict(slot=p['slot'], label=p.get('label', LABELS[p['slot']]), name=p['name'], price=p.get('price') or 0, shop=p.get('shop', ''), url=p.get('url', ''), what=p.get('what', ''))
            if p.get('pin'): q['pin'] = p['pin']
            if prev and p['slot'] not in old: q['change'] = 'new'
            elif prev and old[p['slot']]['name'] != p['name']: q.update(change='up', was=old[p['slot']]['name'])
            parts.append(q)
        o = dict(b['optic']); o['reticle'] = reticle(o['reticle'], o.pop('unit', 'moa'))
        row = dict(id=b['id'], name=b['name'], short=b.get('short', b['name']), tagline=b['tagline'], alt=b['alt'], renderNote=b.get('render_note', ''), prev=b.get('prev'), parts=parts, total=round(sum(p['price'] for p in parts), 2),
                   optic=o, img={s: picture(b['id'], s) for s in 'rl'}, traj=[[r['fps'], r['drop'], r['drift']] for r in rows],
                   moaNote=b['moa_note'], moaSrc=[list(s) for s in b['moa_src']], stats=dict(moa=b['moa'], hold=min(round(group), rule['cap_yd']), eff=round(speed), mv=b['muzzle_fps'], lb=round(b['weight_lb'], 1), len=round(b['length_in'], 1), barrel=b['barrel_in']))
        builds.append(row); by[b['id']] = row
        print(f"{b['id']:9} ${row['total']:>9,.2f}  {b['moa']} MOA  {b['muzzle_fps']} fps  holds 8 in to {group:.0f} yd  effective to {speed:.0f} yd")
    data = dict(first=src['first'], step=STEP, cap=rule['cap_yd'], foot=src['foot'], budget=[r for r in src['budget'] if r['build'] in by], proven=[r for r in src['proven'] if r['build'] in by], builds=builds)
    text = json.dumps(data, ensure_ascii=False, separators=(',', ':')); assert 'C:/' not in text and 'C:\\' not in text and 'D:/' not in text
    (SITE / 'data.js').write_text('window.BIBLE=' + text + ';\n', encoding='utf8'); print('data.js', len(text), 'bytes,', len(builds), 'builds')
if __name__ == '__main__': main()
