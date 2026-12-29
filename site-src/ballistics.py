"""Point-mass G7 trajectory for the site. Standard atmosphere at sea level, 59 F.
G7 drag table: the standard published function (as shipped in py-ballisticcalc).
Checked in check() against Federal's published GM223M3 (77gr SMK) velocity table."""
import math
G7 = [(0.0, 0.1198), (0.05, 0.1197), (0.1, 0.1196), (0.15, 0.1194), (0.2, 0.1193), (0.25, 0.1194), (0.3, 0.1194), (0.35, 0.1194), (0.4, 0.1193), (0.45, 0.1193), (0.5, 0.1194), (0.55, 0.1193), (0.6, 0.1194), (0.65, 0.1197), (0.7, 0.1202), (0.725, 0.1207), (0.75, 0.1215), (0.775, 0.1226), (0.8, 0.1242), (0.825, 0.1266), (0.85, 0.1306), (0.875, 0.1368), (0.9, 0.1464), (0.925, 0.166), (0.95, 0.2054), (0.975, 0.2993), (1.0, 0.3803), (1.025, 0.4015), (1.05, 0.4043), (1.075, 0.4034), (1.1, 0.4014), (1.125, 0.3987), (1.15, 0.3955), (1.2, 0.3884), (1.25, 0.381), (1.3, 0.3732), (1.35, 0.3657), (1.4, 0.358), (1.5, 0.344), (1.55, 0.3376), (1.6, 0.3315), (1.65, 0.326), (1.7, 0.3209), (1.75, 0.316), (1.8, 0.3117), (1.85, 0.3078), (1.9, 0.3042), (1.95, 0.301), (2.0, 0.298), (2.05, 0.2951), (2.1, 0.2922), (2.15, 0.2892), (2.2, 0.2864), (2.25, 0.2835), (2.3, 0.2807), (2.35, 0.2779), (2.4, 0.2752), (2.45, 0.2725), (2.5, 0.2697), (2.55, 0.267), (2.6, 0.2643), (2.65, 0.2615), (2.7, 0.2588), (2.75, 0.2561), (2.8, 0.2533), (2.85, 0.2506), (2.9, 0.2479), (2.95, 0.2451), (3.0, 0.2424), (3.1, 0.2368), (3.2, 0.2313), (3.3, 0.2258), (3.4, 0.2205), (3.5, 0.2154), (3.6, 0.2106), (3.7, 0.206), (3.8, 0.2017), (3.9, 0.1975), (4.0, 0.1935), (4.2, 0.1861), (4.4, 0.1793), (4.6, 0.173), (4.8, 0.1672), (5.0, 0.1618)]
RHO, SOS = 1.225, 340.29  # kg/m3, m/s at 59 F
def cd(m):
    if m <= G7[0][0]: return G7[0][1]
    for (a, x), (b, y) in zip(G7, G7[1:]):
        if m <= b: return x + (m - a) / (b - a) * (y - x)
    return G7[-1][1]
def trajectory(mv, bc=0.190, wt=77.0, cal=0.224, zero=100.0, sight=2.5, wind=10.0, max_yd=800, step=25, dt=0.0002):
    mass = wt * 6.479891e-5; area = math.pi / 4 * (cal * 0.0254) ** 2; form = (wt / 7000 / cal ** 2) / bc
    k = lambda s: 0.5 * RHO * cd(s / SOS) * form * area / mass
    v0 = mv * 0.3048; w = wind * 0.44704
    def height(ang, to):
        vx, vy, x, y = v0 * math.cos(ang), v0 * math.sin(ang), 0.0, 0.0
        while x < to:
            s = math.hypot(vx, vy); q = k(s) * s * dt; vx -= q * vx; vy -= q * vy + 9.80665 * dt; x += vx * dt; y += vy * dt
        return y
    lo, hi = 0.0, 0.02
    for _ in range(28):
        mid = (lo + hi) / 2
        if height(mid, zero * 0.9144) > sight * 0.0254: hi = mid
        else: lo = mid
    ang = (lo + hi) / 2; vx, vy, vz, x, y, z = v0 * math.cos(ang), v0 * math.sin(ang), 0.0, 0.0, 0.0, 0.0
    out = [dict(yd=0, fps=mv, drop=-sight, drift=0.0, ftlb=round(wt * mv * mv / 450437))]; nxt = step
    while nxt <= max_yd:
        s = math.sqrt(vx * vx + vy * vy + (vz - w) ** 2); q = k(s) * s * dt
        vx -= q * vx; vy -= q * vy + 9.80665 * dt; vz -= q * (vz - w); x += vx * dt; y += vy * dt; z += vz * dt
        if x / 0.9144 >= nxt:
            f = math.sqrt(vx * vx + vy * vy + vz * vz) / 0.3048
            out.append(dict(yd=nxt, fps=round(f), drop=round(y / 0.0254 - sight, 1), drift=round(z / 0.0254, 1), ftlb=round(wt * f * f / 450437))); nxt += step
    return out
def distance_at(rows, fps):
    for a, b in zip(rows, rows[1:]):
        if a["fps"] >= fps > b["fps"]: return a["yd"] + (a["fps"] - fps) / (a["fps"] - b["fps"]) * (b["yd"] - a["yd"])
    return 0 if rows[0]["fps"] < fps else rows[-1]["yd"]
FEDERAL = {100: 2481, 200: 2255, 300: 2041, 400: 1838, 500: 1652}
def check():
    r = {p["yd"]: p["fps"] for p in trajectory(2720, bc=0.188)}
    return {yd: (r[yd], v, r[yd] - v) for yd, v in FEDERAL.items()}
