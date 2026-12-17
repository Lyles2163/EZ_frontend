/**
 * 星海精灵球收放系统：契合蓝发小鲸鱼女仆画风的精灵球渲染、收入/释放动效、自由拖拽与右键/双击唤回。
 *
 * PetSprite 由 sprite.js 定义，本文件只往原型上挂方法，必须在其后加载。
 * 四态状态机（capsuleState）：'free' | 'capturing' | 'captured' | 'releasing'。
 * 仅在浏览器嵌入模式（IS_BROWSER_MODE）启用；桌面 Helper 窗口保持原有行为。
 * @module dsh-pet/runtime/electron-helper/sprite-capsule
 */
'use strict';

const CAPSULE_EDGE_PAD = 14;
const CAPSULE_DRAG_THRESHOLD = 4;
const CAPSULE_TOUCH_DRAG_THRESHOLD = 8;
const CAPSULE_DOUBLE_TAP_MS = 360;

function currentCapsuleSize() {
  return typeof getCapsuleSizePx === 'function' ? getCapsuleSizePx() : 58;
}

const CAPSULE_SVG_MARKUP =
  '<svg class="pet-capsule-svg" viewBox="0 0 64 64" aria-hidden="true">' +
  '<defs>' +
  '<radialGradient id="ezCapTopGrad" cx="34%" cy="24%" r="74%">' +
  '<stop offset="0%" stop-color="#9fd0ff"/>' +
  '<stop offset="46%" stop-color="#4a7fe6"/>' +
  '<stop offset="86%" stop-color="#274ca6"/>' +
  '<stop offset="100%" stop-color="#1c357a"/>' +
  '</radialGradient>' +
  '<radialGradient id="ezCapBotGrad" cx="42%" cy="68%" r="68%">' +
  '<stop offset="0%" stop-color="#ffffff"/>' +
  '<stop offset="62%" stop-color="#eef4ff"/>' +
  '<stop offset="100%" stop-color="#cedcf5"/>' +
  '</radialGradient>' +
  '<linearGradient id="ezCapGoldGrad" x1="0%" y1="0%" x2="100%" y2="100%">' +
  '<stop offset="0%" stop-color="#fef3b0"/>' +
  '<stop offset="55%" stop-color="#f3c86a"/>' +
  '<stop offset="100%" stop-color="#d4973c"/>' +
  '</linearGradient>' +
  '<radialGradient id="ezCapGemGrad" cx="35%" cy="32%" r="68%">' +
  '<stop offset="0%" stop-color="#ffffff"/>' +
  '<stop offset="48%" stop-color="#baf6ff"/>' +
  '<stop offset="100%" stop-color="#38bdf8"/>' +
  '</radialGradient>' +
  '<radialGradient id="ezCapCoreGrad" cx="50%" cy="50%" r="50%">' +
  '<stop offset="0%" stop-color="#ffffff"/>' +
  '<stop offset="45%" stop-color="#a5f3fc"/>' +
  '<stop offset="78%" stop-color="#60a5fa" stop-opacity="0.72"/>' +
  '<stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/>' +
  '</radialGradient>' +
  '<clipPath id="ezCapClipTop"><rect x="0" y="0" width="64" height="32"/></clipPath>' +
  '<clipPath id="ezCapClipBot"><rect x="0" y="32" width="64" height="32"/></clipPath>' +
  '</defs>' +
  '<g class="capsule-inner-core">' +
  '<circle cx="32" cy="32" r="23" fill="url(#ezCapCoreGrad)"/>' +
  '</g>' +
  '<g class="capsule-bottom">' +
  '<g clip-path="url(#ezCapClipBot)">' +
  '<circle cx="32" cy="32" r="24" fill="url(#ezCapBotGrad)"/>' +
  '<path d="M9 36 C16 49 48 49 55 36 C51 50 13 50 9 36 Z" fill="rgba(40,79,168,0.14)"/>' +
  '<rect x="7" y="31.2" width="50" height="3.6" fill="#1b2342"/>' +
  '<circle cx="32" cy="32" r="24" fill="none" stroke="#1b2342" stroke-width="2.6"/>' +
  '</g>' +
  '<line x1="8" y1="32" x2="56" y2="32" stroke="#1b2342" stroke-width="2.1"/>' +
  '</g>' +
  '<g class="capsule-top">' +
  '<g clip-path="url(#ezCapClipTop)">' +
  '<circle cx="32" cy="32" r="24" fill="url(#ezCapTopGrad)"/>' +
  '<path d="M8 27.2 Q16 24.4 24 27.2 T40 27.2 T56 27.2 L56 32 L8 32 Z" fill="rgba(224,242,254,0.28)"/>' +
  '<path d="M16 21 C18 14 25 10.5 31 11.5 C25.5 14 21 17.5 19.5 22.5 Z" fill="rgba(255,255,255,0.74)"/>' +
  '<circle cx="15.2" cy="24.2" r="1.8" fill="rgba(255,255,255,0.68)"/>' +
  '<path d="M44 15.2 L45.3 18.4 L48.5 19.7 L45.3 21 L44 24.2 L42.7 21 L39.5 19.7 L42.7 18.4 Z" fill="#fef08a" opacity="0.94"/>' +
  '<circle cx="49.5" cy="15.3" r="1.15" fill="#e0f2fe" opacity="0.9"/>' +
  '<rect x="7" y="29.2" width="50" height="3.6" fill="#1b2342"/>' +
  '<circle cx="32" cy="32" r="24" fill="none" stroke="#1b2342" stroke-width="2.6"/>' +
  '</g>' +
  '<line x1="8" y1="32" x2="56" y2="32" stroke="#1b2342" stroke-width="2.1"/>' +
  '</g>' +
  '<g class="capsule-clasp">' +
  '<circle cx="32" cy="32" r="8.2" fill="#1b2342"/>' +
  '<circle cx="32" cy="32" r="6.1" fill="url(#ezCapGoldGrad)"/>' +
  '<circle class="capsule-gem" cx="32" cy="32" r="4.1" fill="url(#ezCapGemGrad)"/>' +
  '<circle cx="30.6" cy="30.6" r="1.25" fill="#ffffff" opacity="0.94"/>' +
  '</g>' +
  '</svg>';

