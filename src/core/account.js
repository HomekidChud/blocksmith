// Accounts, API keys and saved projects. Everything stays in this browser:
// passwords are stretched with PBKDF2 where the platform supports it, and each
// account gets its own key set and project shelf.

const ACCOUNTS = 'blocksmith.accounts.v1';
const SESSION = 'blocksmith.session.v1';
const PROJECTS = 'blocksmith.projects.v1';
const PREFIX = 'bs_live_';

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (error) {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    // storage full or blocked: the session still works in memory
  }
}

function randomHex(bytes = 18) {
  const buffer = new Uint8Array(bytes);
  if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(buffer);
  else for (let i = 0; i < bytes; i += 1) buffer[i] = Math.floor(Math.random() * 256);
  return [...buffer].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function stretch(password, salt) {
  if (window.crypto && window.crypto.subtle && window.TextEncoder) {
    const encoder = new TextEncoder();
    const key = await window.crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await window.crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: encoder.encode(salt), iterations: 120000, hash: 'SHA-256' },
      key,
      256,
    );
    return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Older/insecure contexts: still never store the password itself.
  let hash = 2166136261;
  const input = `${salt}:${password}`;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return `fallback-${hash.toString(16)}`;
}

function accounts() {
  return read(ACCOUNTS, {});
}

function saveAccounts(map) {
  write(ACCOUNTS, map);
}

export function normaliseEmail(email) {
  return String(email || '').trim().toLowerCase();
}

export function newApiKey() {
  return `${PREFIX}${randomHex(20)}`;
}

export function maskKey(key) {
  if (!key) return '';
  return `${key.slice(0, 11)}${'•'.repeat(Math.max(4, key.length - 15))}${key.slice(-4)}`;
}

export async function signUp({ name, email, password }) {
  const clean = normaliseEmail(email);
  const map = accounts();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) throw new Error('That email address does not look right.');
  if (map[clean]) throw new Error('There is already an account with that email. Try signing in.');
  if (String(password).length < 8) throw new Error('Use at least 8 characters for your password.');
  if (!String(name || '').trim()) throw new Error('Add a name so projects have an owner.');
  const salt = randomHex(16);
  const hash = await stretch(password, salt);
  map[clean] = {
    name: String(name).trim().slice(0, 40),
    email: clean,
    salt,
    hash,
    apiKey: newApiKey(),
    mcpToken: randomHex(20),
    createdAt: Date.now(),
    ai: { provider: 'anthropic', model: '', key: '' },
  };
  saveAccounts(map);
  write(SESSION, { email: clean, at: Date.now() });
  return publicUser(map[clean]);
}

export async function signIn({ email, password }) {
  const clean = normaliseEmail(email);
  const map = accounts();
  const record = map[clean];
  if (!record) throw new Error('No account with that email yet. Create one first.');
  const hash = await stretch(password, record.salt);
  if (hash !== record.hash) throw new Error('That password does not match. Try again.');
  write(SESSION, { email: clean, at: Date.now() });
  if (!record.apiKey) {
    record.apiKey = newApiKey();
    saveAccounts(map);
  }
  return publicUser(record);
}

export function guestUser() {
  const map = accounts();
  const email = 'guest@blocksmith.local';
  if (!map[email]) {
    map[email] = {
      name: 'Guest',
      email,
      salt: '',
      hash: '',
      guest: true,
      apiKey: newApiKey(),
      mcpToken: randomHex(20),
      createdAt: Date.now(),
      ai: { provider: 'anthropic', model: '', key: '' },
    };
    saveAccounts(map);
  }
  write(SESSION, { email, at: Date.now(), guest: true });
  return publicUser(map[email]);
}

export function currentUser() {
  const session = read(SESSION, null);
  if (!session) return null;
  const record = accounts()[session.email];
  return record ? publicUser(record) : null;
}

export function signOut() {
  localStorage.removeItem(SESSION);
}

function publicUser(record) {
  const projects = Object.values(read(PROJECTS, {})).filter((p) => p.owner === record.email);
  return {
    name: record.name,
    email: record.email,
    guest: Boolean(record.guest),
    apiKey: record.apiKey,
    mcpToken: record.mcpToken,
    ai: record.ai || { provider: 'anthropic', model: '', key: '' },
    createdAt: record.createdAt,
    projectCount: projects.length,
  };
}

export function updateUser(patch) {
  const session = read(SESSION, null);
  if (!session) return null;
  const map = accounts();
  const record = map[session.email];
  if (!record) return null;
  Object.assign(record, patch);
  saveAccounts(map);
  return publicUser(record);
}

export function saveAIConfig(config) {
  return updateUser({ ai: { ...(accounts()[normaliseEmail(read(SESSION, {}).email)] || {}).ai, ...config } });
}

export function regenerateApiKey() {
  return updateUser({ apiKey: newApiKey(), mcpToken: randomHex(20) });
}

export function rotateMcpToken() {
  return updateUser({ mcpToken: randomHex(20) });
}

// ------------------------------------------------------------------ projects

function projectMap() {
  return read(PROJECTS, {});
}

export function listProjects(user) {
  if (!user) return [];
  return Object.values(projectMap())
    .filter((p) => p.owner === user.email)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map(({ id, name, updatedAt, thumb }) => ({ id, name, updatedAt, thumb }));
}

export function saveProject(user, project) {
  if (!user) return null;
  const map = projectMap();
  const id = project.id || `p_${randomHex(6)}`;
  map[id] = {
    id,
    owner: user.email,
    name: project.name || 'Untitled game',
    updatedAt: Date.now(),
    data: project,
  };
  write(PROJECTS, map);
  return id;
}

export function loadProject(id) {
  const record = projectMap()[id];
  return record ? record.data : null;
}

export function deleteProject(id) {
  const map = projectMap();
  delete map[id];
  write(PROJECTS, map);
}

export function storageUsage() {
  let total = 0;
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith('blocksmith.')) total += (localStorage.getItem(key) || '').length;
  }
  return total;
}
