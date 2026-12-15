# Grafikoni za QA izvještaj 2.0.4: eksperimenti korekcije osvjetljenja (G-08), K-means i geometrija.
# Upotreba: python3 -I plots204.py <out-wb> <out-km> <out-geo> <folder_grafikona>
import sys, csv, os, json
import numpy as np
import matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt

WB, KM, GEO, OUT = sys.argv[1:5]; os.makedirs(OUT, exist_ok=True)
S = ['#257de0', '#f47230', '#00b894', '#f2a600']  # validirani kategorijski redoslijed (isti kao u ranijim izvještajima)
INK, INK2, GRID = '#191919', '#666666', '#e6e6e6'
plt.rcParams.update({'font.size': 10, 'axes.edgecolor': '#999999', 'axes.labelcolor': INK, 'xtick.color': INK2, 'ytick.color': INK2,
                     'axes.grid': True, 'grid.color': GRID, 'grid.linewidth': 0.8, 'axes.spines.top': False, 'axes.spines.right': False, 'lines.linewidth': 2})
NOTE = 'Sintetički podaci (generisane scene, ne fotografije stolice). Nije dokaz kliničke tačnosti niti ponašanja stvarne kamere.'
def fin(fig, name, title, note=NOTE):
    fig.suptitle(title, x=0.01, ha='left', fontsize=12, color=INK, fontweight='bold')
    fig.text(0.01, -0.03, note, fontsize=8, color=INK2, ha='left', va='bottom')
    fig.savefig(os.path.join(OUT, name), dpi=130, bbox_inches='tight'); plt.close(fig)

W = json.load(open(os.path.join(WB, 'wb-sazetak.json'), encoding='utf-8'))
METH = ['bez_korekcije', 'kontrola_produkcija', 'kontrola_auto', 'kontrola_bez_odbacivanja', 'bez_odbacivanja_pojacanje_do_12', 'g08_kandidat', 'von_kries_lms', 'bradford', 'gray_world', 'white_patch']
NAMES = {'bez_korekcije': 'bez korekcije', 'kontrola_produkcija': 'postojeći (produkcija, ručna ref.)', 'kontrola_auto': 'postojeći (automatski)',
         'kontrola_bez_odbacivanja': 'postojeći bez odbacivanja ref.', 'bez_odbacivanja_pojacanje_do_12': 'bez odbacivanja, pojačanje ≤ 12',
         'g08_kandidat': 'kandidat G-08 (blaži prag)', 'von_kries_lms': 'von Kries (LMS)', 'bradford': 'Bradford', 'gray_world': 'Gray World', 'white_patch': 'White Patch'}
def rows(key, model=None):
    d = {r['metoda']: r for r in W[key] if model is None or r.get('model') == model}
    return [d[m] for m in METH]

# ---- 1. ΔE00 po metodi i skupu (medijan i P95) ----
panels = [('A: kao E3 (dijagonalni model)', rows('A_po_metodi')), ('B: generalizacija, dijagonalni', rows('B_po_modelu_metodi', 'dijagonalni')),
          ('B: generalizacija, spektralni', rows('B_po_modelu_metodi', 'spektralni')), ('C: pogrešna (obojena) referenca', rows('C_po_metodi')),
          ('D: obojena pozadina', rows('D_po_metodi'))]
fig, axs = plt.subplots(1, 5, figsize=(20, 5.2), sharey=True)
y = np.arange(len(METH))[::-1]
for ax, (t, rs) in zip(axs, panels):
    med = [r['de00_medijan'] for r in rs]; p95 = [r['de00_p95'] for r in rs]; mean = [r['de00_srednja'] for r in rs]
    for yi, a, b in zip(y, med, p95): ax.plot([a, b], [yi, yi], color='#bbbbbb', lw=2, zorder=1)
    ax.scatter(med, y, s=46, color=S[0], zorder=3, label='medijan', edgecolor='white', linewidth=1.5)
    ax.scatter(mean, y, s=40, color=S[2], marker='D', zorder=3, label='srednja vrijednost', edgecolor='white', linewidth=1.5)
    ax.scatter(p95, y, s=46, color=S[1], zorder=3, label='95. percentil', edgecolor='white', linewidth=1.5)
    for yi, v in zip(y, p95): ax.annotate(f'{v:.1f}'.replace('.', ','), (v, yi), xytext=(5, -3), textcoords='offset points', fontsize=7, color=INK)
    ax.set_title(t, fontsize=10, color=INK); ax.set_xlabel('ΔE00 prema stvarnoj boji'); ax.set_xlim(0, 36)
axs[0].set_yticks(y); axs[0].set_yticklabels([NAMES[m] for m in METH])
fig.legend(*axs[0].get_legend_handles_labels(), fontsize=9, loc='upper right', ncol=3, frameon=False, bbox_to_anchor=(1.0, 1.02))
fin(fig, '01-wb-de00-po-metodi.png', 'G-08: greška boje poslije korekcije osvjetljenja (ΔE00; manje je bolje). Produkcijski algoritam nije mijenjan.',
    NOTE + ' Dijagonalni model favorizuje postojeći algoritam (pod njim je tačan); spektralni nije tačan ni za jednu dijagonalnu metodu.')

