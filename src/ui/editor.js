// The block workspace. Blocks are rendered from the definitions in model.js and
// edited directly: drag from the palette, drag to reorder, drop reporters into
// slots, delete with a key. Scripts are laid out as columns of stacks so the
// structure always stays readable, even for a six-year-old.

import { BLOCK_DEFS, CATEGORIES, KEY_OPTIONS, PALETTE_ORDER, categoryColor, defOf, makeBlock, spriteStats } from '../core/model.js';

const REPORTER_SHAPES = new Set(['reporter', 'boolean']);

export class BlockEditor {
  constructor({ workspace, palette, search, onChange, getContext }) {
    this.workspace = workspace;
    this.palette = palette;
    this.search = search;
    this.onChange = onChange || (() => {});
    this.getContext = getContext || (() => ({ sprite: null, project: null }));
    this.sprite = null;
    this.selectedId = null;
    this.drag = null;
    this.activeCategory = 'motion';
    this.justDragged = false;
    this.renderPalette();
    this.bindWorkspace();
    this.bindPalette();
    if (this.search) {
      this.search.addEventListener('input', () => this.renderPalette());
    }
  }

  setSprite(sprite) {
    this.sprite = sprite;
    this.selectedId = null;
    this.renderWorkspace();
  }

  changed() {
    this.onChange();
  }

  // ------------------------------------------------------------- palette
  renderPalette() {
    const query = (this.search && this.search.value || '').trim().toLowerCase();
    const groups = new Map(CATEGORIES.map((c) => [c.id, []]));
    for (const opcode of PALETTE_ORDER) {
      const def = defOf(opcode);
      if (!def) continue;
      if (query && !`${def.text} ${opcode}`.toLowerCase().includes(query)) continue;
      groups.get(def.cat).push(opcode);
    }
    this.palette.innerHTML = '';
    for (const category of CATEGORIES) {
      const items = groups.get(category.id);
      if (!items.length) continue;
      const section = document.createElement('section');
      section.className = `palette-section cat-${category.id}`;
      section.dataset.category = category.id;
      section.innerHTML = `
        <button class="palette-head" aria-expanded="true">
          <span class="dot" style="--c:${category.color}"></span>${category.name}
          <span class="palette-count">${items.length}</span>
        </button>
        <div class="palette-items"></div>`;
      const list = section.querySelector('.palette-items');
      for (const opcode of items) list.appendChild(this.renderBlock(makeBlock(opcode), { palette: true }));
      if (category.id === 'variables' || category.id === 'lists') {
        const actions = document.createElement('div');
        actions.className = 'palette-add-row';
        const label = category.id === 'variables' ? 'New variable' : 'New list';
        const kind = category.id === 'variables' ? 'variable' : 'list';
        actions.innerHTML = `<button class="palette-add" data-add-${kind}>+ ${label}</button>`;
        list.appendChild(actions);
      }
      section.querySelector('.palette-head').addEventListener('click', () => {
        section.classList.toggle('collapsed');
        section.querySelector('.palette-head').setAttribute('aria-expanded', String(!section.classList.contains('collapsed')));
      });
      this.palette.appendChild(section);
    }
    if (!this.palette.children.length) {
      this.palette.innerHTML = '<p class="palette-empty">No blocks match that search.</p>';
    }
  }

  // ------------------------------------------------------------- rendering
  renderWorkspace() {
    this.workspace.innerHTML = '';
    if (!this.sprite) return;
    const scripts = this.sprite.scripts || [];
    if (!scripts.length) {
      const hint = document.createElement('div');
      hint.className = 'workspace-empty';
      hint.innerHTML = `
        <div class="empty-art" aria-hidden="true">
          <span class="mini-block cat-events"></span>
          <span class="mini-block cat-motion"></span>
          <span class="mini-block cat-control"></span>
        </div>
        <h3>Start a script</h3>
        <p>Drag a block from the left, or press <kbd>Add starter</kbd> in the AI panel.</p>`;
      this.workspace.appendChild(hint);
      return;
    }
    scripts.forEach((script, index) => {
      const column = document.createElement('div');
      column.className = 'script';
      const body = document.createElement('div');
      body.className = 'script-body';
      body.dataset.scriptIndex = String(index);
      body.appendChild(this.renderStack(script));
      column.appendChild(body);
      this.workspace.appendChild(column);
    });
  }

