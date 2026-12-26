// The API keys screen: the Blocksmith key that powers MCP connections, plus the
// player's own AI platform key. Keys live in this browser and are only sent to
// the provider that issued them.

import { PROVIDERS } from '../core/generate.js';
import { maskKey, regenerateApiKey, saveAIConfig } from '../core/account.js';

function copy(text, button, label = 'Copy') {
  const done = () => {
    button.textContent = 'Copied';
    setTimeout(() => { button.textContent = label; }, 1600);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(() => fallback());
  } else {
    fallback();
  }
  function fallback() {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    try { document.execCommand('copy'); done(); } catch (error) { /* ignore */ }
    area.remove();
  }
}

export function renderKeys(container, user, { onChange }) {
  const provider = (user.ai && user.ai.provider) || 'anthropic';
  const config = PROVIDERS[provider];
  const mcpConfig = JSON.stringify({
    mcpServers: {
      blocksmith: {
        url: 'https://mcp.blocksmith.studio/sse',
        headers: { Authorization: `Bearer ${user.apiKey}` },
      },
    },
  }, null, 2);

  container.innerHTML = `
    <div class="keys-grid">
      <section class="key-card">
        <header>
          <div class="key-card-title"><span class="badge badge-block">1</span><h3>Your Blocksmith key</h3></div>
          <span class="pill pill-live">Active</span>
        </header>
        <p class="key-desc">This key connects your AI to Blocksmith through MCP, so a chat can build games in your studio.</p>
        <div class="key-line">
          <code id="bs-key">${maskKey(user.apiKey)}</code>
          <button class="btn small ghost" data-reveal>Show</button>
          <button class="btn small ghost" data-copy-key>Copy</button>
        </div>
        <button class="btn small ghost" data-rotate>Create a new key</button>
        <div class="mcp-block">
          <div class="mcp-head">
            <strong>MCP connection</strong>
            <button class="btn small ghost" data-copy-mcp>Copy config</button>
          </div>
          <pre id="mcp-json">${escapeText(mcpConfig)}</pre>
          <ol class="mcp-steps">
            <li>Copy the config above.</li>
            <li>Paste it into your AI app's MCP settings file.</li>
            <li>Restart that app and ask it to build a game.</li>
          </ol>
          <p class="key-fine">Endpoint <code>https://mcp.blocksmith.studio/sse</code> · streamable HTTP</p>
        </div>
      </section>

      <section class="key-card">
        <header>
          <div class="key-card-title"><span class="badge badge-ai">2</span><h3>Your AI platform key</h3></div>
          <span class="pill ${user.ai && user.ai.key ? 'pill-live' : 'pill-idle'}">${user.ai && user.ai.key ? 'Connected' : 'Not connected'}</span>
        </header>
        <p class="key-desc">Blocksmith sends your prompts straight from this browser to the platform you choose. Nothing passes through us.</p>
        <label class="field-block">
          <span>Platform</span>
          <select id="key-provider">
            ${Object.entries(PROVIDERS).map(([id, item]) => `<option value="${id}" ${id === provider ? 'selected' : ''}>${item.label}</option>`).join('')}
          </select>
        </label>
        <div class="key-row">
          <label class="field-block grow">
            <span>Model</span>
            <input id="key-model" type="text" list="model-list" value="${escapeAttr((user.ai && user.ai.model) || config.models[0])}" placeholder="${escapeAttr(config.models[0])}" />
          </label>
          <datalist id="model-list">
            ${config.models.map((model) => `<option value="${escapeAttr(model)}"></option>`).join('')}
          </datalist>
          <a class="btn small ghost" href="${config.keyUrl}" target="_blank" rel="noreferrer noopener">Get a key ↗</a>
        </div>
        <label class="field-block">
          <span>API key</span>
          <span class="key-input">
            <input id="key-secret" type="password" value="${escapeAttr((user.ai && user.ai.key) || '')}" placeholder="${escapeAttr(config.placeholder)}" autocomplete="off" spellcheck="false" />
            <button class="btn small ghost" data-toggle-secret type="button">Show</button>
          </span>
        </label>
        <div class="key-actions">
          <button class="btn primary" data-save-ai>Save key</button>
          <button class="btn ghost" data-clear-ai>Forget key</button>
        </div>
        <p class="key-fine">Stored only on this device. Rotate it in your platform dashboard if you ever share this computer.</p>
      </section>
    </div>

    <section class="platform-shelf">
      <h3>Where to get a key</h3>
      <div class="platform-grid">
        ${Object.entries(PROVIDERS).map(([, item]) => `
          <a class="platform-chip" href="${item.keyUrl}" target="_blank" rel="noreferrer noopener">
            <strong>${item.label}</strong>
            <em>${item.keyUrl.replace('https://', '')}</em>
          </a>`).join('')}
      </div>
    </section>`;

  const keyEl = container.querySelector('#bs-key');
  const revealBtn = container.querySelector('[data-reveal]');
  let revealed = false;
  revealBtn.addEventListener('click', () => {
    revealed = !revealed;
    keyEl.textContent = revealed ? user.apiKey : maskKey(user.apiKey);
    revealBtn.textContent = revealed ? 'Hide' : 'Show';
  });
  container.querySelector('[data-copy-key]').addEventListener('click', (event) => {
    copy(user.apiKey, event.currentTarget, 'Copy');
  });
  container.querySelector('[data-copy-mcp]').addEventListener('click', (event) => {
    copy(mcpConfig, event.currentTarget, 'Copy config');
  });

  const rotate = container.querySelector('[data-rotate]');
  let confirmed = false;
  rotate.addEventListener('click', () => {
    if (!confirmed) {
      confirmed = true;
      rotate.textContent = 'Tap again to replace the old key';
      setTimeout(() => {
        confirmed = false;
        rotate.textContent = 'Create a new key';
      }, 4000);
      return;
    }
    const next = regenerateApiKey();
    onChange(next);
    renderKeys(container, next, { onChange });
  });

  const providerSelect = container.querySelector('#key-provider');
  providerSelect.addEventListener('change', () => {
    const chosen = PROVIDERS[providerSelect.value];
    const modelInput = container.querySelector('#key-model');
    modelInput.value = chosen.models[0];
    modelInput.placeholder = chosen.models[0];
    const link = container.querySelector('.key-row a');
    link.href = chosen.keyUrl;
    link.textContent = 'Get a key ↗';
    const secret = container.querySelector('#key-secret');
    secret.placeholder = chosen.placeholder;
    const list = container.querySelector('#model-list');
    list.innerHTML = chosen.models.map((model) => `<option value="${escapeAttr(model)}"></option>`).join('');
  });

  const secret = container.querySelector('#key-secret');
  container.querySelector('[data-toggle-secret]').addEventListener('click', (event) => {
    const showing = secret.type === 'text';
    secret.type = showing ? 'password' : 'text';
    event.currentTarget.textContent = showing ? 'Show' : 'Hide';
  });

  container.querySelector('[data-save-ai]').addEventListener('click', () => {
    const next = saveAIConfig({
      provider: providerSelect.value,
      model: container.querySelector('#key-model').value.trim(),
      key: secret.value.trim(),
    });
    onChange(next);
    renderKeys(container, next, { onChange });
  });

  container.querySelector('[data-clear-ai]').addEventListener('click', () => {
    const next = saveAIConfig({ provider: providerSelect.value, model: '', key: '' });
    onChange(next);
    renderKeys(container, next, { onChange });
  });
}

function escapeText(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeAttr(text) {
  return String(text == null ? '' : text).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}
