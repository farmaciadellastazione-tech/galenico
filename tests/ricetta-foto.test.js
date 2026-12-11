// Import ricetta da foto: Groq ritira i modelli vision senza preavviso e l'app
// mostra "The model ... does not exist" (successo con qwen/qwen3.6-27b,
// dic 2026; prima con Llama 4 in v140). Il modello delle foto non deve essere
// uno di quelli già dismessi e la richiesta della foto deve usare proprio lui.
import { describe, it, expect, beforeEach } from 'vitest';
import vm from 'node:vm';
import { buildApp } from './_app-vm.js';

const DISMESSI = [
  'qwen/qwen3.6-27b',
  'meta-llama/llama-4-scout-17b-16e-instruct',
  'meta-llama/llama-4-maverick-17b-128e-instruct',
];

let app, richieste;
beforeEach(() => {
  app = buildApp();
  richieste = [];
  app.ctx.localStorage.setItem('gal_groq_key', 'gsk_test');
  app.ctx.fetch = async (url, opt) => {
    richieste.push({ url, body: JSON.parse(opt.body) });
    return { json: async () => ({ error: { message: 'stop' } }) };
  };
  app.ctx.FileReader = class {
    readAsDataURL() { this.onload({ target: { result: 'data:image/jpeg;base64,AAAA' } }); }
  };
});

describe('import ricetta da foto', () => {
  it('il modello vision non è uno di quelli dismessi da Groq', () => {
    const vision = vm.runInContext('AI_MODELS.vision', app.ctx);
    expect(DISMESSI).not.toContain(vision);
    expect(vision).toBe('qwen/qwen3.8-27b');
  });

  it('la foto viene inviata al modello vision con l\'immagine', async () => {
    await app.ctx.ricettaDaFoto({ type: 'image/jpeg', size: 4 });
    expect(richieste).toHaveLength(1);
    const body = richieste[0].body;
    expect(body.model).toBe(vm.runInContext('AI_MODELS.vision', app.ctx));
    const img = body.messages[0].content.find(c => c.type === 'image_url');
    expect(img.image_url.url).toMatch(/^data:image\//);
  });
});

// Le foto del cellulare (3+ MB, 4000 px) si rimpiccioliscono prima dell'invio:
// lato lungo al massimo 2000 px, proporzioni mantenute, mai ingrandite.
describe('foto ridotta prima dell\'invio', () => {
  it('lato lungo portato a 2000 px mantenendo le proporzioni', () => {
    expect({ ...app.ctx.ricettaDimensioniFoto(4032, 3024) }).toEqual({ w: 2000, h: 1500 });
    expect({ ...app.ctx.ricettaDimensioniFoto(3024, 4032) }).toEqual({ w: 1500, h: 2000 });
  });

  it('foto già piccole restano come sono', () => {
    expect({ ...app.ctx.ricettaDimensioniFoto(1200, 900) }).toEqual({ w: 1200, h: 900 });
  });

  it('se il browser non sa ridurre la foto, invia l\'originale', async () => {
    // Nel vm non c'è createImageBitmap/canvas: deve ripiegare sul file intero.
    await app.ctx.ricettaDaFoto({ type: 'image/jpeg', size: 4 });
    const img = richieste[0].body.messages[0].content.find(c => c.type === 'image_url');
    expect(img.image_url.url).toBe('data:image/jpeg;base64,AAAA');
  });

  it('con createImageBitmap e canvas invia il JPEG ridotto', async () => {
    let disegno;
    app.ctx.createImageBitmap = async () => ({ width: 4032, height: 3024, close() {} });
    const origCreate = app.ctx.document.createElement;
    app.ctx.document.createElement = (t) => t !== 'canvas' ? origCreate(t) : {
      width: 0, height: 0,
      getContext() { const c = this; return { drawImage(_b, x, y, w, h) { disegno = { w, h, cw: c.width, ch: c.height }; } }; },
      toDataURL(tipo, q) { return 'data:' + tipo + ';q=' + q + ';base64,RIDOTTA'; },
    };
    await app.ctx.ricettaDaFoto({ type: 'image/jpeg', size: 4 });
    expect(disegno).toEqual({ w: 2000, h: 1500, cw: 2000, ch: 1500 });
    const img = richieste[0].body.messages[0].content.find(c => c.type === 'image_url');
    expect(img.image_url.url).toMatch(/^data:image\/jpeg;q=0\.\d+;base64,RIDOTTA$/);
  });
});