  renderStack(blocks) {
    const fragment = document.createDocumentFragment();
    for (const block of blocks) fragment.appendChild(this.renderBlock(block));
    return fragment;
  }

  renderBlock(block, options = {}) {
    const def = defOf(block.opcode);
    if (!def) {
      const unknown = document.createElement('div');
      unknown.className = 'block unknown';
      unknown.textContent = block.opcode;
      return unknown;
    }
    const el = document.createElement('div');
    el.className = `block shape-${def.shape} cat-${def.cat}`;
    el.dataset.id = block.id;
    el.dataset.opcode = block.opcode;
    if (this.selectedId === block.id) el.classList.add('selected');
    if (def.shape === 'reporter' || def.shape === 'boolean') el.classList.add('inline-block');

    const head = document.createElement('div');
    head.className = 'block-head';
    if (options.palette) head.classList.add('palette-grab');

    const parts = def.text.split(/(\{[A-Z0-9_]+\})/g);
    for (const part of parts) {
      const match = part.match(/^\{([A-Z0-9_]+)\}$/);
      if (match) {
        head.appendChild(this.renderInput(block, def, match[1], options));
      } else if (part) {
        const label = document.createElement('span');
        label.className = 'blk-label';
        label.textContent = part;
        head.appendChild(label);
      }
    }
    el.appendChild(head);

    if (def.subs) {
      def.subs.forEach((subName, index) => {
        if (index > 0) {
          const divider = document.createElement('div');
          divider.className = 'block-divider';
          divider.textContent = index === 1 && def.elseLabel ? def.elseLabel : '';
          if (divider.textContent) el.appendChild(divider);
        }
        const arm = document.createElement('div');
        arm.className = 'block-arm';
        const inner = document.createElement('div');
        inner.className = 'block-sub';
        inner.dataset.owner = block.id;
        inner.dataset.sub = subName;
        const subBlocks = (block.substacks && block.substacks[subName]) || [];
        if (!subBlocks.length) {
          const placeholder = document.createElement('span');
          placeholder.className = 'sub-placeholder';
          placeholder.textContent = 'drop blocks here';
          inner.appendChild(placeholder);
        } else {
          inner.appendChild(this.renderStack(subBlocks));
        }
        arm.appendChild(inner);
        el.appendChild(arm);
        if (index === def.subs.length - 1) {
          const foot = document.createElement('div');
          foot.className = 'block-foot';
          el.appendChild(foot);
        }
      });
    }
    return el;
  }

  renderInput(block, def, name, options) {
    const spec = (def.inputs || {})[name] || { type: 'text' };
    const slot = document.createElement('span');
    const value = block.inputs ? block.inputs[name] : spec.default;

    if (value && typeof value === 'object' && value.opcode) {
      slot.className = 'slot slot-nested';
      slot.dataset.slot = name;
      slot.dataset.owner = block.id;
      slot.title = 'Click to remove this reporter';
      const nested = this.renderBlock(value, options);
      nested.classList.add('nested');
      nested.addEventListener('click', (event) => {
        event.stopPropagation();
        if (options.palette) return;
        block.inputs[name] = spec.type === 'number' ? spec.default ?? 0 : '';
        this.renderWorkspace();
        this.changed();
      });
      slot.appendChild(nested);
      return slot;
    }

    if (spec.type === 'boolean') {
      slot.className = 'slot slot-boolean';
      slot.dataset.slot = name;
      slot.dataset.owner = block.id;
      slot.innerHTML = '<span aria-hidden="true"></span>';
      return slot;
    }

    if (spec.type === 'dropdown') {
      const select = document.createElement('select');
      select.className = 'dropdown';
      const optionsList = this.optionsFor(spec);
      let chosen = value == null ? '' : String(value);
      if (!optionsList.includes(chosen) && optionsList.length) {
        optionsList.unshift(chosen);
      }
      for (const option of optionsList) {
        const opt = document.createElement('option');
        opt.value = option;
        opt.textContent = option;
        select.appendChild(opt);
      }
      select.value = chosen;
      select.disabled = Boolean(options.palette);
      select.addEventListener('change', () => {
        block.inputs[name] = select.value;
        this.changed();
      });
      slot.appendChild(select);
      return slot;
    }

    if (spec.type === 'color') {
      const color = document.createElement('input');
      color.type = 'color';
      color.className = 'field color';
      color.value = value == null || value === '' ? spec.default : String(value);
      color.disabled = Boolean(options.palette);
      color.addEventListener('input', () => {
        block.inputs[name] = color.value;
        this.changed();
      });
      color.addEventListener('pointerdown', (event) => event.stopPropagation());
      slot.className = 'slot slot-color';
      slot.dataset.slot = name;
      slot.dataset.owner = block.id;
      slot.appendChild(color);
      return slot;
    }

    const input = document.createElement('input');
    input.className = `field ${spec.type === 'number' ? 'num' : 'text'}`;
    input.value = value == null ? '' : String(value);
    input.spellcheck = false;
    input.disabled = Boolean(options.palette);
    if (spec.type === 'number') {
      input.inputMode = 'decimal';
    }
    const fitWidth = () => {
      const floor = spec.type === 'number' ? 2 : 5;
      input.style.width = `${Math.max(floor, input.value.length + 1.5)}ch`;
    };
    input.addEventListener('input', fitWidth);
    fitWidth();
    input.addEventListener('change', () => {
      block.inputs[name] = input.value;
      this.changed();
      if (block.opcode === 'procedures_definition' && name === 'NAME') this.renderPalette();
    });
    input.addEventListener('pointerdown', (event) => event.stopPropagation());
    slot.appendChild(input);
    slot.className = 'slot';
    slot.dataset.slot = name;
    slot.dataset.owner = block.id;
    return slot;
  }

