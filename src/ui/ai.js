// The AI builder drawer. It talks to whichever platform the player connected,
// or assembles a game locally when no key is set, and hands the finished plan to
// the studio as ordinary sprites and blocks.

import { SAMPLE_PROMPTS, buildSpec, describeSpec, generateWithModel } from '../core/generate.js';
import { escapeHtml } from './util.js';

export function createAIPanel({ studio, user, onUserChange }) {
  const drawer = document.getElementById('ai-drawer');
  const promptEl = document.getElementById('ai-prompt');
  const logEl = document.getElementById('ai-log');
  const resultEl = document.getElementById('ai-result');
  const chipsEl = document.getElementById('ai-chips');
  const generateBtn = document.getElementById('ai-generate');
  const instantBtn = document.getElementById('ai-instant');
  let busy = false;
  let currentUser = user;

  for (const sample of SAMPLE_PROMPTS) {
    const chip = document.createElement('button');
    chip.className = 'chip';
    chip.type = 'button';
    chip.textContent = sample;
    chip.addEventListener('click', () => {
      promptEl.value = sample;
      promptEl.focus();
    });
    chipsEl.appendChild(chip);
  }

  document.getElementById('ai-close').addEventListener('click', close);
  document.getElementById('ai-open-keys').addEventListener('click', () => studio.openKeys());
  generateBtn.addEventListener('click', () => generate(true));
  instantBtn.addEventListener('click', () => generate(false));

  function open() {
    drawer.hidden = false;
    document.body.classList.add('drawer-open');
    setTimeout(() => promptEl.focus(), 60);
    refresh();
  }

  function close() {
    drawer.hidden = true;
    document.body.classList.remove('drawer-open');
  }

  function setBusy(value) {
    busy = value;
    generateBtn.disabled = value;
    instantBtn.disabled = value;
    document.body.classList.toggle('ai-busy', value);
  }

  function log(message, tone = 'info') {
    const line = document.createElement('p');
    line.className = `log-line ${tone}`;
    line.innerHTML = message;
    logEl.appendChild(line);
    logEl.scrollTop = logEl.scrollHeight;
  }

  function clearLog() {
    logEl.innerHTML = '';
    resultEl.hidden = true;
  }

  async function generate(useKey) {
    if (busy) return;
    const prompt = promptEl.value.trim();
    if (!prompt) {
      studio.toast('Tell the builder what game you want first.');
      promptEl.focus();
      return;
    }
    clearLog();
    setBusy(true);
    try {
      let spec;
      if (useKey) {
        if (!currentUser.ai || !currentUser.ai.key) {
          log('No AI key connected. Open key settings, or use the instant build.', 'warn');
          studio.openKeys();
          return;
        }
        log(`Asking ${providerName()} to design “${escapeHtml(prompt)}”…`);
        spec = await generateWithModel(prompt, currentUser.ai);
        log('Plan received. Checking every block…', 'ok');
      } else {
        log('Building from the Blocksmith parts shelf…');
        spec = buildSpec(prompt);
        await new Promise((resolve) => setTimeout(resolve, 260));
        log('Plan ready.', 'ok');
      }
      await studio.loadSpec(spec);
      log(`<strong>${escapeHtml(spec.name)}</strong> is in your workspace.`, 'ok');
      showResult(spec);
    } catch (error) {
      log(`${escapeHtml(error.message || 'Something went wrong.')}`, 'error');
      if (useKey) {
        log('If the request was blocked, the platform may not allow browser calls. The instant build needs no key.', 'warn');
      }
    } finally {
      setBusy(false);
    }
  }

  function providerName() {
    const labels = {
      anthropic: 'Claude',
      openai: 'OpenAI',
      google: 'Gemini',
      openrouter: 'OpenRouter',
    };
    return labels[(currentUser.ai && currentUser.ai.provider) || 'anthropic'];
  }

  function showResult(spec) {
    resultEl.hidden = false;
    resultEl.innerHTML = `
      <div class="result-head">
        <span class="result-badge">Built</span>
        <strong>${escapeHtml(spec.name)}</strong>
      </div>
      <p class="result-notes">${escapeHtml(spec.notes || 'Your game is ready to play.')}</p>
      <p class="result-meta">${escapeHtml(describeSpec(spec))}</p>
      <div class="result-actions">
        <button class="btn small primary" data-play>Press play</button>
        <button class="btn small ghost" data-paint>Change the art</button>
      </div>`;
    resultEl.querySelector('[data-play]').addEventListener('click', () => {
      studio.run();
      close();
    });
    resultEl.querySelector('[data-paint]').addEventListener('click', () => studio.paintActive());
  }

  function refresh() {
    const connected = Boolean(currentUser.ai && currentUser.ai.key);
    document.getElementById('ai-key-dot').className = `ai-key-dot ${connected ? 'on' : ''}`;
    document.getElementById('ai-key-title').textContent = connected
      ? `${providerName()} connected`
      : 'No API key connected';
    document.getElementById('ai-key-text').textContent = connected
      ? 'Your prompts go straight from this browser to the platform.'
      : 'Add a key from your AI platform to generate games with a model.';
    document.getElementById('ai-open-keys').textContent = connected ? 'Manage keys' : 'Open key settings';
    generateBtn.innerHTML = connected
      ? '<span aria-hidden="true">✦</span> Build with my AI key'
      : '<span aria-hidden="true">✦</span> Build with my AI key';
  }

  function update(nextUser) {
    currentUser = nextUser;
    refresh();
  }

  refresh();

  return { open, close, update, refresh };
}