const CAPSULE_PARTICLE_COLORS = ['#7dd3fc', '#ffffff', '#93c5fd', '#fef08a', '#c4b5fd'];

function clampCapsuleCenter(cx, cy) {
  const half = currentCapsuleSize() / 2;
  const minX = half + CAPSULE_EDGE_PAD;
  const maxX = Math.max(minX, VIEW.w - half - CAPSULE_EDGE_PAD);
  const minY = half + CAPSULE_EDGE_PAD;
  const maxY = Math.max(minY, VIEW.h - half - CAPSULE_EDGE_PAD);
  return {
    x: Math.round(Math.min(maxX, Math.max(minX, cx))),
    y: Math.round(Math.min(maxY, Math.max(minY, cy))),
  };
}

function readSavedCapsuleRatio() {
  try {
    const raw = localStorage.getItem(PET_CAPSULE_POS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      Number.isFinite(parsed.rx) &&
      Number.isFinite(parsed.ry) &&
      parsed.rx >= 0 &&
      parsed.rx <= 1 &&
      parsed.ry >= 0 &&
      parsed.ry <= 1
    ) {
      return { rx: parsed.rx, ry: parsed.ry };
    }
  } catch {
    /* 忽略损坏数据 */
  }
  return null;
}

function writeSavedCapsuleRatio(cx, cy) {
  if (!(VIEW.w > 0) || !(VIEW.h > 0)) return;
  try {
    localStorage.setItem(
      PET_CAPSULE_POS_STORAGE_KEY,
      JSON.stringify({
        rx: Math.min(1, Math.max(0, cx / VIEW.w)),
        ry: Math.min(1, Math.max(0, cy / VIEW.h)),
      }),
    );
  } catch {
    /* 忽略存储受限 */
  }
}

function clearSavedCapsuleRatio() {
  try {
    localStorage.removeItem(PET_CAPSULE_POS_STORAGE_KEY);
  } catch {
    /* 忽略 */
  }
}