  optionsFor(spec) {
    const { sprite, project } = this.getContext();
    if (spec.source === 'keys') return KEY_OPTIONS;
    if (spec.source === 'costumes') {
      const names = (sprite && sprite.costumes || []).map((c) => c.name);
      return names.length ? names : ['costume1'];
    }
    if (spec.source === 'variables') {
      const names = Object.keys((project && project.stage.variables) || {});
      return names.length ? names : ['score'];
    }
    if (spec.source === 'touching') {
      const names = (project ? project.sprites : []).filter((s) => s !== sprite).map((s) => s.name);
      return ['mouse-pointer', 'edge', ...names];
    }
    if (spec.source === 'distance') {
      const names = (project ? project.sprites : []).filter((s) => s !== sprite).map((s) => s.name);
      return ['mouse-pointer', ...names];
    }
    if (spec.source === 'sprites') {
      const names = (project ? project.sprites : []).map((s) => s.name);
      return ['myself', ...names];
    }
    if (spec.source === 'lists') {
      const names = Object.keys((project && project.stage && project.stage.lists) || {});
      return names.length ? names : ['list'];
    }
    if (spec.source === 'procedures') {
      const names = [];
      for (const script of (sprite && sprite.scripts) || []) {
        const first = script[0];
        if (first && first.opcode === 'procedures_definition') {
          const name = String(first.inputs && first.inputs.NAME || '').trim();
          if (name) names.push(name);
        }
      }
      return names.length ? names : ['my block'];
    }
    if (spec.source === 'backdrops') {
      const stage = project && project.stage;
      const names = (stage && stage.costumes || []).map((c) => c.name);
      return names.length ? names : ['backdrop1'];
    }
    if (spec.choices) return spec.choices;
    return ['option'];
  }