# ---- 2. Slaganje kategorije po CCT (skup A) ----
fig, ax = plt.subplots(figsize=(9, 4.6))
sel = [('kontrola_produkcija', S[0], 'o'), ('kontrola_bez_odbacivanja', S[1], 's'), ('gray_world', S[2], 'D')]
for m, c, mk in sel:
    rs = sorted([r for r in W['A_po_metodi_cct'] if r['metoda'] == m], key=lambda r: int(r['cct']))
    xs = [int(r['cct']) for r in rs]; ys = [r['slaganje_pct'] for r in rs]
    ax.plot(xs, ys, color=c, marker=mk, markersize=8, markeredgecolor='white', markeredgewidth=1.5, label=NAMES[m])
acc = sorted([r for r in W['A_po_metodi_cct'] if r['metoda'] == 'kontrola_produkcija'], key=lambda r: int(r['cct']))
for i, r in enumerate(acc):
    k, n = r['referenca_prihvacena'].split('/')
    if k != n: ax.annotate(f'ručna ref. prihvaćena {k}/{n}', (int(r['cct']), 30 - 8 * i), fontsize=7.5, color=INK2, ha='left')
ax.legend(fontsize=8.5, loc='lower right', framealpha=0.95, title='od 3000 K postojeći i „bez odbacivanja“ se poklapaju', title_fontsize=7.5)
ax.set_xlabel('temperatura boje svjetla (K)'); ax.set_ylabel('% scena: ista kategorija kao stvarna boja'); ax.set_ylim(0, 105); ax.set_xlim(2000, 11000)
fin(fig, '02-wb-slaganje-po-cct.png', 'G-08: slaganje kategorije po temperaturi svjetla (skup A, 60 scena po tački)')

# ---- 3. Propuštene "sumnjive" nijanse ----
fig, axs = plt.subplots(1, 3, figsize=(17, 4.8), sharey=True)
for ax, (t, rs) in zip(axs, [panels[0], panels[2], panels[3]]):
    k = [int(r['sumnjiva_propustena'].split('/')[0]) for r in rs]; n = [int(r['sumnjiva_propustena'].split('/')[1]) for r in rs]
    v = [100 * a / b if b else 0 for a, b in zip(k, n)]
    ax.barh(y, v, color=S[0], height=0.6, edgecolor='white', linewidth=2)
    for yi, vi, a, b in zip(y, v, k, n): ax.annotate(f'{a}/{b}', (vi, yi), xytext=(4, 0), textcoords='offset points', fontsize=7.5, va='center', color=INK)
    ax.set_title(t, fontsize=10, color=INK); ax.set_xlabel('% stvarno crvenih/tamnocrvenih/crnih boja koje poslije korekcije nisu „sumnjive“'); ax.set_xlim(0, 45)
axs[0].set_yticks(y); axs[0].set_yticklabels([NAMES[m] for m in METH])
fin(fig, '03-wb-propustene-sumnjive.png', 'G-08: koliko korekcija „sakrije“ crvenu, tamnocrvenu ili crnu boju (manje je bolje)')

# ---- 4. K-means vs produkcija (E9) ----
K = json.load(open(os.path.join(KM, 'kmeans-sazetak.json'), encoding='utf-8'))
e9 = K['E9_po_udjelu']; xs = [100 * float(r['udio_mrlje']) for r in e9]
frac = lambda s: 100 * int(s.split('/')[0]) / int(s.split('/')[1])
fig, ax = plt.subplots(figsize=(9, 4.6))
for key, c, mk, lab in [('mrlja_bar_djelimicno_u_krugu', S[2], 'D', 'mrlja bar djelimično u krugovima (gornja granica)'), ('kmeans_sumnjiva_grupa', S[1], 's', 'K-means: postoji „sumnjiva“ grupa'), ('produkcija_sumnjiva', S[0], 'o', 'produkcija: moguća krv prijavljena')]:
    ys = [frac(r[key]) for r in e9]
    ax.plot(xs, ys, color=c, marker=mk, markersize=8, markeredgecolor='white', markeredgewidth=1.5, label=lab)
ax.set_xlabel('veličina crvene mrlje (parametar scene E9, % )'); ax.set_ylabel('% scena (100 po tački)'); ax.set_ylim(0, 100); ax.legend(fontsize=8.5, loc='lower right', framealpha=0.95)
fin(fig, '04-kmeans-e9.png', 'K-means (eksperimentalno) i produkcija na scenama E9: iste tačke i seed. K-means ne utiče na zaključak.')

# ---- 5. Geometrija: greška rastera po obimu ----
rs = list(csv.DictReader(open(os.path.join(GEO, 'geometrija-raster-vs-analiticki.csv'), encoding='utf-8')))
v = np.array([float(r['razlika_po_obimu']) for r in rs])
fig, ax = plt.subplots(figsize=(9, 4.2))
ax.hist(v, bins=40, color=S[0], edgecolor='white', linewidth=1)
ax.axvline(0.1, color=S[1], lw=2); ax.axvline(-0.1, color=S[1], lw=2)
ax.annotate('granica u testovima ±0,1 · obim', (0.1, ax.get_ylim()[1] * 0.9), xytext=(-6, 0), textcoords='offset points', ha='right', fontsize=8.5, color=INK)
ax.set_xlabel('(raster − analitička površina unije) / ukupni obim krugova [piksela po pikselu obima]'); ax.set_ylabel('broj konfiguracija (od 1000)')
fin(fig, '05-geometrija-raster-vs-analiticki.png', 'Geometrija: rasterska unija krugova prema tačnoj (Greenova teorema) površini, 1000 nasumičnih konfiguracija',
    'Nasumične konfiguracije od 1 do 12 krugova (seed 20260416), krugovi unutar slike 1600×1200. Ovo je provjera matematike, ne mjerenje na fotografijama.')
print('ok', sorted(os.listdir(OUT)))
