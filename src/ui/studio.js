// The studio: one project, three panels, and the wiring between the palette,
// the workspace, the stage and the account. Every change autosaves.

import { ART_KINDS, artCostume, backdropCostume, costumeForName } from '../core/costumes.js';
import { Runtime } from '../core/runtime.js';
import { blankProject, makeSprite, spriteStats, uid, walkBlocks } from '../core/model.js';
import { buildSb3, buildSprite3, download, exportSummary, safeName } from '../core/sb3.js';
import { deleteProject, listProjects, loadProject, saveProject, storageUsage } from '../core/account.js';
import { BlockEditor } from './editor.js';
import { openPaint } from './paint.js';
import { renderKeys } from './keys.js';
import { createAIPanel } from './ai.js';
import { startTour } from './tutorial.js';
import { escapeHtml } from './util.js';

const LAST_PROJECT = 'blocksmith.last.v1';

/** Does this project need arrow keys? If so a phone gets the on-screen pad. */
function usesKeyboard(project) {
  let found = false;
  const visit = (block) => {
    if (block.opcode === 'event_whenkeypressed' || block.opcode === 'sensing_keypressed') found = true;
  };
  for (const sprite of project.sprites || []) {
    for (const script of sprite.scripts || []) walkBlocks(script, visit);
  }
  return found;
}

function starterProject(name = 'Untitled game') {
  const project = blankProject(name);
  project.stage.costumes = [backdropCostume('sky')];
  project.stage.variables = { score: 0 };
  const sprite = makeSprite({
    name: 'Frog',
    x: 0,
    y: -40,
    costumes: [costumeForName('Frog')],
    scripts: [],
  });
  project.sprites = [sprite];
  return project;
}

export class Studio {
  constructor({ user, onSignOut }) {
    this.user = user;
    this.onSignOut = onSignOut;
    this.project = this.loadInitialProject();
    this.activeId = this.project.sprites[0] ? this.project.sprites[0].id : null;
    this.saveTimer = 0;
    this.toastTimer = 0;
    this.menus = [];

    this.canvas = document.getElementById('stage');
    this.runtime = new Runtime(this.canvas);
    if (new URLSearchParams(window.location.search).has('debug')) window.__studio = this;
    this.runtime.onStateChange = (running) => this.showRunState(running);

    this.editor = new BlockEditor({
      workspace: document.getElementById('workspace'),
      palette: document.getElementById('palette'),
      search: document.getElementById('block-search'),
      onChange: () => {
        this.scheduleSave();
        this.updateStatus();
      },
      getContext: () => ({ sprite: this.activeSprite(), project: this.project }),
    });

    this.ai = createAIPanel({
      studio: this,
      user: this.user,
      onUserChange: (next) => this.setUser(next),
    });

    this.bindChrome();
    this.bindStage();
    this.bindNames();
    this.bindRuntimeSettings();
    this.bindMobile();
    this.refreshAll();
    if (this.user && !this.user.guest) this.save();
    this.showWelcomeToast();
  }

