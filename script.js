/* =========================================================
   OUR FIRST LITTLE ADVENTURE — script.js
   Sections:
   1. Utilities & state
   2. Ambient background (particles, mouse glow)
   3. Sound engine (WebAudio synth — no external files)
   4. Screen navigation & progress rail
   5. Level 1 — date choice
   6. Level 2 — star collecting game
   7. Level 3 — this or that
   8. Level 4 — lucky wheel
   9. Final surprise — gift, letter, celebration
   10. Consent popup & Firestore save
   11. Scrapbook stickers & achievement toasts
   12. Easter eggs
   ========================================================= */

(() => {
  'use strict';

  /* ---------- 1. Utilities & state ---------- */
  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const rand = (min, max) => Math.random() * (max - min) + min;
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const state = {
    screen: 0,
    stars: 0,
    ttIndex: 0,
    ttAnswers: [],
    answers: {}, // keyed this-or-that answers, e.g. sunriseOrSunset
    selectedDate: null,
    wheelRewardLabel: null,
    wheelSpun: false,
    unlocked: new Set(),
    startTime: null,
    sessionId: (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : `sid-${Date.now()}-${Math.random().toString(36).slice(2)}`
  };

  const TOTAL_STEPS = 5; // level1..level4 + surprise (opening excluded from fill calc)

  /* ---------- 2. Ambient background ---------- */
  const canvas = $('#particle-canvas');
  const ctx2d = canvas.getContext('2d');
  let particles = [];
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  function resizeCanvas() {
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function makeParticles() {
    const count = window.innerWidth < 640 ? 26 : 48;
    particles = Array.from({ length: count }, () => ({
      x: rand(0, window.innerWidth),
      y: rand(0, window.innerHeight),
      r: rand(0.6, 2.2),
      vy: rand(0.06, 0.22),
      vx: rand(-0.06, 0.06),
      o: rand(0.15, 0.6),
      tw: rand(0.002, 0.01)
    }));
  }

  function drawParticles(t) {
    ctx2d.clearRect(0, 0, window.innerWidth, window.innerHeight);
    for (const p of particles) {
      p.y -= p.vy;
      p.x += p.vx + Math.sin(t * p.tw + p.y) * 0.05;
      if (p.y < -10) { p.y = window.innerHeight + 10; p.x = rand(0, window.innerWidth); }
      const flicker = 0.5 + 0.5 * Math.sin(t * p.tw * 40 + p.x);
      ctx2d.beginPath();
      ctx2d.fillStyle = `rgba(255,255,255,${(p.o * flicker).toFixed(3)})`;
      ctx2d.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx2d.fill();
    }
    requestAnimationFrame(drawParticles);
  }

  resizeCanvas();
  makeParticles();
  if (!prefersReducedMotion) requestAnimationFrame(drawParticles);
  window.addEventListener('resize', () => { resizeCanvas(); makeParticles(); });

  // Mouse glow + subtle parallax on aurora blobs
  const mouseGlow = $('#mouseGlow');
  let glowVisible = false;
  window.addEventListener('pointermove', (e) => {
    mouseGlow.style.left = e.clientX + 'px';
    mouseGlow.style.top = e.clientY + 'px';
    if (!glowVisible) { mouseGlow.style.opacity = '1'; glowVisible = true; }
    const blobs = $$('.aurora-blob');
    const dx = (e.clientX / window.innerWidth - 0.5);
    const dy = (e.clientY / window.innerHeight - 0.5);
    blobs.forEach((b, i) => {
      const strength = (i + 1) * 6;
      b.style.marginLeft = `${dx * strength}px`;
      b.style.marginTop = `${dy * strength}px`;
    });
  }, { passive: true });

  /* ---------- 3. Sound engine (WebAudio synth) ---------- */
  const SoundEngine = (() => {
    let actx = null;
    let musicNodes = null;
    let musicPlaying = false;

    function ensureCtx() {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      return actx;
    }

    function tone({ freq = 440, dur = 0.2, type = 'sine', gain = 0.06, glideTo = null, delay = 0 }) {
      const ac = ensureCtx();
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ac.currentTime + delay);
      if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, ac.currentTime + delay + dur);
      g.gain.setValueAtTime(0.0001, ac.currentTime + delay);
      g.gain.exponentialRampToValueAtTime(gain, ac.currentTime + delay + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + delay + dur);
      osc.connect(g).connect(ac.destination);
      osc.start(ac.currentTime + delay);
      osc.stop(ac.currentTime + delay + dur + 0.05);
    }

    return {
      click() { tone({ freq: 520, dur: 0.09, type: 'sine', gain: 0.05 }); },
      star() { tone({ freq: 780, dur: 0.16, type: 'triangle', gain: 0.06, glideTo: 1180 }); },
      whoosh() { tone({ freq: 200, dur: 0.4, type: 'sine', gain: 0.04, glideTo: 60 }); },
      victory() {
        [523, 659, 784, 1046].forEach((f, i) => tone({ freq: f, dur: 0.28, type: 'triangle', gain: 0.06, delay: i * 0.09 }));
      },
      giftOpen() {
        tone({ freq: 300, dur: 0.3, type: 'sine', gain: 0.05, glideTo: 700 });
        [660, 880, 1100].forEach((f, i) => tone({ freq: f, dur: 0.3, type: 'sine', gain: 0.045, delay: 0.15 + i * 0.08 }));
      },
      toggleMusic(btn) {
        const ac = ensureCtx();
        if (musicPlaying) {
          musicNodes.gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.6);
          setTimeout(() => { musicNodes.osc1.stop(); musicNodes.osc2.stop(); musicNodes.lfo.stop(); musicNodes = null; }, 650);
          musicPlaying = false;
          btn.classList.remove('playing');
          btn.setAttribute('aria-label', 'Play background music');
        } else {
          const osc1 = ac.createOscillator();
          const osc2 = ac.createOscillator();
          const lfo = ac.createOscillator();
          const lfoGain = ac.createGain();
          const g = ac.createGain();
          osc1.type = 'sine'; osc1.frequency.value = 220;
          osc2.type = 'sine'; osc2.frequency.value = 330;
          lfo.type = 'sine'; lfo.frequency.value = 0.08;
          lfoGain.gain.value = 6;
          lfo.connect(lfoGain).connect(osc2.frequency);
          g.gain.setValueAtTime(0.0001, ac.currentTime);
          g.gain.exponentialRampToValueAtTime(0.035, ac.currentTime + 1.2);
          osc1.connect(g); osc2.connect(g); g.connect(ac.destination);
          osc1.start(); osc2.start(); lfo.start();
          musicNodes = { osc1, osc2, lfo, gain: g };
          musicPlaying = true;
          btn.classList.add('playing');
          btn.setAttribute('aria-label', 'Pause background music');
        }
      }
    };
  })();

  $('#soundToggle').addEventListener('click', function () {
    SoundEngine.toggleMusic(this);
  });

  /* ---------- 4. Screen navigation & progress rail ---------- */
  const rail = $('#progressRail');
  const progressFill = $('#progressFill');
  const steps = $$('.step', rail);

  function goToScreen(n) {
    const current = $('.screen.active');
    const next = $(`#screen-${n === 0 ? 'opening' : n}`);
    if (!next || next === current) return;

    if (current) current.classList.remove('active');
    next.classList.add('active');
    state.screen = n;

    if (n === 0) {
      rail.classList.remove('visible');
    } else {
      rail.classList.add('visible');
      const pct = (n / TOTAL_STEPS) * 100;
      progressFill.style.width = pct + '%';
    }
    steps.forEach(s => {
      const step = Number(s.dataset.step);
      s.classList.toggle('done', step < n);
      s.classList.toggle('active', step === n);
    });

    window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });

    if (n === 2) initStarGame();
    if (n === 3) initThisOrThat();
    if (n === 4) initWheel();
  }

  $('#startBtn').addEventListener('click', (e) => {
    SoundEngine.click();
    spawnRipple(e);
    state.startTime = Date.now();
    goToScreen(1);
  });

  $$('[data-next]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      SoundEngine.click();
      spawnRipple(e);
      goToScreen(Number(btn.dataset.next));
    });
  });

  function spawnRipple(e) {
    const btn = e.currentTarget;
    if (!btn.classList.contains('btn-ripple')) return;
    const rect = btn.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    const ripple = document.createElement('span');
    ripple.className = 'ripple';
    ripple.style.width = ripple.style.height = size + 'px';
    ripple.style.left = (e.clientX - rect.left - size / 2) + 'px';
    ripple.style.top = (e.clientY - rect.top - size / 2) + 'px';
    btn.appendChild(ripple);
    setTimeout(() => ripple.remove(), 650);
  }

  /* ---------- 5. Level 1 — date choice ---------- */
  $$('#dateChoices .choice-card').forEach(card => {
    card.addEventListener('click', (e) => {
      if (card.classList.contains('selected')) return;
      SoundEngine.click();
      $$('#dateChoices .choice-card').forEach(c => {
        if (c !== card) c.classList.add('fade-out');
      });
      card.classList.add('selected');
      state.selectedDate = card.dataset.choice === 'coffee' ? 'Coffee Date' : 'Ice Cream Date';
      addSticker(card.dataset.choice === 'coffee' ? '☕' : '🍦');
      setTimeout(() => {
        $('#level1Result').classList.add('show');
        showAchievement('First choice made', 'Level 1 complete');
      }, 350);
    });
  });

  /* ---------- 6. Level 2 — star collecting game ---------- */
  const STAR_TOTAL = 10;
  let starGameInit = false;

  function initStarGame() {
    if (starGameInit) return;
    starGameInit = true;
    const field = $('#starField');
    for (let i = 0; i < STAR_TOTAL; i++) spawnStar(field, i);
  }

  function spawnStar(field, i) {
    const star = document.createElement('button');
    star.className = 'star';
    star.type = 'button';
    star.textContent = '⭐';
    star.setAttribute('aria-label', 'Collect star');
    const fw = field.clientWidth || 320;
    const fh = field.clientHeight || 300;
    const pad = 30;
    star.style.left = rand(pad, Math.max(pad + 1, fw - pad)) + 'px';
    star.style.top = rand(pad, Math.max(pad + 1, fh - pad)) + 'px';
    star.style.animationDelay = rand(0, 2) + 's';
    star.addEventListener('click', () => collectStar(star), { once: true });
    field.appendChild(star);
  }

  function collectStar(star) {
    star.classList.add('collected');
    SoundEngine.star();
    state.stars++;
    $('#starCount').textContent = state.stars;
    $('#starTrackFill').style.width = (state.stars / STAR_TOTAL * 100) + '%';
    spawnSparkle(star.getBoundingClientRect());
    setTimeout(() => star.remove(), 500);
    if (state.stars === STAR_TOTAL) {
      setTimeout(() => {
        SoundEngine.victory();
        fireConfetti();
        addSticker('🌟');
        $('#level2Result').classList.add('show');
        showAchievement('Star collector', 'All 10 stars gathered');
      }, 400);
    }
  }

  function spawnSparkle(rect) {
    for (let i = 0; i < 6; i++) {
      const s = document.createElement('div');
      s.textContent = '✦';
      s.style.cssText = `position:fixed;left:${rect.left + rect.width / 2}px;top:${rect.top + rect.height / 2}px;
        color:#ffd37a;font-size:${rand(10, 16)}px;pointer-events:none;z-index:60;`;
      document.body.appendChild(s);
      const angle = rand(0, Math.PI * 2);
      const dist = rand(20, 50);
      s.animate([
        { transform: 'translate(0,0) scale(1)', opacity: 1 },
        { transform: `translate(${Math.cos(angle) * dist}px, ${Math.sin(angle) * dist}px) scale(0)`, opacity: 0 }
      ], { duration: 500, easing: 'ease-out' }).onfinish = () => s.remove();
    }
  }

  /* ---------- 7. Level 3 — this or that ---------- */
  const TT_QUESTIONS = [
    { key: 'sunriseOrSunset', a: { emoji: '🌅', name: 'Sunrise' }, b: { emoji: '🌇', name: 'Sunset' } },
    { key: 'pizzaOrMomos', a: { emoji: '🍕', name: 'Pizza' }, b: { emoji: '🥟', name: 'Momos' } },
    { key: 'beachOrMountains', a: { emoji: '🌊', name: 'Beach' }, b: { emoji: '⛰️', name: 'Mountains' } },
    { key: 'movieOrWalk', a: { emoji: '🎬', name: 'Movie' }, b: { emoji: '🚶', name: 'Long Walk' } }
  ];
  let ttInit = false;

  function initThisOrThat() {
    if (ttInit) return;
    ttInit = true;
    state.ttIndex = 0;
    renderTT();
  }

  function renderTT() {
    const stage = $('#ttStage');
    stage.innerHTML = '';
    const q = TT_QUESTIONS[state.ttIndex];
    $('#thisThatCounter').textContent = `Question ${state.ttIndex + 1} of ${TT_QUESTIONS.length}`;

    const pair = document.createElement('div');
    pair.className = 'tt-pair';

    const optA = makeTTOption(q.a, q.key);
    const vs = document.createElement('span');
    vs.className = 'tt-vs';
    vs.textContent = 'or';
    const optB = makeTTOption(q.b, q.key);

    pair.append(optA, vs, optB);
    stage.appendChild(pair);
  }

  function makeTTOption(opt, key) {
    const btn = document.createElement('button');
    btn.className = 'glass-card tt-option';
    btn.innerHTML = `<span class="choice-emoji">${opt.emoji}</span><span class="choice-name">${opt.name}</span>`;
    btn.addEventListener('click', () => {
      SoundEngine.click();
      btn.classList.add('chosen');
      state.ttAnswers.push(opt.name);
      state.answers[key] = opt.name;
      const pair = $('.tt-pair');
      pair.classList.add('leaving');
      setTimeout(() => {
        state.ttIndex++;
        if (state.ttIndex < TT_QUESTIONS.length) {
          renderTT();
        } else {
          addSticker('✨');
          $('#level3Result').classList.add('show');
          showAchievement('Knows what they like', 'Level 3 complete');
        }
      }, 420);
    });
    return btn;
  }

  /* ---------- 8. Level 4 — lucky wheel ---------- */
  const WHEEL_REWARDS = [
    { label: 'Beautiful Smile', emoji: '🌸', color: '#ffb59e' },
    { label: 'Chocolate', emoji: '🍫', color: '#b9b6ff' },
    { label: 'Happy Day', emoji: '🌈', color: '#86ded1' },
    { label: 'Surprise', emoji: '🎁', color: '#ffd37a' },
    { label: 'Flowers', emoji: '💐', color: '#ffb59e' }
  ];
  let wheelInit = false;

  function initWheel() {
    if (wheelInit) return;
    wheelInit = true;
    const svg = $('#wheel');
    const n = WHEEL_REWARDS.length;
    const cx = 150, cy = 150, r = 145;
    const slice = (Math.PI * 2) / n;
    let markup = '';
    WHEEL_REWARDS.forEach((rw, i) => {
      const start = i * slice - Math.PI / 2;
      const end = start + slice;
      const x1 = cx + r * Math.cos(start), y1 = cy + r * Math.sin(start);
      const x2 = cx + r * Math.cos(end), y2 = cy + r * Math.sin(end);
      markup += `<path d="M${cx},${cy} L${x1.toFixed(2)},${y1.toFixed(2)} A${r},${r} 0 0,1 ${x2.toFixed(2)},${y2.toFixed(2)} Z" fill="${rw.color}" fill-opacity="${i % 2 === 0 ? 0.85 : 0.65}" stroke="rgba(13,16,36,0.5)" stroke-width="1.5"/>`;
      const mid = start + slice / 2;
      const tx = cx + r * 0.62 * Math.cos(mid), ty = cy + r * 0.62 * Math.sin(mid);
      markup += `<text x="${tx}" y="${ty}" font-size="22" text-anchor="middle" dominant-baseline="middle">${rw.emoji}</text>`;
    });
    markup += `<circle cx="${cx}" cy="${cy}" r="26" fill="#0d1024" stroke="#ffd37a" stroke-width="2"/>`;
    svg.innerHTML = markup;

    $('#spinBtn').addEventListener('click', spinWheel);
  }

  function spinWheel() {
    if (state.wheelSpun) return;
    state.wheelSpun = true;
    const btn = $('#spinBtn');
    btn.disabled = true;
    SoundEngine.whoosh();

    const n = WHEEL_REWARDS.length;
    const sliceDeg = 360 / n;
    const chosenIndex = Math.floor(rand(0, n));
    const targetSliceCenter = chosenIndex * sliceDeg + sliceDeg / 2;
    const spins = 5 * 360;
    const finalRotation = spins + (360 - targetSliceCenter);

    const wheel = $('#wheel');
    wheel.style.transform = `rotate(${finalRotation}deg)`;

    setTimeout(() => {
      const reward = WHEEL_REWARDS[chosenIndex];
      state.wheelRewardLabel = reward.label;
      SoundEngine.victory();
      fireConfetti();
      addSticker(reward.emoji);
      $('#wheelResultText').innerHTML = `You landed on <strong>${reward.label}</strong> ${reward.emoji}`;
      $('#level4Result').classList.add('show');
      showAchievement('Lucky spin', `Landed on ${reward.label}`);
    }, 4600);
  }

  /* ---------- 9. Final surprise ---------- */
  const LETTER_TEXT = `I'm really happy that you're in my life.

We've only just started this journey, but I'm excited for all the smiles, laughs, and little memories waiting ahead.

Thank you for being here. 🌸`;

  $('#giftBox').addEventListener('click', function () {
    SoundEngine.giftOpen();
    this.classList.add('opened');
    magicalGlow(true);
    fireConfetti();
    setTimeout(() => {
      const letter = $('#letter');
      letter.classList.add('show');
      typewrite($('#letterText'), LETTER_TEXT);
      addSticker('🎁');
      showAchievement('The little surprise', 'You opened the gift');
    }, 400);
  });

  function typewrite(el, text) {
    el.textContent = '';
    const cursor = document.createElement('span');
    cursor.className = 'cursor';
    let i = 0;
    const speed = 26;
    function step() {
      if (i <= text.length) {
        el.textContent = text.slice(0, i);
        el.appendChild(cursor);
        i++;
        setTimeout(step, speed);
      } else {
        cursor.remove();
      }
    }
    step();
  }

  $('#continueFinalBtn').addEventListener('click', (e) => {
    spawnRipple(e);
    SoundEngine.victory();
    firePetals();
    fireConfetti();
    showAchievement('To be continued', 'Our adventure has just begun');
    setTimeout(openConsentModal, 900);
  });

  function magicalGlow(on) {
    document.body.style.transition = 'filter 1.2s ease';
    document.body.style.filter = on ? 'saturate(1.15) brightness(1.06)' : '';
  }

  /* ---------- Celebration effects: confetti & petals (canvas overlay) ---------- */
  const fxCanvas = document.createElement('canvas');
  fxCanvas.style.cssText = 'position:fixed;inset:0;z-index:55;pointer-events:none;';
  document.body.appendChild(fxCanvas);
  const fxCtx = fxCanvas.getContext('2d');
  function resizeFx() { fxCanvas.width = window.innerWidth; fxCanvas.height = window.innerHeight; }
  resizeFx();
  window.addEventListener('resize', resizeFx);

  let fxParticles = [];
  let fxRunning = false;

  function fxLoop() {
    fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
    fxParticles.forEach(p => {
      p.vy += p.gravity;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      p.life--;
      fxCtx.save();
      fxCtx.translate(p.x, p.y);
      fxCtx.rotate(p.rot);
      fxCtx.globalAlpha = Math.max(p.life / p.maxLife, 0);
      if (p.type === 'confetti') {
        fxCtx.fillStyle = p.color;
        fxCtx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      } else {
        fxCtx.font = `${p.size}px serif`;
        fxCtx.textAlign = 'center';
        fxCtx.fillText(p.emoji, 0, 0);
      }
      fxCtx.restore();
    });
    fxParticles = fxParticles.filter(p => p.life > 0 && p.y < fxCanvas.height + 40);
    if (fxParticles.length) {
      requestAnimationFrame(fxLoop);
    } else {
      fxRunning = false;
    }
  }

  function ensureFxLoop() {
    if (!fxRunning) { fxRunning = true; requestAnimationFrame(fxLoop); }
  }

  function fireConfetti() {
    if (prefersReducedMotion) return;
    const colors = ['#ffd37a', '#ffb59e', '#b9b6ff', '#86ded1', '#fdfbf7'];
    for (let i = 0; i < 70; i++) {
      fxParticles.push({
        type: 'confetti',
        x: rand(0, fxCanvas.width),
        y: -20,
        vx: rand(-1.5, 1.5),
        vy: rand(1, 3),
        gravity: 0.045,
        rot: rand(0, Math.PI * 2),
        vr: rand(-0.15, 0.15),
        size: rand(6, 11),
        color: colors[Math.floor(rand(0, colors.length))],
        life: 260,
        maxLife: 260
      });
    }
    ensureFxLoop();
  }

  function firePetals() {
    if (prefersReducedMotion) return;
    const emojis = ['🌸', '🌺', '🌼'];
    for (let i = 0; i < 34; i++) {
      fxParticles.push({
        type: 'emoji',
        emoji: emojis[Math.floor(rand(0, emojis.length))],
        x: rand(0, fxCanvas.width),
        y: -30,
        vx: rand(-0.6, 0.6),
        vy: rand(0.6, 1.6),
        gravity: 0.01,
        rot: rand(0, Math.PI * 2),
        vr: rand(-0.05, 0.05),
        size: rand(16, 26),
        life: 420,
        maxLife: 420
      });
    }
    ensureFxLoop();
  }

  /* ---------- 10. Consent popup & Firestore save ---------- */
  const consentModal = $('#consentModal');
  const modalAsk = $('#modalAsk');
  const modalThanks = $('#modalThanks');
  const modalYesBtn = $('#modalYes');
  const modalNoBtn = $('#modalNo');

  function openConsentModal() {
    modalAsk.hidden = false;
    modalThanks.hidden = true;
    modalYesBtn.disabled = false;
    modalNoBtn.disabled = false;
    modalYesBtn.textContent = 'Yes';
    consentModal.classList.add('show');
    consentModal.setAttribute('aria-hidden', 'false');
  }

  function closeConsentModal() {
    consentModal.classList.remove('show');
    consentModal.setAttribute('aria-hidden', 'true');
  }

  function detectDeviceType() {
    return /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ? 'Mobile' : 'Desktop';
  }

  function detectBrowser() {
    const ua = navigator.userAgent;
    if (ua.includes('Edg/')) return 'Edge';
    if (ua.includes('Chrome/') && !ua.includes('Edg/')) return 'Chrome';
    if (ua.includes('Firefox/')) return 'Firefox';
    if (ua.includes('Safari/') && !ua.includes('Chrome/')) return 'Safari';
    return 'Other';
  }

  function formatElapsed(ms) {
    const totalSec = Math.max(1, Math.round(ms / 1000));
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m}m ${s}s`;
  }

  function buildAdventureData() {
    return {
      selectedDate: state.selectedDate,
      sunriseOrSunset: state.answers.sunriseOrSunset || null,
      pizzaOrMomos: state.answers.pizzaOrMomos || null,
      beachOrMountains: state.answers.beachOrMountains || null,
      luckyWheelReward: state.wheelRewardLabel,
      completionTime: formatElapsed(Date.now() - (state.startTime || Date.now())),
      deviceType: detectDeviceType(),
      browser: detectBrowser(),
      randomSessionId: state.sessionId
    };
  }

  modalNoBtn.addEventListener('click', () => {
    SoundEngine.click();
    closeConsentModal();
  });

  modalYesBtn.addEventListener('click', async () => {
    SoundEngine.click();
    modalYesBtn.disabled = true;
    modalNoBtn.disabled = true;
    modalYesBtn.textContent = 'Saving…';

    const data = buildAdventureData();
    try {
      if (window.AdventureFirebase && window.AdventureFirebase.saveResponse) {
        await window.AdventureFirebase.saveResponse(data);
      } else {
        console.warn('Firebase bridge not ready — check firebase.js and firebaseConfig.');
      }
    } catch (err) {
      console.warn('Could not save adventure data to Firestore:', err);
    }

    modalAsk.hidden = true;
    modalThanks.hidden = false;
    setTimeout(() => {
      closeConsentModal();
      modalYesBtn.disabled = false;
      modalNoBtn.disabled = false;
      modalYesBtn.textContent = 'Yes';
    }, 1800);
  });

  /* ---------- 11. Scrapbook stickers & achievement toasts ---------- */
  function addSticker(emoji) {
    const book = $('#scrapbook');
    const s = document.createElement('div');
    s.className = 'sticker';
    s.textContent = emoji;
    s.style.setProperty('--r', rand(-10, 10) + 'deg');
    book.appendChild(s);
  }

  let achievementTimer = null;
  function showAchievement(title, desc) {
    const el = $('#achievement');
    $('#achievementDesc').textContent = desc;
    $('.achievement-title', el).textContent = title;
    el.classList.add('show');
    clearTimeout(achievementTimer);
    achievementTimer = setTimeout(() => el.classList.remove('show'), 3200);
  }

  /* ---------- 12. Easter eggs ---------- */
  // Logo click x5
  let logoClicks = 0, logoClickTimer = null;
  $('#logo').addEventListener('click', () => {
    logoClicks++;
    clearTimeout(logoClickTimer);
    logoClickTimer = setTimeout(() => { logoClicks = 0; }, 1500);
    if (logoClicks >= 5) {
      logoClicks = 0;
      spawnButterfly();
      showAchievement('Curious one', 'You found a hidden butterfly');
    }
  });

  // Konami code
  const KONAMI = ['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','b','a'];
  let konamiProgress = [];
  window.addEventListener('keydown', (e) => {
    konamiProgress.push(e.key);
    konamiProgress = konamiProgress.slice(-KONAMI.length);
    if (konamiProgress.join(',') === KONAMI.join(',')) {
      fireConfetti();
      showAchievement('Secret code', 'The classic combo still works');
    }
  });

  // Double-click background -> secret compliment
  const COMPLIMENTS = [
    "you have really good taste, you know that?",
    "two days in and already this fun — good sign.",
    "hidden note: you're kind of great company.",
    "the sky agrees, you're pretty cool."
  ];
  document.addEventListener('dblclick', (e) => {
    if (e.target.closest('button, .screen-wrap, .glass-card')) return;
    const bubble = $('#secretBubble');
    bubble.textContent = COMPLIMENTS[Math.floor(rand(0, COMPLIMENTS.length))];
    bubble.style.left = Math.min(e.clientX, window.innerWidth - 240) + 'px';
    bubble.style.top = Math.max(e.clientY - 60, 20) + 'px';
    bubble.classList.add('show');
    clearTimeout(document.__bubbleTimer);
    document.__bubbleTimer = setTimeout(() => bubble.classList.remove('show'), 2600);
    if (!state.unlocked.has('bubble')) {
      state.unlocked.add('bubble');
      showAchievement('Hidden heart', 'Found a secret compliment');
    }
  });

  // Hidden floating butterfly, appears rarely on its own
  function spawnButterfly() {
    const b = document.createElement('div');
    b.className = 'butterfly';
    b.textContent = '🦋';
    b.style.left = rand(0, window.innerWidth * 0.3) + 'px';
    b.style.bottom = '-40px';
    b.style.setProperty('--bx', rand(40, 70) + 'vw');
    b.style.setProperty('--by', -rand(50, 85) + 'vh');
    document.body.appendChild(b);
    setTimeout(() => b.remove(), 9200);
  }
  if (!prefersReducedMotion) {
    setInterval(() => { if (Math.random() < 0.15) spawnButterfly(); }, 14000);
  }

  // Random shooting stars
  function spawnShootingStar() {
    const s = document.createElement('div');
    s.className = 'shooting-star';
    s.style.left = rand(10, 80) + 'vw';
    s.style.top = rand(5, 30) + 'vh';
    document.body.appendChild(s);
    setTimeout(() => s.remove(), 1500);
  }
  if (!prefersReducedMotion) {
    setInterval(() => { if (Math.random() < 0.5) spawnShootingStar(); }, 6000);
  }

  /* ---------- init ---------- */
  goToScreen(0);
})();
