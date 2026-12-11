// Gemini usato da import ricetta (foto e testo) e chat del Formulario; senza
// la chiave Gemini resta Groq. Vedi gemini.test.js per chiave e chiamata.
import { describe, it, expect } from 'vitest';
import vm from 'node:vm';
import { buildApp } from './_app-vm.js';

const GEMINI = 'https://generativelanguage.googleapis.com/';

// Risposta Gemini finta con il testo dato.
const ok = (testo, extra = {}) => ({
  status: 200,
  body: { candidates: [{ content: { parts: [{ text: testo }] }, finishReason: 'STOP', ...extra }] },
});
const err = (status, message) => ({ status, body: { error: { code: status, message } } });

// App con fetch registrato: `risposte` è una coda (l'ultima si ripete).
function app(opts = {}, risposte = [ok('{}')]) {
  const a = buildApp(opts);
  a.richieste = [];
  let i = 0;
  a.ctx.fetch = async (url, opt) => {
    const r = risposte[Math.min(i++, risposte.length - 1)];
    a.richieste.push({ url, headers: opt.headers || {}, body: JSON.parse(opt.body) });
    return {
      ok: r.status >= 200 && r.status < 300, status: r.status,
      json: async () => r.body, clone() { return this; },
    };
  };
  a.ctx.FileReader = class {
    readAsDataURL() { this.onload({ target: { result: 'data:image/jpeg;base64,QUJD' } }); }
  };
  a.run = (code) => vm.runInContext(code, a.ctx);
  return a;
}

describe('import ricetta', () => {
  const RICETTA = JSON.stringify({
    tipoPrep: 'soluzione', nomePA: 'Minoxidil', concMode: 'pp', concentrazione: 5,
    ingredienti: [
      { nome: 'Minoxidil', qty: '5', unit: 'g', isPa: true },
      { nome: 'Etanolo 96°', qty: '50', unit: 'g', isPa: false },
    ],
  });

  it('con la chiave Gemini la foto va a Gemini e compila la ricetta', async () => {
    const a = app({ ls: { gal_gemini_key: 'AIzaK', gal_groq_key: 'gsk_x' } }, [ok(RICETTA)]);
    await a.ctx.ricettaDaFoto({ type: 'image/jpeg', size: 3 });
    expect(a.richieste).toHaveLength(1);
    expect(a.richieste[0].url.startsWith(GEMINI)).toBe(true);
    const parts = a.richieste[0].body.contents[0].parts;
    expect(parts).toContainEqual({ inlineData: { mimeType: 'image/jpeg', data: 'QUJD' } });
    expect(parts.some(p => /preparazione magistrale/.test(p.text || ''))).toBe(true);
    expect(a.ctx.liberaRighe.map(r => r.nome)).toEqual(['Minoxidil', 'Etanolo 96°']);
  });

  it('con la chiave Gemini anche il testo va a Gemini', async () => {
    const a = app({ ls: { gal_gemini_key: 'AIzaK' } }, [ok(RICETTA)]);
    a.byId('ricetta-testo').value = 'Minoxidil 5% lozione';
    await a.ctx.ricettaDaTesto();
    expect(a.richieste[0].url.startsWith(GEMINI)).toBe(true);
    expect(JSON.stringify(a.richieste[0].body.contents)).toContain('Minoxidil 5% lozione');
    expect(a.ctx.liberaRighe).toHaveLength(2);
  });

  it('senza chiave Gemini resta Groq', async () => {
    const a = app({ ls: { gal_groq_key: 'gsk_x' } },
      [{ status: 200, body: { choices: [{ message: { content: RICETTA } }] } }]);
    await a.ctx.ricettaDaFoto({ type: 'image/jpeg', size: 3 });
    expect(a.richieste[0].url).toContain('api.groq.com');
    expect(a.ctx.liberaRighe).toHaveLength(2);
  });

  it('errore Gemini → messaggio nel riquadro', async () => {
    const a = app({ ls: { gal_gemini_key: 'AIzaK' } }, [err(400, 'API key not valid')]);
    await a.ctx.ricettaDaFoto({ type: 'image/jpeg', size: 3 });
    expect(a.byId('ricetta-status').textContent).toContain('API key not valid');
  });

  it('senza nessuna chiave chiede di inserirne una', async () => {
    const a = app();
    await a.ctx.ricettaDaFoto({ type: 'image/jpeg', size: 3 });
    expect(a.richieste).toHaveLength(0);
    expect(a.byId('ricetta-status').textContent).toMatch(/Gemini/);
  });
});

describe('chat Formulario', () => {
  it('con la chiave Gemini la chat usa Gemini, con istruzioni e cronologia', async () => {
    const a = app({ ls: { gal_gemini_key: 'AIzaK' } }, [ok('Prima risposta'), ok('Seconda risposta')]);
    await a.ctx.aiChiama('domanda uno');
    await a.ctx.aiChiama('domanda due');
    const q = a.richieste[1];
    expect(q.url.startsWith(GEMINI)).toBe(true);
    expect(q.body.systemInstruction.parts[0].text).toContain('galenica');
    expect(q.body.contents.map(c => c.role)).toEqual(['user', 'model', 'user']);
    expect(q.body.contents[1].parts[0].text).toBe('Prima risposta');
    expect(a.run('aiHistory').map(m => m.role)).toEqual(['user', 'assistant', 'user', 'assistant']);
  });

  it('errore Gemini: messaggio in chat e la domanda non resta in cronologia', async () => {
    const a = app({ ls: { gal_gemini_key: 'AIzaK' } }, [err(400, 'API key not valid')]);
    await a.ctx.aiChiama('domanda');
    expect(a.run('aiHistory')).toHaveLength(0);
  });

  it('senza chiave Gemini la chat resta su Groq', async () => {
    const a = app({ ls: { gal_groq_key: 'gsk_x' } },
      [{ status: 200, body: { choices: [{ message: { content: 'ok' } }] } }]);
    await a.ctx.aiChiama('domanda');
    expect(a.richieste[0].url).toContain('api.groq.com');
  });
});
