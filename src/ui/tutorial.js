// The guided tour. No paragraphs: a spotlight, an arrow, two short lines and a
// Back/Next pair. Block steps fly a real block from the palette into the
// workspace, and the drawing steps open the paint editor at the right moment.

const FLY_MS = 620;

export function startTour(studio) {
  const root = document.getElementById('tour');
  const spot = document.getElementById('tour-spot');
  const scrim = document.getElementById('tour-scrim');
  const arrow = document.getElementById('tour-arrow');
  const card = document.getElementById('tour-card');
  const stepLabel = document.getElementById('tour-step');
  const titleEl = document.getElementById('tour-title');
  const captionEl = document.getElementById('tour-caption');
  const dotsEl = document.getElementById('tour-dots');
  const backBtn = document.getElementById('tour-back');
  const nextBtn = document.getElementById('tour-next');
  const skipBtn = document.getElementById('tour-skip');

  if (!studio.activeSprite()) studio.addSprite();

  const placed = new Set();
  let index = 0;
  let busy = false;
  let focusBlockId = null;

  const steps = [
    {
      target: null,
      title: 'Let’s make a game',
      caption: 'Blocks, arrows, done. About two minutes.',
      arrow: 'none',
    },
    {
      target: '#stage',
      title: 'This is the stage',
      caption: 'Your game runs right here.',
      arrow: 'right',
    },
    {
      target: '#palette',
      title: 'Blocks live here',
      caption: 'Drag one across, or just tap it.',
      arrow: 'right',
    },
    {
      target: '[data-opcode="event_whenflagclicked"]',
      title: 'Start with a hat',
      caption: 'The green flag block starts every game.',
      arrow: 'right',
      place: { opcode: 'event_whenflagclicked', into: { newScript: true } },
    },
    {
      target: '[data-opcode="control_forever"]',
      title: 'Add forever',
      caption: 'Whatever sits inside repeats for good.',
      arrow: 'right',
      place: { opcode: 'control_forever', into: { scriptEnd: true } },
    },
    {
      target: '[data-opcode="motion_movesteps"]',
      title: 'Give it a job',
      caption: 'Ten steps, over and over.',
      arrow: 'right',
      place: { opcode: 'motion_movesteps', into: { insideForever: true } },
    },
    {
      target: '[data-opcode="motion_ifonedgebounce"]',
      title: 'Stay on the stage',
      caption: 'Bounce back at the edge.',
      arrow: 'right',
      place: { opcode: 'motion_ifonedgebounce', into: { insideForever: true } },
    },
    {
      target: '#btn-paint',
      title: 'Draw your sprite',
      caption: 'Brush, colour, draw. It opens for you.',
      arrow: 'left',
      paint: 'sprite',
    },
    {
      target: '#btn-backdrop',
      title: 'Paint the backdrop',
      caption: 'Same tools, bigger canvas.',
      arrow: 'left',
      paint: 'backdrop',
    },
    {
      target: '.sprite-pane',
      title: 'One sprite, one pile',
      caption: 'Each sprite keeps its own blocks.',
      arrow: 'left',
    },
    {
      target: '#stage-run',
      title: 'Press play',
      caption: 'The green flag runs everything.',
      arrow: 'left',
      run: true,
    },
    {
      target: '#btn-file',
      title: 'Take it to Scratch',
      caption: 'File → Export .sb3. Or grab one sprite as .sprite3.',
      arrow: 'down',
    },
  ];

  dotsEl.innerHTML = steps.map(() => '<span class="tour-dot"></span>').join('');
  const dots = [...dotsEl.children];

  function targetRect(step) {
    if (focusBlockId) {
      const placedEl = document.querySelector(`#workspace .block[data-id="${focusBlockId}"]`);
      if (placedEl) {
        const placedRect = placedEl.getBoundingClientRect();
        if (placedRect.width || placedRect.height) return placedRect;
      }
    }
    if (!step.target) return null;
    const element = document.querySelector(step.target);
    if (!element) return null;
    const rect = element.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return null;
    return rect;
  }

  function layout() {
    const step = steps[index];
    const rect = targetRect(step);
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    if (rect) {
      const pad = 8;
      scrim.style.background = 'transparent';
      spot.hidden = false;
      const spotLeft = Math.max(0, rect.left - pad);
      const spotTop = Math.max(0, rect.top - pad);
      spot.style.left = `${spotLeft}px`;
      spot.style.top = `${spotTop}px`;
      spot.style.width = `${Math.min(vw - spotLeft, rect.width + pad * 2)}px`;
      spot.style.height = `${Math.min(vh - spotTop, rect.height + pad * 2)}px`;
    } else {
      scrim.style.background = 'rgba(5, 7, 18, 0.72)';
      spot.hidden = true;
      spot.style.width = '0px';
      spot.style.height = '0px';
    }

    // Card goes on the side away from the target.
    const cardWidth = Math.min(340, vw - 32);
    card.style.width = `${cardWidth}px`;
    if (!rect) {
      card.style.left = `${(vw - cardWidth) / 2}px`;
      card.style.top = `${Math.max(24, vh / 2 - 120)}px`;
      card.classList.add('centered');
    } else {
      card.classList.remove('centered');
      const onLeft = rect.left + rect.width / 2 < vw / 2;
      const left = onLeft ? Math.min(vw - cardWidth - 24, rect.right + 96) : Math.max(24, rect.left - cardWidth - 96);
      card.style.left = `${Math.max(16, Math.min(left, vw - cardWidth - 16))}px`;
      const top = Math.max(16, Math.min(rect.top + rect.height / 2 - 130, vh - 300));
      card.style.top = `${top}px`;
      card.classList.remove('slide-left', 'slide-right');
      void card.offsetWidth;
      card.classList.add(onLeft ? 'slide-right' : 'slide-left');
    }

    // Arrow sits between the card and the target, pointing at the target.
    if (rect && step.arrow !== 'none') {
      arrow.hidden = false;
      let rotation = 0;
      let ax = 0;
      let ay = 0;
      const targetOnLeft = rect.left + rect.width / 2 < vw / 2;
      const midY = (Math.max(rect.top, 0) + Math.min(rect.bottom, vh)) / 2 - 26;
      if (step.arrow === 'down' && vh - rect.bottom > 76) {
        rotation = -90;
        ax = rect.left + rect.width / 2 - 26;
        ay = Math.min(rect.bottom + 14, vh - 60);
      } else if (rect.top < 118 && rect.height < 64) {
        // Toolbar target: point up at it from the empty space below.
        rotation = -90;
        ax = rect.left + rect.width / 2 - 26;
        ay = rect.bottom + 12;
      } else if (step.arrow === 'up' && rect.top > 76) {
        rotation = 90;
        ax = rect.left + rect.width / 2 - 26;
        ay = rect.top - 62;
      } else if (targetOnLeft) {
        // Card sits to the right, so the arrow sits on the right and points left.
        rotation = 180;
        ax = Math.min(rect.right + 16, vw - 52);
        ay = midY;
      } else {
        // Card sits to the left, so the arrow sits on the left and points right.
        rotation = 0;
        ax = Math.max(8, rect.left - 58);
        ay = midY;
      }
      arrow.style.left = `${Math.max(8, Math.min(ax, vw - 60))}px`;
      arrow.style.top = `${Math.max(8, Math.min(ay, vh - 60))}px`;
      arrow.style.transform = `rotate(${rotation}deg)`;
      arrow.dataset.direction = String(rotation);
    } else {
      arrow.hidden = true;
    }

    card.classList.remove('pop');
    void card.offsetWidth;
    card.classList.add('pop');
  }

  function flyBlock(opcode) {
    return new Promise((resolve) => {
      const source = document.querySelector(`#palette [data-opcode="${opcode}"]`);
      const workspace = document.getElementById('workspace');
      if (!source || !workspace) {
        resolve();
        return;
      }
      const from = source.getBoundingClientRect();
      const to = workspace.getBoundingClientRect();
      const clone = source.cloneNode(true);
      clone.classList.add('tour-flying-block');
      clone.style.position = 'fixed';
      clone.style.left = `${from.left}px`;
      clone.style.top = `${from.top}px`;
      clone.style.width = `${from.width}px`;
      clone.style.margin = '0';
      clone.style.zIndex = '60';
      clone.style.pointerEvents = 'none';
      document.body.appendChild(clone);
      const dx = to.left + 28 - from.left;
      const dy = to.top + Math.min(120, to.height * 0.35) - from.top;
      requestAnimationFrame(() => {
        clone.style.transition = `transform ${FLY_MS}ms cubic-bezier(.2,.8,.2,1), opacity ${FLY_MS}ms ease`;
        clone.style.transform = `translate(${dx}px, ${dy}px) scale(.92)`;
        clone.style.opacity = '0.25';
      });
      setTimeout(() => {
        clone.remove();
        resolve();
      }, FLY_MS - 40);
    });
  }

  function placeBlock(step) {
    if (placed.has(step.place.opcode)) return Promise.resolve();
    placed.add(step.place.opcode);
    return flyBlock(step.place.opcode).then(() => {
      const editor = studio.editor;
      const sprite = studio.activeSprite();
      const into = step.place.into || {};
      let created = null;
      if (into.newScript || !sprite.scripts.length) {
        created = editor.appendBlock(step.place.opcode);
      } else if (into.scriptEnd) {
        created = editor.appendBlock(step.place.opcode, { scriptIndex: 0 });
      } else if (into.insideForever) {
        const forever = findForever(sprite.scripts[0]);
        if (forever) {
          created = editor.appendBlock(step.place.opcode, { ownerId: forever.id, sub: 'SUBSTACK' });
        } else {
          created = editor.appendBlock(step.place.opcode, { scriptIndex: 0 });
        }
      }
      return created;
    });
  }

  function findForever(blocks) {
    for (const block of blocks || []) {
      if (block.opcode === 'control_forever') return block;
      for (const sub of Object.values(block.substacks || {})) {
        const found = findForever(sub);
        if (found) return found;
      }
    }
    return null;
  }

  async function enter() {
    const step = steps[index];
    focusBlockId = null;
    stepLabel.textContent = `Step ${index + 1} of ${steps.length}`;
    titleEl.textContent = step.title;
    captionEl.textContent = step.caption;
    backBtn.disabled = index === 0;
    nextBtn.innerHTML = index === steps.length - 1
      ? 'Finish <span aria-hidden="true">✓</span>'
      : 'Next <span aria-hidden="true">→</span>';
    dots.forEach((dot, i) => dot.classList.toggle('active', i <= index));
    layout();

    if (step.place) {
      busy = true;
      const created = await placeBlock(step);
      if (created && created.id) focusBlockId = created.id;
      busy = false;
      layout();
    }
    if (step.paint) {
      root.classList.add('paused');
      busy = true;
      await new Promise((resolve) => setTimeout(resolve, 260));
      await studio.openPaintGuided(step.paint);
      root.classList.remove('paused');
      busy = false;
      layout();
    }
    if (step.run) {
      setTimeout(() => studio.run(), 500);
    }
  }

  function next() {
    if (busy) return;
    if (index >= steps.length - 1) {
      stop();
      studio.toast('That is the whole loop. Now make something weird.');
      return;
    }
    index += 1;
    enter();
  }

  function back() {
    if (busy || index === 0) return;
    index -= 1;
    enter();
  }

  function stop() {
    root.hidden = true;
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', layout);
  }

  function onKey(event) {
    if (event.key === 'ArrowRight') next();
    if (event.key === 'ArrowLeft') back();
    if (event.key === 'Escape') stop();
  }

  nextBtn.addEventListener('click', next);
  backBtn.addEventListener('click', back);
  skipBtn.addEventListener('click', () => {
    stop();
    studio.toast('Tour closed. The Tutorial button brings it back.');
  });
  document.addEventListener('keydown', onKey);
  window.addEventListener('resize', layout);

  root.hidden = false;
  enter();
}
