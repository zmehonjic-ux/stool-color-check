// Web Worker: teška obrada fotografije van glavnog threada, da interfejs ne zastaje.
import { analyze, globalQuality, autoWhite, segment, makeWB, clusterRegions } from './image.js';

let img = null, gq = null, auto = null;
self.postMessage({ ready: true }); // javlja glavnom threadu da je modul učitan

self.onmessage = e => {
  const { id, type } = e.data;
  try {
    if (type === 'load') {
      img = { width: e.data.width, height: e.data.height, data: new Uint8ClampedArray(e.data.buffer) };
      gq = globalQuality(img); auto = autoWhite(img); // računa se jednom po fotografiji
      self.postMessage({ id, ok: true, result: { gq, auto } });
    } else if (type === 'analyze') {
      if (!img) throw new Error('nema slike');
      self.postMessage({ id, ok: true, result: analyze(img, { regions: e.data.regions, reference: e.data.reference, gq, auto }) });
    } else if (type === 'segment') {
      if (!img) throw new Error('nema slike');
      const wb = e.data.gains ? { gains: e.data.gains } : makeWB(auto.ref, 'bijela');
      self.postMessage({ id, ok: true, result: segment(img, wb) });
    } else if (type === 'kmeans') {
      if (!img) throw new Error('nema slike');
      self.postMessage({ id, ok: true, result: clusterRegions(img, e.data.regions, { gains: e.data.gains }, e.data.k || 3) });
    } else if (type === 'clear') {
      img = gq = auto = null;
      self.postMessage({ id, ok: true, result: null });
    }
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err && err.message || err) });
  }
};
