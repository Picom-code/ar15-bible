# Pico's AR15 Bible

**https://picom-code.github.io/ar15-bible/**

Nine AR-15 builds as spec sheets: five budgets from $1,000 to $3,000, and five guns that belong to real people (Charles, Pierce, Sean, Shep, Pico). Charles's gun is also the $1,000 build. Each one has a picture, parts with prices and links, what got upgraded from the budget below, and expected performance with 77gr OTM.

`site/` is the whole website. It loads nothing from other servers, and pushing to `main` publishes it.

## Change something

- **Parts, prices, words, accuracy, speeds:** edit `site-src/builds.json`, then run `build.py`. Totals, upgrades, distances and charts are worked out from it.
- **Pictures:** put `right-black.png` and `left-black.png` in `renders/<build>/`, then run `build.py`.

```
cd site-src
uv run --no-project --with pillow --with numpy python build.py
uv run --no-project --with playwright python test_site.py --final
```

## Where the numbers come from

- **Accuracy and bullet speed:** published tests with 69 to 77gr match ammo, collected in `data/performance.json` with links. They are expected values, not measurements of these guns.
- **Distance:** `site-src/ballistics.py` runs a standard G7 trajectory. It lands within 20 fps of Federal's published table for its 77gr load out to 500 yards, and `build.py` stops if that ever drifts.
- **Effective distance:** how far 77gr OTM stays above 2,100 fps.
- **Hits an 8 in circle to:** how far the expected group still fits an 8 inch circle.
- **Weight and length:** estimates with every listed part on the gun, suppressor included, stock in and no magazine. They will not match a maker's bare-rifle spec.
- **Prices:** checked December 29, 2026, before tax, shipping and transfer.
- **Pictures:** AI renders made from real product photos. Scale is checked against the two receiver pins, which sit 6.375 inches apart on every AR-15.
