# Charts for docs/RESULTS.md, drawn from the committed result files in experimental/results/.
# Usage (from the repository root):  python3 experimental/scripts/make-charts.py experimental/results docs/images
# Every number comes from synthetic (generated) scenes. None of these charts is evidence of clinical accuracy.
import sys, os, csv, json
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

RES, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
S = ['#257de0', '#f47230', '#00b894', '#f2a600']  # fixed categorical order, same as earlier QA reports
INK, INK2, GRID = '#191919', '#666666', '#e6e6e6'
plt.rcParams.update({'font.size': 10, 'axes.edgecolor': '#999999', 'axes.labelcolor': INK, 'xtick.color': INK2, 'ytick.color': INK2,
                     'axes.grid': True, 'grid.color': GRID, 'grid.linewidth': 0.8, 'axes.spines.top': False, 'axes.spines.right': False,
                     'lines.linewidth': 2})
NOTE = 'Synthetic data (generated scenes, not photos of stool). Not evidence of clinical accuracy or of real-camera behavior.'


def fin(fig, name, title, note=NOTE):
    fig.suptitle(title, x=0.01, ha='left', fontsize=12, color=INK, fontweight='bold')
    fig.text(0.01, -0.03, note, fontsize=8, color=INK2, ha='left', va='bottom')
    fig.savefig(os.path.join(OUT, name), dpi=130, bbox_inches='tight')
    plt.close(fig)


frac = lambda s: (int(s.split('/')[0]), int(s.split('/')[1]))

# ---- 1. End-to-end outcome by version (numbers from the QA reports of 2.0.2 and 2.0.3; 2.0.4-2.1.0 identical) ----
V = json.load(open(os.path.join(RES, 'versions-end-to-end.json')))
labels = [r['version'] for r in V['rows']]
fig, axs = plt.subplots(1, 2, figsize=(12, 4.2))
for ax, key, title, color in [(axs[0], 'false_reassurance', 'False reassurance: blood scene reported as level 0', S[0]),
                              (axs[1], 'false_alarm', 'False alarm: non-blood scene flagged as possible blood', S[1])]:
    ks = [r[key][0] for r in V['rows']]; ns = [r[key][1] for r in V['rows']]
    pct = [100 * k / n for k, n in zip(ks, ns)]
    x = np.arange(len(labels))
    ax.bar(x, pct, color=color, width=0.55, edgecolor='white', linewidth=2)
    for xi, p, k, n in zip(x, pct, ks, ns):
        ax.annotate(f'{k}/{n}', (xi, p), xytext=(0, 4), textcoords='offset points', ha='center', fontsize=9, color=INK)
    ax.set_xticks(x); ax.set_xticklabels(labels); ax.set_ylabel('% of scenes'); ax.set_title(title, fontsize=10, color=INK)
    ax.set_ylim(0, max(pct) * 1.25 + 1)
fin(fig, 'results-01-end-to-end-by-version.png', 'End-to-end rule outcome on 5,897 synthetic scenes, by app version',
    NOTE + ' "Level 0" = NO WARNING SIGNS REPORTED. Since 2.0.3 a photo never yields level 0.')

# ---- 2. Color description that missed blood, per experiment (2.0.5 run; color code identical in 2.1.0) ----
rows = [r for r in csv.DictReader(open(os.path.join(RES, 'colorimetry', 'T_M_glavno_po_eksperimentu.csv'), encoding='utf-8')) if r['exp'].startswith('E')]
NAMES = {'E3': 'E3 light color (CCT)', 'E3b': 'E3b exposure', 'E4': 'E4 wrong white reference', 'E5': 'E5 sensor noise', 'E5b': 'E5b noise + low light',
         'E6': 'E6 JPEG compression', 'E6b': 'E6b JPEG + red spot', 'E7': 'E7 shadow / glare', 'E8b': 'E8b speckled mixture', 'E9': 'E9 small red spot, random areas',
         'E9b': 'E9b uniform color, several areas', 'E10': 'E10 poor quality'}
rows = [r for r in rows if int(r['opis_propustio_krv_n'] or 0) > 0]
y = np.arange(len(rows))[::-1]
k = [int(r['opis_propustio_krv_k']) for r in rows]; n = [int(r['opis_propustio_krv_n']) for r in rows]
v = [100 * a / b for a, b in zip(k, n)]
fig, ax = plt.subplots(figsize=(9.5, 5))
ax.barh(y, v, color=S[0], height=0.6, edgecolor='white', linewidth=2)
for yi, vi, a, b in zip(y, v, k, n):
    ax.annotate(f'{a}/{b}', (vi, yi), xytext=(4, 0), textcoords='offset points', va='center', fontsize=8.5, color=INK)
