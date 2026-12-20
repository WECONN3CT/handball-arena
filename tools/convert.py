# Wandelt die CC0-Figur "Superhero_Male_FullBody" (Quaternius, Universal Base Characters) in ein schlankes Format fuers Spiel um:
# athlete.json (Knochen, Marken, Tabellen) + athlete.bin (Eckpunkte in Grundhaltung, Normalen, Hautgewichte, Bereichskennung, Dreiecke).
import json, sys, numpy as np
SRC, OUT = sys.argv[1], sys.argv[2]
CT = {5120: 'i1', 5121: 'u1', 5122: 'i2', 5123: 'u2', 5125: 'u4', 5126: 'f4'}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

def load(name):
    g = json.load(open(SRC + name + '.gltf')); bins = [open(SRC + b['uri'], 'rb').read() for b in g['buffers']]
    return g, bins

def acc(g, bins, i):
    a = g['accessors'][i]; bv = g['bufferViews'][a['bufferView']]; dt = np.dtype(CT[a['componentType']]); n = NC[a['type']]
    off = bv.get('byteOffset', 0) + a.get('byteOffset', 0); stride = bv.get('byteStride') or dt.itemsize * n
    arr = np.ndarray((a['count'], n), dtype=dt, buffer=bins[bv['buffer']], offset=off, strides=(stride, dt.itemsize)).astype(np.float64 if dt.kind == 'f' else dt)
    if a.get('normalized') and dt.kind != 'f': arr = arr.astype(np.float64) / np.iinfo(dt).max
    return arr

def quat_to_mat(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])

def mat_to_quat(R):
    t = np.trace(R)
    if t > 0: s = np.sqrt(t + 1) * 2; q = [(R[2, 1] - R[1, 2]) / s, (R[0, 2] - R[2, 0]) / s, (R[1, 0] - R[0, 1]) / s, 0.25 * s]
    elif R[0, 0] > R[1, 1] and R[0, 0] > R[2, 2]: s = np.sqrt(1 + R[0, 0] - R[1, 1] - R[2, 2]) * 2; q = [0.25 * s, (R[0, 1] + R[1, 0]) / s, (R[0, 2] + R[2, 0]) / s, (R[2, 1] - R[1, 2]) / s]
    elif R[1, 1] > R[2, 2]: s = np.sqrt(1 + R[1, 1] - R[0, 0] - R[2, 2]) * 2; q = [(R[0, 1] + R[1, 0]) / s, 0.25 * s, (R[1, 2] + R[2, 1]) / s, (R[0, 2] - R[2, 0]) / s]
    else: s = np.sqrt(1 + R[2, 2] - R[0, 0] - R[1, 1]) * 2; q = [(R[0, 2] + R[2, 0]) / s, (R[1, 2] + R[2, 1]) / s, 0.25 * s, (R[1, 0] - R[0, 1]) / s]
    return [float(v) for v in q]

def local(n):
    if 'matrix' in n: return np.array(n['matrix']).reshape(4, 4).T
    M = np.eye(4); M[:3, :3] = quat_to_mat(n.get('rotation', [0, 0, 0, 1])) * np.array(n.get('scale', [1, 1, 1])); M[:3, 3] = n.get('translation', [0, 0, 0]); return M

def worlds(g):
    W = {}; par = {}
    def rec(i, P):
        W[i] = P @ local(g['nodes'][i])
        for c in g['nodes'][i].get('children', []): par[c] = i; rec(c, W[i])
    for r in g['scenes'][g.get('scene', 0)]['nodes']: rec(r, np.eye(4))
    return W, par


