"""Checks the finished site the way a friend would use it. uv run --no-project --with playwright python test_site.py [--final]"""
import json, re, sys, threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
SITE = Path(__file__).resolve().parent.parent / 'site'; FINAL = '--final' in sys.argv; done = []; errors = []
def ok(cond, label):
    assert cond, label
    done.append(label); print('OK', label, flush=True)
data = json.loads((SITE / 'data.js').read_text(encoding='utf8')[len('window.BIBLE='):].rstrip().rstrip(';')); B = {b['id']: b for b in data['builds']}
ok(all(abs(sum(p['price'] for p in b['parts']) - b['total']) < .01 for b in B.values()), 'every total equals the sum of its parts')
ok(all(p['url'].startswith('https://') and p['price'] > 0 for b in B.values() for p in b['parts'] if p['price']), 'every priced part has a link')
ok(all((SITE / b['img'][s][k]).stat().st_size > 5000 for b in B.values() for s in 'rl' for k in ('photo', 'raster')), 'every picture exists, both sides')
if FINAL:
    ok(list(r['label'] for r in data['budget']) == ['$1,000', '$1,500', '$2,000', '$2,500', '$3,000'], 'five budget steps')
    ok([r['label'] for r in data['proven']] == ['Charles', 'Pierce', 'Sean', 'Shep', 'Pico'], 'five proven builds')
    word = {8: 'Eight', 9: 'Nine', 10: 'Ten', 11: 'Eleven', 12: 'Twelve'}[len(data['builds'])]; src = Path(__file__).resolve().parent; stale = [n for n in ('site/index.html', 'site-src/preview.py') if f'{word} ' not in (src.parent / n).read_text(encoding='utf8')]
    ok(not stale and (src.parent / 'site/img/preview.png').stat().st_mtime >= (src / 'preview.py').stat().st_mtime, f'the build count is right in the page text and the share picture {stale}')
    cap = {'$1,000': 1000, '$1,500': 1500, '$2,000': 2000, '$2,500': 2500, '$3,000': 3000}
    ok(all(B[r['build']]['total'] <= cap[r['label']] for r in data['budget']), 'every budget build is at or under its budget')
    ok(all(any(p.get('change') for p in B[r['build']]['parts']) for r in data['budget'][1:]), 'every budget step shows what got upgraded')
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(SITE.parent))); threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{srv.server_port}/site/'
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='C:/Program Files/Google/Chrome/Application/chrome.exe', headless=True)
    def page(**k):
        t = br.new_context(**k).new_page(); t.set_default_timeout(4000)
        t.on('pageerror', lambda e: errors.append(str(e))); t.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        t.on('request', lambda r: errors.append('outside request ' + r.url) if r.url.startswith('http') and not r.url.startswith(url) else None); return t
    t = page(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce'); L = t.locator; pix = lambda i: t.evaluate(f"document.getElementById('{i}').toDataURL()")
    t.goto(url); expect(L('#name')).to_have_text(B[data['first']]['name'])
    for r in data['budget'] + data['proven']:
        b = B[r['build']]; L(f'.rungs .rung[data-build="{b["id"]}"]').first.click()
        expect(L('#name')).to_have_text(b['name']); expect(L('#total')).to_have_text(f"${b['total']:,.2f}"); expect(L('.part')).to_have_count(len(b['parts']))
        assert t.evaluate("document.querySelector('#gun-img').decode().then(()=>document.querySelector('#gun-img').naturalWidth>300)"), b['id']
        assert L('.up').count() == sum(1 for q in b['parts'] if q.get('change')), b['id']
        fit = t.evaluate("(()=>{const g=document.querySelector('#gun-img').getBoundingClientRect(),s=document.querySelector('#stage').getBoundingClientRect(),l=[...document.querySelectorAll('.stat')].pop().getBoundingClientRect();return [g.top-s.top,s.bottom-g.bottom,900-l.bottom,g.left-s.left,s.right-g.right].map(Math.round)})()")
        assert min(fit) >= 0, (b['id'], 'gun clipped or stats below the fold', fit)
    ok(True, 'every build opens with its own price, parts, upgrades and picture, nothing clipped, stats on the first screen')
    ok(L('.rung').last.evaluate('e=>e.getBoundingClientRect().bottom+scrollY') <= 900, 'the whole build list fits the first screen')
    a = L('#gun-img').get_attribute('src'); L('#flip').click(); ok(a != L('#gun-img').get_attribute('src'), 'the gun flips to its other side'); L('#flip').click()
    for look in ('blue', 'ascii', 'photo', 'white'): L(f'.phosphor [data-phosphor={look}]').click(); expect(L('body')).to_have_attribute('data-phosphor', look)
    ok(True, 'white, blue, ASCII and photo views')
    L('.pin').first.hover(); ok(L('.part.hot').count() == 1, 'pointing at a part on the gun lights up its row')
    for b in B.values():   # every marker is on top and picks its own part, on both sides, and the choice survives the scroll
        for side in 'rl':
            t.evaluate('scrollTo(0,0)'); L(f'.rung[data-build="{b["id"]}"]').first.click(); 
            if side == 'l': L('#flip').click()
            for slot in [q['slot'] for q in b['parts'] if q.get('pin')]:
                t.evaluate('scrollTo(0,0)'); r = L(f'.pin[data-slot={slot}]').bounding_box(); t.mouse.click(r['x'] + r['width'] / 2, r['y'] + r['height'] / 2); t.wait_for_timeout(20)
                got = t.evaluate("[...document.querySelectorAll('.part.hot')].map(e=>e.dataset.slot)"); assert got == [slot], (b['id'], side, slot, got)
            if side == 'l': t.evaluate('scrollTo(0,0)'); L('#flip').click()
    ok(True, 'every marker on every gun picks its own part and stays lit')
    assert all(q.get('pin') for b in B.values() for q in b['parts'] if q['slot'] in ('host', 'can', 'optic')), 'gun, suppressor and optic always have a marker'
    t.goto(f"{url}#{data['first']}"); t.reload(); L('.stat').first.click(); ok(L('.why:visible').count() == 1 and '1 MOA' in L('.why:visible').inner_text(), 'pressing a stat explains it'); L('.stat').first.click(); assert L('.why:visible').count() == 0
    t.goto(f'{url}#b1500'); L('.skip').focus(); t.keyboard.press('Enter'); ok(t.evaluate('location.hash') == '#b1500', 'the skip link keeps the build in the address')
    L('.to-range').click(); ok(L('#view-range').is_visible(), 'stats lead to the range')
    for b in B.values():
        t.goto(f"{url}#{b['id']}/range"); expect(L('#range-name')).to_have_text(b['name']); low = L('#readout dd').last.evaluate('e=>e.getBoundingClientRect().bottom'); assert low <= 900, (b['id'], 'range numbers below the fold', low)
    ok(True, 'range page fits one screen for every build'); t.goto(f"{url}#{data['first']}/range")
    s = L('#distance'); g0, o0 = pix('target'), pix('optic'); box = s.bounding_box(); y = box['y'] + box['height'] / 2; x0 = box['x'] + 8 + (box['width'] - 16) * 75 / 575
    t.mouse.move(x0, y); t.mouse.down(); t.mouse.move(box['x'] + box['width'] * .8, y, steps=9); t.mouse.up(); far = int(L('#yards').inner_text())
    ok(far > 400 and g0 != pix('target') and o0 != pix('optic'), 'dragging the bar moves the group and the optic view')
    t.mouse.move(box['x'] + 8 + (box['width'] - 16) * (far - 25) / 575, y); t.mouse.down(); t.mouse.move(box['x'] + 9, y, steps=9); t.mouse.up(); ok(int(L('#yards').inner_text()) < 40, 'the bar drags back again')
    for b in B.values():
        t.goto(f"{url}#{b['id']}/range"); expect(L('#range-name')).to_have_text(b['name']); L('#distance').fill('300')
        size = f"{round(b['stats']['moa'] * 1.047 * 3 * 10) / 10:g}"; expect(L('#readout dd').first).to_have_text(size + ' in')
        want = 'Inside' if 300 <= b['stats']['eff'] else 'Still hits' if 300 <= b['stats']['hold'] else 'Past'; ok(L('#range-verdict').inner_text().startswith(want), f"{b['id']}: 300 yard group and verdict match the numbers")
        if len(b['optic']['mags']) > 1:
            L('#zoom button').first.click(); z = pix('optic'); L('#zoom button').last.click(); assert z != pix('optic'), b['id']
    L('.views [data-view=compare]').click(); expect(L('.bar')).to_have_count(len(B))
    for k in ('eff', 'moa', 'lb', 'len', 'total'): L(f'[data-sort={k}]').click(); expect(L(f'[data-sort={k}]')).to_have_attribute('aria-pressed', 'true')
    out = t.evaluate("(()=>{const r=document.querySelector('#curve svg').getBoundingClientRect().right;return [...document.querySelectorAll('#curve text')].filter(e=>e.getBoundingClientRect().right>r+1).map(e=>e.textContent)})()"); ok(not out, f'speed chart labels are complete {out}')
    names = t.evaluate("[...document.querySelectorAll('.bar')].map(e=>e.dataset.build)"); ok(names == [b['id'] for b in sorted(B.values(), key=lambda b: b['total'])], 'compare sorts by price')
    ok(all(r['label'] in ' '.join(L('.bar b').all_inner_texts()) for r in data['budget'] + data['proven']), 'compare names every budget and every person')
    L('.bar').last.click(); ok(L('#view-build').is_visible(), 'a compare row opens that build')
    for w in (320, 375, 430, 768, 1024, 1280, 1920):
        t.set_viewport_size({'width': w, 'height': 850})
        for v in ('build', 'range', 'compare'): L(f'.views [data-view={v}]').click(); assert t.evaluate('document.documentElement.scrollWidth<=innerWidth'), (w, v)
    ok(True, 'no sideways scrolling from 320 to 1920 pixels')
    for w, h in ((390, 844), (360, 740)):
        q = br.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True, reduced_motion='reduce').new_page(); q.goto(f'{url}#b1500/range')
        out = q.evaluate("[...document.querySelectorAll('.rung')].filter(e=>{const r=e.getBoundingClientRect();return r.left<0||r.right>innerWidth+1}).length"); assert out == 0, ('budget buttons cut off', w, out)
        g, d = q.locator('#target').bounding_box(), q.locator('.drag').bounding_box(); assert d['y'] + d['height'] <= h + 1 and min(g['y'] + g['height'], d['y']) - g['y'] > .8 * g['height'], ('target hidden while dragging', w, g, d)
        q.goto(f'{url}#sean'); q.reload(); small = q.evaluate("[...document.querySelectorAll('button,.part a')].filter(e=>!e.classList.contains('pin')&&e.offsetParent).map(e=>[e.className||e.textContent,Math.round(e.getBoundingClientRect().height)]).filter(x=>x[1]<39)"); assert not small, (w, small)
        for slot in [p['slot'] for p in B['sean']['parts'] if p.get('pin')]:
            q.evaluate('scrollTo(0,0)'); r = q.locator(f'.pin[data-slot={slot}]').bounding_box(); q.touchscreen.tap(r['x'] + r['width'] / 2, r['y'] + r['height'] / 2); q.wait_for_timeout(30); assert q.evaluate("document.querySelector('.part.hot')?.dataset.slot") == slot, (w, slot)
        q.goto(f'{url}#b1500/compare'); q.reload(); assert q.evaluate("Math.min(...[...document.querySelectorAll('#curve text')].map(e=>e.getBoundingClientRect().height))") >= 12, 'chart text too small on a phone'
    ok(True, 'phone: all budgets visible, target and distance bar on one screen, buttons big enough, markers tappable, chart readable')
    f = page(viewport={'width': 1280, 'height': 800}, reduced_motion='reduce'); f.goto((SITE / 'index.html').as_uri()); expect(f.locator('#name')).to_have_text(B[data['first']]['name']); ok(f.locator('.part').count() > 0, 'opens straight from the folder too')
    m = page(viewport={'width': 1280, 'height': 800}); m.goto(url); m.wait_for_timeout(1300); ok(m.evaluate("document.querySelector('#gun-img').style.clipPath") == '', 'the picture finishes decoding')
    ink = "(()=>[...document.querySelectorAll('canvas')].filter(c=>c.width&&c.getBoundingClientRect().width).every(c=>getComputedStyle(c).visibility==='visible'&&c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(v=>v>0)))()"
    for part in ('', '/range'):
        z = page(viewport={'width': 1280, 'height': 800}, reduced_motion='reduce'); z.goto(f"{url}#{data['first']}{part}"); z.wait_for_timeout(500); assert z.evaluate(ink), 'nothing drawn'
        br.new_browser_cdp_session().send('Browser.crashGpuProcess'); z.wait_for_timeout(1500); assert z.evaluate(ink), ('blank after a graphics reset', part)
    ok(True, 'the gun and the target come back after a graphics reset')
    br.close()
ok(not errors, f'no errors or outside requests {errors[:3]}'); print('PASS', len(done))
