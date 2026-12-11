// Gemini (Google) come servizio AI principale: chat del Formulario e import
// ricetta (foto e testo) usano Gemini quando c'è la sua chiave; senza, resta
// Groq come prima. Più modelli in fila: se uno è sovraccarico o ritirato si
// passa al successivo (Groq ha rotto l'import due volte ritirando modelli).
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

describe('chiave Gemini', () => {
  it('si legge da gal_gemini_key', () => {
    const a = app({ ls: { gal_gemini_key: 'AIzaMia' } });
    expect(a.ctx.geminiGetKey()).toBe('AIzaMia');
  });

  it('se manca, usa quella già salvata da Verifica ricetta (stesso sito)', () => {
    const a = app({ ls: { 'gemini-api-key': 'AIzaVR' } });
    expect(a.ctx.geminiGetKey()).toBe('AIzaVR');
  });

  it('in demo NON prende la chiave di Verifica ricetta', () => {
    const a = app({ search: '?demo=1', ls: { 'gemini-api-key': 'AIzaVR' } });
    expect(a.ctx.geminiGetKey()).toBe('');
  });

  it('si salva dal campo e si toglie salvando il campo vuoto', () => {
    const a = app();
    a.byId('ai-gemini-key').value = ' AIzaNuova ';
    a.ctx.aiSalvaGeminiKey();
    expect(a.ctx.localStorage.getItem('gal_gemini_key')).toBe('AIzaNuova');
    a.byId('ai-gemini-key').value = '';
    a.ctx.aiSalvaGeminiKey();
    expect(a.ctx.localStorage.getItem('gal_gemini_key')).toBe(null);
  });
});

describe('chiamata Gemini', () => {
  it('richiesta: primo modello, chiave nell\'intestazione (non nel link), istruzioni, ruoli, immagine', async () => {
    const a = app({ ls: { gal_gemini_key: 'AIzaK' } }, [ok('risposta')]);
    const r = await a.ctx.geminiGenera({
      sistema: 'SEI UN FARMACISTA',
      messaggi: [
        { ruolo: 'user', testo: 'ciao' },
        { ruolo: 'model', testo: 'salve' },
        { ruolo: 'user', testo: 'leggi', immagine: 'data:image/jpeg;base64,QUJD' },
      ],
      json: true,
    });
    expect(r.testo).toBe('risposta');
    expect(a.richieste).toHaveLength(1);
    const q = a.richieste[0];
    expect(q.url).toBe(GEMINI + 'v1beta/models/gemini-2.5-flash:generateContent');
    expect(q.url).not.toContain('AIzaK');
    expect(q.headers['x-goog-api-key']).toBe('AIzaK');
    expect(q.body.systemInstruction.parts[0].text).toBe('SEI UN FARMACISTA');
    expect(q.body.contents.map(c => c.role)).toEqual(['user', 'model', 'user']);
    expect(q.body.contents[2].parts).toContainEqual({ inlineData: { mimeType: 'image/jpeg', data: 'QUJD' } });
    expect(q.body.generationConfig.responseMimeType).toBe('application/json');
  });

  it('modello sovraccarico o ritirato → passa al successivo', async () => {
    const a = app({ ls: { gal_gemini_key: 'AIzaK' } },
      [err(503, 'overloaded'), err(404, 'model not found'), ok('dal terzo')]);
    const r = await a.ctx.geminiGenera({ messaggi: [{ ruolo: 'user', testo: 'x' }] });
    expect(r.testo).toBe('dal terzo');
    expect(a.richieste.map(q => q.url.match(/models\/([^:]+)/)[1]))
      .toEqual(['gemini-2.5-flash', 'gemini-flash-latest', 'gemini-flash-lite-latest']);
  });

  it('errore della richiesta (es. chiave sbagliata) → nessun altro tentativo, messaggio di Google', async () => {
    const a = app({ ls: { gal_gemini_key: 'AIzaK' } }, [err(400, 'API key not valid')]);
    await expect(a.ctx.geminiGenera({ messaggi: [{ ruolo: 'user', testo: 'x' }] }))
      .rejects.toThrow('API key not valid');
    expect(a.richieste).toHaveLength(1);
  });

  it('ignora i pezzi di "ragionamento" e segnala la risposta troncata', async () => {
    const a = app({ ls: { gal_gemini_key: 'AIzaK' } }, [{
      status: 200,
      body: { candidates: [{ content: { parts: [{ text: 'penso...', thought: true }, { text: 'finale' }] }, finishReason: 'STOP' }] },
    }]);
    expect((await a.ctx.geminiGenera({ messaggi: [{ ruolo: 'user', testo: 'x' }] })).testo).toBe('finale');
    const b = app({ ls: { gal_gemini_key: 'AIzaK' } }, [ok('{"tipo', { finishReason: 'MAX_TOKENS' })]);
    await expect(b.ctx.geminiGenera({ messaggi: [{ ruolo: 'user', testo: 'x' }] })).rejects.toThrow(/troncata/);
  });
});

