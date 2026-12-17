import gsap from 'gsap';

type Mode = 'desktop' | 'mobile';

/** Ukážka webu projektu v MacBooku a iPhone: otvorenie pri scrolle, živý web, celá obrazovka */
export function setupShowcase(reduceMotion: boolean) {
  const section = document.querySelector<HTMLElement>('[data-showcase]');
  if (!section) return;
  const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = section) => root.querySelector<T>(sel)!;
  const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = section) =>
    Array.from(root.querySelectorAll<T>(sel));

  const stage = $('[data-showcase-stage]');
  const head = $('[data-showcase-head]');
  const macHost = $('[data-mac3d]');
  const macScreen = $('[data-device="desktop"] [data-screen]');
  const phone = $('[data-phone]');
  const lang = document.documentElement.lang || 'sk';

  // Virtuálna obrazovka sa kreslí v skutočnom rozlíšení a zmenší sa do displeja
  const fit = (v: HTMLElement) => {
    const box = v.parentElement!;
    if (document.fullscreenElement === box) {
      v.style.removeProperty('--s');
      v.style.removeProperty('--vh');
      return;
    }
    const s = box.clientWidth / Number(v.dataset.w);
    if (!s) return;
    v.style.setProperty('--s', String(s));
    v.style.setProperty('--vh', `${box.clientHeight / s}px`);
  };
  const screens = $$('[data-vscreen]');
  const ro = new ResizeObserver(() => screens.forEach(fit));
  screens.forEach((v) => {
    ro.observe(v.parentElement!);
    fit(v);
  });

  // Hodiny v lište
  const clocks = $$('[data-clock]');
  const tick = () => {
    const d = new Date();
    clocks.forEach((el) => {
      el.textContent =
        el.dataset.clock === 'mobile'
          ? d.toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' })
          : d.toLocaleString(lang, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    });
  };
  tick();
  setInterval(tick, 20000);

  // Obsah sa načíta až blízko sekcie, iba pre zobrazené zariadenie
  let near = false;
  let mode: Mode = matchMedia('(max-width: 900px)').matches ? 'mobile' : 'desktop';
  let tl: gsap.core.Timeline | null = null;
  // Desktop web sa načíta až keď je displej v 3D (presun iframu by ho načítal znova)
  let macReady = false;
  let mac3d = false;
  const load = (m: Mode) => {
    if (m === 'desktop') {
      mount3D();
      if (!macReady) return;
    }
    const root = m === 'desktop' ? macScreen : $(`[data-device="${m}"]`);
    $$<HTMLIFrameElement | HTMLImageElement>('[data-src]', root).forEach((el) => {
      if (!el.getAttribute('src')) el.setAttribute('src', el.dataset.src!);
    });
  };
  // 3D MacBook (three.js) sa stiahne až pri prvom zobrazení desktopu
  const mount3D = () => {
    if (mac3d) return;
    mac3d = true;
    import('./mac3d').then(({ mountMac3D }) =>
      mountMac3D({
        host: macHost,
        screen: macScreen,
        section,
        reduceMotion,
        progress: () => tl?.progress() ?? 0,
        onReady: () => {
          macReady = true;
          section.classList.add('is-3d');
          requestAnimationFrame(() => screens.forEach(fit));
          load('desktop');
        },
      }),
    );
  };

  // Interakcia so stránkou až po kliknutí, aby scroll ostal stránke
  const targets = $$('[data-view] iframe, [data-snap]');
  const setLive = (on: boolean, from?: Element) => {
    section.classList.toggle('is-live', on);
    targets.forEach((el) => el.setAttribute('tabindex', on ? '0' : '-1'));
    if (on) from?.closest('[data-device]')?.querySelector<HTMLElement>('[data-view] iframe, [data-snap]')?.focus({ preventScroll: true });
  };
  $$('[data-activate]').forEach((b) => b.addEventListener('click', () => setLive(true, b)));

  new IntersectionObserver(
    ([e]) => {
      if (e.isIntersecting) {
        near = true;
        load(mode);
      }
    },
    { rootMargin: '900px 0px' },
  ).observe(section);
  new IntersectionObserver(([e]) => {
    if (!e.isIntersecting && !document.fullscreenElement) setLive(false);
  }).observe(stage);

  // Prepínač zariadení
  const btns = $$<HTMLButtonElement>('[data-device-btn]');
  const setMode = (m: Mode) => {
    mode = m;
    section.dataset.mode = m;
    btns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.deviceBtn === m)));
    setLive(false);
    if (near) load(m);
    requestAnimationFrame(() => screens.forEach(fit));
  };
  btns.forEach((b) => b.addEventListener('click', () => setMode(b.dataset.deviceBtn as Mode)));
  setMode(mode);

  // Obnoviť
  $$('[data-reload]').forEach((b) =>
    b.addEventListener('click', () => {
      const dev = b.closest('[data-device]')!;
      const frame = dev.querySelector<HTMLIFrameElement>('iframe');
      if (frame?.dataset.src) frame.src = frame.dataset.src;
      dev.querySelector('[data-snap]')?.scrollTo({ top: 0, behavior: 'smooth' });
    }),
  );

  // Celá obrazovka s macOS rozhraním
  const fsBtn = $<HTMLButtonElement>('[data-fs]');
  const exitBtn = $<HTMLButtonElement>('[data-fs-exit]');
  if (!macScreen.requestFullscreen) fsBtn.hidden = true;
  fsBtn.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else macScreen.requestFullscreen().then(() => setLive(true, macScreen)).catch(() => {});
  });
  exitBtn.addEventListener('click', () => document.fullscreenElement && document.exitFullscreen());
  document.addEventListener('fullscreenchange', () => {
    const full = document.fullscreenElement === macScreen;
    section.classList.toggle('is-full', full);
    exitBtn.tabIndex = full ? 0 : -1;
    requestAnimationFrame(() => screens.forEach(fit));
  });

  if (reduceMotion) {
    section.classList.add('is-ready');
    return;
  }

  // Otvorenie pri scrolle (MacBook číta priebeh v mac3d.tsx)
  const room = () => stage.clientHeight - 2 * (head.offsetHeight + 28);
  const phoneOff = $('[data-screen-off]', phone);

  tl = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: {
      trigger: section,
      start: 'top top',
      end: 'bottom bottom',
      scrub: 1,
      invalidateOnRefresh: true,
      onUpdate: (self) => {
        const ready = self.progress > 0.9;
        if (ready !== section.classList.contains('is-ready')) {
          section.classList.toggle('is-ready', ready);
          if (!ready) setLive(false);
        }
      },
    },
  });

  // iPhone: vyletí zospodu, otočí sa k nám a rozsvieti sa
  tl.fromTo(
    phone,
    { yPercent: 75, rotateX: 50, rotateZ: -12, scale: 0.8 },
    { yPercent: 0, rotateX: 0, rotateZ: 0, scale: 1, duration: 0.5, ease: 'power2.out' },
    0,
  )
    .fromTo(phoneOff, { opacity: 1 }, { opacity: 0, duration: 0.14 }, 0.36)
    .to(phone, { scale: () => Math.min(1.3, room() / phone.offsetHeight), duration: 0.4, ease: 'power2.inOut' }, 0.55)
    .to({}, { duration: 0.1 });
}
