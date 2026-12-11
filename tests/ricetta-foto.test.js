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