  // ---------------------------------------------------------------- dragging
  bindPalette() {
    this.palette.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      if (event.target.closest('select, input, .palette-head')) return;
      const blockEl = event.target.closest('.block');
      if (!blockEl) return;
      const opcode = this.findOpcodeForElement(blockEl);
      if (!opcode) return;
      event.preventDefault();
      const block = makeBlock(opcode);
      const ghost = this.renderBlock(block, { palette: true });
      ghost.classList.add('drag-ghost');
      ghost.style.position = 'fixed';
      ghost.style.pointerEvents = 'none';
      ghost.style.zIndex = '9999';
      ghost.style.opacity = '0.92';
      ghost.style.transform = 'rotate(-2deg) scale(1.02)';
      document.body.appendChild(ghost);
      this.drag = {
        kind: 'new',
        block,
        ghost,
        origin: { x: event.clientX, y: event.clientY },
        started: false,
        pointerId: event.pointerId,
      };
      this.positionGhost(event.clientX, event.clientY);
      window.addEventListener('pointermove', this.onPointerMove);
      window.addEventListener('pointerup', this.onPointerUp);
      event.stopPropagation();
    });
    // A click with no movement adds the block, which is the fastest path for
    // touch users and for the tutorial.
    this.palette.addEventListener('click', (event) => {
      const blockEl = event.target.closest('.block');
      if (!blockEl || this.justDragged) return;
      if (event.target.closest('select, input')) return;
      const opcode = this.findOpcodeForElement(blockEl);
      if (!opcode) return;
      this.appendBlock(opcode);
    });
  }

  findOpcodeForElement(element) {
    const block = element.closest('.block');
    return block && block.dataset.opcode ? block.dataset.opcode : null;
  }

  bindWorkspace() {
    this.workspace.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      if (event.target.closest('select, input, .dropdown')) return;
      const blockEl = event.target.closest('.block');
      if (!blockEl) {
        this.selectedId = null;
        this.renderWorkspace();
        return;
      }
      if (blockEl.classList.contains('nested')) return;

      // removing a reporter happens on click, handled in renderInput
      const location = this.locate(blockEl.dataset.id);
      if (!location) return;
      this.selectedId = blockEl.dataset.id;
      this.workspace.querySelectorAll('.block.selected').forEach((el) => el.classList.remove('selected'));
      blockEl.classList.add('selected');

      const clone = this.buildDragClone(blockEl);
      clone.style.position = 'fixed';
      clone.style.pointerEvents = 'none';
      clone.style.zIndex = '9999';
      clone.style.opacity = '0.95';
      document.body.appendChild(clone);

      this.drag = {
        kind: 'move',
        blockId: blockEl.dataset.id,
        from: location,
        ghost: clone,
        origin: { x: event.clientX, y: event.clientY },
        started: false,
        pointerId: event.pointerId,
        sourceEl: blockEl,
      };
      const blockRect = blockEl.getBoundingClientRect();
      this.drag.offsetX = event.clientX - blockRect.left;
      this.drag.offsetY = event.clientY - blockRect.top;
      this.positionGhost(event.clientX, event.clientY);
      window.addEventListener('pointermove', this.onPointerMove);
      window.addEventListener('pointerup', this.onPointerUp);
      event.preventDefault();
    });

    window.addEventListener('keydown', (event) => {
      const tag = event.target && event.target.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if ((event.key === 'Delete' || event.key === 'Backspace') && this.selectedId) {
        event.preventDefault();
        this.deleteBlock(this.selectedId);
      }
    });

    window.addEventListener('scroll', () => {
      if (this.drag && this.drag.started) this.updateIndicator();
    }, true);
  }

  buildDragClone(blockEl) {
    const clone = document.createElement('div');
    clone.className = 'drag-clone';
    let node = blockEl;
    while (node && node.classList && node.classList.contains('block')) {
      const copy = node.cloneNode(true);
      copy.classList.remove('selected', 'dragging-source');
      copy.querySelectorAll('.selected, .dragging-source').forEach((el) => el.classList.remove('selected', 'dragging-source'));
      clone.appendChild(copy);
      node = node.nextElementSibling;
    }
    return clone;
  }

  hideStackTail(blockEl, hidden) {
    let node = blockEl;
    while (node) {
      node.classList.toggle('dragging-source', hidden);
      node = node.nextElementSibling;
      if (node && !node.classList.contains('block')) break;
    }
  }

  positionGhost(x, y) {
    if (!this.drag || !this.drag.ghost) return;
    this.drag.ghost.style.left = `${x - (this.drag.offsetX || 24)}px`;
    this.drag.ghost.style.top = `${y - (this.drag.offsetY || 20)}px`;
  }

  onPointerMove = (event) => {
    if (!this.drag) return;
    const dx = event.clientX - this.drag.origin.x;
    const dy = event.clientY - this.drag.origin.y;
    if (!this.drag.started && Math.hypot(dx, dy) > 6) {
      this.drag.started = true;
      this.justDragged = true;
      if (this.drag.sourceEl) this.hideStackTail(this.drag.sourceEl, true);
      document.body.classList.add('dragging-block');
    }
    if (!this.drag.started) return;
    this.positionGhost(event.clientX, event.clientY);
    this.updateIndicator(event.clientX, event.clientY);
    event.preventDefault();
  };

  onPointerUp = (event) => {
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    const drag = this.drag;
    this.drag = null;
    document.body.classList.remove('dragging-block');
    this.clearIndicator();
    if (!drag) return;
    if (drag.ghost) drag.ghost.remove();
    if (!drag.started) {
      if (drag.sourceEl) this.renderWorkspace();
      return;
    }
    const target = this.dropTarget;
    this.dropTarget = null;
    if (!target) {
      if (drag.kind === 'move') {
        this.hideStackTail(drag.sourceEl, false);
        this.renderWorkspace();
      }
      setTimeout(() => { this.justDragged = false; }, 50);
      return;
    }
    this.applyDrop(drag, target);
    setTimeout(() => { this.justDragged = false; }, 50);
    event.preventDefault();
  };

  /** Find the container and index under the pointer, favouring slots for reporters. */
  updateIndicator(x, y) {
    const drag = this.drag;
    if (!drag) return;
    const def = defOf(drag.kind === 'new' ? drag.block.opcode : this.blockById(drag.blockId)?.opcode);
    const isReporter = def && REPORTER_SHAPES.has(def.shape);

    if (isReporter) {
      const slot = this.slotAt(x, y, drag);
      if (slot) {
        this.dropTarget = { type: 'slot', element: slot };
        this.showSlotHint(slot);
        return;
      }
    }
    const spot = this.insertionAt(x, y, drag);
    this.dropTarget = spot ? { type: 'stack', ...spot } : null;
    if (spot) this.showIndicator(spot);
    else this.clearIndicator(true);
  }

  slotAt(x, y, drag) {
    const slots = [...this.workspace.querySelectorAll('.slot[data-slot]')].filter((slot) => {
      if (drag.kind === 'move' && drag.sourceEl && drag.sourceEl.contains(slot)) return false;
      return true;
    });
    let best = null;
    let bestDistance = Infinity;
    for (const slot of slots) {
      const rect = slot.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const inside = x >= rect.left - 10 && x <= rect.right + 10 && y >= rect.top - 10 && y <= rect.bottom + 10;
      const distance = Math.hypot(x - cx, y - cy);
      if (inside && distance < bestDistance) {
        best = slot;
        bestDistance = distance;
      }
    }
    return best;
  }

  showSlotHint(slot) {
    this.clearIndicator(true);
    slot.classList.add('slot-target');
    this.indicatorSlot = slot;
  }

  insertionAt(x, y, drag) {
    const containers = [...this.workspace.querySelectorAll('.script-body, .block-sub')];
    let best = null;
    let bestScore = Infinity;
    for (const container of containers) {
      if (drag.kind === 'move') {
        const sourceBlock = this.blockElement(drag.blockId);
        if (sourceBlock && sourceBlock.contains(container)) continue;
        if (sourceBlock && sourceBlock.querySelector('.block-sub') === container) continue;
      }
      const rect = container.getBoundingClientRect();
      const horizontalGap = Math.max(0, Math.max(rect.left - x, x - rect.right));
      if (horizontalGap > 160) continue;
      const children = [...container.children].filter((child) => child.classList && child.classList.contains('block'));
      let index = children.length;
      let lineY = rect.top + rect.height;
      for (let i = 0; i < children.length; i += 1) {
        const childRect = children[i].getBoundingClientRect();
        if (y < childRect.top + childRect.height / 2) {
          index = i;
          lineY = childRect.top;
          break;
        }
      }
      if (children.length) lineY = index === children.length
        ? children[children.length - 1].getBoundingClientRect().bottom
        : children[index].getBoundingClientRect().top;
      else lineY = rect.top + 4;
      const verticalGap = Math.abs(y - lineY);
      const score = verticalGap + horizontalGap * 0.6;
      if (score < bestScore) {
        best = { container, index, lineY, rect };
        bestScore = score;
      }
    }
    if (!best || bestScore > 220) return null;
    return best;
  }

  showIndicator(spot) {
    this.clearIndicator(true);
    let line = this.indicator;
    if (!line) {
      line = document.createElement('div');
      line.className = 'drop-line';
      this.indicator = line;
    }
    document.body.appendChild(line);
    const width = Math.min(spot.rect.width, 260);
    line.style.left = `${spot.rect.left}px`;
    line.style.top = `${spot.lineY - 2}px`;
    line.style.width = `${width}px`;
    line.style.display = 'block';
  }

  clearIndicator(keepLine) {
    if (this.indicatorSlot) {
      this.indicatorSlot.classList.remove('slot-target');
      this.indicatorSlot = null;
    }
    if (!keepLine && this.indicator) {
      this.indicator.remove();
      this.indicator = null;
    } else if (this.indicator) {
      this.indicator.style.display = 'none';
    }
  }

  applyDrop(drag, target) {
    if (target.type === 'slot') {
      if (drag.kind === 'new') {
        const owner = this.blockById(target.element.dataset.owner);
        if (owner) owner.inputs[target.element.dataset.slot] = drag.block;
      } else {
        const location = drag.from;
        if (location) {
          const stack = location.list.slice(location.index);
          if (stack.length === 1) {
            location.list.splice(location.index, 1);
            const owner = this.blockById(target.element.dataset.owner);
            if (owner) owner.inputs[target.element.dataset.slot] = stack[0];
          }
        }
      }
      this.renderWorkspace();
      this.changed();
      return;
    }

    const list = this.listForContainer(target.container);
    if (!list) {
      this.renderWorkspace();
      return;
    }
    if (drag.kind === 'new') {
      list.splice(Math.min(target.index, list.length), 0, drag.block);
    } else {
      const location = drag.from;
      if (!location) return;
      const stack = location.list.splice(location.index);
      let index = target.index;
      if (location.list === list && index > location.index) index -= stack.length;
      index = Math.max(0, Math.min(index, list.length));
      list.splice(index, 0, ...stack);
    }
    this.renderWorkspace();
    this.changed();
  }

  listForContainer(container) {
    if (container.classList.contains('script-body')) {
      const index = Number(container.dataset.scriptIndex);
      const script = this.sprite.scripts[index];
      if (!script) return null;
      return script;
    }
    const ownerId = container.dataset.owner;
    const subName = container.dataset.sub;
    const owner = this.blockById(ownerId);
    if (!owner) return null;
    if (!owner.substacks) owner.substacks = {};
    if (!owner.substacks[subName]) owner.substacks[subName] = [];
    return owner.substacks[subName];
  }

  blockElement(id) {
    return this.workspace.querySelector(`.block[data-id="${id}"]:not(.nested)`);
  }

  blockById(id) {
    const found = this.searchBlocks(this.sprite ? this.sprite.scripts : [], id);
    return found;
  }

  searchBlocks(lists, id) {
    for (const list of lists || []) {
      for (const block of list) {
        if (block.id === id) return block;
        for (const sub of Object.values(block.substacks || {})) {
          const found = this.searchBlocks([sub], id);
          if (found) return found;
        }
        for (const value of Object.values(block.inputs || {})) {
          if (value && typeof value === 'object' && value.id === id) return value;
        }
      }
    }
    return null;
  }

  locate(id) {
    const walk = (lists) => {
      for (const list of lists || []) {
        for (let i = 0; i < list.length; i += 1) {
          if (list[i].id === id) return { list, index: i };
          for (const sub of Object.values(list[i].substacks || {})) {
            const found = walk([sub]);
            if (found) return found;
          }
        }
      }
      return null;
    };
    return walk(this.sprite ? this.sprite.scripts : []);
  }

  deleteBlock(id) {
    const location = this.locate(id);
    if (!location) return;
    location.list.splice(location.index, 1);
    this.selectedId = null;
    this.renderWorkspace();
    this.changed();
  }

  // ------------------------------------------------------------------ public
  appendBlock(opcode, target) {
    if (!this.sprite) return null;
    const block = makeBlock(opcode);
    if (target && target.scriptIndex != null && this.sprite.scripts[target.scriptIndex]) {
      this.sprite.scripts[target.scriptIndex].push(block);
    } else if (target && target.ownerId && target.sub) {
      const owner = this.blockById(target.ownerId);
      if (owner) {
        if (!owner.substacks) owner.substacks = {};
        if (!owner.substacks[target.sub]) owner.substacks[target.sub] = [];
        owner.substacks[target.sub].push(block);
      }
    } else {
      this.sprite.scripts.push([block]);
    }
    this.renderWorkspace();
    this.changed();
    return block;
  }

  /** Append to the script that currently ends with a hat, used by the tour. */
  appendToScript(scriptIndex, opcode) {
    return this.appendBlock(opcode, { scriptIndex });
  }

  clearSprite() {
    if (!this.sprite) return;
    this.sprite.scripts = [];
    this.renderWorkspace();
    this.changed();
  }

  summary() {
    return this.sprite ? spriteStats(this.sprite) : { blocks: 0, hats: 0, scripts: 0 };
  }
}

export function categoryStyleFor(element, category) {
  element.style.setProperty('--block-color', categoryColor(category));
}
