(() => {
  "use strict";

  const canvas = document.getElementById("sky");
  const ctx = canvas.getContext("2d", { alpha: true });
  const intro = document.getElementById("intro");
  const igniteButton = document.getElementById("ignite");
  const wish = document.getElementById("wish");
  const greeting = document.getElementById("greeting");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const coarsePointer = window.matchMedia("(pointer: coarse)").matches;

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const random = (min, max) => min + Math.random() * (max - min);
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeOutBack = (t) => {
    const c1 = 1.22;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  };

  const palettes = [
    [344, 18, 43],
    [42, 28, 355],
    [190, 208, 48],
    [322, 48, 30],
    [268, 340, 45],
  ];

  let width = window.innerWidth;
  let height = window.innerHeight;
  let mobileMode = width < 700 || coarsePointer;
  let dpr = Math.min(window.devicePixelRatio || 1, mobileMode ? 1.25 : 2);
  let stars = [];
  let rockets = [];
  let sparks = [];
  let glitters = [];
  let greetings = [];
  let meteors = [];
  let started = false;
  let lastTime = performance.now();
  let lastAutoLaunch = performance.now();
  let nextAutoDelay = 2200;
  let lastGreetingAt = -Infinity;
  let meteorAt = performance.now() + random(3800, 7200);

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    mobileMode = width < 700 || coarsePointer;
    dpr = Math.min(window.devicePixelRatio || 1, mobileMode ? 1.25 : 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    createStars();
  }

  function createStars() {
    const count = mobileMode
      ? Math.floor(clamp((width * height) / 5600, 72, 135))
      : Math.floor(clamp((width * height) / 4300, 120, 310));
    stars = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height * 0.86,
      radius: random(0.35, Math.random() > 0.94 ? 1.55 : 1.05),
      alpha: random(0.18, 0.86),
      phase: random(0, Math.PI * 2),
      speed: random(0.0008, 0.0025),
      tint: Math.random(),
    }));
  }

  class Rocket {
    constructor(targetX, targetY, carriesGreeting = false) {
      this.startX = clamp(targetX + random(-width * 0.16, width * 0.16), 24, width - 24);
      this.startY = height + 18;
      this.targetX = clamp(targetX, 36, width - 36);
      this.targetY = clamp(targetY, height * 0.14, height * 0.72);
      this.x = this.startX;
      this.y = this.startY;
      this.duration = random(620, 920);
      this.age = 0;
      this.trail = [];
      this.palette = palettes[Math.floor(Math.random() * palettes.length)];
      this.carriesGreeting = carriesGreeting;
      this.dead = false;
    }

    update(dt) {
      this.age += dt;
      const progress = clamp(this.age / this.duration, 0, 1);
      const eased = easeOutCubic(progress);
      this.x = this.startX + (this.targetX - this.startX) * eased;
      this.y = this.startY + (this.targetY - this.startY) * eased;
      this.trail.unshift({ x: this.x, y: this.y, alpha: 1 });
      this.trail = this.trail.slice(0, 18);
      this.trail.forEach((point, index) => {
        point.alpha = 1 - index / this.trail.length;
      });

      if (progress >= 1) {
        this.dead = true;
        burst(this.x, this.y, this.palette, this.carriesGreeting);
      }
    }

    draw() {
      if (this.trail.length > 1) {
        ctx.beginPath();
        ctx.moveTo(this.trail[0].x, this.trail[0].y);
        for (let i = 1; i < this.trail.length; i += 1) {
          ctx.lineTo(this.trail[i].x, this.trail[i].y);
        }
        ctx.strokeStyle = `hsla(${this.palette[0]}, 100%, 82%, 0.48)`;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      ctx.save();
      ctx.shadowBlur = mobileMode ? 7 : 16;
      ctx.shadowColor = `hsl(${this.palette[0]}, 100%, 70%)`;
      ctx.fillStyle = "rgba(255,255,245,0.96)";
      ctx.beginPath();
      ctx.arc(this.x, this.y, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  class Spark {
    constructor(x, y, angle, speed, hue, options = {}) {
      this.x = x;
      this.y = y;
      this.vx = Math.cos(angle) * speed;
      this.vy = Math.sin(angle) * speed;
      this.hue = hue;
      this.light = options.light || random(60, 78);
      this.alpha = 1;
      this.decay = options.decay || random(0.0105, 0.0165);
      this.drag = options.drag || random(0.976, 0.988);
      this.gravity = options.gravity ?? random(0.026, 0.048);
      this.size = options.size || random(0.85, 1.8);
      this.twinkle = Math.random() > 0.7;
      this.trail = [];
      this.trailLength = options.trailLength || Math.floor(random(mobileMode ? 3 : 4, mobileMode ? 6 : 10));
      this.dead = false;
    }

    update(step) {
      this.trail.unshift({ x: this.x, y: this.y });
      this.trail = this.trail.slice(0, this.trailLength);
      this.vx *= Math.pow(this.drag, step);
      this.vy = this.vy * Math.pow(this.drag, step) + this.gravity * step;
      this.x += this.vx * step;
      this.y += this.vy * step;
      this.alpha -= this.decay * step;
      this.dead = this.alpha <= 0;
    }

    draw(now) {
      const flicker = this.twinkle ? 0.68 + Math.sin(now * 0.022 + this.x) * 0.32 : 1;
      const alpha = Math.max(0, this.alpha * flicker);

      if (this.trail.length > 1) {
        ctx.beginPath();
        ctx.moveTo(this.x, this.y);
        for (const point of this.trail) ctx.lineTo(point.x, point.y);
        ctx.strokeStyle = `hsla(${this.hue}, 100%, ${this.light}%, ${alpha * 0.28})`;
        ctx.lineWidth = Math.max(0.5, this.size * 0.66);
        ctx.stroke();
      }

      ctx.fillStyle = `hsla(${this.hue}, 100%, ${this.light}%, ${alpha})`;
      if (mobileMode) {
        ctx.shadowBlur = 0;
      } else {
        ctx.shadowBlur = this.size > 1.2 ? 8 : 4;
        ctx.shadowColor = `hsla(${this.hue}, 100%, 70%, ${alpha})`;
      }
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  class Glitter {
    constructor(x, y, hue) {
      this.x = x + random(-8, 8);
      this.y = y + random(-8, 8);
      this.vx = random(-1.15, 1.15);
      this.vy = random(-1.4, 1.1);
      this.hue = hue + random(-14, 14);
      this.alpha = random(0.6, 1);
      this.decay = random(0.022, 0.045);
      this.dead = false;
    }

    update(step) {
      this.x += this.vx * step;
      this.y += this.vy * step;
      this.vy += 0.035 * step;
      this.alpha -= this.decay * step;
      this.dead = this.alpha <= 0;
    }

    draw(now) {
      if (Math.sin(now * 0.035 + this.x * 0.3) < -0.35) return;
      ctx.fillStyle = `hsla(${this.hue}, 100%, 82%, ${Math.max(0, this.alpha)})`;
      ctx.fillRect(this.x, this.y, 1.2, 1.2);
    }
  }

  class Meteor {
    constructor() {
      this.x = random(width * 0.34, width * 0.9);
      this.y = random(height * 0.08, height * 0.3);
      this.speed = random(8, 13);
      this.length = random(55, 110);
      this.alpha = 0;
      this.age = 0;
      this.dead = false;
    }

    update(step) {
      this.age += step;
      this.x -= this.speed * step;
      this.y += this.speed * 0.48 * step;
      this.alpha = Math.sin(Math.min(1, this.age / 48) * Math.PI);
      this.dead = this.age > 48;
    }

    draw() {
      const lengthX = this.length;
      const lengthY = this.length * 0.48;
      const gradient = ctx.createLinearGradient(this.x, this.y, this.x + lengthX, this.y - lengthY);
      gradient.addColorStop(0, `rgba(255,255,255,${this.alpha})`);
      gradient.addColorStop(0.18, `rgba(255,218,164,${this.alpha * 0.52})`);
      gradient.addColorStop(1, "rgba(255,255,255,0)");
      ctx.strokeStyle = gradient;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(this.x, this.y);
      ctx.lineTo(this.x + lengthX, this.y - lengthY);
      ctx.stroke();
    }
  }

  class GreetingParticles {
    constructor(originX, originY) {
      this.originX = originX;
      this.originY = originY;
      this.createdAt = performance.now();
      const sampled = sampleGreeting(originX, originY);
      this.particles = sampled.particles;
      this.layout = sampled.layout;
      this.scattered = false;
      this.dead = false;
    }

    update(now, step) {
      const elapsed = now - this.createdAt;

      if (elapsed < 1350) {
        for (const particle of this.particles) {
          const progress = clamp((elapsed - particle.delay) / 880, 0, 1);
          const eased = easeOutBack(progress);
          const arc = Math.sin(progress * Math.PI) * particle.arc;
          particle.x = particle.sx + (particle.tx - particle.sx) * eased + arc;
          particle.y = particle.sy + (particle.ty - particle.sy) * eased - Math.abs(arc) * 0.28;
          particle.alpha = clamp(progress * 1.3, 0, 1);
        }
        return;
      }

      if (elapsed < 3900) {
        for (const particle of this.particles) {
          particle.x = particle.tx + Math.sin(now * 0.006 + particle.phase) * 0.65;
          particle.y = particle.ty + Math.cos(now * 0.005 + particle.phase) * 0.45;
          particle.alpha = 0.82 + Math.sin(now * 0.012 + particle.phase) * 0.18;
        }
        return;
      }

      if (!this.scattered) {
        this.scattered = true;
        const centerX = width / 2;
        const centerY = this.layout.centerY;
        for (const particle of this.particles) {
          const dx = particle.tx - centerX;
          const dy = particle.ty - centerY;
          const distance = Math.max(1, Math.hypot(dx, dy));
          const speed = random(1.4, 4.4);
          particle.x = particle.tx;
          particle.y = particle.ty;
          particle.vx = (dx / distance) * speed + random(-0.85, 0.85);
          particle.vy = (dy / distance) * speed + random(-1.6, 0.35);
        }
      }

      const fade = clamp(1 - (elapsed - 3900) / 1900, 0, 1);
      for (const particle of this.particles) {
        particle.vx *= Math.pow(0.986, step);
        particle.vy = particle.vy * Math.pow(0.988, step) + 0.025 * step;
        particle.x += particle.vx * step;
        particle.y += particle.vy * step;
        particle.alpha = fade;
      }
      this.dead = fade <= 0;
    }

    draw(now) {
      const elapsed = now - this.createdAt;
      if (elapsed > 620 && elapsed < 4150) {
        const appear = clamp((elapsed - 620) / 620, 0, 1);
        const disappear = elapsed < 3700 ? 1 : clamp(1 - (elapsed - 3700) / 450, 0, 1);
        const textAlpha = appear * disappear;

        ctx.save();
        ctx.globalAlpha = textAlpha * 0.82;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `900 ${this.layout.fontSize}px "STKaiti", "KaiTi", "Microsoft YaHei", serif`;
        ctx.lineJoin = "round";
        ctx.lineWidth = Math.max(1.2, this.layout.fontSize * 0.018);
        ctx.strokeStyle = "rgba(255, 248, 225, 0.72)";
        ctx.shadowBlur = mobileMode ? 14 : 26;
        ctx.shadowColor = "rgba(255, 187, 126, 0.78)";
        const textGradient = ctx.createLinearGradient(width * 0.08, 0, width * 0.92, 0);
        textGradient.addColorStop(0, "#ff789f");
        textGradient.addColorStop(0.5, "#ffe3a0");
        textGradient.addColorStop(1, "#7eeaf0");
        ctx.fillStyle = textGradient;
        this.layout.lines.forEach((line, index) => {
          const y = this.layout.firstY + index * this.layout.lineHeight;
          ctx.strokeText(line, width / 2, y);
          ctx.fillText(line, width / 2, y);
        });
        ctx.restore();
      }

      for (const particle of this.particles) {
        if (particle.alpha <= 0) continue;
        const flash = Math.sin(now * 0.018 + particle.phase) > 0.82 ? 1 : 0.8;
        const alpha = particle.alpha * flash;
        ctx.fillStyle = `hsla(${particle.hue}, 100%, ${particle.light}%, ${alpha})`;
        if (mobileMode) {
          ctx.shadowBlur = 0;
        } else {
          ctx.shadowBlur = particle.alpha > 0.75 ? 9 : 4;
          ctx.shadowColor = `hsla(${particle.hue}, 100%, 70%, ${alpha})`;
        }
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function sampleGreeting(originX, originY) {
    const offscreen = document.createElement("canvas");
    offscreen.width = width;
    offscreen.height = height;
    const offCtx = offscreen.getContext("2d", { willReadFrequently: true });
    const isMobile = width < 620;
    const lines = isMobile ? ["祝粥粥", "七夕节快乐"] : ["祝粥粥七夕节快乐"];
    const maxTextWidth = width * (isMobile ? 0.94 : 0.92);
    let fontSize = isMobile ? Math.min(82, width * 0.195) : Math.min(128, width * 0.105);

    offCtx.textAlign = "center";
    offCtx.textBaseline = "middle";
    offCtx.font = `900 ${fontSize}px "STKaiti", "KaiTi", "Microsoft YaHei", serif`;

    while (Math.max(...lines.map((line) => offCtx.measureText(line).width)) > maxTextWidth && fontSize > 42) {
      fontSize -= 2;
      offCtx.font = `900 ${fontSize}px "STKaiti", "KaiTi", "Microsoft YaHei", serif`;
    }

    const centerY = height * (isMobile ? 0.43 : 0.44);
    const lineHeight = fontSize * 1.18;
    const firstY = centerY - ((lines.length - 1) * lineHeight) / 2;
    offCtx.fillStyle = "#fff";
    lines.forEach((line, index) => offCtx.fillText(line, width / 2, firstY + index * lineHeight));

    const pixels = offCtx.getImageData(0, 0, width, height).data;
    const gap = reduceMotion ? 7 : mobileMode ? 6 : 4;
    const particles = [];

    for (let y = Math.max(0, Math.floor(centerY - lineHeight * lines.length)); y < Math.min(height, centerY + lineHeight * lines.length); y += gap) {
      for (let x = 0; x < width; x += gap) {
        if (pixels[(y * width + x) * 4 + 3] < 100) continue;
        const ratio = x / width;
        const hue = ratio < 0.34 ? random(338, 352) : ratio < 0.68 ? random(35, 48) : random(184, 198);
        particles.push({
          sx: originX + random(-8, 8),
          sy: originY + random(-8, 8),
          tx: x + random(-0.7, 0.7),
          ty: y + random(-0.7, 0.7),
          x: originX,
          y: originY,
          vx: 0,
          vy: 0,
          delay: random(0, 360),
          arc: random(-24, 24),
          phase: random(0, Math.PI * 2),
          hue,
          light: random(66, 84),
          size: random(mobileMode ? 1.25 : 1.05, mobileMode ? 2.05 : 1.9),
          alpha: 0,
        });
      }
    }

    return {
      particles,
      layout: { lines, fontSize, centerY, lineHeight, firstY },
    };
  }

  function burst(x, y, palette, carriesGreeting) {
    const hue = palette[0];
    const petalCount = reduceMotion ? 48 : mobileMode ? 66 : 132;
    const petals = Math.floor(random(5, 8));

    for (let index = 0; index < petalCount; index += 1) {
      const angle = (index / petalCount) * Math.PI * 2 + random(-0.025, 0.025);
      const petalShape = 0.82 + 0.2 * Math.sin(angle * petals);
      const speed = random(2.15, 5.35) * petalShape;
      const color = Math.random() > 0.72 ? palette[1] : hue + random(-8, 8);
      sparks.push(new Spark(x, y, angle, speed, color, {
        decay: random(0.009, 0.014),
        gravity: random(0.025, 0.043),
        trailLength: Math.floor(random(mobileMode ? 4 : 6, mobileMode ? 8 : 12)),
      }));
    }

    const innerCount = reduceMotion ? 16 : mobileMode ? 26 : 42;
    for (let index = 0; index < innerCount; index += 1) {
      const angle = (index / innerCount) * Math.PI * 2;
      sparks.push(new Spark(x, y, angle, random(1.15, 2.25), palette[2], {
        decay: random(0.017, 0.025),
        gravity: 0.018,
        size: random(0.75, 1.35),
      }));
    }

    const glitterCount = reduceMotion ? 12 : mobileMode ? 22 : 46;
    for (let index = 0; index < glitterCount; index += 1) {
      glitters.push(new Glitter(x, y, Math.random() > 0.45 ? hue : palette[1]));
    }

    const sparkLimit = mobileMode ? 360 : 1100;
    const glitterLimit = mobileMode ? 110 : 320;
    if (sparks.length > sparkLimit) sparks.splice(0, sparks.length - sparkLimit);
    if (glitters.length > glitterLimit) glitters.splice(0, glitters.length - glitterLimit);

    if (carriesGreeting) {
      greetings.push(new GreetingParticles(x, y));
      greeting.setAttribute("aria-live", "assertive");
      window.setTimeout(() => wish.classList.add("visible"), 5000);
    }
  }

  function launch(targetX, targetY, carriesGreeting = false) {
    rockets.push(new Rocket(targetX, targetY, carriesGreeting));
  }

  function begin(targetX = width / 2, targetY = height * 0.36) {
    if (!started) {
      started = true;
      document.body.classList.add("started");
      intro.setAttribute("aria-hidden", "true");
      window.setTimeout(() => { intro.hidden = true; }, 1000);
    }

    const now = performance.now();
    const shouldCarryGreeting = now - lastGreetingAt > 5900;
    if (shouldCarryGreeting) lastGreetingAt = now;
    launch(targetX, targetY, shouldCarryGreeting);

    window.setTimeout(() => {
      launch(clamp(targetX - random(100, 190), 54, width - 54), clamp(targetY + random(-50, 70), height * 0.16, height * 0.65));
    }, mobileMode ? 240 : 180);
    if (!mobileMode) {
      window.setTimeout(() => {
        launch(clamp(targetX + random(100, 190), 54, width - 54), clamp(targetY + random(-50, 70), height * 0.16, height * 0.65));
      }, 360);
    }
  }

  function drawStars(now) {
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    for (const star of stars) {
      const pulse = 0.64 + Math.sin(now * star.speed + star.phase) * 0.36;
      const alpha = star.alpha * pulse;
      ctx.fillStyle = star.tint > 0.82
        ? `rgba(255, 220, 178, ${alpha})`
        : star.tint < 0.12
          ? `rgba(172, 232, 255, ${alpha})`
          : `rgba(255, 255, 246, ${alpha})`;
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
      ctx.fill();

      if (star.radius > 1.28 && alpha > 0.58) {
        ctx.strokeStyle = `rgba(255,255,245,${alpha * 0.35})`;
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.moveTo(star.x - 3, star.y);
        ctx.lineTo(star.x + 3, star.y);
        ctx.moveTo(star.x, star.y - 3);
        ctx.lineTo(star.x, star.y + 3);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function updateAndDraw(collection, now, step) {
    for (let index = collection.length - 1; index >= 0; index -= 1) {
      const item = collection[index];
      item.update(item instanceof Rocket ? step * 16.667 : item instanceof GreetingParticles ? now : step, item instanceof GreetingParticles ? step : undefined);
      item.draw(now);
      if (item.dead) collection.splice(index, 1);
    }
  }

  function animate(now) {
    const delta = Math.min(34, now - lastTime);
    const step = delta / 16.667;
    lastTime = now;
    ctx.clearRect(0, 0, width, height);
    ctx.shadowBlur = 0;
    drawStars(now);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    updateAndDraw(meteors, now, step);
    updateAndDraw(rockets, now, step);
    updateAndDraw(sparks, now, step);
    updateAndDraw(glitters, now, step);
    updateAndDraw(greetings, now, step);
    ctx.restore();
    ctx.shadowBlur = 0;

    if (!reduceMotion && !mobileMode && now > meteorAt) {
      meteors.push(new Meteor());
      meteorAt = now + random(5200, 9800);
    }

    if (started && !reduceMotion && now - lastAutoLaunch > nextAutoDelay && rockets.length < (mobileMode ? 2 : 3) && greetings.length === 0) {
      launch(random(width * 0.16, width * 0.84), random(height * 0.2, height * 0.56), false);
      lastAutoLaunch = now;
      nextAutoDelay = mobileMode ? random(2800, 4300) : random(1700, 3100);
    }

    requestAnimationFrame(animate);
  }

  igniteButton.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    event.stopPropagation();
    begin(width / 2, height * 0.34);
  });

  window.addEventListener("pointerdown", (event) => {
    if (event.target.closest("button")) return;
    begin(event.clientX, event.clientY);
  });

  window.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    begin(width / 2, height * 0.36);
  });

  window.addEventListener("resize", resize, { passive: true });

  resize();
  requestAnimationFrame(animate);
})();
