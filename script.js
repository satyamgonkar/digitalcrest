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

  // Subtle header surface deepen + scroll progress hairline
  const header = document.querySelector('.site-header');
  if (header) {
    const syncHeader = () => {
      const y = window.scrollY;
      header.classList.toggle('is-scrolled', y > 36);
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const progress = Math.min(1, Math.max(0, y / maxScroll));
      header.style.setProperty('--scroll-progress', progress.toFixed(4));
    };
    window.addEventListener('scroll', syncHeader, { passive: true });
    window.addEventListener('resize', syncHeader, { passive: true });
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

  // Sticky stacking cards: subtle depth scale & dim as subsequent cards pile on top
  const stacks = Array.from(document.querySelectorAll('.sticky-stack'));
  if (stacks.length > 0 && !reducedMotion) {
    let stackTicking = false;

    const updateStacks = () => {
      stackTicking = false;
      stacks.forEach((stack) => {
        const items = Array.from(stack.querySelectorAll(':scope > .sticky-stack-item'));
        if (items.length < 2) return;

        const isSticky = window.getComputedStyle(items[0]).position === 'sticky';
        if (!isSticky) {
          items.forEach((item) => {
            item.style.setProperty('--stack-scale', '1');
            item.style.setProperty('--stack-dim', '0');
          });
          return;
        }

        const stickyTops = items.map((item) => parseFloat(window.getComputedStyle(item).top) || 0);
        const tops = items.map((item) => item.getBoundingClientRect().top);
        const heights = items.map((item) => item.offsetHeight);

        for (let i = 0; i < items.length; i += 1) {
          let cover = 0;
          for (let j = i + 1; j < items.length; j += 1) {
            const range = Math.max(220, heights[j] * 0.9);
            const dist = tops[j] - stickyTops[j];
            const progress = Math.min(1, Math.max(0, 1 - dist / range));
            cover += progress;
          }

          const scale = Math.max(0.88, 1 - cover * 0.036);
          const dim = Math.min(0.45, cover * 0.14);
          items[i].style.setProperty('--stack-scale', scale.toFixed(4));
          items[i].style.setProperty('--stack-dim', dim.toFixed(4));
        }
      });
    };

    const requestStackUpdate = () => {
      if (!stackTicking) {
        stackTicking = true;
        window.requestAnimationFrame(updateStacks);
      }
    };

    window.addEventListener('scroll', requestStackUpdate, { passive: true });
    window.addEventListener('resize', requestStackUpdate, { passive: true });
    updateStacks();
  }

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
    const hoverFilter = makeFilter('liquid-hover', 0.018, 0.05, 9);
    defs.appendChild(heroFilter.filter);
    defs.appendChild(hoverFilter.filter);
    defsSvg.appendChild(defs);
    document.body.appendChild(defsSvg);

    const heroH1 = document.querySelector('main h1');
    let heroScale = 0;
    let heroTarget = 0;
    let heroLastX = 0;
    let heroLastY = 0;
    let heroPhase = 0;
    let lastScrollY = window.scrollY;

    if (heroH1) {
      heroH1.classList.add('liquid-heading', 'liquid-heading--hero');
      heroH1.style.filter = 'url(#liquid-h1)';

      heroH1.addEventListener('pointermove', (e) => {
        const speed = Math.hypot(e.clientX - heroLastX, e.clientY - heroLastY);
        heroLastX = e.clientX;
        heroLastY = e.clientY;
        heroTarget = Math.min(28, Math.max(heroTarget, 7 + speed * 0.72));
      }, { passive: true });

      heroH1.addEventListener('pointerenter', (e) => {
        heroLastX = e.clientX;
        heroLastY = e.clientY;
        heroTarget = Math.max(heroTarget, 14);
      }, { passive: true });

      heroH1.addEventListener('pointerleave', () => {
        heroTarget = 0;
      }, { passive: true });

      window.addEventListener('scroll', () => {
        const dy = Math.abs(window.scrollY - lastScrollY);
        lastScrollY = window.scrollY;
        if (dy > 2) {
          heroTarget = Math.min(24, Math.max(heroTarget, dy * 0.35));
        }
      }, { passive: true });
    }

    // Per-heading hover filter for h2s (attaches only to the single hovered h2)
    let activeH2 = null;
    let hoverScale = 0;
    let hoverTarget = 0;
    let hoverLastX = 0;
    let hoverLastY = 0;
    let hoverPhase = 0;

    if (canHover) {
      document.querySelectorAll('main h2').forEach((h2) => {
        h2.classList.add('liquid-heading');

        h2.addEventListener('pointerenter', (e) => {
          if (activeH2 && activeH2 !== h2) {
            activeH2.style.filter = '';
          }
          activeH2 = h2;
          hoverLastX = e.clientX;
          hoverLastY = e.clientY;
          hoverScale = Math.max(hoverScale, 2);
          hoverTarget = 14;
          h2.style.filter = 'url(#liquid-hover)';
        }, { passive: true });

        h2.addEventListener('pointermove', (e) => {
          const speed = Math.hypot(e.clientX - hoverLastX, e.clientY - hoverLastY);
          hoverLastX = e.clientX;
          hoverLastY = e.clientY;
          hoverTarget = Math.min(22, Math.max(hoverTarget, 5 + speed * 0.55));
        }, { passive: true });

        h2.addEventListener('pointerleave', () => {
          hoverTarget = 0;
        }, { passive: true });
      });
    }

    // Synchronized UI color-shift stops matching scene3d.js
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

    let textRaf = null;
    const animateTextLiquid = () => {
      if (document.hidden) {
        textRaf = null;
        return;
      }

      heroPhase += 0.018;
      hoverPhase += 0.028;
      shiftTime += 0.00075;

      // Sync CSS accent variables with scroll & slow time cycle
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const scrollNorm = Math.min(1, Math.max(0, window.scrollY / maxScroll));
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

      rootStyle.setProperty('--cobalt', `rgb(${acc[0]}, ${acc[1]}, ${acc[2]})`);
      rootStyle.setProperty('--cobalt-bright', `rgb(${bri[0]}, ${bri[1]}, ${bri[2]})`);
      rootStyle.setProperty('--accent-rgb', `${acc[0]}, ${acc[1]}, ${acc[2]}`);
      rootStyle.setProperty('--ice', `rgb(${ice[0]}, ${ice[1]}, ${ice[2]})`);
      rootStyle.setProperty('--ice-rgb', `${ice[0]}, ${ice[1]}, ${ice[2]}`);
      rootStyle.setProperty('--brass', `rgb(${bra[0]}, ${bra[1]}, ${bra[2]})`);

      if (heroH1) {
        // Gentle breathing wave when idle + elastic surge on hover/scroll
        const idleBreath = 1.6 + Math.sin(heroPhase * 0.9) * 1.1;
        heroTarget *= 0.92;
        const desired = Math.max(idleBreath, heroTarget);
        heroScale += (desired - heroScale) * 0.14;

        const fx = 0.013 + Math.sin(heroPhase * 0.7) * 0.003 + heroScale * 0.00035;
        const fy = 0.04 + Math.cos(heroPhase * 0.55) * 0.009 + heroScale * 0.0006;
        heroFilter.turb.setAttribute('baseFrequency', `${fx.toFixed(4)} ${fy.toFixed(4)}`);
        heroFilter.disp.setAttribute('scale', heroScale.toFixed(2));
      }

      if (activeH2) {
        hoverTarget *= 0.9;
        hoverScale += (hoverTarget - hoverScale) * 0.15;

        const fx = 0.017 + Math.sin(hoverPhase * 0.8) * 0.004;
        const fy = 0.048 + Math.cos(hoverPhase * 0.65) * 0.01;
        hoverFilter.turb.setAttribute('baseFrequency', `${fx.toFixed(4)} ${fy.toFixed(4)}`);
        hoverFilter.disp.setAttribute('scale', hoverScale.toFixed(2));

        if (hoverTarget < 0.25 && hoverScale < 0.35) {
          activeH2.style.filter = '';
          activeH2 = null;
          hoverScale = 0;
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