import base64, io
from PIL import Image
g, bins = load('Superhero_Male_FullBody'); W, par = worlds(g)
skin = g['skins'][0]; J = skin['joints']; names = [g['nodes'][j]['name'] for j in J]; jidx = {j: k for k, j in enumerate(J)}
IBM = acc(g, bins, skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
JW = np.array([W[j] for j in J]); SK = JW @ IBM
bones = []
for k, j in enumerate(J):
    p = par.get(j); pk = jidx.get(p, -1); L = np.linalg.inv(JW[pk]) @ JW[k] if pk >= 0 else JW[k]
    s = np.linalg.norm(L[:3, :3], axis=0); bones.append({'n': names[k], 'p': pk, 't': [round(float(v), 5) for v in L[:3, 3]], 'q': [round(v, 6) for v in mat_to_quat(L[:3, :3] / s)], 's': [round(float(v), 5) for v in s]})
jp = {names[k]: JW[k][:3, 3] for k in range(len(J))}
# Masse fuer Kleidung (Meter, T-Haltung). Dieselben Werte nutzt der Shader im Spiel.
K = {'shoeY': 0.105, 'sockY': 0.31, 'hemY': 0.675, 'waistY': 0.99, 'sleeveX': 0.365, 'wristX': 0.69}
sm = lambda a, b, v: np.clip((v - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((v - a) / (b - a), 0, 1))
P, N, UV, SI, SWt, RG, IDX = [], [], [], [], [], [], []; base = 0
for node in g['nodes']:
    if 'mesh' not in node: continue
    for pr in g['meshes'][node['mesh']]['primitives']:
        v = acc(g, bins, pr['attributes']['POSITION']); nr = acc(g, bins, pr['attributes']['NORMAL']); ji = acc(g, bins, pr['attributes']['JOINTS_0']).astype(int); w = acc(g, bins, pr['attributes']['WEIGHTS_0']); w = w / w.sum(1, keepdims=True)
        uv = acc(g, bins, pr['attributes']['TEXCOORD_0'])
        M = (SK[ji] * w[:, :, None, None]).sum(1); vh = np.concatenate([v, np.ones((len(v), 1))], 1)
        vp = np.einsum('nij,nj->ni', M, vh)[:, :3]; nn = np.einsum('nij,nj->ni', M[:, :3, :3], nr); nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-12
        mat = g['materials'][pr['material']]['name']; rg = np.zeros(len(v), dtype=np.uint8)
        if 'Hair' in mat: rg[:] = 2
        elif 'Eye' in mat: rg[:] = 1
        else:
            # Stoff liegt nicht auf der Haut: Hose und Trikot weich nach aussen setzen
            x, y = np.abs(vp[:, 0]), vp[:, 1]; leg = x < 0.34
            sh = np.where(leg & (y < 1.2), 0.013 * sm(K['hemY'] - 0.005, K['hemY'] + 0.035, y) * (1 - sm(1.03, 1.1, y)), 0)
            js = np.where(y > K['waistY'] - 0.02, (0.006 + 0.008 * (1 - sm(1.0, 1.12, y))) * sm(K['waistY'] - 0.02, K['waistY'] + 0.01, y) * (1 - sm(K['sleeveX'] - 0.03, K['sleeveX'] + 0.005, x)) * (1 - sm(1.5, 1.56, y)), 0)
            vp = vp + nn * np.maximum(sh, js)[:, None]
        idx = acc(g, bins, pr['indices']).astype(np.int64).reshape(-1)
        if rg[0] == 0:
            # nackte Fuesse entfernen (dort sitzen gleich die Schuhe)
            tri = idx.reshape(-1, 3); keepT = ~((vp[tri][:, :, 1] < 0.10).all(1) & (np.abs(vp[tri][:, :, 0]) < 0.34).all(1)); print('Fussdreiecke entfernt', int((~keepT).sum())); idx = tri[keepT].reshape(-1)
        idx = idx + base
        P.append(vp); N.append(nn); UV.append(uv); SI.append(ji); SWt.append(w); RG.append(rg); IDX.append(idx); base += len(v)
# Hallenschuhe: Ringe uebereinander (Sohle bis Schaftrand), vorn breiter als an der Ferse, Spitze leicht hochgezogen. Haengen starr am Fussknochen.
def shoe(side):
    global base
    cx = 0.114; seg = 22; rings = [(-0.008, 0.045, 0.139, -0.006), (0.006, 0.050, 0.145, -0.006), (0.022, 0.051, 0.146, -0.006), (0.046, 0.049, 0.138, -0.010), (0.072, 0.047, 0.114, -0.030), (0.096, 0.047, 0.080, -0.060), (0.120, 0.047, 0.059, -0.080), (0.130, 0.043, 0.053, -0.082)]
    vs = []
    for j, (y, rx, rz, cz) in enumerate(rings):
        for i in range(seg):
            a = i / seg * 2 * np.pi; sa, ca = np.sin(a), np.cos(a)
            vs.append([side * (cx + rx * ca * (1 + 0.17 * sa) - 0.006 * max(0, sa)), y + (0.014 * max(0, sa) ** 3 if j < 4 else 0), cz + rz * sa])
    nring = len(rings); vs.append([side * cx, -0.008, -0.006]); vs.append([side * cx, 0.130, -0.082]); vs = np.array(vs); tri = []
    for j in range(nring - 1):
        for i in range(seg):
            a = j * seg + i; b = j * seg + (i + 1) % seg; c = a + seg; d = b + seg; tri += [[a, c, b], [b, c, d]]
    for i in range(seg):
        tri.append([nring * seg, i, (i + 1) % seg]); tri.append([nring * seg + 1, (nring - 1) * seg + (i + 1) % seg, (nring - 1) * seg + i])
    tri = np.array(tri)
    if side < 0: tri = tri[:, ::-1]
    fn = np.cross(vs[tri[:, 1]] - vs[tri[:, 0]], vs[tri[:, 2]] - vs[tri[:, 0]]); nn = np.zeros_like(vs)
    for k in range(3): np.add.at(nn, tri[:, k], fn)
    nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-12
    cen = vs.mean(0); out_ok = ((vs - cen) * nn).sum(1).mean(); print('Schuh', side, 'Normalen nach aussen' if out_ok > 0 else 'NORMALEN FALSCH', len(vs), len(tri))
    fb = names.index('foot_l' if side > 0 else 'foot_r'); ji = np.zeros((len(vs), 4), dtype=int); ji[:, 0] = fb; w = np.zeros((len(vs), 4)); w[:, 0] = 1
    P.append(vs); N.append(nn); UV.append(np.zeros((len(vs), 2))); SI.append(ji); SWt.append(w); RG.append(np.full(len(vs), 3, dtype=np.uint8)); IDX.append(tri.reshape(-1) + base); base += len(vs)
shoe(1); shoe(-1)
P = np.concatenate(P); N = np.concatenate(N); UV = np.concatenate(UV); SI = np.concatenate(SI); SWt = np.concatenate(SWt); RG = np.concatenate(RG); IDX = np.concatenate(IDX)

# Netz vereinfachen: im Spiel sind die Figuren klein, Haende und Kopf tragen aber die meisten Dreiecke. Jede Texturinsel wird einzeln ausgeduennt,
# ihre Raender bleiben stehen (keine Risse an den Naehten). Farbe, Textur und Hautgewichte kommen vom jeweils naechsten alten Eckpunkt derselben Insel.
def simplify(P, N, UV, SI, SWt, RG, IDX):
    import pyfqmr
    from scipy.spatial import cKDTree
    tri = IDX.reshape(-1, 3); par = np.arange(len(P))
    def find(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    for t in tri:
        r = find(t[0])
        for k in (1, 2): par[find(t[k])] = r
    comp = np.array([find(v) for v in tri[:, 0]]); nP, nN, nUV, nSI, nSW, nRG, nI = [], [], [], [], [], [], []; base = 0
    for c in np.unique(comp):
        T = tri[comp == c]; used = np.unique(T); loc = -np.ones(len(P), dtype=int); loc[used] = np.arange(len(used)); F = loc[T]; V = P[used]
        cen = V[F].mean(1); ax = np.abs(cen[:, 0]); y = cen[:, 1]; rg = RG[used[0]]
        ratio = np.where(ax > 0.69, 0.3, np.where(y > 1.56, 0.5, 0.72)) if rg == 0 else np.full(len(F), 1.0 if rg == 3 else 0.3)
        target = int(ratio.sum())
        if len(F) < 40 or target >= len(F) - 4: V2, F2 = V, F
        else:
            sp = pyfqmr.Simplify(); sp.setMesh(V.astype(np.float64), F.astype(np.int32)); sp.simplify_mesh(target_count=target, aggressiveness=5, preserve_border=True, verbose=False); V2, F2, _ = sp.getMesh(); V2 = np.asarray(V2); F2 = np.asarray(F2)
        d, j = cKDTree(V).query(V2); src = used[j]
        nP.append(V2); nN.append(N[src]); nUV.append(UV[src]); nSI.append(SI[src]); nSW.append(SWt[src]); nRG.append(RG[src]); nI.append(F2.reshape(-1) + base); base += len(V2)
    return np.concatenate(nP), np.concatenate(nN), np.concatenate(nUV), np.concatenate(nSI), np.concatenate(nSW), np.concatenate(nRG), np.concatenate(nI)
print('vorher: Eckpunkte', len(P), 'Dreiecke', len(IDX) // 3)
if '--full' not in sys.argv: P, N, UV, SI, SWt, RG, IDX = simplify(P, N, UV, SI, SWt, RG, IDX)
print('Eckpunkte', len(P), 'Dreiecke', len(IDX) // 3, 'uv', UV.min(0).round(3), UV.max(0).round(3))
out = bytearray(); table = {}
def put(name, arr, extra=None):
    while len(out) % 4: out.append(0)
    table[name] = [str(arr.dtype), len(out), int(arr.size)] + ([extra] if extra else []); out.extend(arr.tobytes())
def qpos(name, A):
    lo = A.min(0); hi = A.max(0); q = np.round((A - lo) / (hi - lo) * 65535).astype('<u2'); put(name, q, {'lo': [float(v) for v in lo], 'hi': [float(v) for v in hi]})
def quv(name, A):
    lo = A.min(0); hi = A.max(0); q = np.round((A - lo) / (hi - lo + 1e-12) * 65535).astype('<u2'); put(name, q, {'lo': [float(v) for v in lo], 'hi': [float(v) for v in hi]})
qpos('pos', P); put('nor', np.round(N * 127).astype('i1')); quv('uv', UV); put('si', SI.astype('u1'))
sw = np.round(SWt * 255).astype(int); sw[np.arange(len(sw)), sw.argmax(1)] += 255 - sw.sum(1); put('sw', sw.astype('u1')); put('rg', RG); put('idx', IDX.astype('<u2'))
hairs = {}
for h in ['Hair_Buzzed', 'Hair_SimpleParted', 'Hair_Beard']:
    hg, hb = load(h); HW, _ = worlds(hg); hp, hn, hu, hi = [], [], [], []; b0 = 0
    for ni, node in enumerate(hg['nodes']):
        if 'mesh' not in node: continue
        for pr in hg['meshes'][node['mesh']]['primitives']:
            v = acc(hg, hb, pr['attributes']['POSITION']); nr = acc(hg, hb, pr['attributes']['NORMAL']); M = HW[ni]
            hp.append(v @ M[:3, :3].T + M[:3, 3]); n2 = nr @ M[:3, :3].T; hn.append(n2 / (np.linalg.norm(n2, axis=1, keepdims=True) + 1e-12)); hu.append(acc(hg, hb, pr['attributes']['TEXCOORD_0'])); hi.append(acc(hg, hb, pr['indices']).astype(np.int64).reshape(-1) + b0); b0 += len(v)
    hp = np.concatenate(hp); hn = np.concatenate(hn); hu = np.concatenate(hu); hi = np.concatenate(hi)
    img = [im.get('uri') for im in hg.get('images', [])]
    print(h, 'Eckpunkte', len(hp), 'Dreiecke', len(hi) // 3, 'x', hp[:, 0].min().round(3), hp[:, 0].max().round(3), 'y', hp[:, 1].min().round(3), hp[:, 1].max().round(3), 'z', hp[:, 2].min().round(3), hp[:, 2].max().round(3), img, 'uv', hu.min(0).round(2), hu.max(0).round(2))
    key = h.split('_')[1].lower(); qpos(key + '_pos', hp); put(key + '_nor', np.round(hn * 127).astype('i1')); quv(key + '_uv', hu); put(key + '_idx', hi.astype('<u2')); hairs[key] = 2 if any('Hair_2' in (u or '') for u in img) else 1

# ---------------------------------------------------------------- Laufbewegungen aus der Animationsbibliothek (Quaternius, Universal Animation Library, CC0)
# Die Bibliothek hat dasselbe Skelett mit etwas anderen Massen. Uebertragen wird deshalb die Drehung jedes Knochens im Raum relativ zur Grundhaltung;
# das Becken wird so nachgefuehrt, dass der Standfuss so hoch steht wie im Original (die Figur hat laengere Beine).
import struct
def glb(path):
    dd = open(path, 'rb').read(); n = struct.unpack('<I', dd[12:16])[0]; gg = json.loads(dd[20:20 + n]); off = 20 + n; bl = struct.unpack('<I', dd[off:off + 4])[0]; return gg, [dd[off + 8:off + 8 + bl]]
def qmul(a, b):
    ax, ay, az, aw = a; bx, by, bz, bw = b
    return np.array([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz])
def qinv(a): return np.array([-a[0], -a[1], -a[2], a[3]])
def qrot(q, v): return quat_to_mat(q) @ np.asarray(v, dtype=float)
def clips_from(path, wanted):
    ug, ub = glb(path); UW, upar = worlds(ug); uj = ug['skins'][0]['joints']; un = [ug['nodes'][j]['name'] for j in uj]; assert un == names, 'Skelett weicht ab'
    uidx = {j: k for k, j in enumerate(uj)}; upk = [uidx.get(upar.get(j), -1) for j in uj]
    # Grundhaltung beider Skelette als Drehung im Raum (Wurzel inklusive aller Elternknoten)
    def restq(W, joints): return [np.array(mat_to_quat(W[j][:3, :3] / np.linalg.norm(W[j][:3, :3], axis=0))) for j in joints]
    RA = restq(UW, uj); RC = restq(W, J)
    ulq = [np.array(ug['nodes'][j].get('rotation', [0, 0, 0, 1]), dtype=float) for j in uj]; ult = [np.array(ug['nodes'][j].get('translation', [0, 0, 0]), dtype=float) for j in uj]
    clt = [np.array(b['t']) for b in bones]; cpk = [b['p'] for b in bones]
    rootA = qmul(RA[0], qinv(ulq[0])); rootC = qmul(RC[0], qinv(np.array(bones[0]['q'])))   # Drehung oberhalb der Wurzel
    use = [names.index(n) for n in ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head'] + [n + s for s in ('_l', '_r') for n in ('clavicle', 'upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot', 'ball')]]
    ip = names.index('pelvis'); feet = [names.index(n) for n in ('foot_l', 'ball_l', 'foot_r', 'ball_r')]
    def fk(lq, lt, pk, root, pel=None):
        Wq = [None] * len(lq); Wp = [None] * len(lq)
        for i in range(len(lq)):
            t = pel if (pel is not None and i == ip) else lt[i]
            if pk[i] < 0: Wq[i] = qmul(root, lq[i]); Wp[i] = qrot(root, t)
            else: Wq[i] = qmul(Wq[pk[i]], lq[i]); Wp[i] = Wp[pk[i]] + qrot(Wq[pk[i]], t)
        return Wq, Wp
    _, PA0 = fk(ulq, ult, upk, rootA); _, PC0 = fk([np.array(b['q']) for b in bones], clt, cpk, rootC)
    out = {}
    for an in ug['animations']:
        if an['name'] not in wanted: continue
        rot = {}; tr = None; nk = None
        for c in an['channels']:
            sm_ = an['samplers'][c['sampler']]; k = uidx.get(c['target']['node'])
            if k is None: continue
            assert sm_.get('interpolation', 'LINEAR') == 'LINEAR', sm_.get('interpolation')
            v = acc(ug, ub, sm_['output']); nk = len(v) if nk is None else nk; assert len(v) == nk
            if c['target']['path'] == 'rotation': rot[k] = v
            elif c['target']['path'] == 'translation' and k == ip: tr = v
        Q = np.zeros((nk, len(use), 4)); T = np.zeros((nk, 3)); lz = np.zeros(nk); FP = []
        for f in range(nk):
            lq = [rot[k][f] / np.linalg.norm(rot[k][f]) if k in rot else ulq[k] for k in range(len(uj))]
            pelA = tr[f] if tr is not None else ult[ip]
            WA, PA = fk(lq, ult, upk, rootA, pelA)
            # Zieldrehungen der Figur
            WC = [qmul(qmul(WA[k], qinv(RA[k])), RC[k]) for k in range(len(uj))]
            lc = [qmul(qinv(WC[cpk[k]]) if cpk[k] >= 0 else qinv(rootC), WC[k]) for k in range(len(uj))]
            offW = qrot(qmul(rootA, ulq[0]), pelA - ult[ip]) if False else qrot(WA[0], pelA - ult[ip])
            pelC = clt[ip] + qrot(qinv(WC[0]), offW)
            _, PC = fk(lc, clt, cpk, rootC, pelC)
            supA = min(PA[i][1] - PA0[i][1] for i in feet); supC = min(PC[i][1] - PC0[i][1] for i in feet)
            pelC = pelC + qrot(qinv(WC[0]), np.array([0, supA - supC, 0]))
            _, PC = fk(lc, clt, cpk, rootC, pelC)
            T[f] = pelC - clt[ip]; lz[f] = PC[feet[0]][2] - PC[ip][2]
            FP.append([[PC[i][1], PC[i][2] - PC[ip][2]] for i in (feet[1], feet[3])])
            for m, k in enumerate(use):
                q = lc[k]; Q[f, m] = q if (f == 0 or np.dot(q, Q[f - 1, m]) >= 0) else -q
        loop = an['name'].endswith('_Loop'); n = nk - 1 if loop else nk
        # Schrittlaenge schaetzen: der Fuss am Boden wandert relativ zum Becken nach hinten, so schnell wie die Figur vorwaerts kommt
        FPa = np.array(FP); vs = []
        for f in range(n):
            for k in (0, 1):
                if FPa[f, k, 0] < FPa[:, k, 0].min() + 0.025 and FPa[(f + 1) % nk, k, 0] < FPa[:, k, 0].min() + 0.025 and f + 1 < nk: vs.append((FPa[f, k, 1] - FPa[f + 1, k, 1]) * 30)
        est = float(np.mean(vs)) * n / 30 if vs else 0; print('  geschaetzte Schrittlaenge je Zyklus', round(est, 2), 'm aus', len(vs), 'Bodenbildern')
        out[an['name']] = {'Q': Q[:n], 'T': T[:n], 'n': n, 'off': float(np.argmax(lz[:n])) / n, 'bob': float(T[:n, :].max(0)[2] - T[:n, :].min(0)[2])}
        print('Clip', an['name'], 'Bilder', n, 'linker Fuss vorn bei', round(out[an['name']]['off'], 2), 'Becken-Versatz min/max', T[:n].min(0).round(3), T[:n].max(0).round(3))
    return out, use
CL, CUSE = clips_from(SRC + 'UAL1_Standard.glb', ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop'])
STRIDE = {'Idle_Loop': 0, 'Walk_Loop': 1.3, 'Jog_Fwd_Loop': 5.7, 'Sprint_Loop': 6.2}   # an der Figur gemessen (siehe Schaetzung oben)
clipmeta = {}
for nm, c in CL.items():
    key = nm.split('_')[0].lower(); put('clip_' + key + '_q', np.round(c['Q'] * 32767).astype('<i2')); put('clip_' + key + '_t', c['T'].astype('<f4'))
    clipmeta[key] = {'n': c['n'], 'off': round(c['off'], 4), 'stride': STRIDE[nm], 'fps': 30}

def jpg(name, size, q, mode='RGB'):
    im = Image.open(SRC + name).convert(mode).resize((size, size), Image.LANCZOS); b = io.BytesIO(); im.save(b, 'JPEG', quality=q); print(name, size, len(b.getvalue()), 'Bytes'); return 'data:image/jpeg;base64,' + base64.b64encode(b.getvalue()).decode()
tex = {'skin': jpg('T_Superhero_Male_Dark.png', 1024, 80), 'eye': jpg('T_Eye_Brown.png', 128, 85), 'hair1': jpg('T_Hair_1_BaseColor.png', 512, 72, 'L')}
joints = {k: [round(float(x), 4) for x in v] for k, v in jp.items() if not k.endswith('leaf_l') and not k.endswith('leaf_r')}
meta = {'bones': bones, 'K': K, 'joints': joints, 'table': table, 'hairs': hairs, 'clips': clipmeta, 'clipBones': CUSE, 'source': 'Quaternius: Universal Base Characters und Universal Animation Library (Standard), CC0 1.0'}
js = '// Spielerfigur: Koerper, Frisuren und Hauttextur aus "Universal Base Characters" von Quaternius (quaternius.com), Lizenz CC0 1.0.\n// Mit tools/convert.py fuers Spiel verkleinert. Nicht von Hand aendern.\nexport default ' + json.dumps({'meta': meta, 'bin': base64.b64encode(bytes(out)).decode(), 'tex': tex}, separators=(',', ':')) + ';\n'
open(OUT + 'athlete.js', 'w').write(js)
print('athlete.js', len(js), 'Zeichen, Binaerteil', len(out))
