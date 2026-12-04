// Lista "Da ordinare": scrivere nelle note o nella q.tà minima non deve
// ridisegnare la lista (il campo verrebbe sostituito e il cursore perso a ogni
// lettera). Il testo dell'utente nei campi e nel nome va protetto (virgolette,
// < >), altrimenti la nota appare tagliata quando la lista si ridisegna.
import { describe, it, expect, beforeEach } from 'vitest';
import { buildApp } from './_app-vm.js';

let app;
const ORDINI = () => JSON.parse(app.ctx.localStorage.getItem('gal_ordini') || '[]');

beforeEach(() => {
  app = buildApp();
  app.ctx.localStorage.setItem('gal_ordini', JSON.stringify([
    { nome: 'Acido salicilico', minOrd: '', note: '', ts: 1 },
    { nome: 'Vaselina', minOrd: '', note: '', ts: 2 },
  ]));
  app.ctx.ordiniRender();
});

describe('ordini: scrittura nelle note', () => {
  it('salva la nota senza ridisegnare la lista', () => {
    const lista = app.byId('ordini-lista');
    lista.innerHTML = 'SEGNAPOSTO';
    app.ctx.ordiniAggiornaNota(0, 'note', 'urgente');
    expect(ORDINI()[0].note).toBe('urgente');
    expect(lista.innerHTML).toBe('SEGNAPOSTO');
  });

  it('salva la q.tà minima senza ridisegnare la lista', () => {
    const lista = app.byId('ordini-lista');
    lista.innerHTML = 'SEGNAPOSTO';
    app.ctx.ordiniAggiornaNota(1, 'minOrd', '500 g');
    expect(ORDINI()[1].minOrd).toBe('500 g');
    expect(lista.innerHTML).toBe('SEGNAPOSTO');
  });

  it('lettere digitate una alla volta finiscono tutte nella nota', () => {
    let v = '';
    for (const c of 'da 100 g') { v += c; app.ctx.ordiniAggiornaNota(0, 'note', v); }
    expect(ORDINI()[0].note).toBe('da 100 g');
  });

  it('aggiungere o togliere una sostanza ridisegna ancora la lista', () => {
    const lista = app.byId('ordini-lista');
    lista.innerHTML = 'SEGNAPOSTO';
    app.ctx.ordinaAggiungi('Glicerolo', '');
    expect(lista.innerHTML).toContain('Glicerolo');
    lista.innerHTML = 'SEGNAPOSTO';
    app.ctx.ordinaRimuovi(0);
    expect(lista.innerHTML).not.toContain('Acido salicilico');
  });
});

describe('ordini: testo protetto nella lista', () => {
  it('nota con virgolette resta intera nel campo', () => {
    app.ctx.ordiniAggiornaNota(0, 'note', 'conf. "da 100 g"');
    app.ctx.ordiniRender();
    const html = app.byId('ordini-lista').innerHTML;
    expect(html).toContain('value="conf. &quot;da 100 g&quot;"');
  });

  it('q.tà minima e nome con < > " non rompono l\'HTML', () => {
    app.ctx.ordiniAggiornaNota(0, 'minOrd', '<1 kg>');
    app.ctx.ordinaAggiungi('Olio "extra" <test>', '');
    const html = app.byId('ordini-lista').innerHTML;
    expect(html).toContain('value="&lt;1 kg&gt;"');
    expect(html).toContain('Olio &quot;extra&quot; &lt;test&gt;');
    expect(html).not.toContain('<test>');
  });

  it('il testo dell\'email resta quello scritto (non protetto)', () => {
    app.ctx.ordiniAggiornaNota(0, 'note', 'conf. "da 100 g"');
    let url = '';
    app.ctx.window.open = (u) => { url = u; };
    app.ctx.ordinaEmail();
    expect(decodeURIComponent(url)).toContain('- Acido salicilico (conf. "da 100 g")');
  });
});
