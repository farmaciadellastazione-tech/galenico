// Lotti scaduti o in scadenza (entro 60 giorni, come il riquadro dell'Inventario)
// (decisione dell'utente, 2026-12-04): un lotto a scadenza ravvicinata non si usa
// nelle preparazioni (il preparato scadrebbe troppo presto). Nella Scheda resta
// nel menu, segnato, ma non viene mai scelto in automatico; il prezzo senza lotto
// scelto usa i lotti buoni. I lotti chiusi spariscono dagli avvisi dell'Inventario.
// "Oggi" è fissato al 2026-09-01 in tests/_app-vm.js.
import { describe, it, expect, beforeAll } from 'vitest';
import { buildApp } from './_app-vm.js';

const UNG = { prep:'unguento', tariff:'semisolida', scheda:'unguento' };
const RIGHE = [ {nome:'Olio di ricino', qty:'10', unit:'g'}, {nome:'Vaselina bianca', qty:'40', unit:'g'} ];

describe('Lotti scaduti / in scadenza', () => {
  let A;
  beforeAll(() => { A = buildApp(); });

  it('stato del lotto: scaduto, in scadenza entro 60 giorni, buono', () => {
    const oggi = new Date('2026-09-01T00:00:00');
    expect(A.ctx.statoScadenzaLotto('2026-08', oggi)).toBe('scaduto');
    expect(A.ctx.statoScadenzaLotto('2026-10', oggi)).toBe('in-scadenza');
    expect(A.ctx.statoScadenzaLotto('2026-12', oggi)).toBe('');
    expect(A.ctx.statoScadenzaLotto('', oggi)).toBe('');
  });

  it('lotto scaduto e lotto buono: si sceglie il buono, lo scaduto resta nel menu segnato', () => {
    A.run(UNG, RIGHE, { 't-fl':'0' }, [
      { nome: 'Olio di ricino', prezzo: 0.02, lottoInt: 'VEC', scad: '2026-08' },
      { nome: 'Olio di ricino', prezzo: 0.03, lottoInt: 'NUO', scad: '2027-06' } ]);
    A.ctx.schedaLottiRender(true, true);
    expect(A.ctx.liberaRighe[0].lotto).toBe('NUO');
    const cand = A.ctx.trovaLottiSostanza('Olio di ricino');
    expect(cand.map(c => c.lotto)).toEqual(['VEC', 'NUO']);
    expect(cand[0].stato).toBe('scaduto');
    const opts = A.byId('s-lotto-r0-sel').children.map(o => o.textContent);
    expect(opts.some(t => /scaduto/i.test(t) && t.includes('VEC'))).toBe(true);
  });

  it('solo un lotto in scadenza: proposto ma non scelto', () => {
    A.run(UNG, RIGHE, { 't-fl':'0' }, [ { nome: 'Olio di ricino', prezzo: 0.03, lottoInt: 'R1', scad: '2026-10' } ]);
    A.ctx.schedaLottiRender(true, true);
    expect(A.ctx.liberaRighe[0].lotto).toBe('');
    expect(A.ctx.trovaLottiSostanza('Olio di ricino').map(c => c.lotto)).toEqual(['R1']);
  });

  it('lotto fisso (PA) della Scheda: il lotto in scadenza non viene preselezionato', () => {
    A.run(UNG, [ {nome:'Olio di ricino', qty:'10', unit:'g', isPa:true}, {nome:'Vaselina bianca', qty:'40', unit:'g'} ], { 't-fl':'0' },
          [ { nome: 'Olio di ricino', prezzo: 0.03, lottoInt: 'R1', scad: '2026-10' } ]);
    A.ctx.compilaScheda();
    expect(A.byId('s-lotto-as').value).toBe('');
  });

  it('prezzo senza lotto scelto: vale il lotto buono, non quello in scadenza', () => {
    const inv = [ { nome: 'Olio di ricino', prezzo: 0.02, lottoInt: 'VEC', scad: '2026-10' },
                  { nome: 'Olio di ricino', prezzo: 0.03, lottoInt: 'NUO', scad: '2027-06' } ];
    expect(A.ctx.invTrovaPerPrezzo('Olio di ricino', inv).lottoInt).toBe('NUO');
    expect(A.ctx.invLottiPrezziDiversi('Olio di ricino', inv)).toBe(false);
    // scelto a mano, vale il suo prezzo
    expect(A.ctx.invTrovaPerPrezzo('Olio di ricino', inv, 'VEC').prezzo).toBe(0.02);
  });
});

describe('Avvisi scadenze dell\'Inventario', () => {
  let A;
  beforeAll(() => { A = buildApp(); });

  it('un lotto chiuso non compare fra SCADUTI né fra in scadenza', () => {
    A.setInv([ { nome: 'Olio di ricino', lottoInt: 'VEC', scad: '2026-08', dataCh: '2026-08-20' },
               { nome: 'Olio di mandorle', lottoInt: 'M1', scad: '2026-10', dataCh: '2026-08-20' } ]);
    A.ctx.invRender();
    const html = A.byId('inv-alerts').innerHTML;
    expect(html).not.toContain('Olio di ricino');
    expect(html).not.toContain('Olio di mandorle');
  });

  it('un lotto aperto (es. sostanza obbligatoria) scaduto resta negli avvisi', () => {
    A.setInv([ { nome: 'Carbone attivo', lottoInt: 'C1', scad: '2026-08' } ]);
    A.ctx.invRender();
    expect(A.byId('inv-alerts').innerHTML).toMatch(/SCADUTI:.*Carbone attivo/);
  });
});
