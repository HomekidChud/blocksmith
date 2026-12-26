// The sign-in card: three boxes, two tabs, one button. It stays on screen until
// an account exists or the visitor chooses to explore as a guest.

import { guestUser, signIn, signUp } from '../core/account.js';

export function initAuth({ onSignedIn }) {
  const screen = document.getElementById('auth-screen');
  const form = document.getElementById('auth-form');
  const errorEl = document.getElementById('auth-error');
  const submit = document.getElementById('auth-submit');
  const nameField = form.querySelector('[data-field="name"]');
  const tabs = [...document.querySelectorAll('[data-auth-tab]')];
  let mode = 'signin';

  function setMode(next) {
    mode = next;
    tabs.forEach((tab) => tab.classList.toggle('active', tab.dataset.authTab === next));
    nameField.hidden = next !== 'signup';
    submit.textContent = next === 'signup' ? 'Create my studio' : 'Sign in';
    form.querySelector('[name="password"]').autocomplete = next === 'signup' ? 'new-password' : 'current-password';
    hideError();
  }

  function showError(message) {
    errorEl.textContent = message;
    errorEl.hidden = false;
  }

  function hideError() {
    errorEl.hidden = true;
  }

  tabs.forEach((tab) => tab.addEventListener('click', () => setMode(tab.dataset.authTab)));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideError();
    const data = new FormData(form);
    const email = String(data.get('email') || '');
    const password = String(data.get('password') || '');
    const name = String(data.get('name') || '');
    submit.disabled = true;
    submit.textContent = mode === 'signup' ? 'Creating…' : 'Signing in…';
    try {
      const user = mode === 'signup'
        ? await signUp({ name, email, password })
        : await signIn({ email, password });
      screen.hidden = true;
      onSignedIn(user);
    } catch (error) {
      showError(error.message || 'That did not work. Try again.');
    } finally {
      submit.disabled = false;
      submit.textContent = mode === 'signup' ? 'Create my studio' : 'Sign in';
    }
  });

  document.getElementById('auth-guest').addEventListener('click', () => {
    const user = guestUser();
    screen.hidden = true;
    onSignedIn(user);
  });

  screen.hidden = false;
  setMode('signin');
}

export function showAuth() {
  document.getElementById('auth-screen').hidden = false;
  document.getElementById('studio').hidden = true;
}
