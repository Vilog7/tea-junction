/**
 * Tea Junction Café — Ultra-Smooth 300-Frame Scroll Cup Scrubber & Interactive Café UI
 */
(() => {
  'use strict';

  const FRAME_DIR = 'Kettle_filling_cup_video_generation_8e62fe2a-ezgif-split';
  const TOTAL_FRAMES = 300;
  const SOURCE_WIDTH = 1280;
  const SOURCE_HEIGHT = 720;

  // DOM Elements
  const canvas = document.getElementById('cup-canvas');
  const ctx = canvas ? canvas.getContext('2d', { alpha: false }) : null;
  const pourSection = document.getElementById('pour-experience');
  const siteHeader = document.getElementById('site-header');
  const gaugeFill = document.getElementById('gauge-fill');
  const gaugePct = document.getElementById('gauge-pct');
  const phaseNameEl = document.getElementById('phase-name');
  const loaderPill = document.getElementById('loader-pill');
  const loaderText = document.getElementById('loader-text');
  const storyCards = Array.from(document.querySelectorAll('.story-card'));

  // Accessibility & Device Preferences
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const coarsePointerQuery = window.matchMedia('(pointer: coarse)');

  // =========================================================
  // 1. TWO-PHASE PROGRESSIVE FRAME PRELOADER
  // =========================================================
  const frames = new Array(TOTAL_FRAMES + 1).fill(null);
  let loadedCount = 0;
  let lastRenderedIndex = -1;

  function frameUrl(index) {
    const padded = String(index).padStart(3, '0');
    return `${FRAME_DIR}/ezgif-frame-${padded}.jpg`;
  }

  function loadSingleFrame(index) {
    if (frames[index]) return Promise.resolve(frames[index]);

    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = frameUrl(index);

      const finalize = () => {
        if (!frames[index]) {
          frames[index] = img;
          loadedCount += 1;
          updateLoaderUI();
        }
        resolve(img);
      };

      img.onload = () => {
        if (typeof img.decode === 'function') {
          img.decode().then(finalize).catch(finalize);
        } else {
          finalize();
        }
      };

      img.onerror = () => resolve(null);
    });
  }

  function updateLoaderUI() {
    if (!loaderText || !loaderPill) return;
    const pct = Math.round((loadedCount / TOTAL_FRAMES) * 100);
    if (loadedCount >= TOTAL_FRAMES) {
      loaderText.textContent = '300 frames ready';
      loaderPill.classList.add('is-ready');
    } else {
      loaderText.textContent = `Steeping ${pct}%`;
    }
  }

  async function runConcurrencyQueue(indices, concurrency) {
    let cursor = 0;
    const workers = Array.from({ length: concurrency }, async () => {
      while (cursor < indices.length) {
        const idx = indices[cursor++];
        await loadSingleFrame(idx);
      }
    });
    await Promise.all(workers);
  }

  async function preloadAllFrames() {
    // Immediate Hero Frame 1 for instant first paint
    await loadSingleFrame(1);
    requestRender(true);

    // Phase 1: Keyframe Stride (every 6th frame = 50 frames across full 0..100% pour)
    // Makes the entire cup-filling scroll timeline immediately scrubbable!
    const keyframes = [];
    for (let i = 1; i <= TOTAL_FRAMES; i += 6) {
      if (!frames[i]) keyframes.push(i);
    }
    if (!frames[TOTAL_FRAMES]) keyframes.push(TOTAL_FRAMES);

    await runConcurrencyQueue(keyframes, 8);
    requestRender(true);

    // Phase 2: Fill all remaining intermediate frames for 300-frame silkiness
    const remaining = [];
    for (let i = 1; i <= TOTAL_FRAMES; i += 1) {
      if (!frames[i]) remaining.push(i);
    }
    await runConcurrencyQueue(remaining, 8);
    requestRender(true);
  }

  // Find bracketing already-decoded frames for sub-frame optical blending
  function getBracketingFrames(exactFrame) {
    const baseIdx = Math.max(1, Math.min(TOTAL_FRAMES, Math.floor(exactFrame)));
    const nextIdx = Math.max(1, Math.min(TOTAL_FRAMES, Math.ceil(exactFrame)));

    let lower = baseIdx;
    while (lower >= 1 && !frames[lower]) lower -= 1;

    let upper = nextIdx;
    while (upper <= TOTAL_FRAMES && !frames[upper]) upper += 1;

    if (lower < 1 && upper <= TOTAL_FRAMES) lower = upper;
    if (upper > TOTAL_FRAMES && lower >= 1) upper = lower;
    if (lower < 1 || upper > TOTAL_FRAMES) {
      return { lowerImg: null, upperImg: null, alpha: 0, key: 'none' };
    }

    const alpha = upper === lower ? 0 : (exactFrame - lower) / (upper - lower);
    const quantizedAlpha = Math.round(alpha * 20) / 20;
    return {
      lowerImg: frames[lower],
      upperImg: frames[upper],
      alpha: quantizedAlpha,
      key: `${lower}-${upper}-${quantizedAlpha}`
    };
  }

  // =========================================================
  // 2. RESPONSIVE RETINA CANVAS + MOBILE FOCAL-POINT FRAMING
  // =========================================================
  let canvasCssWidth = window.innerWidth;
  let canvasCssHeight = window.innerHeight;

  function resizeCanvas() {
    if (!canvas || !ctx) return;
    const rect = canvas.parentElement.getBoundingClientRect();
    canvasCssWidth = rect.width || window.innerWidth;
    canvasCssHeight = rect.height || window.innerHeight;

    // Cap DPR at 2x so mobile GPUs stay silky-smooth at 60-120fps without memory bloat
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(canvasCssWidth * dpr);
    canvas.height = Math.round(canvasCssHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    lastRenderedIndex = -1;
    requestRender(true);
  }

  function drawFrameToStage(img, isOverlayBlend = false) {
    if (!ctx || !img) return;
    const viewRatio = canvasCssWidth / canvasCssHeight;
    const imgRatio = SOURCE_WIDTH / SOURCE_HEIGHT;
    const isPortraitMobile = viewRatio < 1.02;

    if (isPortraitMobile) {
      // 1. On base pass, paint a rich ambient dark-espresso backdrop + soft blurred glow
      if (!isOverlayBlend) {
        ctx.fillStyle = '#140d09';
        ctx.fillRect(0, 0, canvasCssWidth, canvasCssHeight);

        // Softly blurred atmospheric color wash behind the crisp stage
        const bgHeight = canvasCssHeight;
        const bgWidth = bgHeight * imgRatio;
        const bgX = (canvasCssWidth - bgWidth) * 0.58;
        ctx.save();
        if ('filter' in ctx) {
          ctx.filter = 'blur(22px)';
        }
        ctx.globalAlpha = 0.28;
        ctx.drawImage(img, bgX, 0, bgWidth, bgHeight);
        ctx.restore();
      }

      // 2. Crisp uncropped cup & kettle stage in the upper-middle mobile viewport
      // 1.15x width with 0.66 X-anchor displays x = 8%..96% & y = 0%..100% of the frame,
      // keeping 100% of the ceramic cup, handle, wooden board, and kettle spout visible!
      const drawWidth = canvasCssWidth * 1.15;
      const drawHeight = drawWidth / imgRatio;
      const offsetX = (canvasCssWidth - drawWidth) * 0.66;

      // Position cleanly below header + top HUD, well above bottom story text
      const desiredTop = Math.max(108, Math.min(148, canvasCssHeight * 0.165));
      const maxStageTop = Math.max(96, canvasCssHeight * 0.5 - drawHeight);
      const offsetY = Math.min(desiredTop, maxStageTop);

      ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight);

      // 3. Micro edge feathering (10px) into ambient backdrop so the cup base at y=99% stays 100% bright
      if (!isOverlayBlend) {
        const feather = 10;
        const topGrad = ctx.createLinearGradient(0, offsetY - 1, 0, offsetY + feather);
        topGrad.addColorStop(0, 'rgba(20, 13, 9, 0.85)');
        topGrad.addColorStop(1, 'rgba(20, 13, 9, 0)');
        ctx.fillStyle = topGrad;
        ctx.fillRect(0, offsetY - 2, canvasCssWidth, feather + 2);

        const botGrad = ctx.createLinearGradient(
          0,
          offsetY + drawHeight - feather,
          0,
          offsetY + drawHeight + 1
        );
        botGrad.addColorStop(0, 'rgba(20, 13, 9, 0)');
        botGrad.addColorStop(1, 'rgba(20, 13, 9, 0.88)');
        ctx.fillStyle = botGrad;
        ctx.fillRect(0, offsetY + drawHeight - feather, canvasCssWidth, feather + 2);
      }
      return;
    }

    // Landscape / Tablet / Desktop full-bleed cover with cup-preserving vertical anchor
    let drawWidth;
    let drawHeight;

    if (viewRatio > imgRatio) {
      drawWidth = canvasCssWidth;
      drawHeight = canvasCssWidth / imgRatio;
    } else {
      drawHeight = canvasCssHeight;
      drawWidth = canvasCssHeight * imgRatio;
    }

    const focalX = 0.54;
    const focalY = viewRatio > imgRatio ? 0.66 : 0.52;
    const offsetX = (canvasCssWidth - drawWidth) * focalX;
    const offsetY = (canvasCssHeight - drawHeight) * focalY;

    ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight);
  }

  // =========================================================
  // 3. SPRING-DAMPED SCROLL INTERPOLATION & HUD SYNC
  // =========================================================
  let targetProgress = 0;
  let smoothProgress = 0;
  let rafId = null;
  let activeCardIndex = 0;

  function computeScrollProgress() {
    if (!pourSection) return 0;
    const rect = pourSection.getBoundingClientRect();
    const scrollableDistance = rect.height - window.innerHeight;
    if (scrollableDistance <= 0) return 0;
    const scrolled = -rect.top;
    return Math.max(0, Math.min(1, scrolled / scrollableDistance));
  }

  function updatePageFallbackProgress() {
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    if (docHeight > 0) {
      const ratio = Math.max(0, Math.min(1, window.scrollY / docHeight));
      document.documentElement.style.setProperty('--js-page-progress', ratio.toFixed(4));
    }
  }

  function updateHUD(progress) {
    // Visual cup starts ~12% filled in Frame 001 and reaches 100% full at Frame 300
    const cupFillPct = Math.round(12 + progress * 88);
    if (gaugePct) gaugePct.textContent = `${cupFillPct}%`;
    if (gaugeFill) {
      const scaleVal = (0.12 + progress * 0.88).toFixed(3);
      gaugeFill.style.setProperty('--cup-fill-ratio', scaleVal);
    }

    // Brew Phase Pill
    if (phaseNameEl) {
      if (progress < 0.32) {
        phaseNameEl.textContent = '01 · Estate Decoction';
      } else if (progress < 0.47) {
        phaseNameEl.textContent = '02 · Spice Crema Bloom';
      } else if (progress < 0.85) {
        phaseNameEl.textContent = '03 · Steamed A2 Milk';
      } else {
        phaseNameEl.textContent = '04 · Signature Rosetta';
      }
    }

    // Story Card Synchronization
    let nextCardIndex = 0;
    if (progress < 0.24) {
      nextCardIndex = 0;
    } else if (progress < 0.54) {
      nextCardIndex = 1;
    } else if (progress < 0.83) {
      nextCardIndex = 2;
    } else {
      nextCardIndex = 3;
    }

    if (nextCardIndex !== activeCardIndex) {
      activeCardIndex = nextCardIndex;
      storyCards.forEach((card, idx) => {
        card.classList.toggle('is-active', idx === activeCardIndex);
      });
    }
  }

  function renderTick(forceDraw = false) {
    rafId = null;

    if (reducedMotionQuery.matches) {
      // Snap cleanly to milestone frames for reduced-motion users
      const milestones = [0, 0.32, 0.65, 1];
      const bucket = Math.min(3, Math.floor(targetProgress * 3.99));
      smoothProgress = milestones[bucket];
    } else {
      // Tighter response on touch screens, buttery glide on mouse-wheel / trackpad
      const damping = coarsePointerQuery.matches ? 0.24 : 0.14;
      const delta = targetProgress - smoothProgress;

      if (Math.abs(delta) > 0.00025) {
        smoothProgress += delta * damping;
      } else {
        smoothProgress = targetProgress;
      }
    }

    const exactFrame = 1 + smoothProgress * (TOTAL_FRAMES - 1);
    const { lowerImg, upperImg, alpha, key } = getBracketingFrames(exactFrame);

    if (lowerImg && (forceDraw || key !== lastRenderedIndex)) {
      ctx.globalAlpha = 1;
      drawFrameToStage(lowerImg, false);
      if (upperImg && upperImg !== lowerImg && alpha > 0.02) {
        ctx.globalAlpha = alpha;
        drawFrameToStage(upperImg, true);
        ctx.globalAlpha = 1;
        // Re-apply subtle micro edge feather on portrait mobile when blending two frames
        if (canvasCssWidth / canvasCssHeight < 1.02) {
          const imgRatio = SOURCE_WIDTH / SOURCE_HEIGHT;
          const drawWidth = canvasCssWidth * 1.15;
          const drawHeight = drawWidth / imgRatio;
          const desiredTop = Math.max(108, Math.min(148, canvasCssHeight * 0.165));
          const maxStageTop = Math.max(96, canvasCssHeight * 0.5 - drawHeight);
          const offsetY = Math.min(desiredTop, maxStageTop);

          const feather = 10;
          const topGrad = ctx.createLinearGradient(0, offsetY - 1, 0, offsetY + feather);
          topGrad.addColorStop(0, 'rgba(20, 13, 9, 0.85)');
          topGrad.addColorStop(1, 'rgba(20, 13, 9, 0)');
          ctx.fillStyle = topGrad;
          ctx.fillRect(0, offsetY - 2, canvasCssWidth, feather + 2);

          const botGrad = ctx.createLinearGradient(
            0,
            offsetY + drawHeight - feather,
            0,
            offsetY + drawHeight + 1
          );
          botGrad.addColorStop(0, 'rgba(20, 13, 9, 0)');
          botGrad.addColorStop(1, 'rgba(20, 13, 9, 0.88)');
          ctx.fillStyle = botGrad;
          ctx.fillRect(0, offsetY + drawHeight - feather, canvasCssWidth, feather + 2);
        }
      }
      lastRenderedIndex = key;
    }

    updateHUD(smoothProgress);

    // Continue rAF loop ONLY while still gliding toward targetProgress (0% idle CPU!)
    if (!reducedMotionQuery.matches && Math.abs(targetProgress - smoothProgress) > 0.00025) {
      rafId = window.requestAnimationFrame(() => renderTick(false));
    }
  }

  function requestRender(forceDraw = false) {
    if (forceDraw) {
      if (rafId) window.cancelAnimationFrame(rafId);
      renderTick(true);
      return;
    }
    if (!rafId) {
      rafId = window.requestAnimationFrame(() => renderTick(false));
    }
  }

  function onScroll() {
    targetProgress = computeScrollProgress();
    updatePageFallbackProgress();
    if (siteHeader) {
      siteHeader.classList.toggle('is-scrolled', window.scrollY > 36);
    }
    requestRender(false);
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', resizeCanvas, { passive: true });

  // =========================================================
  // 4. CAFÉ MENU DATA, FILTERING & TASTING TRAY (PRE-ORDER)
  // =========================================================
  const MENU_ITEMS = [
    {
      id: 'masala-kettle',
      category: 'latte',
      tag: 'House Signature',
      name: 'Heirloom Kettle Masala Chai',
      price: 160,
      desc: 'Upper Assam second-flush simmered with green Malabar cardamom, ginger root, and velvety micro-foam.',
      notes: '240 ml · Hot'
    },
    {
      id: 'rosetta-chai-latte',
      category: 'latte',
      tag: 'As Seen in The Pour',
      name: 'Caramelized Jaggery Tea Latte',
      price: 210,
      desc: 'Double-strength Nilgiri espresso-style tea concentrate folded with 65°C steamed A2 milk & palm jaggery.',
      notes: '260 ml · Rosetta Art'
    },
    {
      id: 'saffron-pistachio',
      category: 'latte',
      tag: 'Seasonal',
      name: 'Kashmiri Saffron & Pistachio Chai',
      price: 240,
      desc: 'Pampore saffron strands steeped in creamy spiced tea, finished with roasted pistachio crumble.',
      notes: '240 ml · Rich & Floral'
    },
    {
      id: 'darjeeling-gold',
      category: 'estate',
      tag: 'Single Estate',
      name: 'Margaret’s Hope Darjeeling Pot',
      price: 230,
      desc: 'Whole-leaf spring flush with crisp muscatel grape notes and sunlit Himalayan floral finish.',
      notes: '350 ml Glass Teapot'
    },
    {
      id: 'smoked-assam',
      category: 'estate',
      tag: 'Artisan Black',
      name: 'Golden Tippy Orthodox Assam',
      price: 190,
      desc: 'Honeyed maltiness and deep amber liquor with zero bitterness — served pure or with wild forest honey.',
      notes: '350 ml Glass Teapot'
    },
    {
      id: 'hibiscus-iced',
      category: 'estate',
      tag: 'Cold Steep',
      name: 'Nilgiri Peach & Hibiscus Cold Brew',
      price: 200,
      desc: '14-hour cold-extracted high-grown white tea brightened with tart hibiscus petals and fresh mint.',
      notes: '300 ml · Over Crystal Ice'
    },
    {
      id: 'bun-maska',
      category: 'bites',
      tag: 'Kettle Classic',
      name: 'Toasted Brioche Bun Maska',
      price: 140,
      desc: 'Griddle-toasted milk brioche slathered with cultured white butter, cardamom sugar, and tutty-fruity.',
      notes: 'Served Piping Warm'
    },
    {
      id: 'cardamom-shortbread',
      category: 'bites',
      tag: 'Bakehouse',
      name: 'Brown-Butter Elaichi Shortbread',
      price: 150,
      desc: 'Crumbly toasted-butter shortbread fingers flecked with freshly ground Wayanad cardamom seeds.',
      notes: 'Plate of 3'
    },
    {
      id: 'mushroom-puff',
      category: 'bites',
      tag: 'Savory',
      name: 'Truffle Pepper Mushroom Khari Puff',
      price: 195,
      desc: '36-layer flaky puff pastry filled with caramelized button mushrooms, thyme, and Tellicherry black pepper.',
      notes: 'Fresh From Oven'
    }
  ];

  const SPECIAL_FLIGHT = {
    id: 'flight',
    name: 'The Junction 3-Pour Tasting Flight',
    price: 340
  };

  const menuGrid = document.getElementById('menu-grid');
  const filterChips = Array.from(document.querySelectorAll('.filter-chip'));
  const tray = new Map(); // id -> { item, qty }

  function renderMenu(category = 'all') {
    if (!menuGrid) return;
    const filtered = category === 'all'
      ? MENU_ITEMS
      : MENU_ITEMS.filter((item) => item.category === category);

    menuGrid.innerHTML = filtered
      .map((item) => {
        const inTray = tray.get(item.id);
        const btnText = inTray ? `In Tray (${inTray.qty})` : '+ Add to Tray';
        const addedClass = inTray ? 'is-added' : '';
        return `
          <article class="menu-card">
            <div>
              <span class="menu-tag">${item.tag}</span>
              <div class="menu-card-top">
                <h3>${item.name}</h3>
                <span class="menu-price">₹${item.price}</span>
              </div>
              <p class="menu-desc">${item.desc}</p>
            </div>
            <div class="menu-card-footer">
              <span class="menu-notes">${item.notes}</span>
              <button type="button" class="btn-add-item ${addedClass}" data-add-id="${item.id}">
                ${btnText}
              </button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  let currentCategory = 'all';

  filterChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      currentCategory = chip.dataset.category || 'all';
      filterChips.forEach((c) => {
        const active = c === chip;
        c.classList.toggle('is-active', active);
        c.setAttribute('aria-selected', String(active));
      });
      renderMenu(currentCategory);
    });
  });

  function addToTray(itemObj) {
    const existing = tray.get(itemObj.id);
    if (existing) {
      existing.qty += 1;
    } else {
      tray.set(itemObj.id, { item: itemObj, qty: 1 });
    }
    syncTrayUI();
    renderMenu(currentCategory);
  }

  function changeQty(id, delta) {
    const entry = tray.get(id);
    if (!entry) return;
    entry.qty += delta;
    if (entry.qty <= 0) {
      tray.delete(id);
    }
    syncTrayUI();
    renderMenu(currentCategory);
  }

  const trayCountEl = document.getElementById('tray-count');
  const mobileTrayCountEl = document.getElementById('mobile-tray-count');
  const trayItemsList = document.getElementById('tray-items-list');
  const trayTotalEl = document.getElementById('tray-total');
  const placeOrderBtn = document.getElementById('place-order-btn');

  function syncTrayUI() {
    let count = 0;
    let total = 0;
    tray.forEach(({ item, qty }) => {
      count += qty;
      total += item.price * qty;
    });

    if (trayCountEl) trayCountEl.textContent = String(count);
    if (mobileTrayCountEl) mobileTrayCountEl.textContent = String(count);
    if (trayTotalEl) trayTotalEl.textContent = `₹${total}`;
    if (placeOrderBtn) placeOrderBtn.disabled = count === 0;

    if (!trayItemsList) return;
    if (count === 0) {
      trayItemsList.innerHTML = `<div class="tray-empty">Your Tasting Tray is empty. Tap any brew from Today’s Pour List to add it!</div>`;
      return;
    }

    const rows = [];
    tray.forEach(({ item, qty }) => {
      rows.push(`
        <div class="tray-row">
          <div class="tray-row-info">
            <strong>${item.name}</strong>
            <span>₹${item.price * qty} (₹${item.price} each)</span>
          </div>
          <div class="qty-controls">
            <button type="button" class="qty-btn" data-qty-id="${item.id}" data-qty-delta="-1" aria-label="Decrease quantity of ${item.name}">−</button>
            <span aria-live="polite">${qty}</span>
            <button type="button" class="qty-btn" data-qty-id="${item.id}" data-qty-delta="1" aria-label="Increase quantity of ${item.name}">+</button>
          </div>
        </div>
      `);
    });
    trayItemsList.innerHTML = rows.join('');
  }

  document.addEventListener('click', (event) => {
    const addBtn = event.target.closest('[data-add-id]');
    if (addBtn) {
      const id = addBtn.getAttribute('data-add-id');
      const found = MENU_ITEMS.find((m) => m.id === id);
      if (found) addToTray(found);
      return;
    }

    const quickFlightBtn = event.target.closest('[data-quick-add="flight"]');
    if (quickFlightBtn) {
      addToTray(SPECIAL_FLIGHT);
      openDialog('tray-dialog');
      return;
    }

    const qtyBtn = event.target.closest('[data-qty-id]');
    if (qtyBtn) {
      const id = qtyBtn.getAttribute('data-qty-id');
      const delta = Number(qtyBtn.getAttribute('data-qty-delta') || 0);
      changeQty(id, delta);
    }
  });

  // =========================================================
  // 5. MOBILE DRAWER & NATIVE <DIALOG> MODALS (LIGHT DISMISS)
  // =========================================================
  const mobileMenuBtn = document.getElementById('mobile-menu-btn');
  const mobileDrawer = document.getElementById('mobile-drawer');

  function closeMobileDrawer() {
    if (!mobileDrawer || !mobileMenuBtn) return;
    mobileDrawer.hidden = true;
    mobileMenuBtn.setAttribute('aria-expanded', 'false');
  }

  if (mobileMenuBtn && mobileDrawer) {
    mobileMenuBtn.addEventListener('click', () => {
      const willOpen = mobileDrawer.hidden;
      mobileDrawer.hidden = !willOpen;
      mobileMenuBtn.setAttribute('aria-expanded', String(willOpen));
    });

    mobileDrawer.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', closeMobileDrawer);
    });
  }

  function openDialog(id) {
    closeMobileDrawer();
    const dlg = document.getElementById(id);
    if (dlg && typeof dlg.showModal === 'function' && !dlg.open) {
      dlg.showModal();
    }
  }

  function closeDialog(id) {
    const dlg = document.getElementById(id);
    if (dlg && dlg.open) {
      dlg.close();
    }
  }

  document.getElementById('open-tray-btn')?.addEventListener('click', () => openDialog('tray-dialog'));
  document.getElementById('mobile-bar-tray-btn')?.addEventListener('click', () => openDialog('tray-dialog'));
  document.getElementById('open-reserve-btn')?.addEventListener('click', () => openDialog('reserve-dialog'));
  document.getElementById('mobile-reserve-btn')?.addEventListener('click', () => openDialog('reserve-dialog'));

  document.querySelectorAll('[data-open-reserve]').forEach((btn) => {
    btn.addEventListener('click', () => openDialog('reserve-dialog'));
  });

  document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-close-dialog');
      if (targetId) closeDialog(targetId);
    });
  });

  // Backdrop click light-dismiss for native <dialog>
  document.querySelectorAll('.modal-dialog').forEach((dlg) => {
    dlg.addEventListener('click', (event) => {
      if (event.target === dlg) {
        dlg.close();
      }
    });
  });

  // Form Submissions
  const trayForm = document.getElementById('tray-checkout-form');
  const trayFeedback = document.getElementById('tray-feedback');
  if (trayForm) {
    trayForm.addEventListener('submit', (event) => {
      event.preventDefault();
      if (tray.size === 0) return;
      const name = document.getElementById('pickup-name')?.value.trim() || 'Guest';
      const milk = document.getElementById('pickup-milk')?.value || 'A2 Whole Milk';
      const token = Math.floor(100 + Math.random() * 900);
      if (trayFeedback) {
        trayFeedback.textContent = `Kettle Ticket #TJ-${token} confirmed for ${name} (${milk}). Ready at the counter in ~8 mins!`;
      }
      tray.clear();
      syncTrayUI();
      renderMenu(currentCategory);
      trayForm.reset();
    });
  }

  const reserveForm = document.getElementById('reserve-form');
  const reserveFeedback = document.getElementById('reserve-feedback');
  if (reserveForm) {
    reserveForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const guestName = document.getElementById('guest-name')?.value.trim() || 'Guest';
      const guestCount = document.getElementById('guest-count')?.value || '2 Guests';
      const visitTime = document.getElementById('visit-time')?.value || 'Afternoon Chai';
      if (reserveFeedback) {
        reserveFeedback.textContent = `Warm table held for ${guestName} (${guestCount}) at ${visitTime}. See you at Tea Junction!`;
      }
      reserveForm.reset();
    });
  }

  // =========================================================
  // 6. INITIALIZE
  // =========================================================
  renderMenu('all');
  syncTrayUI();
  resizeCanvas();
  targetProgress = computeScrollProgress();
  smoothProgress = targetProgress;
  updatePageFallbackProgress();
  preloadAllFrames();
})();
