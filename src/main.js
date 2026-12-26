// Entry point: decide between the sign-in card and the studio, then hand control
// to the right view. Signing out returns to the card without a reload.

import { currentUser, signOut } from './core/account.js';
import { initAuth, showAuth } from './ui/auth.js';
import { Studio } from './ui/studio.js';

const studioEl = document.getElementById('studio');
let studio = null;

function bootStudio(user) {
  document.getElementById('auth-screen').hidden = true;
  studioEl.hidden = false;
  if (studio) {
    studio.stop();
    studio = null;
  }
  studio = new Studio({ user, onSignOut: handleSignOut });
}

function handleSignOut() {
  signOut();
  if (studio) {
    studio.stop();
    studio = null;
  }
  studioEl.hidden = true;
  showAuth();
}

window.addEventListener('error', (event) => {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.hidden = false;
  toast.innerHTML = `<span>Something went wrong: ${String(event.message || 'unknown error').slice(0, 120)}</span>`;
  setTimeout(() => { toast.hidden = true; }, 6000);
});

const existing = currentUser();
if (existing) {
  bootStudio(existing);
} else {
  initAuth({
    onSignedIn: (user) => bootStudio(user),
  });
}
