/**
 * Tea Junction — Seamless Cinema Frame Scrubber & Editorial Menu
 */
(() => {
  'use strict';

  const FRAME_DIR = 'Kettle_filling_cup_video_generation_8e62fe2a-ezgif-split';
  const TOTAL_FRAMES = 300;
  const SOURCE_WIDTH = 1280;
  const SOURCE_HEIGHT = 720;

  const canvas = document.getElementById('cup-canvas');
  const ctx = canvas ? canvas.getContext('2d', { alpha: false }) : null;
  const pourSection = document.getElementById('pour-experience');
  const siteHeader = document.getElementById('site-header');
  const hairlineFill = document.getElementById('pour-hairline-fill');
  const storyCards = Array.from(document.querySelectorAll('.story-card'));

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const coarsePointerQuery = window.matchMedia('(pointer: coarse)');

  // Offscreen buffers for ultra-fast mobile ambient blur & seamless alpha-feathered cup stage
  const blurBuffer = document.createElement('canvas');
  blurBuffer.width = 48;
  blurBuffer.height = 84;
  const blurCtx = blurBuffer.getContext('2d');

  const stageBuffer = document.createElement('canvas');
  const stageCtx = stageBuffer.getContext('2d');

  // =========================================================
  // 1. TWO-PHASE PROGRESSIVE FRAME PRELOADER
  // =========================================================
  const frames = new Array(TOTAL_FRAMES + 1).fill(null);
  let lastRenderedKey = '';

  function frameUrl(index) {
    return `${FRAME_DIR}/ezgif-frame-${String(index).padStart(3, '0')}.jpg`;
  }

  function loadSingleFrame(index) {
    if (frames[index]) return Promise.resolve(frames[index]);

    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = frameUrl(index);

      const done = () => {
        if (!frames[index]) frames[index] = img;
        resolve(img);
      };

      img.onload = () => {
        if (typeof img.decode === 'function') {
          img.decode().then(done).catch(done);
        } else {
          done();
        }
      };

      img.onerror = () => resolve(null);
    });
  }

  async function runQueue(indices, concurrency) {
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
    await loadSingleFrame(1);
    requestRender(true);

    // Stride pass so the full pour is immediately scrubbable
    const keyframes = [];
    for (let i = 1; i <= TOTAL_FRAMES; i += 6) {
      if (!frames[i]) keyframes.push(i);
    }
    if (!frames[TOTAL_FRAMES]) keyframes.push(TOTAL_FRAMES);
    await runQueue(keyframes, 8);
    requestRender(true);

    // Full 300-frame silkiness pass
    const rest = [];
    for (let i = 1; i <= TOTAL_FRAMES; i += 1) {
      if (!frames[i]) rest.push(i);
    }
    await runQueue(rest, 8);
    requestRender(true);
  }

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
  // 2. SEAMLESS MOBILE & DESKTOP CINEMA COMPOSITOR
  // =========================================================
  let viewWidth = window.innerWidth;
  let viewHeight = window.innerHeight;
  let dpr = 1;

  function resizeCanvas() {
    if (!canvas || !ctx) return;
    const rect = canvas.parentElement.getBoundingClientRect();
    viewWidth = rect.width || window.innerWidth;
    viewHeight = rect.height || window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(viewWidth * dpr);
    canvas.height = Math.round(viewHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    lastRenderedKey = '';
    requestRender(true);
  }

  function drawPortraitSeamless(lowerImg, upperImg, blendAlpha, progress) {
    if (!ctx || !lowerImg) return;
    const imgRatio = SOURCE_WIDTH / SOURCE_HEIGHT;

    // Step A: Ultra-smooth ambient blurred field derived from the live frame itself
    // Downsampling into tiny blurBuffer + bilinear upscaling creates a silky atmospheric field on every mobile GPU!
    if (blurCtx) {
      const bW = blurBuffer.width;
      const bH = blurBuffer.height;
      const coverW = bH * imgRatio;
      const coverX = (bW - coverW) * 0.56;
      blurCtx.globalAlpha = 1;
      blurCtx.drawImage(lowerImg, coverX, 0, coverW, bH);
      if (upperImg && upperImg !== lowerImg && blendAlpha > 0.02) {
        blurCtx.globalAlpha = blendAlpha;
        blurCtx.drawImage(upperImg, coverX, 0, coverW, bH);
        blurCtx.globalAlpha = 1;
      }
      ctx.drawImage(blurBuffer, 0, 0, viewWidth, viewHeight);
    }

    // Warm dark-roast wash over the ambient background
    ctx.fillStyle = 'rgba(18, 12, 8, 0.52)';
    ctx.fillRect(0, 0, viewWidth, viewHeight);

    // Step B: Dynamic cinema pan-and-scale so 100% of the cup, handle & kettle stay generously framed
    const scale = 1.32 + 0.12 * progress;
    const fgW = Math.round(viewWidth * scale);
    const fgH = Math.round(fgW / imgRatio);
    const focalX = 0.64 - 0.06 * progress;
    const offX = Math.round((viewWidth - fgW) * focalX);

    // Keep cup positioned cleanly in upper-middle golden zone, well clear of bottom editorial text
    const maxTop = Math.max(64, viewHeight * 0.6 - fgH);
    const offY = Math.round(Math.min(viewHeight * 0.125, maxTop));

    const bufW = Math.round(fgW * dpr);
    const bufH = Math.round(fgH * dpr);
    if (stageBuffer.width !== bufW || stageBuffer.height !== bufH) {
      stageBuffer.width = bufW;
      stageBuffer.height = bufH;
    }

    if (stageCtx) {
      stageCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stageCtx.globalCompositeOperation = 'source-over';
      stageCtx.clearRect(0, 0, fgW, fgH);
      stageCtx.globalAlpha = 1;
      stageCtx.drawImage(lowerImg, 0, 0, fgW, fgH);

      if (upperImg && upperImg !== lowerImg && blendAlpha > 0.02) {
        stageCtx.globalAlpha = blendAlpha;
        stageCtx.drawImage(upperImg, 0, 0, fgW, fgH);
        stageCtx.globalAlpha = 1;
      }

      // True alpha-feathered dissolve at top & bottom edges — zero rectangular box border!
      const topFeather = Math.min(44, fgH * 0.16);
      const botFeather = Math.min(28, fgH * 0.1);
      const alphaMask = stageCtx.createLinearGradient(0, 0, 0, fgH);
      alphaMask.addColorStop(0, 'rgba(0, 0, 0, 0)');
      alphaMask.addColorStop(topFeather / fgH, 'rgba(0, 0, 0, 1)');
      alphaMask.addColorStop(1 - botFeather / fgH, 'rgba(0, 0, 0, 1)');
      alphaMask.addColorStop(1, 'rgba(0, 0, 0, 0)');

      stageCtx.globalCompositeOperation = 'destination-in';
      stageCtx.fillStyle = alphaMask;
      stageCtx.fillRect(0, 0, fgW, fgH);
      stageCtx.globalCompositeOperation = 'source-over';

      ctx.drawImage(stageBuffer, 0, 0, bufW, bufH, offX, offY, fgW, fgH);
    }

    // Step C: Quiet lower espresso gradient behind the literary caption
    const textGrad = ctx.createLinearGradient(0, viewHeight * 0.56, 0, viewHeight);
    textGrad.addColorStop(0, 'rgba(21, 15, 11, 0)');
    textGrad.addColorStop(0.55, 'rgba(21, 15, 11, 0.72)');
    textGrad.addColorStop(1, 'rgba(21, 15, 11, 0.96)');
    ctx.fillStyle = textGrad;
    ctx.fillRect(0, viewHeight * 0.56, viewWidth, viewHeight * 0.44);
  }

  function drawLandscapeFullBleed(img) {
    if (!ctx || !img) return;
    const viewRatio = viewWidth / viewHeight;
    const imgRatio = SOURCE_WIDTH / SOURCE_HEIGHT;

    let drawW;
    let drawH;
    if (viewRatio > imgRatio) {
      drawW = viewWidth;
      drawH = viewWidth / imgRatio;
    } else {
      drawH = viewHeight;
      drawW = viewHeight * imgRatio;
    }

    const focalX = 0.54;
    const focalY = viewRatio > imgRatio ? 0.66 : 0.52;
    const offX = (viewWidth - drawW) * focalX;
    const offY = (viewHeight - drawH) * focalY;

    ctx.drawImage(img, offX, offY, drawW, drawH);
  }

  // =========================================================
  // 3. SMOOTH SCROLL INTERPOLATION & CAPTION SYNC
  // =========================================================
  let targetProgress = 0;
  let smoothProgress = 0;
  let rafId = null;
  let activeCardIndex = 0;

  function computeScrollProgress() {
    if (!pourSection) return 0;
    const rect = pourSection.getBoundingClientRect();
    const scrollable = rect.height - window.innerHeight;
    if (scrollable <= 0) return 0;
    return Math.max(0, Math.min(1, -rect.top / scrollable));
  }

  function syncHeaderSurface() {
    if (!siteHeader || !pourSection) return;
    const rect = pourSection.getBoundingClientRect();
    siteHeader.classList.toggle('on-paper', rect.bottom <= 64);
  }

  function syncStoryState(progress) {
    if (hairlineFill) {
      hairlineFill.style.transform = `scaleX(${(0.03 + progress * 0.97).toFixed(3)})`;
    }

    let nextIdx = 0;
    if (progress < 0.24) nextIdx = 0;
    else if (progress < 0.54) nextIdx = 1;
    else if (progress < 0.83) nextIdx = 2;
    else nextIdx = 3;

    if (nextIdx !== activeCardIndex) {
      activeCardIndex = nextIdx;
      storyCards.forEach((card, idx) => {
        card.classList.toggle('is-active', idx === activeCardIndex);
      });
    }
  }

  function renderTick(forceDraw = false) {
    rafId = null;

    if (reducedMotionQuery.matches) {
      const milestones = [0, 0.32, 0.65, 1];
      smoothProgress = milestones[Math.min(3, Math.floor(targetProgress * 3.99))];
    } else {
      const damping = coarsePointerQuery.matches ? 0.24 : 0.14;
      const delta = targetProgress - smoothProgress;
      smoothProgress = Math.abs(delta) > 0.00025 ? smoothProgress + delta * damping : targetProgress;
    }

    const exactFrame = 1 + smoothProgress * (TOTAL_FRAMES - 1);
    const { lowerImg, upperImg, alpha, key } = getBracketingFrames(exactFrame);
    const isPortrait = viewWidth / viewHeight < 1.04;

    if (lowerImg && (forceDraw || key !== lastRenderedKey)) {
      if (isPortrait) {
        drawPortraitSeamless(lowerImg, upperImg, alpha, smoothProgress);
      } else {
        ctx.globalAlpha = 1;
        drawLandscapeFullBleed(lowerImg);
        if (upperImg && upperImg !== lowerImg && alpha > 0.02) {
          ctx.globalAlpha = alpha;
          drawLandscapeFullBleed(upperImg);
          ctx.globalAlpha = 1;
        }
      }
      lastRenderedKey = key;
    }

    syncStoryState(smoothProgress);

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
    syncHeaderSurface();
    requestRender(false);
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', resizeCanvas, { passive: true });
  if (typeof ResizeObserver === 'function' && canvas?.parentElement) {
    new ResizeObserver(() => resizeCanvas()).observe(canvas.parentElement);
  }

  // =========================================================
  // 4. CLASSIC CAFÉ PRINTED MENU & PICKUP TRAY
  // =========================================================
  const MENU_ITEMS = [
    {
      id: 'masala-kettle',
      category: 'latte',
      name: 'Kettle Masala Chai',
      price: 160,
      vessel: '220 ml · Hot',
      desc: 'Second-flush Upper Assam simmered with hand-pounded Wayanad green cardamom, ginger root, and whole milk.'
    },
    {
      id: 'jaggery-latte',
      category: 'latte',
      name: 'Caramelized Jaggery Tea Latte',
      price: 210,
      vessel: '250 ml · Rosetta Pour',
      desc: 'Double-strength Nilgiri black concentrate folded with 65°C micro-foamed A2 milk and unrefined palm jaggery.'
    },
    {
      id: 'saffron-chai',
      category: 'latte',
      name: 'Pampore Saffron & Pistachio',
      price: 240,
      vessel: '220 ml · Hot',
      desc: 'Slow-steeped Kashmiri saffron strands over spiced Assam liquor, finished with crushed roasted pistachio.'
    },
    {
      id: 'darjeeling-pot',
      category: 'estate',
      name: 'Margaret’s Hope First-Flush',
      price: 230,
      vessel: '350 ml Teapot',
      desc: 'Spring-harvested whole Darjeeling leaf with crisp muscatel aromatics and a clear golden cup.'
    },
    {
      id: 'orthodox-assam',
      category: 'estate',
      name: 'Golden Tippy Orthodox Assam',
      price: 190,
      vessel: '350 ml Teapot',
      desc: 'Rich honeyed maltiness from Upper Assam tippy leaves, served pure or alongside wild forest honey.'
    },
    {
      id: 'hibiscus-cold',
      category: 'estate',
      name: 'Nilgiri White & Hibiscus Cold Steep',
      price: 200,
      vessel: '300 ml · Chilled',
      desc: 'Fourteen-hour cold extraction of high-elevation white tea with tart sun-dried hibiscus and garden mint.'
    },
    {
      id: 'bun-maska',
      category: 'bites',
      name: 'Griddled Brioche Bun Maska',
      price: 140,
      vessel: 'Warm off the iron',
      desc: 'House-baked milk brioche toasted crisp, spread generously with whipped cultured white butter and cardamom sugar.'
    },
    {
      id: 'elaichi-shortbread',
      category: 'bites',
      name: 'Brown-Butter Elaichi Shortbread',
      price: 150,
      vessel: 'Three fingers',
      desc: 'Crumbly nutty brown-butter shortbread speckled with freshly ground green cardamom seeds and flaky sea salt.'
    }
  ];

  const SPECIAL_FLIGHT = {
    id: 'flight',
    name: 'Three-Cup Tasting Flight',
    price: 340
  };

  const menuGrid = document.getElementById('menu-grid');
  const filterTabs = Array.from(document.querySelectorAll('.filter-tab'));
  const tray = new Map();
  let currentCategory = 'all';

  function renderMenu(category = 'all') {
    if (!menuGrid) return;
    const list = category === 'all'
      ? MENU_ITEMS
      : MENU_ITEMS.filter((item) => item.category === category);

    menuGrid.innerHTML = list
      .map((item) => {
        const inTray = tray.get(item.id);
        const label = inTray ? `Added (${inTray.qty})` : 'Add';
        const cls = inTray ? 'is-added' : '';
        return `
          <article class="menu-entry">
            <div class="menu-entry-main">
              <div class="menu-title-line">
                <h3>${item.name}</h3>
                <span class="menu-vessel">${item.vessel}</span>
              </div>
              <p class="menu-desc">${item.desc}</p>
            </div>
            <div class="menu-entry-side">
              <span class="menu-price">₹${item.price}</span>
              <button type="button" class="btn-add-line ${cls}" data-add-id="${item.id}" aria-label="Add ${item.name} to order">
                ${label}
              </button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  filterTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      currentCategory = tab.dataset.category || 'all';
      filterTabs.forEach((t) => {
        const active = t === tab;
        t.classList.toggle('is-active', active);
        t.setAttribute('aria-selected', String(active));
      });
      renderMenu(currentCategory);
    });
  });

  const trayCountEl = document.getElementById('tray-count');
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
    if (trayTotalEl) trayTotalEl.textContent = `₹${total}`;
    if (placeOrderBtn) placeOrderBtn.disabled = count === 0;

    if (!trayItemsList) return;
    if (count === 0) {
      trayItemsList.innerHTML = `<p class="tray-empty">No items selected yet. Choose any tea or bakehouse plate from the menu.</p>`;
      return;
    }

    const rows = [];
    tray.forEach(({ item, qty }) => {
      rows.push(`
        <div class="tray-row">
          <div class="tray-row-info">
            <strong>${item.name}</strong>
            <span>₹${item.price * qty}</span>
          </div>
          <div class="qty-controls">
            <button type="button" class="qty-btn" data-qty-id="${item.id}" data-qty-delta="-1" aria-label="Remove one ${item.name}">&minus;</button>
            <span aria-live="polite">${qty}</span>
            <button type="button" class="qty-btn" data-qty-id="${item.id}" data-qty-delta="1" aria-label="Add one ${item.name}">+</button>
          </div>
        </div>
      `);
    });
    trayItemsList.innerHTML = rows.join('');
  }

  function addToTray(itemObj) {
    const existing = tray.get(itemObj.id);
    if (existing) existing.qty += 1;
    else tray.set(itemObj.id, { item: itemObj, qty: 1 });
    syncTrayUI();
    renderMenu(currentCategory);
  }

  function changeQty(id, delta) {
    const entry = tray.get(id);
    if (!entry) return;
    entry.qty += delta;
    if (entry.qty <= 0) tray.delete(id);
    syncTrayUI();
    renderMenu(currentCategory);
  }

  document.addEventListener('click', (event) => {
    const addBtn = event.target.closest('[data-add-id]');
    if (addBtn) {
      const found = MENU_ITEMS.find((m) => m.id === addBtn.getAttribute('data-add-id'));
      if (found) addToTray(found);
      return;
    }

    if (event.target.closest('[data-quick-add="flight"]')) {
      addToTray(SPECIAL_FLIGHT);
      openDialog('tray-dialog');
      return;
    }

    const qtyBtn = event.target.closest('[data-qty-id]');
    if (qtyBtn) {
      changeQty(
        qtyBtn.getAttribute('data-qty-id'),
        Number(qtyBtn.getAttribute('data-qty-delta') || 0)
      );
    }
  });

  // =========================================================
  // 5. DIALOGS & FORMS
  // =========================================================
  function openDialog(id) {
    const dlg = document.getElementById(id);
    if (dlg && typeof dlg.showModal === 'function' && !dlg.open) {
      dlg.showModal();
    }
  }

  document.getElementById('open-tray-btn')?.addEventListener('click', () => openDialog('tray-dialog'));

  document.querySelectorAll('[data-open-reserve]').forEach((btn) => {
    btn.addEventListener('click', () => openDialog('reserve-dialog'));
  });

  document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-close-dialog');
      const dlg = id ? document.getElementById(id) : null;
      if (dlg?.open) dlg.close();
    });
  });

  document.querySelectorAll('.modal-dialog').forEach((dlg) => {
    dlg.addEventListener('click', (event) => {
      if (event.target === dlg) dlg.close();
    });
  });

  const trayForm = document.getElementById('tray-checkout-form');
  const trayFeedback = document.getElementById('tray-feedback');
  trayForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    if (tray.size === 0) return;
    const name = document.getElementById('pickup-name')?.value.trim() || 'Guest';
    const milk = document.getElementById('pickup-milk')?.value || 'A2 Whole Milk';
    if (trayFeedback) {
      trayFeedback.textContent = `Thank you, ${name}. Your order (${milk}) is with the bar and will be ready in ~8 minutes.`;
    }
    tray.clear();
    syncTrayUI();
    renderMenu(currentCategory);
    trayForm.reset();
  });

  const reserveForm = document.getElementById('reserve-form');
  const reserveFeedback = document.getElementById('reserve-feedback');
  reserveForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    const guestName = document.getElementById('guest-name')?.value.trim() || 'Guest';
    const guestCount = document.getElementById('guest-count')?.value || '2 Guests';
    const visitTime = document.getElementById('visit-time')?.value || '4:30 pm';
    if (reserveFeedback) {
      reserveFeedback.textContent = `Table held for ${guestName} (${guestCount}) at ${visitTime}. We look forward to hosting you.`;
    }
    reserveForm.reset();
  });

  // =========================================================
  // 6. INITIALIZE
  // =========================================================
  renderMenu('all');
  syncTrayUI();
  resizeCanvas();
  targetProgress = computeScrollProgress();
  smoothProgress = targetProgress;
  syncHeaderSurface();
  preloadAllFrames();
})();