function prefersReducedCapsuleMotion() {
  try {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

Object.assign(PetSprite.prototype, {
  /** 桌宠当前是否处于精灵球流程或休眠态（用于阻断随机漫游、气泡与本体快捷键）。 */
  isPetDormant() {
    return this.capsuleState !== 'free';
  },

  initCapsule() {
    this.capsuleState = 'free';
    this.captured = false;
    this.capsuleAnimating = false;
    this.capsuleToken = 0;
    this.capsuleTimers = [];
    this.capsuleFxNodes = [];
    this.ballPos = null;
    this.ballDrag = {
      active: false,
      dragging: false,
      isTouch: false,
      isSyntheticTouch: false,
      pointerId: null,
      sx: 0,
      sy: 0,
      bx: 0,
      by: 0,
      lastX: 0,
      raf: null,
      targetX: 0,
      targetY: 0,
      tilt: 0,
    };
    this.ballJustDragged = false;
    this.ballLastTapAt = 0;
    this.ballTipFlashTimer = null;
    this.ballEl = null;
    this.ballBodyEl = null;
    this.ballTipEl = null;

    if (!IS_BROWSER_MODE) return;

    const el = document.createElement('div');
    el.className = 'pet-capsule';
    el.style.setProperty('--capsule-size', currentCapsuleSize() + 'px');
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    el.setAttribute('aria-label', '星海精灵球（可拖动，双击或长按显示桌宠）');

    const body = document.createElement('div');
    body.className = 'pet-capsule-body';
    body.innerHTML = CAPSULE_SVG_MARKUP;

    const tip = document.createElement('div');
    tip.className = 'pet-capsule-tip';
    tip.textContent = isCoarseTouchEnvironment() ? '双击或长按显示桌宠' : '双击或右键显示桌宠';
    tip.setAttribute('aria-hidden', 'true');

    el.appendChild(body);
    el.appendChild(tip);
    rootEl.appendChild(el);

    this.ballEl = el;
    this.ballBodyEl = body;
    this.ballTipEl = tip;

    const sig = this.ac ? { signal: this.ac.signal } : undefined;
    el.addEventListener('pointerdown', (e) => this.onCapsulePointerDown(e), sig);
    el.addEventListener('pointermove', (e) => this.onCapsulePointerMove(e), sig);
    el.addEventListener('dblclick', (e) => this.onCapsuleDblClick(e), sig);
    el.addEventListener('contextmenu', (e) => this.onCapsuleContextMenu(e), sig);
    el.addEventListener('keydown', (e) => {
      if (this.capsuleState !== 'captured') return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.releaseFromCapsule();
      }
    }, sig);
    window.addEventListener('pointerup', (e) => this.onCapsulePointerUp(e), sig);
    window.addEventListener('pointercancel', (e) => this.onCapsulePointerUp(e), sig);
    el.addEventListener('lostpointercapture', (e) => this.onCapsulePointerUp(e), sig);
  },

  clearCapsuleTimers() {
    if (Array.isArray(this.capsuleTimers)) {
      for (const id of this.capsuleTimers) window.clearTimeout(id);
      this.capsuleTimers.length = 0;
    }
    if (Array.isArray(this.capsuleFxNodes)) {
      for (const n of this.capsuleFxNodes) n.remove();
      this.capsuleFxNodes.length = 0;
    }
  },

  scheduleCapsule(fn, ms, token) {
    const id = window.setTimeout(() => {
      if (this.capsuleToken !== token) return;
      fn();
    }, ms);
    this.capsuleTimers.push(id);
    return id;
  },

  /** 计算桌宠当前身体视觉中心（优先读取真实命中盒，避免透明留白偏移）。 */
  getPetVisualCenter() {
    if (this.hit) {
      const hr = this.hit.getBoundingClientRect();
      if (hr.width > 0 && hr.height > 0) {
        return {
          x: hr.left + hr.width / 2,
          y: hr.top + hr.height * 0.56,
        };
      }
    }
    return {
      x: this.pos.x + this.hitRect.x + this.hitRect.w / 2,
      y: this.pos.y + this.hitRect.y + this.hitRect.h * 0.56,
    };
  },

  /** 计算默认停靠角对应的精灵球落点（用于首次隐藏兜底或「回到初始位置」）。 */
  getDefaultCapsuleCenter() {
    const anchor = S.anchorPixel({
      corner: this.pet.position.corner,
      marginX: this.pet.position.marginX,
      marginY: this.pet.position.marginY,
      size: this.size,
      height: this.height,
      bottomPad: this.bottomPad,
      area: PRIMARY_AREA || { x: 0, y: 0, width: VIEW.w, height: VIEW.h },
    });
    return clampCapsuleCenter(
      anchor.x + this.hitRect.x + this.hitRect.w / 2,
      anchor.y + this.hitRect.y + this.hitRect.h * 0.62,
    );
  },

  placeCapsuleAt(cx, cy, persist) {
    const size = currentCapsuleSize();
    const half = size / 2;
    const pt = clampCapsuleCenter(cx, cy);
    this.ballPos = pt;
    if (this.ballEl) {
      this.ballEl.style.setProperty('--capsule-size', size + 'px');
      this.ballEl.style.left = Math.round(pt.x - half) + 'px';
      this.ballEl.style.top = Math.round(pt.y - half) + 'px';
      if (this.ballTipEl) {
        this.ballTipEl.classList.toggle('is-below', pt.y < size + 44);
      }
    }
    if (persist) writeSavedCapsuleRatio(pt.x, pt.y);
    return pt;
  },

  /** 窗口 resize 时保持精灵球按比例停靠在可视区内。 */
  repositionCapsule() {
    if (!IS_BROWSER_MODE || !this.ballEl || this.capsuleState === 'free') return;
    if (this.ballDrag && this.ballDrag.active) return;
    const saved = readSavedCapsuleRatio();
    if (saved) {
      this.placeCapsuleAt(saved.rx * VIEW.w, saved.ry * VIEW.h, false);
    } else if (this.ballPos) {
      this.placeCapsuleAt(this.ballPos.x, this.ballPos.y, false);
    } else {
      const def = this.getDefaultCapsuleCenter();
      this.placeCapsuleAt(def.x, def.y, false);
    }
    this.syncInputRegions();
  },

  /** 暂停桌宠本体视频解码并清掉活动浮层，收入期间零后台渲染开销。 */
  pausePetMedia() {
    this.stopThrow();
    this.stopDragFollow();
    this.stopMove();
    this.stopSquash();
    this.closeMenu();
    if (this.chatMount) {
      this.chatMount.close();
      this.chatMount = null;
    }
    this.closeTodo();
    this.hoverBody = false;
    this.setTip(false);
    this.workOn = false;
    this.whisperOn = false;
    this.bubbleOn = false;
    this.renderBubble();
    if (this.videoA) this.videoA.pause();
    if (this.videoB) this.videoB.pause();
    if (typeof this.stopCanvasLoop === 'function') this.stopCanvasLoop();
  },

  /** 释放后恢复视频播放与空闲动画链（兼容刷新直达精灵球后首次释放，直接拉起首个动画帧）。 */
  resumePetMedia(preloadOnly) {
    const frontEl = this.front === 0 ? this.videoA : this.videoB;
    if (!frontEl || !frontEl.src) {
      const pool =
        !preloadOnly && this.animations.clicks && this.animations.clicks.length
          ? this.animations.clicks
          : this.animations.idle;
      if (pool && pool.length) {
        if (!preloadOnly) this.pendingSquash = true;
        this.playOnce(S.pick(pool, this.anim));
      }
      return;
    }
    const p = frontEl.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
    if (typeof this.syncCanvasLoopState === 'function') this.syncCanvasLoopState();
    if (preloadOnly) return;
    if (this.sleeping && this.sleepSet && this.sleepPhase === 'loop') return;
    if (this.animations.clicks && this.animations.clicks.length) {
      this.pendingSquash = true;
      this.playOnce(S.pick(this.animations.clicks, this.anim));
    }
  },

  /** 生成星海光环与星芒/气泡粒子特效层。 */
  spawnCapsuleFx(cx, cy, mode, count) {
    const fx = document.createElement('div');
    fx.className = 'pet-capsule-fx is-' + mode;
    fx.style.left = Math.round(cx) + 'px';
    fx.style.top = Math.round(cy) + 'px';

    if (mode === 'capture' || mode === 'release') {
      const flash = document.createElement('div');
      flash.className = 'capsule-fx-flash';
      fx.appendChild(flash);

      const ring1 = document.createElement('div');
      ring1.className = 'capsule-fx-ring';
      fx.appendChild(ring1);

      const ring2 = document.createElement('div');
      ring2.className = 'capsule-fx-ring is-outer';
      fx.appendChild(ring2);
    }

    const total = count || (mode === 'caught' ? 5 : 12);
    for (let i = 0; i < total; i++) {
      const p = document.createElement('div');
      const isStar = mode === 'caught' || i % 2 === 0;
      p.className = 'capsule-fx-particle ' + (isStar ? 'capsule-fx-star' : 'capsule-fx-bubble');
      const color = CAPSULE_PARTICLE_COLORS[i % CAPSULE_PARTICLE_COLORS.length];
      let dx;
      let dy;
      let size;
      let delay;
      if (mode === 'caught') {
        const spread = ((i / Math.max(1, total - 1)) - 0.5) * 1.45;
        const dist = 34 + (i % 2) * 12;
        dx = Math.round(Math.sin(spread) * dist);
        dy = Math.round(-Math.cos(spread) * dist - 14);
        size = 9 + (i % 3) * 3;
        delay = i * 32;
      } else {
        const angle = (Math.PI * 2 * i) / total + (i % 2 ? 0.16 : -0.1);
        const dist = mode === 'capture' ? 56 + (i % 3) * 18 : 54 + (i % 3) * 20;
        dx = Math.round(Math.cos(angle) * dist);
        dy = Math.round(Math.sin(angle) * dist - (mode === 'release' ? 8 : 0));
        size = isStar ? 10 + (i % 3) * 3 : 7 + (i % 3) * 2;
        delay = (i % 4) * 26;
      }
      p.style.setProperty('--px', dx + 'px');
      p.style.setProperty('--py', dy + 'px');
      p.style.setProperty('--ps', size + 'px');
      p.style.setProperty('--pc', color);
      p.style.setProperty('--pd', delay + 'ms');
      fx.appendChild(p);
    }

    rootEl.appendChild(fx);
    this.capsuleFxNodes.push(fx);
    return fx;
  },

  /** 把桌宠收入星海精灵球：支持 immediate（刷新启动直达精灵球态）与完整动漫收服动效。 */
  captureIntoCapsule(opts) {
    if (!IS_BROWSER_MODE || !this.ballEl) return;
    const immediate = Boolean(opts && opts.immediate);
    const silent = Boolean(opts && opts.silent);
    if (!immediate && (this.capsuleState === 'captured' || this.capsuleState === 'capturing')) return;

    const token = ++this.capsuleToken;
    this.clearCapsuleTimers();
    this.stopCapsuleDrag();
    this.pausePetMedia();

    try {
      localStorage.setItem(PET_HIDDEN_STORAGE_KEY, '1');
    } catch {
      /* 忽略存储受限 */
    }
    if (!silent) {
      postInputState({ action: 'hidden-changed', hidden: true });
    }

    const savedRatio = immediate ? readSavedCapsuleRatio() : null;
    const petCenter = this.getPetVisualCenter();
    const targetPt = savedRatio
      ? this.placeCapsuleAt(savedRatio.rx * VIEW.w, savedRatio.ry * VIEW.h, false)
      : immediate
        ? this.placeCapsuleAt(this.getDefaultCapsuleCenter().x, this.getDefaultCapsuleCenter().y, false)
        : this.placeCapsuleAt(petCenter.x, petCenter.y + 12, true);

    const ball = this.ballEl;
    ball.classList.remove(
      'is-resting',
      'is-open',
      'is-pop-in',
      'is-wiggle',
      'is-charge',
      'is-release-fade',
      'is-landed',
      'is-gliding',
      'is-menu-open',
    );
    this.el.classList.remove('is-releasing', 'is-capturing');

    if (immediate || prefersReducedCapsuleMotion()) {
      this.capsuleState = 'captured';
      this.captured = true;
      this.capsuleAnimating = false;
      this.el.classList.add('is-captured');
      ball.classList.remove('is-busy');
      ball.classList.add('is-visible', 'is-resting');
      this.syncInputBusy();
      this.syncInputRegions();
      return;
    }

    // 完整动漫收服三段：1) 精灵球弹现张开  2) 桌宠化作星海光流吸入球心  3) 合盖 Q 弹摇晃 + 星芒收服
    this.capsuleState = 'capturing';
    this.captured = false;
    this.capsuleAnimating = true;
    this.syncInputBusy();

    // 将桌宠缩放锚点对齐到身体中心并指向精灵球心，保证吸入轨迹精准居中
    const ox = Math.round(this.hitRect.x + this.hitRect.w / 2);
    const oy = Math.round(this.hitRect.y + this.hitRect.h * 0.56);
    const dx = Math.round(targetPt.x - (this.pos.x + ox));
    const dy = Math.round(targetPt.y - (this.pos.y + oy));
    this.el.style.setProperty('--cap-ox', ox + 'px');
    this.el.style.setProperty('--cap-oy', oy + 'px');
    this.el.style.setProperty('--cap-dx', dx + 'px');
    this.el.style.setProperty('--cap-dy', dy + 'px');

    ball.classList.add('is-visible', 'is-busy', 'is-pop-in', 'is-open');
    this.el.classList.add('is-capturing');
    this.spawnCapsuleFx(targetPt.x, targetPt.y, 'capture', 12);

    // 480ms：桌宠完全吸入，合盖摇晃并绽放收服星芒
    this.scheduleCapsule(() => {
      this.el.classList.remove('is-capturing');
      this.el.classList.add('is-captured');
      ball.classList.remove('is-pop-in', 'is-open');
      ball.classList.add('is-wiggle');
      this.spawnCapsuleFx(targetPt.x, targetPt.y, 'caught', 5);
    }, 480, token);

    // 950ms：收尾进入静置可拖拽态
    this.scheduleCapsule(() => {
      this.clearCapsuleTimers();
      this.capsuleState = 'captured';
      this.captured = true;
      this.capsuleAnimating = false;
      ball.classList.remove('is-wiggle', 'is-busy');
      ball.classList.add('is-resting');
      this.syncInputBusy();
      this.syncInputRegions();
    }, 950, token);
  },

  /** 从精灵球中释放桌宠：定位到精灵球当前位置，爆发星海星芒与 Q 弹跃出动效。 */
  releaseFromCapsule(opts) {
    if (!IS_BROWSER_MODE || !this.ballEl) return;
    const silent = Boolean(opts && opts.silent);
    if (this.capsuleState === 'free' || this.capsuleState === 'releasing') return;

    const token = ++this.capsuleToken;
    this.clearCapsuleTimers();
    this.stopCapsuleDrag();
    this.closeMenu();

    try {
      localStorage.setItem(PET_HIDDEN_STORAGE_KEY, '0');
    } catch {
      /* 忽略存储受限 */
    }
    if (!silent) {
      postInputState({ action: 'hidden-changed', hidden: false });
    }

    const pt = this.ballPos || this.getDefaultCapsuleCenter();
    this.placeCapsuleAt(pt.x, pt.y, false);

    // 将桌宠身体中心对齐到精灵球当前位置，并温和夹取在视口内，防止贴边释放时半身出屏
    const bodyCxOffset = this.hitRect.x + this.hitRect.w / 2;
    const bodyCyOffset = this.hitRect.y + this.hitRect.h * 0.56;
    const rawPx = pt.x - bodyCxOffset;
    const rawPy = pt.y - bodyCyOffset;
    const minPx = 8 - this.hitRect.x;
    const maxPx = Math.max(minPx, VIEW.w - 8 - (this.hitRect.x + this.hitRect.w));
    const minPy = 8 - this.hitRect.y;
    const maxPy = Math.max(minPy, VIEW.h - 8 - (this.hitRect.y + this.hitRect.h));
    const px = Math.round(Math.min(maxPx, Math.max(minPx, rawPx)));
    const py = Math.round(Math.min(maxPy, Math.max(minPy, rawPy)));
    if (VIEW.w > 0 && VIEW.h > 0) {
      this.customPos = { rx: (px + this.halfW) / VIEW.w, ry: (py + this.halfH) / VIEW.h };
    }
    this.sendBounds(px, py);

    const ball = this.ballEl;
    ball.classList.remove('is-resting', 'is-pop-in', 'is-wiggle', 'is-landed', 'is-gliding', 'is-menu-open');
    this.el.classList.remove('is-capturing', 'is-releasing');

    if (prefersReducedCapsuleMotion()) {
      this.capsuleState = 'free';
      this.captured = false;
      this.capsuleAnimating = false;
      ball.classList.remove('is-visible', 'is-open', 'is-charge', 'is-release-fade', 'is-busy');
      this.el.classList.remove('is-captured');
      this.resumePetMedia();
      this.syncInputBusy();
      this.syncInputRegions();
      return;
    }

    // 完整动漫释放三段：1) 精灵球蓄力小跳  2) 开盖星海光爆 + 桌宠 Q 弹跃出  3) 精灵球化光消散
    this.capsuleState = 'releasing';
    this.captured = false;
    this.capsuleAnimating = true;
    this.syncInputBusy();

    const ox = Math.round(bodyCxOffset);
    const oy = Math.round(bodyCyOffset);
    const dx = Math.round(pt.x - (px + ox));
    const dy = Math.round(pt.y - (py + oy));
    this.el.style.setProperty('--cap-ox', ox + 'px');
    this.el.style.setProperty('--cap-oy', oy + 'px');
    this.el.style.setProperty('--cap-dx', dx + 'px');
    this.el.style.setProperty('--cap-dy', dy + 'px');

    ball.classList.add('is-visible', 'is-busy', 'is-charge');
    // 若页面是在精灵球隐藏态冷启动，利用蓄力 230ms 提前预解码首帧，跃出瞬间零白闪
    this.resumePetMedia(true);

    // 230ms：开盖爆发星芒，桌宠从球中跃出并恢复动画播放
    this.scheduleCapsule(() => {
      ball.classList.remove('is-charge');
      ball.classList.add('is-open');
      this.el.classList.remove('is-captured');
      this.el.classList.add('is-releasing');
      this.spawnCapsuleFx(pt.x, pt.y, 'release', 14);
      this.resumePetMedia(false);
    }, 230, token);

    // 520ms：精灵球柔和化光消散
    this.scheduleCapsule(() => {
      ball.classList.add('is-release-fade');
    }, 520, token);

    // 840ms：清理 FX 与动画类，交回正常桌宠交互
    this.scheduleCapsule(() => {
      this.clearCapsuleTimers();
      this.capsuleState = 'free';
      this.captured = false;
      this.capsuleAnimating = false;
      this.el.classList.remove('is-releasing', 'is-captured');
      ball.classList.remove('is-visible', 'is-open', 'is-charge', 'is-release-fade', 'is-busy');
      this.syncInputBusy();
      this.syncInputRegions();
    }, 840, token);
  },

  /* ============ 精灵球自由拖拽、双击释放与右键菜单 ============ */

  stopCapsuleDrag() {
    const bd = this.ballDrag;
    if (!bd) return;
    if (typeof this.cancelTouchLongPress === 'function') this.cancelTouchLongPress();
    if (bd.raf !== null) {
      cancelAnimationFrame(bd.raf);
      bd.raf = null;
    }
    bd.active = false;
    bd.dragging = false;
    bd.isTouch = false;
    bd.isSyntheticTouch = false;
    bd.pointerId = null;
    bd.tilt = 0;
    if (this.ballEl) {
      this.ballEl.classList.remove('is-dragging');
      this.ballEl.style.removeProperty('--cap-tilt');
    }
  },

  flashCapsuleTip() {
    if (!this.ballEl) return;
    if (this.ballTipFlashTimer !== null) window.clearTimeout(this.ballTipFlashTimer);
    this.ballEl.classList.add('is-tip-flash');
    this.ballTipFlashTimer = window.setTimeout(() => {
      this.ballTipFlashTimer = null;
      if (this.ballEl) this.ballEl.classList.remove('is-tip-flash');
    }, 1800);
  },

  /** 接收宿主页触控代理转发给精灵球的手势（支持拖拽、双击释放与长按菜单）。 */
  handleHostCapsuleTouch(msg) {
    if (this.capsuleState !== 'captured') return;
    const x = Number(msg.x);
    const y = Number(msg.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const ev = {
      button: 0,
      buttons: msg.phase === 'up' || msg.phase === 'cancel' ? 0 : 1,
      clientX: x,
      clientY: y,
      pointerId: msg.pointerId ?? 1,
      pointerType: msg.pointerType || 'touch',
      type: msg.phase === 'cancel' ? 'pointercancel' : 'pointer' + msg.phase,
      _syntheticTouch: true,
      preventDefault() {},
      stopPropagation() {},
    };
    if (msg.phase === 'down') this.onCapsulePointerDown(ev);
    else if (msg.phase === 'move') this.onCapsulePointerMove(ev);
    else if (msg.phase === 'up' || msg.phase === 'cancel') this.onCapsulePointerUp(ev);
    else if (msg.phase === 'contextmenu') {
      if (this.ballDrag && this.ballDrag.dragging) return;
      this.stopCapsuleDrag();
      this.openCapsuleMenuAt(x, y, { isTouch: true });
    }
  },

  onCapsulePointerDown(e) {
    if (this.capsuleState !== 'captured' || e.button !== 0) return;
    e.preventDefault();
    this.closeMenu();
    const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen' || Boolean(e._syntheticTouch);
    const isSyntheticTouch = Boolean(e._syntheticTouch);
    const pt = this.ballPos || this.getDefaultCapsuleCenter();
    const bd = this.ballDrag;
    bd.active = true;
    bd.dragging = false;
    bd.isTouch = isTouch;
    bd.isSyntheticTouch = isSyntheticTouch;
    bd.pointerId = e.pointerId;
    bd.sx = e.clientX;
    bd.sy = e.clientY;
    bd.bx = pt.x;
    bd.by = pt.y;
    bd.lastX = e.clientX;
    bd.targetX = pt.x;
    bd.targetY = pt.y;
    bd.tilt = 0;
    this.ballJustDragged = false;
    if (this.ballEl) {
      this.ballEl.classList.remove('is-gliding', 'is-landed', 'is-tip-flash');
      if (!isSyntheticTouch) {
        try {
          this.ballEl.setPointerCapture(e.pointerId);
        } catch {
          /* 合成事件无 pointerId 时忽略 */
        }
      }
    }
    if (isTouch && typeof this.armTouchLongPress === 'function') {
      this.armTouchLongPress(e.clientX, e.clientY, (mx, my) => {
        if (!this.ballDrag || !this.ballDrag.active || this.ballDrag.dragging) return;
        this.stopCapsuleDrag();
        this.ballMenuJustOpened = true;
        window.setTimeout(() => {
          this.ballMenuJustOpened = false;
        }, 480);
        this.openCapsuleMenuAt(mx, my, { isTouch: true });
      });
    }
    this.setInteractive(true);
    this.syncInputBusy();
  },

  onCapsulePointerMove(e) {
    const bd = this.ballDrag;
    if (!bd || !bd.active) return;
    if (bd.pointerId !== null && e.pointerId !== undefined && e.pointerId !== bd.pointerId) return;
    const dx = e.clientX - bd.sx;
    const dy = e.clientY - bd.sy;
    const dist = Math.hypot(dx, dy);
    if (bd.isTouch && dist > CAPSULE_TOUCH_DRAG_THRESHOLD && typeof this.cancelTouchLongPress === 'function') {
      this.cancelTouchLongPress();
    }
    if (!bd.dragging) {
      const threshold = bd.isTouch ? CAPSULE_TOUCH_DRAG_THRESHOLD : CAPSULE_DRAG_THRESHOLD;
      if (dist < threshold) return;
      bd.dragging = true;
      if (typeof this.cancelTouchLongPress === 'function') this.cancelTouchLongPress();
      if (this.ballEl) this.ballEl.classList.add('is-dragging');
      this.pushInput();
    }
    const vx = e.clientX - bd.lastX;
    bd.lastX = e.clientX;
    bd.tilt = Math.max(-16, Math.min(16, vx * 1.15));
    bd.targetX = bd.bx + dx;
    bd.targetY = bd.by + dy;
    if (bd.raf === null) {
      bd.raf = requestAnimationFrame(() => {
        bd.raf = null;
        if (!bd.active) return;
        this.placeCapsuleAt(bd.targetX, bd.targetY, false);
        if (this.ballEl) {
          this.ballEl.style.setProperty('--cap-tilt', bd.tilt.toFixed(1) + 'deg');
        }
        this.syncInputRegions();
      });
    }
  },

  onCapsulePointerUp(e) {
    const bd = this.ballDrag;
    if (!bd || !bd.active) return;
    if (e && bd.pointerId !== null && e.pointerId !== undefined && e.pointerId !== bd.pointerId) return;
    const wasDragging = bd.dragging;
    const wasTouch = bd.isTouch;
    const wasSyntheticTouch = bd.isSyntheticTouch;
    const pid = bd.pointerId;
    if (!wasSyntheticTouch && this.ballEl && pid !== null) {
      try {
        if (this.ballEl.hasPointerCapture && this.ballEl.hasPointerCapture(pid)) {
          this.ballEl.releasePointerCapture(pid);
        }
      } catch {
        /* 忽略 */
      }
    }
    this.stopCapsuleDrag();
    if (wasDragging && this.ballPos) {
      this.ballJustDragged = true;
      window.setTimeout(() => {
        this.ballJustDragged = false;
      }, 240);
      this.placeCapsuleAt(this.ballPos.x, this.ballPos.y, true);
      if (this.ballEl) {
        this.ballEl.classList.remove('is-landed');
        void this.ballEl.offsetWidth;
        this.ballEl.classList.add('is-landed');
      }
    } else if (wasTouch && e && e.type !== 'pointercancel' && !this.ballMenuJustOpened) {
      // 触屏双击释放桌宠；单击闪现提示让用户明确交互方式
      const now = performance.now();
      if (now - this.ballLastTapAt <= CAPSULE_DOUBLE_TAP_MS) {
        this.ballLastTapAt = 0;
        this.releaseFromCapsule();
      } else {
        this.ballLastTapAt = now;
        this.flashCapsuleTip();
      }
    }
    this.syncInputBusy();
    this.syncInputRegions();
    if (!this.inputBusy()) this.setInteractive(false);
  },

  onCapsuleDblClick(e) {
    if (this.capsuleState !== 'captured' || this.ballJustDragged) return;
    e.preventDefault();
    e.stopPropagation();
    this.releaseFromCapsule();
  },

  openCapsuleMenuAt(x, y, opts) {
    if (this.capsuleState !== 'captured') return;
    if (this.menuOpen) this.closeMenu();

    const tree = [
      { label: '显示桌宠', action: 'show-pet' },
      { label: '回到初始位置', action: 'ball-home' },
    ];
    const useTouchMenu =
      IS_BROWSER_MODE && (Boolean(opts && opts.isTouch) || isCoarseTouchEnvironment() || VIEW.w < 680);
    this.menuOpen = true;
    this.menuIsTouch = useTouchMenu;
    if (this.ballEl) this.ballEl.classList.add('is-menu-open');
    this.setInteractive(true);
    this.syncInputBusy();
    window.__dshPetDebug.menuOpen = true;
    const mountOpts = {
      tree,
      x: Number.isFinite(x) ? x : (this.ballPos ? this.ballPos.x : VIEW.w / 2),
      y: Number.isFinite(y) ? y : (this.ballPos ? this.ballPos.y : VIEW.h / 2),
      title: '星海精灵球',
      clamp: this.visibleClampRect(),
      onAction: (leaf) => {
        this.closeMenu();
        if (!leaf || typeof leaf !== 'object') return;
        if (leaf.action === 'show-pet') {
          this.releaseFromCapsule();
          return;
        }
        if (leaf.action === 'ball-home') {
          this.capsuleGoHome();
        }
      },
      onClose: () => {
        this.menuOpen = false;
        this.menuIsTouch = false;
        this.menuClose = null;
        if (this.ballEl) this.ballEl.classList.remove('is-menu-open');
        window.__dshPetDebug.menuOpen = false;
        this.syncInputBusy();
        if (!this.inputBusy()) this.setInteractive(false);
      },
    };
    const m = useTouchMenu ? mountTouchMenu(mountOpts) : S.mountContextMenu(mountOpts);
    this.menuClose = m.close;
    this.syncInputRegions();
  },

  onCapsuleContextMenu(e) {
    if (this.capsuleState !== 'captured') return;
    e.preventDefault();
    e.stopPropagation();
    if (this.ballDrag && this.ballDrag.dragging) return;
    if (this.ballMenuJustOpened) return;
    if (this.ballDrag && this.ballDrag.active) this.stopCapsuleDrag();
    this.openCapsuleMenuAt(e.clientX, e.clientY, { isTouch: isCoarseTouchEnvironment() });
  },

  capsuleGoHome() {
    if (this.capsuleState !== 'captured' || !this.ballEl) return;
    clearSavedCapsuleRatio();
    this.customPos = null;
    const def = this.getDefaultCapsuleCenter();
    this.ballEl.classList.add('is-gliding');
    this.placeCapsuleAt(def.x, def.y, false);
    this.syncInputRegions();
    window.setTimeout(() => {
      if (this.ballEl) this.ballEl.classList.remove('is-gliding');
      this.syncInputRegions();
    }, 380);
  },

  disposeCapsule() {
    this.capsuleToken++;
    if (this.ballTipFlashTimer !== null) {
      window.clearTimeout(this.ballTipFlashTimer);
      this.ballTipFlashTimer = null;
    }
    this.clearCapsuleTimers();
    this.stopCapsuleDrag();
    if (this.ballEl) {
      this.ballEl.remove();
      this.ballEl = null;
      this.ballBodyEl = null;
      this.ballTipEl = null;
    }
  },
});
