// Scheda sul cellulare (≤600 px): l'intestazione logo | farmacia | "Scheda n."
// stava su una riga sola e non poteva andare a capo. Il logo (≈200 px) più il
// testo superavano i ≈250 px utili: il titolo usciva dal riquadro e la pagina
// scorreva di lato (screenshot 11/12/2026). Sul cellulare l'intestazione va a
// capo, il logo ha una larghezza massima e il margine interno è ridotto.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');

// Testo CSS di tutti i blocchi @media (max-width: 600px) (con graffe annidate).
function cssCellulare() {
  let out = '';
  const re = /@media\s*\(\s*max-width\s*:\s*600px\s*\)\s*\{/g;
  let m;
  while ((m = re.exec(html))) {
    let i = re.lastIndex, liv = 1;
    while (liv > 0 && i < html.length) { if (html[i] === '{') liv++; else if (html[i] === '}') liv--; i++; }
    out += html.slice(re.lastIndex, i - 1) + '\n';
  }
  return out;
}
const regola = (css, sel) => {
  const esc = sel.replace(/[.#]/g, '\\$&');
  const m = css.match(new RegExp('(?:^|[\\s,}])' + esc + '\\s*(?:,[^{]*)?\\{([^}]*)\\}'));
  return m ? m[1] : '';
};

describe('Scheda sul cellulare', () => {
  const css = cssCellulare();

  it("l'intestazione va a capo", () => {
    expect(regola(css, '.scheda-header')).toMatch(/flex-wrap:\s*wrap/);
    expect(regola(css, '.scheda-farmacia')).toMatch(/flex-wrap:\s*wrap/);
  });

  it('il logo non supera la larghezza della scheda', () => {
    expect(regola(css, '.scheda-logo')).toMatch(/max-width:\s*100%/);
  });

  it('margine interno ridotto', () => {
    const r = regola(css, '#scheda-preview');
    const pad = r.match(/padding:\s*([0-9.]+)rem/);
    expect(pad).not.toBeNull();
    expect(parseFloat(pad[1])).toBeLessThanOrEqual(1);
  });

  it('firme una sotto l\'altra', () => {
    expect(regola(css, '.scheda-firma')).toMatch(/grid-template-columns:\s*1fr\s*;/);
  });
});
