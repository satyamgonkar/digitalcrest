(() => {
  'use strict';

  document.documentElement.classList.add('js-ready');

  // Mobile navigation toggle
  const navToggle = document.querySelector('.nav-toggle');
  const navMenu = document.querySelector('.nav-menu');

  if (navToggle && navMenu) {
    const closeMenu = () => {
      navMenu.classList.remove('is-open');
      navToggle.setAttribute('aria-expanded', 'false');
    };

    navToggle.addEventListener('click', () => {
      const isOpen = navToggle.getAttribute('aria-expanded') === 'true';
      navToggle.setAttribute('aria-expanded', String(!isOpen));
      navMenu.classList.toggle('is-open', !isOpen);
    });

    navMenu.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', closeMenu);
    });

    document.addEventListener('click', (event) => {
      if (!navMenu.contains(event.target) && !navToggle.contains(event.target)) {
        closeMenu();
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && navMenu.classList.contains('is-open')) {
        closeMenu();
        navToggle.focus();
      }
    });

    window.addEventListener(
      'resize',
      () => {
        if (window.innerWidth >= 820 && navMenu.classList.contains('is-open')) {
          closeMenu();
        }
      },
      { passive: true }
    );
  }

  // Cached scroll metrics (prevents reading scrollHeight inside scroll/rAF handlers)
  let cachedMaxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const measureMaxScroll = () => {
    cachedMaxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  };
  if ('ResizeObserver' in window) {
    new ResizeObserver(measureMaxScroll).observe(document.body);
  }
  window.addEventListener('resize', measureMaxScroll, { passive: true });
  window.addEventListener('load', measureMaxScroll, { passive: true });

  // Subtle header surface deepen + scroll progress hairline (single rAF-throttled update)
  const header = document.querySelector('.site-header');
  let headerTicking = false;
  const syncHeader = () => {
    headerTicking = false;
    if (!header) return;
    const y = window.scrollY;
    header.classList.toggle('is-scrolled', y > 36);
    const progress = Math.min(1, Math.max(0, y / cachedMaxScroll));
    header.style.setProperty('--scroll-progress', progress.toFixed(4));
  };
  if (header) {
    const requestHeaderSync = () => {
      if (!headerTicking) {
        headerTicking = true;
        window.requestAnimationFrame(syncHeader);
      }
    };
    window.addEventListener('scroll', requestHeaderSync, { passive: true });
    window.addEventListener('resize', requestHeaderSync, { passive: true });
    syncHeader();
  }

  // Interactive 3D perspective tilt + cursor spotlight on spatial glass cards
  const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (canHover && !reducedMotion) {
    document.querySelectorAll('[data-tilt]').forEach((card) => {
      const maxTilt = Number(card.dataset.tilt) || 7;

      card.addEventListener('pointermove', (event) => {
        const rect = card.getBoundingClientRect();
        const px = (event.clientX - rect.left) / Math.max(1, rect.width);
        const py = (event.clientY - rect.top) / Math.max(1, rect.height);
        const rotY = (px - 0.5) * maxTilt * 2;
        const rotX = (0.5 - py) * maxTilt * 2;

        card.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
        card.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
        card.style.transform = `perspective(1000px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translateZ(6px)`;
      });

      card.addEventListener('pointerleave', () => {
        card.style.transform = '';
      });
    });
  }

  // Clean orchestrated section reveal (progressive enhancement)
  const revealItems = document.querySelectorAll('[data-reveal]');
  if (revealItems.length > 0 && 'IntersectionObserver' in window && !reducedMotion) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -24px 0px' }
    );
    revealItems.forEach((el) => io.observe(el));
  } else {
    revealItems.forEach((el) => el.classList.add('is-visible'));
  }

  // Sticky stacking cards: cached geometry + smoothstep-eased depth scale & dim (zero layout thrash)
  const stacks = Array.from(document.querySelectorAll('.sticky-stack'));
  const stackMetrics = [];
  let syncPageNavFromScroll = null;

  const measureStacks = () => {
    stackMetrics.length = 0;
    stacks.forEach((stack) => {
      const items = Array.from(stack.querySelectorAll(':scope > .sticky-stack-item'));
      if (items.length < 2) return;

      const isSticky = window.getComputedStyle(items[0]).position === 'sticky';
      if (!isSticky) {
        items.forEach((item) => {
          item.style.setProperty('--stack-scale', '1');
          item.style.setProperty('--stack-dim', '0');
        });
        stackMetrics.push({ stack, items, isSticky: false });
        return;
      }

      const gap = parseFloat(window.getComputedStyle(stack).rowGap) || 0;
      const stackTop = stack.getBoundingClientRect().top + window.scrollY;
      let flowCursor = stackTop;
      const flowTops = [];
      const heights = [];
      const stickyTops = [];

      items.forEach((item) => {
        const h = item.offsetHeight;
        flowTops.push(flowCursor);
        heights.push(h);
        stickyTops.push(parseFloat(window.getComputedStyle(item).top) || 0);
        flowCursor += h + gap;
      });

      stackMetrics.push({ stack, items, isSticky: true, flowTops, heights, stickyTops });
    });
  };

  if (stacks.length > 0 && !reducedMotion) {
    let stackTicking = false;

    const updateStacks = () => {
      stackTicking = false;
      const y = window.scrollY;

      for (let s = 0; s < stackMetrics.length; s += 1) {
        const m = stackMetrics[s];
        if (!m.isSticky) continue;
        const { items, flowTops, heights, stickyTops } = m;

        for (let i = 0; i < items.length; i += 1) {
          let cover = 0;
          for (let j = i + 1; j < items.length; j += 1) {
            const currentTopJ = Math.max(stickyTops[j], flowTops[j] - y);
            const range = Math.max(260, heights[j] * 0.95);
            const raw = Math.min(1, Math.max(0, 1 - (currentTopJ - stickyTops[j]) / range));
            // Smoothstep curve for velvety deceleration as each card lands
            cover += raw * raw * (3 - 2 * raw);
          }

          const scale = Math.max(0.885, 1 - cover * 0.036);
          const dim = Math.min(0.38, cover * 0.125);
          items[i].style.setProperty('--stack-scale', scale.toFixed(4));
          items[i].style.setProperty('--stack-dim', dim.toFixed(4));
        }
      }

      if (syncPageNavFromScroll) {
        syncPageNavFromScroll(y);
      }
    };

    const requestStackUpdate = () => {
      if (!stackTicking) {
        stackTicking = true;
        window.requestAnimationFrame(updateStacks);
      }
    };

    const refreshStacks = () => {
      measureStacks();
      updateStacks();
    };

    if ('ResizeObserver' in window) {
      const stackRo = new ResizeObserver(refreshStacks);
      stacks.forEach((stack) => stackRo.observe(stack));
    }
    window.addEventListener('scroll', requestStackUpdate, { passive: true });
    window.addEventListener('resize', refreshStacks, { passive: true });
    window.addEventListener('load', refreshStacks, { passive: true });
    refreshStacks();
  }

  // Tab Pill Glide helper (smoothly slides a pill capsule behind active/hovered links)
  const createPillGlide = (container, linkSelector, pillClass, getActive) => {
    if (!container) return null;
    const links = Array.from(container.querySelectorAll(linkSelector));
    if (links.length === 0) return null;

    const pill = document.createElement('span');
    pill.className = pillClass;
    pill.setAttribute('aria-hidden', 'true');
    container.prepend(pill);
    container.classList.add('has-pill-glide');

    let currentTarget = null;
    let hasShown = false;

    const moveTo = (el, snap = false) => {
      if (!el) {
        currentTarget = null;
        pill.classList.remove('is-visible');
        return;
      }
      currentTarget = el;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (w === 0 || h === 0) {
        pill.classList.remove('is-visible');
        return;
      }
      const x = el.offsetLeft;
      const y = el.offsetTop;

      if (snap || !hasShown) {
        pill.classList.add('is-snapping');
      }
      pill.style.width = `${w}px`;
      pill.style.height = `${h}px`;
      pill.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      pill.classList.add('is-visible');

      if (snap || !hasShown) {
        pill.offsetWidth;
        pill.classList.remove('is-snapping');
        hasShown = true;
      }
    };

    links.forEach((link) => {
      link.addEventListener('pointerenter', () => moveTo(link), { passive: true });
      link.addEventListener('focusin', () => moveTo(link), { passive: true });
    });

    container.addEventListener('pointerleave', () => moveTo(getActive()), { passive: true });
    container.addEventListener(
      'focusout',
      () => {
        window.requestAnimationFrame(() => {
          if (!container.contains(document.activeElement)) {
            moveTo(getActive());
          }
        });
      },
      { passive: true }
    );

    const sync = (snap = false) => moveTo(getActive(), snap);
    window.addEventListener('resize', () => moveTo(currentTarget || getActive(), true), { passive: true });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => sync(true));
    }
    sync(true);

    return { moveTo, sync, links };
  };

  // Primary header nav pill glide
  createPillGlide(
    navMenu,
    'a:not(.nav-cta)',
    'nav-pill-glide',
    () => (navMenu ? navMenu.querySelector('a[aria-current="page"]:not(.nav-cta)') : null)
  );

  // Page jump-nav pill glide (tracks hovered pill + active sticky service card on scroll)
  const pageNav = document.querySelector('.page-nav');
  let activePageLink = pageNav ? pageNav.querySelector('a') : null;
  let pagePillLockUntil = 0;

  if (activePageLink) {
    activePageLink.classList.add('is-active');
  }

  const pagePillGlide = createPillGlide(
    pageNav,
    'a[href^="#"]',
    'page-pill-glide',
    () => activePageLink
  );

  const setActivePagePill = (link, snap = false) => {
    if (!pageNav || !link || link === activePageLink) return;
    if (activePageLink) activePageLink.classList.remove('is-active');
    activePageLink = link;
    activePageLink.classList.add('is-active');
    if (pagePillGlide && !pageNav.matches(':hover')) {
      pagePillGlide.moveTo(activePageLink, snap);
    }
  };

  // Accurate smooth-scroll jumps for anchor pills targeting sticky stack cards
  document.querySelectorAll('.page-nav a[href^="#"]').forEach((link) => {
    link.addEventListener('click', (event) => {
      const id = link.getAttribute('href').slice(1);
      const target = document.getElementById(id);
      if (!target || !target.classList.contains('sticky-stack-item')) return;

      const stack = target.closest('.sticky-stack');
      if (!stack) return;

      const items = Array.from(stack.querySelectorAll(':scope > .sticky-stack-item'));
      const idx = items.indexOf(target);
      if (idx === -1) return;

      event.preventDefault();
      pagePillLockUntil = performance.now() + 900;
      setActivePagePill(link);

      const gap = parseFloat(window.getComputedStyle(stack).rowGap) || 0;
      const stackTop = stack.getBoundingClientRect().top + window.scrollY;
      let flowOffset = 0;
      for (let i = 0; i < idx; i += 1) {
        flowOffset += items[i].offsetHeight + gap;
      }
      const stickyOffset = parseFloat(window.getComputedStyle(target).top) || 0;
      window.scrollTo({
        top: Math.max(0, stackTop + flowOffset - stickyOffset),
        behavior: reducedMotion ? 'auto' : 'smooth',
      });
      history.replaceState(null, '', `#${id}`);
    });
  });

  // Scroll-spy syncs page-nav pill glide with active sticky service card (zero extra layout reads)
  syncPageNavFromScroll = (y) => {
    if (!pageNav || !pagePillGlide || performance.now() < pagePillLockUntil) return;
    if (stackMetrics.length === 0) return;

    const m = stackMetrics[0];
    if (!m || !m.isSticky) return;
    let activeIdx = 0;
    for (let i = 0; i < m.items.length; i += 1) {
      if (y >= m.flowTops[i] - m.stickyTops[i] - 90) {
        activeIdx = i;
      }
    }
    const targetId = m.items[activeIdx].id;
    if (!targetId) return;
    const match = pageNav.querySelector(`a[href="#${targetId}"]`);
    if (match) setActivePagePill(match);
  };

  // Skeleton Handoff: Calendly booking widget placeholder -> live iframe crossfade
  const calendlyShell = document.querySelector('.calendly-shell');
  if (calendlyShell) {
    const widget = calendlyShell.querySelector('.calendly-inline-widget');
    const markReady = () => {
      if (calendlyShell.classList.contains('is-ready')) return;
      calendlyShell.classList.remove('is-loading');
      calendlyShell.classList.add('is-ready');
    };

    const bindIframe = (iframe) => {
      iframe.addEventListener('load', markReady, { once: true });
    };

    const existingIframe = widget ? widget.querySelector('iframe') : null;
    if (existingIframe) {
      bindIframe(existingIframe);
    } else if (widget && 'MutationObserver' in window) {
      const mo = new MutationObserver(() => {
        const iframe = widget.querySelector('iframe');
        if (iframe) {
          bindIframe(iframe);
          mo.disconnect();
        }
      });
      mo.observe(widget, { childList: true, subtree: true });
    }

    // Safety fallback so skeleton never stays stuck if third-party embed is blocked
    window.setTimeout(markReady, 7500);
  }

  // Skeleton Handoff: smooth cross-page route transition overlay
  if (!reducedMotion) {
    const overlay = document.createElement('div');
    overlay.className = 'skeleton-handoff';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.innerHTML =
      '<div class="skeleton-handoff-inner">' +
      '<div class="skel-dark" style="width: clamp(220px, 48vw, 540px); height: clamp(3rem, 6vw, 4.75rem);"></div>' +
      '<div class="skel-dark" style="width: clamp(180px, 38vw, 420px); height: 1.25rem;"></div>' +
      '<div class="skel-dark" style="width: clamp(140px, 28vw, 310px); height: 1.25rem;"></div>' +
      '<div class="skeleton-cards-row">' +
      '<div class="skel-dark" style="height: 170px; border-radius: 16px;"></div>' +
      '<div class="skel-dark" style="height: 170px; border-radius: 16px;"></div>' +
      '<div class="skel-dark" style="height: 170px; border-radius: 16px;"></div>' +
      '</div></div>';
    document.body.appendChild(overlay);

    const HANDOFF_KEY = 'dc-nav-handoff';
    const mainEl = document.querySelector('main');
    let handoffTimer = null;

    const clearOverlay = () => {
      if (handoffTimer) {
        window.clearTimeout(handoffTimer);
        handoffTimer = null;
      }
      overlay.classList.remove('is-active', 'is-leaving');
    };

    try {
      if (window.sessionStorage.getItem(HANDOFF_KEY) === '1') {
        window.sessionStorage.removeItem(HANDOFF_KEY);
        overlay.classList.add('is-active');
        if (mainEl) mainEl.classList.add('main-handoff-enter');
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            overlay.classList.remove('is-active');
            overlay.classList.add('is-leaving');
            handoffTimer = window.setTimeout(clearOverlay, 360);
          });
        });
      }
    } catch {
      // sessionStorage unavailable
    }

    document.addEventListener('click', (event) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      const anchor = event.target.closest('a[href]');
      if (!anchor) return;
      if (anchor.hasAttribute('download') || anchor.getAttribute('target') === '_blank') return;

      const rawHref = anchor.getAttribute('href');
      if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:')) return;

      let destUrl;
      try {
        destUrl = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }

      if (destUrl.origin !== window.location.origin) return;
      if (destUrl.pathname === window.location.pathname && destUrl.search === window.location.search) return;

      event.preventDefault();
      try {
        window.sessionStorage.setItem(HANDOFF_KEY, '1');
      } catch {
        // ignore storage restrictions
      }
      overlay.classList.remove('is-leaving');
      overlay.classList.add('is-active');
      handoffTimer = window.setTimeout(() => {
        window.location.href = destUrl.href;
      }, 165);
    });

    window.addEventListener('pageshow', clearOverlay);
  }

  // Prevent double submission on the contact form (and reset if restored via bfcache)
  const inquiryForm = document.querySelector('[data-inquiry-form]');
  if (inquiryForm) {
    const submitBtn = inquiryForm.querySelector('button[type="submit"]');
    const defaultLabel = submitBtn ? submitBtn.textContent : '';

    inquiryForm.addEventListener('submit', () => {
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Sending inquiry...';
      }
    });

    window.addEventListener('pageshow', (event) => {
      if (event.persisted && submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = defaultLabel;
      }
    });
  }

  // Interactive SVG liquid distortion on main headings (h1, h2)
  if (!reducedMotion) {
    const svgNs = 'http://www.w3.org/2000/svg';
    const defsSvg = document.createElementNS(svgNs, 'svg');
    defsSvg.setAttribute('width', '0');
    defsSvg.setAttribute('height', '0');
    defsSvg.setAttribute('aria-hidden', 'true');
    defsSvg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;';

    const makeFilter = (id, freqX, freqY, seed) => {
      const filter = document.createElementNS(svgNs, 'filter');
      filter.setAttribute('id', id);
      filter.setAttribute('x', '-10%');
      filter.setAttribute('y', '-28%');
      filter.setAttribute('width', '120%');
      filter.setAttribute('height', '156%');
      filter.setAttribute('color-interpolation-filters', 'sRGB');

      const turb = document.createElementNS(svgNs, 'feTurbulence');
      turb.setAttribute('type', 'fractalNoise');
      turb.setAttribute('baseFrequency', `${freqX} ${freqY}`);
      turb.setAttribute('numOctaves', '2');
      turb.setAttribute('seed', String(seed));
      turb.setAttribute('result', 'noise');

      const disp = document.createElementNS(svgNs, 'feDisplacementMap');
      disp.setAttribute('in', 'SourceGraphic');
      disp.setAttribute('in2', 'noise');
      disp.setAttribute('scale', '0');
      disp.setAttribute('xChannelSelector', 'R');
      disp.setAttribute('yChannelSelector', 'G');

      filter.appendChild(turb);
      filter.appendChild(disp);
      return { filter, turb, disp };
    };

    const defs = document.createElementNS(svgNs, 'defs');
    const heroFilter = makeFilter('liquid-h1', 0.014, 0.042, 4);
    defs.appendChild(heroFilter.filter);
    defsSvg.appendChild(defs);
    document.body.appendChild(defsSvg);

    // Keep hero sheen crisp and skip melting SVG distortion on section h2 headings
    const heroH1 = document.querySelector('main h1');
    let heroActive = false;
    let heroScale = 0;
    let heroTarget = 0;
    let heroLastX = 0;
    let heroLastY = 0;
    let heroPhase = 0;

    if (heroH1) {
      heroH1.classList.add('liquid-heading', 'liquid-heading--hero');

      if (canHover) {
        heroH1.addEventListener('pointerenter', (e) => {
          heroLastX = e.clientX;
          heroLastY = e.clientY;
          heroActive = true;
          heroTarget = Math.max(heroTarget, 10);
          heroH1.classList.add('is-liquid-active');
          heroH1.style.filter = 'url(#liquid-h1)';
        }, { passive: true });

        heroH1.addEventListener('pointermove', (e) => {
          const speed = Math.hypot(e.clientX - heroLastX, e.clientY - heroLastY);
          heroLastX = e.clientX;
          heroLastY = e.clientY;
          heroActive = true;
          heroTarget = Math.min(18, Math.max(heroTarget, 5 + speed * 0.45));
          heroH1.classList.add('is-liquid-active');
          heroH1.style.filter = 'url(#liquid-h1)';
        }, { passive: true });

        heroH1.addEventListener('pointerleave', () => {
          heroTarget = 0;
        }, { passive: true });
      }
    }

    // Synchronized UI color-shift stops matching scene3d.js (throttled so scroll never thrashes styles)
    const rootStyle = document.documentElement.style;
    const shiftStops = [
      { accent: [33, 118, 255], bright: [83, 168, 255], ice: [142, 210, 255], brass: [212, 175, 106] },
      { accent: [10, 127, 168], bright: [32, 184, 224], ice: [114, 236, 255], brass: [226, 210, 168] },
      { accent: [76, 77, 214], bright: [122, 126, 245], ice: [176, 184, 255], brass: [223, 167, 120] },
      { accent: [33, 118, 255], bright: [83, 168, 255], ice: [142, 210, 255], brass: [212, 175, 106] },
    ];
    const mixRgb = (a, b, t) => [
      Math.round(a[0] + (b[0] - a[0]) * t),
      Math.round(a[1] + (b[1] - a[1]) * t),
      Math.round(a[2] + (b[2] - a[2]) * t),
    ];
    let shiftTime = 0;
    let lastShiftUpdate = 0;
    let lastColorKey = '';

    let textRaf = null;
    const animateTextLiquid = (now = performance.now()) => {
      if (document.hidden) {
        textRaf = null;
        return;
      }

      heroPhase += 0.018;
      shiftTime += 0.00075;

      // Throttle root custom property updates (~10fps) and skip when RGB values didn't change
      if (now - lastShiftUpdate >= 95) {
        lastShiftUpdate = now;
        const scrollNorm = Math.min(1, Math.max(0, window.scrollY / cachedMaxScroll));
        const cycle = ((scrollNorm * 1.85 + shiftTime) % 1 + 1) % 1;
        const seg = cycle * (shiftStops.length - 1);
        const idx = Math.min(shiftStops.length - 2, Math.floor(seg));
        const f = seg - idx;
        const ease = f * f * (3 - 2 * f);

        const sA = shiftStops[idx];
        const sB = shiftStops[idx + 1];
        const acc = mixRgb(sA.accent, sB.accent, ease);
        const bri = mixRgb(sA.bright, sB.bright, ease);
        const ice = mixRgb(sA.ice, sB.ice, ease);
        const bra = mixRgb(sA.brass, sB.brass, ease);
        const colorKey = `${acc}|${bri}|${ice}|${bra}`;

        if (colorKey !== lastColorKey) {
          lastColorKey = colorKey;
          rootStyle.setProperty('--cobalt', `rgb(${acc[0]}, ${acc[1]}, ${acc[2]})`);
          rootStyle.setProperty('--cobalt-bright', `rgb(${bri[0]}, ${bri[1]}, ${bri[2]})`);
          rootStyle.setProperty('--accent-rgb', `${acc[0]}, ${acc[1]}, ${acc[2]}`);
          rootStyle.setProperty('--ice', `rgb(${ice[0]}, ${ice[1]}, ${ice[2]})`);
          rootStyle.setProperty('--ice-rgb', `${ice[0]}, ${ice[1]}, ${ice[2]}`);
          rootStyle.setProperty('--brass', `rgb(${bra[0]}, ${bra[1]}, ${bra[2]})`);
        }
      }

      if (heroH1 && heroActive) {
        heroTarget *= 0.88;
        heroScale += (heroTarget - heroScale) * 0.16;

        const fx = 0.013 + Math.sin(heroPhase * 0.7) * 0.003 + heroScale * 0.0003;
        const fy = 0.04 + Math.cos(heroPhase * 0.55) * 0.008 + heroScale * 0.0005;
        heroFilter.turb.setAttribute('baseFrequency', `${fx.toFixed(4)} ${fy.toFixed(4)}`);
        heroFilter.disp.setAttribute('scale', heroScale.toFixed(2));

        if (heroTarget < 0.25 && heroScale < 0.3) {
          heroH1.style.filter = '';
          heroH1.classList.remove('is-liquid-active');
          heroActive = false;
          heroScale = 0;
        }
      }

      textRaf = window.requestAnimationFrame(animateTextLiquid);
    };

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && textRaf === null) {
        textRaf = window.requestAnimationFrame(animateTextLiquid);
      }
    });

    textRaf = window.requestAnimationFrame(animateTextLiquid);
  }
})();