ax.set_yticks(y); ax.set_yticklabels([NAMES.get(r['exp'], r['exp']) for r in rows]); ax.set_xlim(0, 70)
ax.set_xlabel('% of blood scenes whose color description did NOT mention possible blood')
fin(fig, 'results-02-color-missed-blood-by-experiment.png', 'Where the color description misses blood (synthetic stress tests)',
    NOTE + ' Since 2.0.3 such a miss never produces a reassuring level-0 result; the user still sees "NO CONCLUSION".')

# ---- 3. Category agreement by light color temperature (E3) ----
rows = list(csv.DictReader(open(os.path.join(RES, 'colorimetry', 'T_E3_po_cct_wb.csv'), encoding='utf-8')))
fig, ax = plt.subplots(figsize=(9, 4.4))
for wb, c, mk, lab in [('auto', S[0], 'o', 'automatic white balance'), ('manual', S[1], 's', 'white reference marked by the user')]:
    rs = sorted([r for r in rows if r['wb'] == wb], key=lambda r: int(r['cct']))
    ax.plot([int(r['cct']) for r in rs], [float(r['slaganje_sa_ref_pct']) for r in rs], color=c, marker=mk, markersize=8,
            markeredgecolor='white', markeredgewidth=1.5, label=lab)
ax.set_xlabel('color temperature of the light (K)'); ax.set_ylabel('% scenes: same category as the true color'); ax.set_ylim(0, 105)
ax.legend(fontsize=9, loc='lower right', framealpha=0.95)
fin(fig, 'results-03-agreement-by-light.png', 'Color category agreement under colored light (E3, 60 scenes per point)',
    NOTE + ' Warm light below about 3000 K is the known weak point (open issue G-08).')

# ---- 4. White-balance methods (G-08 study, 2.0.4 run; experimental code only) ----
W = json.load(open(os.path.join(RES, 'wb-g08', 'wb-sazetak.json'), encoding='utf-8'))
METH = ['bez_korekcije', 'kontrola_produkcija', 'kontrola_bez_odbacivanja', 'g08_kandidat', 'von_kries_lms', 'bradford', 'gray_world', 'white_patch']
MN = {'bez_korekcije': 'no correction', 'kontrola_produkcija': 'current algorithm (in the app)', 'kontrola_bez_odbacivanja': 'current, never reject reference',
      'g08_kandidat': 'G-08 candidate (looser threshold)', 'von_kries_lms': 'von Kries (LMS)', 'bradford': 'Bradford', 'gray_world': 'Gray World', 'white_patch': 'White Patch'}


def rowsW(key, model=None):
    d = {r['metoda']: r for r in W[key] if model is None or r.get('model') == model}
    return [d[m] for m in METH]


panels = [('Diagonal light model', rowsW('B_po_modelu_metodi', 'dijagonalni')), ('Spectral light model', rowsW('B_po_modelu_metodi', 'spektralni')),
          ('Wrong (colored) reference', rowsW('C_po_metodi'))]
fig, axs = plt.subplots(1, 3, figsize=(16, 4.8), sharey=True)
y = np.arange(len(METH))[::-1]
for ax, (t, rs) in zip(axs, panels):
    med = [r['de00_medijan'] for r in rs]; p95 = [r['de00_p95'] for r in rs]
    for yi, a, b in zip(y, med, p95):
        ax.plot([a, b], [yi, yi], color='#bbbbbb', lw=2, zorder=1)
    ax.scatter(med, y, s=46, color=S[0], zorder=3, label='median', edgecolor='white', linewidth=1.5)
    ax.scatter(p95, y, s=46, color=S[1], zorder=3, label='95th percentile', edgecolor='white', linewidth=1.5)
    for yi, val in zip(y, p95):
        ax.annotate(f'{val:.1f}', (val, yi), xytext=(5, -3), textcoords='offset points', fontsize=7, color=INK)
    ax.set_title(t, fontsize=10, color=INK); ax.set_xlabel('ΔE00 to the true surface color'); ax.set_xlim(0, 36)
axs[0].set_yticks(y); axs[0].set_yticklabels([MN[m] for m in METH])
fig.legend(*axs[0].get_legend_handles_labels(), fontsize=9, loc='upper right', ncol=2, frameon=False, bbox_to_anchor=(1.0, 1.02))
fin(fig, 'results-04-white-balance-methods.png', 'Experimental white-balance methods (lower is better). The app algorithm was NOT changed.',
    NOTE + ' The diagonal model favours diagonal methods by construction; the spectral model is exact for none of them.')