  // ------------------------------------------------------------------ state
  loadInitialProject() {
    try {
      const raw = localStorage.getItem(LAST_PROJECT);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.sprites) return parsed;
      }
    } catch (error) {
      // fall through to a fresh project
    }
    return starterProject();
  }

  activeSprite() {
    return this.project.sprites.find((s) => s.id === this.activeId) || this.project.sprites[0] || null;
  }

  setUser(user) {
    this.user = user;
    this.updateAccountChrome();
    this.ai.update(user);
  }

  scheduleSave() {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.save(), 700);
  }

  save() {
    try {
      localStorage.setItem(LAST_PROJECT, JSON.stringify(this.project));
    } catch (error) {
      this.toast('This project is now too big to autosave. Export it to keep it.');
    }
    if (this.user && !this.user.guest) {
      const id = saveProject(this.user, this.project);
      if (id) this.project.id = id;
    }
  }

  // ------------------------------------------------------------------ render
  refreshAll() {
    this.renderTopbar();
    this.renderSpriteList();
    this.syncActiveSprite();
    this.updateStatus();
    this.runtime.project = this.project;
    this.runtime.draw();
    this.runtime.prepare(this.project).then(() => this.runtime.draw()).catch(() => {});
    this.ai.update(this.user);
    this.updateAccountChrome();
  }

  renderTopbar() {
    document.getElementById('project-name').value = this.project.name || 'Untitled game';
    const stage = document.getElementById('stage-status');
    stage.textContent = this.runtime.running ? 'running' : 'stopped';
  }

  renderSpriteList() {
    const list = document.getElementById('sprite-list');
    list.innerHTML = '';
    this.project.sprites.forEach((sprite) => {
      const card = document.createElement('button');
      card.className = `sprite-card ${sprite.id === this.activeId ? 'active' : ''}`;
      card.type = 'button';
      const costume = sprite.costumes[sprite.currentCostume] || sprite.costumes[0];
      const stats = spriteStats(sprite);
      card.innerHTML = `
        <span class="sprite-card-thumb">${costume && costume.src ? `<img src="${costume.src}" alt="" />` : '<i class="no-costume"></i>'}</span>
        <span class="sprite-card-text">
          <strong>${escapeHtml(sprite.name)}</strong>
          <em>${stats.blocks} block${stats.blocks === 1 ? '' : 's'}</em>
        </span>
        <span class="sprite-card-x" role="button" tabindex="-1" aria-label="Delete ${escapeHtml(sprite.name)}">×</span>`;
      card.addEventListener('click', (event) => {
        if (event.target.closest('.sprite-card-x')) {
          this.deleteSprite(sprite.id);
          return;
        }
        this.selectSprite(sprite.id);
      });
      list.appendChild(card);
    });
    document.getElementById('sprite-count').textContent = String(this.project.sprites.length);
    if (!this.project.sprites.length) {
      list.innerHTML = '<p class="sprite-empty">No sprites yet. Add one to start.</p>';
    }
  }

  syncActiveSprite() {
    const sprite = this.activeSprite();
    this.editor.setSprite(sprite);
    const nameInput = document.getElementById('sprite-name');
    const thumb = document.getElementById('sprite-thumb');
    if (sprite) {
      nameInput.value = sprite.name;
      nameInput.disabled = false;
      const costume = sprite.costumes[sprite.currentCostume] || sprite.costumes[0];
      thumb.innerHTML = costume && costume.src ? `<img src="${costume.src}" alt="" />` : '';
      thumb.style.visibility = 'visible';
    } else {
      nameInput.value = '';
      nameInput.disabled = true;
      thumb.innerHTML = '';
      thumb.style.visibility = 'hidden';
    }
  }

  updateStatus() {
    let blocks = 0;
    for (const sprite of this.project.sprites) {
      for (const script of sprite.scripts || []) {
        const stats = { blocks: 0 };
        void stats;
        blocks += countBlocks(script);
      }
    }
    const pill = document.getElementById('workspace-status');
    pill.textContent = `${blocks} block${blocks === 1 ? '' : 's'}`;
  }

  updateAccountChrome() {
    const initials = (this.user.name || 'A').trim().slice(0, 1).toUpperCase();
    document.getElementById('avatar-initials').textContent = initials;
    document.getElementById('avatar-name').textContent = this.user.name || 'Account';
    document.getElementById('menu-user-name').textContent = this.user.name || 'You';
    document.getElementById('menu-user-email').textContent = this.user.email;
  }

  // ------------------------------------------------------------------ sprites
  selectSprite(id) {
    if (!this.project.sprites.some((s) => s.id === id)) return;
    this.activeId = id;
    this.renderSpriteList();
    this.syncActiveSprite();
    this.updateStatus();
    this.runtime.draw();
  }

  addSprite() {
    const used = new Set(this.project.sprites.map((s) => s.name.toLowerCase()));
    let index = this.project.sprites.length;
    let name = 'Sprite';
    while (used.has(name.toLowerCase())) {
      index += 1;
      name = `Sprite ${index}`;
    }
    const kind = ART_KINDS[index % ART_KINDS.length];
    const costume = artCostume(kind);
    costume.name = name;
    const sprite = makeSprite({
      name,
      costumes: [costume],
      x: 0,
      y: 0,
      scripts: [],
    });
    this.project.sprites.push(sprite);
    this.activeId = sprite.id;
    this.renderSpriteList();
    this.syncActiveSprite();
    this.updateStatus();
    this.runtime.draw();
    this.scheduleSave();
    this.toast(`${name} added. Drag blocks to give it a script.`);
  }

  deleteSprite(id) {
    const index = this.project.sprites.findIndex((s) => s.id === id);
    if (index < 0) return;
    const [removed] = this.project.sprites.splice(index, 1);
    if (this.activeId === id) {
      const next = this.project.sprites[index] || this.project.sprites[index - 1] || null;
      this.activeId = next ? next.id : null;
    }
    this.refreshAll();
    this.scheduleSave();
    this.toast(`${removed.name} removed.`, {
      label: 'Undo',
      action: () => {
        this.project.sprites.splice(index, 0, removed);
        this.activeId = removed.id;
        this.refreshAll();
        this.scheduleSave();
      },
    });
  }

  paintActive() {
    const sprite = this.activeSprite();
    if (!sprite) {
      this.toast('Add a sprite first.');
      return;
    }
    const costume = sprite.costumes[sprite.currentCostume] || sprite.costumes[0];
    openPaint({
      title: `Paint ${sprite.name}`,
      width: 128,
      height: 128,
      src: costume ? costume.src : null,
      mode: 'sprite',
      onSave: ({ src }) => {
        const next = { id: uid('c'), name: sprite.name, src, width: 128, height: 128 };
        sprite.costumes = [next];
        sprite.currentCostume = 0;
        this.renderSpriteList();
        this.syncActiveSprite();
        this.runtime.images.delete(costume ? costume.src : '');
        this.runtime.draw();
        this.scheduleSave();
        this.toast('Costume updated.');
      },
    });
  }

  paintBackdrop() {
    const stage = this.project.stage;
    const costume = stage.costumes[stage.currentCostume] || stage.costumes[0];
    openPaint({
      title: 'Paint the backdrop',
      width: 480,
      height: 360,
      src: costume ? costume.src : null,
      mode: 'backdrop',
      onSave: ({ src }) => {
        stage.costumes = [{ id: uid('c'), name: 'backdrop1', src, width: 480, height: 360 }];
        stage.currentCostume = 0;
        this.runtime.draw();
        this.scheduleSave();
        this.toast('Backdrop updated.');
      },
    });
  }

  /** Opens the paint editor for the tour and resolves once it closes. */
  openPaintGuided(mode) {
    return new Promise((resolve) => {
      const sprite = this.activeSprite();
      if (mode === 'backdrop') {
        const stage = this.project.stage;
        const costume = stage.costumes[stage.currentCostume] || stage.costumes[0];
        openPaint({
          title: 'Paint the backdrop',
          width: 480,
          height: 360,
          src: costume ? costume.src : null,
          mode: 'backdrop',
          onSave: ({ src }) => {
            stage.costumes = [{ id: uid('c'), name: 'backdrop1', src, width: 480, height: 360 }];
            stage.currentCostume = 0;
            this.runtime.draw();
            this.scheduleSave();
            this.toast('Backdrop updated.');
          },
          onClose: () => resolve(),
        });
        return;
      }
      if (!sprite) {
        resolve();
        return;
      }
      const costume = sprite.costumes[sprite.currentCostume] || sprite.costumes[0];
      openPaint({
        title: `Paint ${sprite.name}`,
        width: 128,
        height: 128,
        src: costume ? costume.src : null,
        mode: 'sprite',
        onSave: ({ src }) => {
          sprite.costumes = [{ id: uid('c'), name: sprite.name, src, width: 128, height: 128 }];
          sprite.currentCostume = 0;
          this.renderSpriteList();
          this.syncActiveSprite();
          this.runtime.draw();
          this.scheduleSave();
          this.toast('Costume updated.');
        },
        onClose: () => resolve(),
      });
    });
  }

  // -------------------------------------------------------------------- stage
  bindStage() {
    document.getElementById('stage-run').addEventListener('click', () => this.run());
    document.getElementById('stage-stop').addEventListener('click', () => this.stop());
    document.getElementById('btn-backdrop').addEventListener('click', () => this.paintBackdrop());
    document.getElementById('btn-add-sprite').addEventListener('click', () => this.addSprite());
    document.getElementById('btn-paint').addEventListener('click', () => this.paintActive());
    document.getElementById('btn-clear-blocks').addEventListener('click', () => {
      const sprite = this.activeSprite();
      if (!sprite) return;
      const count = spriteStats(sprite).blocks;
      if (!count) return;
      this.editor.clearSprite();
      this.toast(`Cleared ${count} block${count === 1 ? '' : 's'} from ${sprite.name}.`);
    });
  }

  async run() {
    await this.runtime.prepare(this.project);
    this.keyboardProject = usesKeyboard(this.project);
    this.runtime.greenFlag();
    if (this.mobileQuery.matches) this.setMobileTab('stage');
  }

  stop() {
    this.runtime.stopAll();
  }

  showRunState(running) {
    document.getElementById('stage-status').textContent = running ? 'running' : 'stopped';
    document.getElementById('stage-run').classList.toggle('active', running);
    const pad = document.getElementById('touch-pad');
    if (pad) {
      pad.hidden = !(running && this.keyboardProject);
      const action = pad.querySelector('.pad-key.jump');
      if (action) {
        const label = this.project.actionLabel || 'Jump';
        action.textContent = label;
        action.setAttribute('aria-label', label);
      }
    }
  }

  // ---------------------------------------------------------- runtime settings
  bindRuntimeSettings() {
    const modal = document.getElementById('runtime-modal');
    document.getElementById('btn-runtime-settings').addEventListener('click', () => {
      const settings = this.project.runtime || {};
      document.getElementById('setting-fps').checked = settings.fps === 60;
      document.getElementById('setting-clones').value = settings.cloneLimit == null ? 300 : settings.cloneLimit;
      modal.hidden = false;
    });
    document.getElementById('runtime-save').addEventListener('click', () => {
      const fps = document.getElementById('setting-fps').checked ? 60 : 30;
      const raw = Number(document.getElementById('setting-clones').value);
      const cloneLimit = Number.isFinite(raw) ? Math.max(0, Math.min(10000, Math.round(raw))) : 300;
      this.project.runtime = { ...(this.project.runtime || {}), fps, cloneLimit };
      document.getElementById('setting-clones').value = cloneLimit;
      modal.hidden = true;
      this.scheduleSave();
      const limitText = cloneLimit === 0 ? 'no clone limit' : `${cloneLimit} clones max`;
      const when = this.runtime.running ? ' Press the green flag again to apply it.' : '';
      this.toast(`Runtime saved: ${fps} FPS, ${limitText}.${when}`);
    });
  }

  // ------------------------------------------------------- variables and lists
  bindNames() {
    this.nameModal = document.getElementById('name-modal');
    this.nameForm = document.getElementById('name-form');
    this.nameInput = document.getElementById('name-input');
    this.nameError = document.getElementById('name-error');
    this.nameSubmit = null;

    this.nameForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const name = this.nameInput.value.trim();
      this.nameError.hidden = true;
      if (!name) {
        this.nameError.textContent = 'Type a name first.';
        this.nameError.hidden = false;
        return;
      }
      const problem = this.nameSubmit ? this.nameSubmit(name) : null;
      if (problem) {
        this.nameError.textContent = problem;
        this.nameError.hidden = false;
        return;
      }
      this.nameModal.hidden = true;
      this.nameSubmit = null;
    });

    document.getElementById('palette').addEventListener('click', (event) => {
      const addVariable = event.target.closest('[data-add-variable]');
      const addList = event.target.closest('[data-add-list]');
      if (!addVariable && !addList) return;
      event.preventDefault();
      this.openNameModal(addVariable ? {
        title: 'New variable',
        hint: 'Variables hold one value, like a score or speed.',
        label: 'Variable name',
        value: 'my variable',
        onSubmit: (name) => {
          if (Object.prototype.hasOwnProperty.call(this.project.stage.variables, name)) {
            return 'That variable already exists.';
          }
          this.project.stage.variables[name] = 0;
          this.afterDataChange(`Variable ${name} created.`);
          return null;
        },
      } : {
        title: 'New list',
        hint: 'Lists hold many values in order, like an inventory.',
        label: 'List name',
        value: 'my list',
        onSubmit: (name) => {
          if (!this.project.stage.lists) this.project.stage.lists = {};
          if (Object.prototype.hasOwnProperty.call(this.project.stage.lists, name)) {
            return 'That list already exists.';
          }
          this.project.stage.lists[name] = [];
          this.afterDataChange(`List ${name} created.`);
          return null;
        },
      });
    });
  }

  openNameModal({ title, hint, label, value, onSubmit }) {
    document.getElementById('name-title').textContent = title;
    document.getElementById('name-hint').textContent = hint;
    document.getElementById('name-label').textContent = label;
    this.nameInput.value = value || '';
    this.nameError.hidden = true;
    this.nameSubmit = onSubmit;
    this.nameModal.hidden = false;
    window.setTimeout(() => {
      this.nameInput.focus();
      this.nameInput.select();
    }, 30);
  }

  afterDataChange(message) {
    this.editor.renderPalette();
    this.scheduleSave();
    this.updateStatus();
    this.toast(message);
  }

  // ------------------------------------------------------------------ mobile
  bindMobile() {
    this.mobileQuery = window.matchMedia('(max-width: 1024px)');
    const studio = document.getElementById('studio');
    studio.dataset.mobileTab = 'code';

    document.querySelectorAll('[data-mobile-tab]').forEach((button) => {
      button.addEventListener('click', () => this.setMobileTab(button.dataset.mobileTab));
    });

    const blocksButton = document.getElementById('mobile-blocks');
    const scrim = document.getElementById('palette-scrim');
    const setPalette = (open) => {
      studio.classList.toggle('palette-open', open);
      scrim.hidden = !open;
      blocksButton.setAttribute('aria-expanded', String(open));
    };
    blocksButton.addEventListener('click', () => setPalette(!studio.classList.contains('palette-open')));
    scrim.addEventListener('click', () => setPalette(false));
    this.closePaletteDrawer = () => setPalette(false);

    // Add-from-palette on a phone: tap a block, the drawer steps aside.
    document.getElementById('palette').addEventListener('click', (event) => {
      if (!this.mobileQuery.matches) return;
      if (!event.target.closest('.block')) return;
      if (event.target.closest('select, input, .palette-head')) return;
      window.setTimeout(() => setPalette(false), 160);
    });

    const pad = document.getElementById('touch-pad');
    const release = (button) => this.runtime.setVirtualKey(button.dataset.key, false);
    pad.querySelectorAll('.pad-key').forEach((button) => {
      button.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        try { button.setPointerCapture(event.pointerId); } catch { /* synthetic or cancelled pointer */ }
        this.runtime.setVirtualKey(button.dataset.key, true);
      });
      button.addEventListener('pointerup', () => release(button));
      button.addEventListener('pointercancel', () => release(button));
      button.addEventListener('lostpointercapture', () => release(button));
      button.addEventListener('contextmenu', (event) => event.preventDefault());
    });
  }

  setMobileTab(tab) {
    const studio = document.getElementById('studio');
    studio.dataset.mobileTab = tab;
    document.querySelectorAll('[data-mobile-tab]').forEach((button) => {
      const active = button.dataset.mobileTab === tab;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    if (tab === 'stage') this.runtime.draw();
  }

  // ------------------------------------------------------------------- chrome
  bindChrome() {
    document.getElementById('project-name').addEventListener('change', (event) => {
      this.project.name = event.target.value.trim() || 'Untitled game';
      this.scheduleSave();
    });

    document.getElementById('sprite-name').addEventListener('change', (event) => {
      const sprite = this.activeSprite();
      if (!sprite) return;
      const next = event.target.value.trim().slice(0, 24) || sprite.name;
      sprite.name = next;
      event.target.value = next;
      this.renderSpriteList();
      this.scheduleSave();
    });

    this.setupMenu('btn-file', 'file-menu');
    this.setupMenu('btn-account', 'account-menu');

    document.getElementById('file-menu').addEventListener('click', (event) => {
      const action = event.target.closest('[data-action]');
      if (!action) return;
      this.closeMenus();
      this.handleFileAction(action.dataset.action);
    });

    document.getElementById('account-menu').addEventListener('click', (event) => {
      const action = event.target.closest('[data-action]');
      if (!action) return;
      this.closeMenus();
      if (action.dataset.action === 'keys') this.openKeys();
      if (action.dataset.action === 'account') this.openAccount();
      if (action.dataset.action === 'signout') this.signOut();
    });

    document.getElementById('btn-keys').addEventListener('click', () => this.openKeys());
    document.getElementById('btn-ai').addEventListener('click', () => this.ai.open());
    document.getElementById('btn-tour').addEventListener('click', () => startTour(this));

    document.querySelectorAll('[data-close-modal]').forEach((button) => {
      button.addEventListener('click', () => {
        button.closest('.modal').hidden = true;
      });
    });
    document.querySelectorAll('.modal').forEach((modal) => {
      modal.addEventListener('pointerdown', (event) => {
        if (event.target === modal) modal.hidden = true;
      });
    });

    document.getElementById('file-input').addEventListener('change', (event) => this.importFile(event));

    document.addEventListener('click', (event) => {
      if (!event.target.closest('.menu-wrap')) this.closeMenus();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        this.closeMenus();
        document.querySelectorAll('.modal').forEach((modal) => { modal.hidden = true; });
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        this.save();
        this.toast('Saved to this browser.');
      }
    });
  }

  setupMenu(buttonId, menuId) {
    const button = document.getElementById(buttonId);
    const menu = document.getElementById(menuId);
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      const willOpen = menu.hidden;
      this.closeMenus();
      menu.hidden = !willOpen;
      button.setAttribute('aria-expanded', String(willOpen));
    });
    this.menus.push({ button, menu });
  }

  closeMenus() {
    for (const { button, menu } of this.menus) {
      menu.hidden = true;
      button.setAttribute('aria-expanded', 'false');
    }
  }

  signOut() {
    this.save();
    this.stop();
    this.onSignOut();
  }

  // ------------------------------------------------------------------- files
  async handleFileAction(action) {
    if (action === 'new') {
      this.save();
      this.project = starterProject('Untitled game');
      this.activeId = this.project.sprites[0].id;
      this.refreshAll();
      this.scheduleSave();
      this.toast('Fresh project. Ready when you are.');
      return;
    }
    if (action === 'demo-fps') {
      const { fpsGame } = await import('../core/fps.js');
      await this.loadSpec(fpsGame());
      await this.run();
      this.toast('Neon Breach is live. Arrows move, space fires.');
      return;
    }
    if (action === 'save-json') {
      const blob = new Blob([JSON.stringify({ format: 'blocksmith', version: 1, project: this.project }, null, 2)], { type: 'application/json' });
      download(blob, `${safeName(this.project.name)}.blocksmith.json`);
      this.toast('Project file downloaded.');
      return;
    }
    if (action === 'import-json') {
      document.getElementById('file-input').click();
      return;
    }
    if (action === 'open') {
      this.openSaved();
      return;
    }
    if (action === 'export-sb3') {
      this.openExport('sb3');
      return;
    }
    if (action === 'export-sprite3') {
      this.openExport('sprite3');
      return;
    }
    if (action === 'export-stage') {
      this.runtime.draw();
      const link = document.createElement('a');
      link.download = `${safeName(this.project.name)}-stage.png`;
      link.href = this.canvas.toDataURL('image/png');
      link.click();
      this.toast('Stage picture downloaded.');
    }
  }

  async importFile(event) {
    const file = event.target.files && event.target.files[0];
    event.target.value = '';
    if (!file) return;
    if (file.name.endsWith('.sb3')) {
      this.toast('Blocksmith loads its own files. Scratch files open in Scratch.');
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const project = parsed.project || parsed;
      if (!project || !Array.isArray(project.sprites) || !project.stage) throw new Error('bad file');
      this.project = project;
      this.activeId = project.sprites[0] ? project.sprites[0].id : null;
      this.refreshAll();
      this.scheduleSave();
      this.toast('Project loaded.');
    } catch (error) {
      this.toast('That file was not a Blocksmith project.');
    }
  }

  openSaved() {
    const modal = document.getElementById('saved-modal');
    const body = document.getElementById('saved-body');
    const projects = listProjects(this.user);
    if (!projects.length) {
      body.innerHTML = '<p class="modal-empty">No saved projects yet. Your work autosaves as you build.</p>';
    } else {
      body.innerHTML = '<div class="saved-list"></div>';
      const list = body.querySelector('.saved-list');
      for (const item of projects) {
        const row = document.createElement('div');
        row.className = 'saved-row';
        row.innerHTML = `
          <div><strong>${escapeHtml(item.name)}</strong><em>${new Date(item.updatedAt).toLocaleString()}</em></div>
          <div class="saved-actions">
            <button class="btn small" data-open>Open</button>
            <button class="btn small ghost" data-del>Delete</button>
          </div>`;
        row.querySelector('[data-open]').addEventListener('click', () => {
          const data = loadProject(item.id);
          if (!data) return;
          this.stop();
          this.project = data;
          this.activeId = data.sprites[0] ? data.sprites[0].id : null;
          this.refreshAll();
          this.scheduleSave();
          modal.hidden = true;
          this.toast(`Opened ${item.name}.`);
        });
        row.querySelector('[data-del]').addEventListener('click', () => {
          deleteProject(item.id);
          row.remove();
          this.toast('Project deleted.');
        });
        list.appendChild(row);
      }
    }
    modal.hidden = false;
  }

  openExport(kind) {
    const modal = document.getElementById('export-modal');
    const body = document.getElementById('export-body');
    const sprite = this.activeSprite();
    if (kind === 'sprite3' && !sprite) {
      this.toast('Select a sprite first.');
      return;
    }
    const summary = exportSummary(this.project);
    const title = kind === 'sb3' ? 'Scratch project (.sb3)' : `${sprite.name} (.sprite3)`;
    const detail = kind === 'sb3'
      ? `${summary.sprites} sprites · ${summary.blocks} blocks · ${summary.costumes} costumes`
      : `${spriteStats(sprite).blocks} blocks · ${sprite.costumes.length} costume${sprite.costumes.length === 1 ? '' : 's'}`;
    body.innerHTML = `
      <div class="export-card">
        <div class="export-icon" aria-hidden="true">${kind === 'sb3' ? '📦' : '🧩'}</div>
        <div>
          <h3>${escapeHtml(title)}</h3>
          <p>${escapeHtml(detail)}</p>
        </div>
      </div>
      <ul class="export-list">
        <li>Opens in Scratch 3, Scratch Desktop and TurboWarp.</li>
        <li>Costumes are packed in as PNG files with matching hashes.</li>
        <li>Variables, sprites and every script come along.</li>
      </ul>
      <div class="modal-actions">
        <button class="btn ghost" data-cancel>Not now</button>
        <button class="btn primary" data-go>Download ${kind === 'sb3' ? '.sb3' : '.sprite3'}</button>
      </div>
      <p class="export-status" data-status></p>`;
    body.querySelector('[data-cancel]').addEventListener('click', () => { modal.hidden = true; });
    body.querySelector('[data-go]').addEventListener('click', async () => {
      const status = body.querySelector('[data-status]');
      const button = body.querySelector('[data-go]');
      button.disabled = true;
      status.textContent = 'Packing costumes…';
      try {
        const result = kind === 'sb3' ? await buildSb3(this.project) : await buildSprite3(this.project, sprite);
        download(result.blob, result.fileName);
        status.textContent = `Saved ${result.fileName}.`;
        this.toast('Scratch file downloaded.');
      } catch (error) {
        status.textContent = `Could not export: ${error.message}`;
      } finally {
        button.disabled = false;
      }
    });
    modal.hidden = false;
  }

  // ------------------------------------------------------------------ modals
  openKeys() {
    const modal = document.getElementById('keys-modal');
    renderKeys(document.getElementById('keys-body'), this.user, {
      onChange: (user) => this.setUser(user),
    });
    modal.hidden = false;
  }

  openAccount() {
    const modal = document.getElementById('account-modal');
    const body = document.getElementById('account-body');
    const projects = listProjects(this.user);
    const kb = Math.round(storageUsage() / 1024);
    body.innerHTML = `
      <div class="account-grid">
        <div class="account-stat"><span>Name</span><strong>${escapeHtml(this.user.name)}</strong></div>
        <div class="account-stat"><span>Email</span><strong>${escapeHtml(this.user.email)}</strong></div>
        <div class="account-stat"><span>Saved projects</span><strong>${projects.length}</strong></div>
        <div class="account-stat"><span>Local storage</span><strong>${kb} KB</strong></div>
      </div>
      <p class="modal-note">Accounts, projects and keys live in this browser only. Export a project file to move it somewhere else.</p>
      <div class="modal-actions">
        <button class="btn ghost" data-close>Done</button>
        <button class="btn danger" data-signout>Sign out</button>
      </div>`;
    body.querySelector('[data-close]').addEventListener('click', () => { modal.hidden = true; });
    body.querySelector('[data-signout]').addEventListener('click', () => {
      modal.hidden = true;
      this.signOut();
    });
    modal.hidden = false;
  }

  // ------------------------------------------------------------------ shared
  toast(message, action = null) {
    const el = document.getElementById('toast');
    el.innerHTML = `<span>${escapeHtml(message)}</span>`;
    if (action) {
      const button = document.createElement('button');
      button.className = 'toast-action';
      button.textContent = action.label;
      button.addEventListener('click', () => {
        action.action();
        el.hidden = true;
      });
      el.appendChild(button);
    }
    el.hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { el.hidden = true; }, action ? 7000 : 3600);
  }

  showWelcomeToast() {
    if (this.user.guest) {
      this.toast('You are exploring as a guest. Create an account to keep projects.');
      return;
    }
    this.toast(`Welcome back, ${this.user.name.split(' ')[0]}. Press Tutorial if you want the guided tour.`);
  }

  /** Applied by the AI panel once a spec is ready. */
  async loadSpec(spec) {
    this.stop();
    const { applySpec } = await import('../core/generate.js');
    applySpec(this.project, spec);
    this.activeId = this.project.sprites[0] ? this.project.sprites[0].id : null;
    this.refreshAll();
    await this.runtime.prepare(this.project);
    this.runtime.draw();
    this.scheduleSave();
    this.toast(`${spec.name} is ready. Press the green flag.`);
  }
}

function countBlocks(blocks) {
  let total = 0;
  for (const block of blocks || []) {
    total += 1;
    for (const sub of Object.values(block.substacks || {})) total += countBlocks(sub);
    for (const value of Object.values(block.inputs || {})) {
      if (value && typeof value === 'object' && value.opcode) total += countBlocks([value]);
    }
  }
  return total;
}

