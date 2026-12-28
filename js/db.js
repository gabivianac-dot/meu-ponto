// Persistência local (IndexedDB). Nada sai do aparelho: não há chamadas de rede com dados do usuário.
const DB_NAME = 'meu-ponto';
const DB_VERSION = 1;

// store -> keyPath
export const STORES = {
  settings: 'key',        // configurações (aluno, % hora extra, etc.)
  rates: 'from',          // valor da hora com data de vigência
  schedules: 'id',        // escalas de trabalho (recesso, aulas, ...)
  punches: 'date',        // registro de ponto do dia (um por data)
  punchLog: 'id',         // histórico de alterações dos registros
  payments: 'id',         // pagamentos efetivamente recebidos
  adjustments: 'id',      // adicionais e descontos configurados
  closings: 'key',        // fechamentos (snapshots) semanais e mensais
  calendars: 'id',        // semestres/calendários acadêmicos (com fonte e resolução)
  courses: 'id',          // disciplinas (com horários, professor, sala)
  assessments: 'id',      // provas e trabalhos
  activities: 'id',       // atividades complementares
  enrollChanges: 'id',    // alterações de matrícula
};

let dbp;
function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined' || !indexedDB) return reject(new Error('Este navegador não oferece armazenamento local (IndexedDB).'));
    let req;
    try { req = indexedDB.open(DB_NAME, DB_VERSION); } catch (e) { return reject(e); }
    // Safari/iOS às vezes nunca responde (navegador interno de apps, modo restrito): não fica esperando para sempre
    const timer = setTimeout(() => reject(new Error('O navegador não respondeu ao abrir o armazenamento (tempo esgotado).')), 8000);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const [name, keyPath] of Object.entries(STORES)) if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath });
    };
    req.onsuccess = () => { clearTimeout(timer); req.result.onversionchange = () => req.result.close(); resolve(req.result); };
    req.onerror = () => { clearTimeout(timer); reject(req.error || new Error('Falha ao abrir o armazenamento.')); };
    req.onblocked = () => { clearTimeout(timer); reject(new Error('O armazenamento está bloqueado por outra aba do app. Feche as outras abas e tente de novo.')); };
  });
  dbp.catch(() => { dbp = null; }); // permite tentar de novo
  return dbp;
}

const wrap = (req) => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
async function tx(store, mode, fn) {
  const db = await open();
  const t = db.transaction(store, mode);
  const out = await fn(t.objectStore(store));
  await new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
  return out;
}

export const all = (store) => tx(store, 'readonly', (s) => wrap(s.getAll()));
export const put = (store, value) => tx(store, 'readwrite', (s) => wrap(s.put(value)));
export const del = (store, key) => tx(store, 'readwrite', (s) => wrap(s.delete(key)));
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

/** Backup completo em JSON (todas as tabelas). */
export async function exportAll() {
  const data = { app: 'meu-ponto', version: DB_VERSION, exportedAt: new Date().toISOString(), stores: {} };
  for (const name of Object.keys(STORES)) data.stores[name] = await all(name);
  return data;
}

/** Restaura backup: substitui o conteúdo de cada tabela presente no arquivo. */
export async function importAll(data) {
  if (!data || data.app !== 'meu-ponto' || typeof data.stores !== 'object') throw new Error('Arquivo de backup inválido.');
  const db = await open();
  for (const name of Object.keys(STORES)) {
    if (!Array.isArray(data.stores[name])) continue;
    await new Promise((res, rej) => {
      const t = db.transaction(name, 'readwrite');
      const s = t.objectStore(name);
      s.clear();
      for (const v of data.stores[name]) s.put(v);
      t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  }
}

export async function wipeAll() {
  const db = await open();
  for (const name of Object.keys(STORES)) {
    await new Promise((res, rej) => { const t = db.transaction(name, 'readwrite'); t.objectStore(name).clear(); t.oncomplete = res; t.onerror = () => rej(t.error); });
  }
}