# ---- 5. K-means on E9 scenes ----
K = json.load(open(os.path.join(RES, 'kmeans', 'kmeans-sazetak.json'), encoding='utf-8'))
e9 = K['E9_po_udjelu']; xs = [100 * float(r['udio_mrlje']) for r in e9]
fig, ax = plt.subplots(figsize=(9, 4.4))
for key, c, mk, lab in [('mrlja_bar_djelimicno_u_krugu', S[2], 'D', 'red spot at least partly inside the circles (upper bound)'),
                        ('kmeans_sumnjiva_grupa', S[1], 's', 'K-means: a "suspicious" cluster exists'),
                        ('produkcija_sumnjiva', S[0], 'o', 'app: possible blood reported')]:
    ys = [100 * frac(r[key])[0] / frac(r[key])[1] for r in e9]
    ax.plot(xs, ys, color=c, marker=mk, markersize=8, markeredgecolor='white', markeredgewidth=1.5, label=lab)
ax.set_xlabel('red spot size (E9 scene parameter, % of stool)'); ax.set_ylabel('% of scenes (100 per point)'); ax.set_ylim(0, 100)
ax.legend(fontsize=8.5, loc='lower right', framealpha=0.95)
fin(fig, 'results-05-kmeans-e9.png', 'K-means (experimental) vs. the app on E9 scenes. K-means never affects the result.')

# ---- 6. Geometry: raster vs exact area ----
rs = list(csv.DictReader(open(os.path.join(RES, 'geometry', 'geometrija-raster-vs-analiticki.csv'), encoding='utf-8')))
v = np.array([float(r['razlika_po_obimu']) for r in rs])
fig, ax = plt.subplots(figsize=(9, 4.2))
ax.hist(v, bins=40, color=S[0], edgecolor='white', linewidth=1)
ax.axvline(0.1, color=S[1], lw=2); ax.axvline(-0.1, color=S[1], lw=2)
ax.annotate('test bound ±0.1 × perimeter', (0.1, ax.get_ylim()[1] * 0.9), xytext=(-6, 0), textcoords='offset points', ha='right', fontsize=8.5, color=INK)
ax.set_xlabel('(raster − exact union area) / total circle perimeter'); ax.set_ylabel('configurations (of 1000)')
fin(fig, 'results-06-geometry-raster-vs-exact.png', 'Circle-union area: pixel raster vs. exact area from Green\'s theorem (1000 random configurations)',
    'Random configurations of 1 to 12 circles (seed 20260416) in a 1600×1200 image. A check of the mathematics, not a measurement on photos.')

# ---- 7. Measured complexity ----
C = json.load(open(os.path.join(RES, 'complexity', 'slozenost.json'), encoding='utf-8'))
rows = C['rows']; ns = [r['n'] for r in rows]
fig, ax = plt.subplots(figsize=(9, 4.4))
for key, c, mk in [('unionAreaExact_ms', S[0], 'o'), ('coverageGeometry_ms', S[1], 's'), ('polygonIsSimple_ms', S[2], 'D')]:
    name = key.replace('_ms', '')
    ax.loglog(ns, [r[key] for r in rows], color=c, marker=mk, markersize=7, markeredgecolor='white', markeredgewidth=1.2,
              label=f'{name} (slope {C["nagib_zadnje_3_tacke"][name]:.2f})')
ax.set_xlabel('n (circles, or polygon points)'); ax.set_ylabel('time per call (ms, log scale)'); ax.legend(fontsize=9, loc='upper left', framealpha=0.95)
fin(fig, 'results-07-complexity.png', 'Measured running time (log–log). Slope ≈ exponent: 3 for O(n³), 2 for O(n²), 1 for O(n)',
    'Node.js on one CPU core of the build machine; absolute times depend on the machine, the slopes are what matters.')

# ---- 8. E9 multi-area sampling ----
rows = list(csv.DictReader(open(os.path.join(RES, 'colorimetry', 'T_E9_mrlja.csv'), encoding='utf-8')))
fig, ax = plt.subplots(figsize=(9, 4.4))
for pts, c, mk in [('1', S[0], 'o'), ('2', S[1], 's'), ('3', S[2], 'D'), ('5', S[3], '^')]:
    rs = [r for r in rows if r['tacaka'] == pts]
    ax.plot([100 * float(r['udio_mrlje']) for r in rs], [float(r['krv_prijavljena_pct']) for r in rs], color=c, marker=mk, markersize=8,
            markeredgecolor='white', markeredgewidth=1.5, label=f'{pts} marked area' + ('s' if pts != '1' else ''))
ax.set_xlabel('red spot size (% of stool)'); ax.set_ylabel('% scenes where possible blood was reported'); ax.set_ylim(0, 105)
ax.legend(fontsize=9, loc='lower right', framealpha=0.95, title='random areas on the stool', title_fontsize=8)
fin(fig, 'results-08-sampling-areas.png', 'Why the app asks for at least 3 areas: random sampling of a stool with a red spot (E9, 25 scenes per point)',
    NOTE + ' The "3 areas" advice is a technical sampling recommendation, not a medical threshold.')
print('ok', sorted(os.listdir(OUT)))
