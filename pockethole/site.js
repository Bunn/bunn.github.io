(() => {
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Header gets a frosted background once the page scrolls.
  const header = document.querySelector(".site-header");
  const onScroll = () => header.classList.toggle("is-scrolled", scrollY > 24);
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // Sections drift up into view.
  if (!reduceMotion && "IntersectionObserver" in window) {
    const targets = document.querySelectorAll(".section h2, .section-lede, .flow, .steps li, .level, .feature, .ipad, .faq details, .closing > .wrap");
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-in");
        io.unobserve(entry.target);
      }
    }, { rootMargin: "0px 0px -8% 0px" });
    targets.forEach((el) => {
      el.classList.add("reveal");
      // Stagger siblings in a grid a little.
      const index = Array.prototype.indexOf.call(el.parentElement.children, el);
      el.style.transitionDelay = `${Math.min(index, 5) * 70}ms`;
      io.observe(el);
    });
  }

  // The black hole: ads spiral in, stretch and vanish over the horizon.
  const stage = document.querySelector("[data-stage]");
  if (!stage || reduceMotion) return;
  const canvas = stage.querySelector("canvas");
  const hole = stage.querySelector(".stage-hole");
  const ctx = canvas.getContext("2d");
  const counter = document.querySelector("[data-counter]");
  const countEl = document.querySelector("[data-count]");
  const countLabel = document.querySelector("[data-count-label]");

  // Where the hole sits in hole.webp (2000 × 1286): centre, and the shadow's radius.
  const IMG_W = 2000, IMG_H = 1286, CX = 0.5, CY = 0.505, SHADOW = 166;
  const TILT = 0.26; // the disk is seen from just above, so orbits are flat ellipses

  const LABELS = ["AD", "Ad", "Sponsored", "tracker.js", "pixel", "pop-up", "banner", "🍪 cookies", "Promoted", "analytics", "AD", "beacon"];
  let W = 0, H = 0, dpr = 1, cx = 0, cy = 0, rs = 1;
  let ads = [], rings = [], swallowed = 0, spawnTimer = 0.4, last = 0, running = false, visible = true;

  function resize() {
    const rect = stage.getBoundingClientRect();
    W = rect.width; H = rect.height;
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const scale = Math.max(W / IMG_W, H / IMG_H); // object-fit: cover
    cx = W / 2 + (CX - 0.5) * IMG_W * scale;
    cy = H / 2 + (CY - 0.5) * IMG_H * scale;
    rs = SHADOW * scale;
  }

  function spawn(x, y) {
    const label = LABELS[(Math.random() * LABELS.length) | 0];
    let a, r, lift;
    if (x === undefined) {
      a = Math.random() * Math.PI * 2;
      r = Math.max(W / rs * 0.55, 4) * (0.8 + Math.random() * 0.4);
      lift = (Math.random() - 0.5) * H * 0.7;
    } else {
      const dx = (x - cx) / rs, dy = (y - cy) / (rs * TILT);
      a = Math.atan2(dy, dx);
      r = Math.max(1.6, Math.min(Math.hypot(dx, (y - cy) / rs), 12));
      lift = y - (cy + Math.sin(a) * r * rs * TILT);
    }
    ads.push({
      label, a, r, lift,
      speed: 0.8 + Math.random() * 0.5,
      size: 0.8 + Math.random() * 0.45,
      wobble: Math.random() * Math.PI * 2,
      age: 0,
    });
  }

  function swallow() {
    swallowed += 1;
    rings.push({ t: 0 });
    if (counter.hidden) counter.hidden = false;
    countEl.textContent = swallowed.toLocaleString();
    countLabel.textContent = swallowed === 1 ? "ad" : "ads";
    countEl.classList.remove("bump");
    void countEl.offsetWidth;
    countEl.classList.add("bump");
    hole.animate(
      [{ filter: "brightness(1)" }, { filter: "brightness(1.28) saturate(1.15)" }, { filter: "brightness(1)" }],
      { duration: 700, easing: "cubic-bezier(.22,1,.36,1)" }
    );
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawAd(ad) {
    const r = ad.r;
    const x = cx + Math.cos(ad.a) * r * rs;
    const y = cy + Math.sin(ad.a) * r * rs * TILT + ad.lift;
    // Near the hole: shrink, stretch along the orbit, heat up and fade.
    const near = Math.max(0, Math.min(1, (2.4 - r) / 1.4)); // 0 far, 1 at the horizon
    const depth = 0.85 + 0.15 * Math.sin(ad.a); // far side of the disk is a little smaller
    const s = ad.size * depth * (1 - near * 0.75) * Math.min(1, ad.age * 2.5);
    const stretch = 1 + near * 2.6;
    const alpha = Math.min(1, ad.age * 2) * (1 - near * near) * (0.75 + 0.25 * depth);
    if (alpha <= 0.01 || s <= 0.02) return;

    // Direction of travel, for the stretch.
    // The stretch looks the same either way round, so keep the label upright.
    const vx = -Math.sin(ad.a) * rs, vy = Math.cos(ad.a) * rs * TILT;
    let travel = Math.atan2(vy, vx);
    if (travel > Math.PI / 2) travel -= Math.PI;
    if (travel < -Math.PI / 2) travel += Math.PI;
    const angle = travel * near + Math.sin(ad.wobble + ad.age * 2) * 0.12 * (1 - near);

    ctx.save();
    // On the far side of the disk, the hole's shadow hides it.
    if (Math.sin(ad.a) < 0) {
      ctx.beginPath();
      ctx.rect(0, 0, W, H);
      ctx.arc(cx, cy, rs * 1.03, 0, Math.PI * 2);
      ctx.clip("evenodd");
    }
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(s * stretch, s / Math.sqrt(stretch));
    ctx.globalAlpha = alpha;

    ctx.font = "600 12px -apple-system, BlinkMacSystemFont, 'Inter', system-ui, sans-serif";
    const tw = ctx.measureText(ad.label).width;
    const w = tw + 22, h = 24;
    // Cool white far away, molten gold close in.
    const warm = near;
    const fill = `rgb(${255}, ${Math.round(252 - warm * 70)}, ${Math.round(246 - warm * 170)})`;
    ctx.shadowColor = `rgba(255, ${Math.round(170 + 40 * (1 - warm))}, 80, ${0.35 + warm * 0.5})`;
    ctx.shadowBlur = 10 + warm * 18;
    roundRect(-w / 2, -h / 2, w, h, 7);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = `rgba(26, 18, 0, ${0.88 - warm * 0.4})`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(ad.label, 0, 0.5);
    ctx.restore();
  }

  function drawRing(ring) {
    const p = ring.t / 0.9;
    const rx = rs * (1.05 + p * 0.9), ry = rx * 0.92;
    ctx.save();
    ctx.globalAlpha = (1 - p) * 0.55;
    ctx.strokeStyle = "rgb(255, 214, 140)";
    ctx.lineWidth = 2 * (1 - p) + 0.5;
    ctx.shadowColor = "rgba(255, 170, 70, 0.9)";
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;

    spawnTimer -= dt;
    const maxAds = W < 600 ? 5 : 9;
    if (spawnTimer <= 0 && ads.length < maxAds) {
      spawn();
      spawnTimer = 0.9 + Math.random() * 1.1;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    for (const ad of ads) {
      ad.age += dt;
      ad.a += (2.1 / Math.pow(ad.r, 1.5)) * dt * ad.speed;
      ad.r -= (0.28 + 1.1 / ad.r) * dt * ad.speed;
      ad.lift *= Math.exp(-dt * (0.55 + 1.6 / ad.r));
    }
    // Ads behind the hole first, so the near side passes in front.
    ads.sort((p, q) => Math.sin(p.a) - Math.sin(q.a));
    for (const ad of ads) drawAd(ad);

    const before = ads.length;
    ads = ads.filter((ad) => ad.r > 1);
    for (let i = ads.length; i < before; i++) swallow();

    for (const ring of rings) { ring.t += dt; drawRing(ring); }
    rings = rings.filter((ring) => ring.t < 0.9);

    requestAnimationFrame(frame);
  }

  function setRunning(on) {
    if (on === running) return;
    running = on;
    if (on) { last = performance.now(); requestAnimationFrame(frame); }
  }
  const update = () => setRunning(visible && !document.hidden);

  stage.addEventListener("pointerdown", (event) => {
    const rect = stage.getBoundingClientRect();
    const x = event.clientX - rect.left, y = event.clientY - rect.top;
    const burst = 3 + ((Math.random() * 3) | 0);
    for (let i = 0; i < burst; i++) spawn(x + (Math.random() - 0.5) * 50, y + (Math.random() - 0.5) * 34);
    stage.classList.add("is-fed");
  });

  new ResizeObserver(resize).observe(stage);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update(); }).observe(stage);
  document.addEventListener("visibilitychange", update);
  resize();
  update();
})();
