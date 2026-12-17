/**
 * 播放状态机：换源、前后台交替、收尾、冻结与占用锁、空闲随机链。
 *
 * PetSprite 由 sprite.js 定义，本文件只往原型上挂方法，必须在其后加载。
 * 只读实例状态与 shared-core 的选池函数，副作用是 DOM 视频源与 this.* 字段。
 * @module dsh-pet/runtime/electron-helper/sprite-playback
 */
'use strict';

Object.assign(PetSprite.prototype, {
  /**
   * 初始化 Canvas 透明渲染管线：
   * - 移动端 / Safari / 华为等浏览器首帧即启用 Canvas 舞台，杜绝原生 `<video>` 硬件层黑框闪现；
   * - 首帧真正解码出人物像素后，用 32×18 离屏探针检测四角 Alpha：
   *   · 四角透明（a<=25）：桌面走零开销原生 `<video>`，移动端走纯 GPU blit（防 SurfaceView 垫黑底）；
   *   · 四角不透明黑底（a>=220 且 RGB 极暗）：说明解码器丢弃了 VP9 alpha，启用边界连通抠像 + 边缘柔化，
   *     同时 100% 保护人物内部深色线条、眼眸、黑子等前景像素。
   */
  initCanvasStage() {
    this.canvasCtx = null;
    this.canvasMode = 'none'; // 'none' | 'probing' | 'blit' | 'keyed'
    this.alphaProbeDone = false;
    this.alphaProbeAttempts = 0;
    this.probeCanvas = null;
    this.probeCtx = null;
    this.keyStateBuf = null;
    this.keyQueueBuf = null;
    this.canvasRaf = null;
    this.canvasRvfcId = null;
    this.canvasRvfcVideo = null;
    this.canvasLastTime = -1;
    this.canvasLastVideo = null;
    this.canvasForceRedraw = false;
    this.autoplayUnlockBound = false;

    if (!IS_BROWSER_MODE || !this.canvasEl) return;
    this.syncCanvasDimensions();
    if (shouldPreferCanvasStage()) {
      this.setCanvasMode('probing');
    }
  },

  /** 根据当前宠物尺寸与 DPR 更新 Canvas 缓冲分辨率（16:9 整数倍，兼顾清晰度与每帧 ~1ms 性能）。 */
  syncCanvasDimensions() {
    if (!this.canvasEl) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rawW = Math.round(this.size * dpr);
    const cw = Math.max(192, Math.min(320, Math.round(rawW / 16) * 16));
    const ch = Math.round((cw * 9) / 16);
    if (this.canvasEl.width !== cw || this.canvasEl.height !== ch) {
      this.canvasEl.width = cw;
      this.canvasEl.height = ch;
      this.keyStateBuf = null;
      this.keyQueueBuf = null;
      this.canvasForceRedraw = true;
    }
  },

  setCanvasMode(mode) {
    if (this.canvasMode === mode) return;
    this.canvasMode = mode;
    const active = mode !== 'none';
    if (this.stage) this.stage.classList.toggle('is-canvas-mode', active);
    if (window.__dshPetDebug) window.__dshPetDebug.canvasMode = mode;
    this.syncVisualFacing();
    if (active) {
      this.canvasForceRedraw = true;
      this.startCanvasLoop();
    } else {
      this.stopCanvasLoop();
    }
  },

  /** 把当前朝向镜像（scaleX(-1)）写到实际呈现元素上，避免 video 与 canvas 双重镜像。 */
  syncVisualFacing() {
    const flip = this.facing === 'right' ? 'scaleX(-1)' : '';
    const useCanvas = this.canvasMode && this.canvasMode !== 'none' && this.canvasEl;
    if (useCanvas) {
      this.canvasEl.style.transform = flip;
      if (this.videoA) this.videoA.style.transform = '';
      if (this.videoB) this.videoB.style.transform = '';
    } else {
      const front = this.front === 0 ? this.videoA : this.videoB;
      if (front) front.style.transform = flip;
      if (this.canvasEl) this.canvasEl.style.transform = '';
    }
  },

  /** 在首帧已解码的非空视频帧上探测浏览器是否保留了 VP9 alpha 通道。 */
  probeVideoAlpha(video) {
    if (!IS_BROWSER_MODE || this.alphaProbeDone) return;
    if (!video || video.readyState < 2 || !(video.videoWidth > 0) || !(video.videoHeight > 0)) return;
    if (!this.probeCanvas) {
      this.probeCanvas = document.createElement('canvas');
      this.probeCanvas.width = 32;
      this.probeCanvas.height = 18;
      this.probeCtx = this.probeCanvas.getContext('2d', { willReadFrequently: true, alpha: true });
    }
    const pctx = this.probeCtx;
    if (!pctx) return;
    try {
      pctx.clearRect(0, 0, 32, 18);
      pctx.drawImage(video, 0, 0, 32, 18);
      const data = pctx.getImageData(0, 0, 32, 18).data;
      // 先确认中心人物区域已真正解出可见像素，避免把尚未出画的全透明空白帧误判成支持 alpha。
      let fgPixels = 0;
      for (let y = 3; y <= 15; y++) {
        for (let x = 8; x <= 23; x++) {
          const o = (y * 32 + x) << 2;
          if (data[o + 3] > 30 && data[o] + data[o + 1] + data[o + 2] > 36) {
            fgPixels++;
          }
        }
      }
      if (fgPixels < 3) return;

      this.alphaProbeAttempts++;
      const samplePts = [
        [0, 0],
        [31, 0],
        [0, 17],
        [31, 17],
        [1, 1],
        [30, 1],
      ];
      let transparentCorners = 0;
      let opaqueDarkCorners = 0;
      for (const [sx, sy] of samplePts) {
        const o = (sy * 32 + sx) << 2;
        const r = data[o];
        const g = data[o + 1];
        const b = data[o + 2];
        const a = data[o + 3];
        const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
        if (a <= 25) transparentCorners++;
        else if (a >= 220 && maxC <= 24) opaqueDarkCorners++;
      }

      if (opaqueDarkCorners >= 4) {
        this.alphaProbeDone = true;
        this.setCanvasMode('keyed');
        return;
      }
      if (transparentCorners >= 4) {
        this.alphaProbeDone = true;
        this.setCanvasMode(shouldPreferCanvasStage() ? 'blit' : 'none');
        return;
      }
      if (this.alphaProbeAttempts >= 10) {
        this.alphaProbeDone = true;
        this.setCanvasMode(shouldPreferCanvasStage() ? 'blit' : 'none');
      }
    } catch {
      // 跨域素材（极少数第三方 URL）无法 getImageData：平滑退回纯 blit / 原生视频
      this.alphaProbeDone = true;
      this.setCanvasMode(shouldPreferCanvasStage() ? 'blit' : 'none');
    }
  },

  /** 边界连通黑底抠像（BFS 泛洪 + 极暗封闭孔清理 + 1px 抗锯齿边缘柔化）：
   *  仅移除与画框四边连通的黑底，完全保留人物内部深色描边、瞳孔、黑子等前景细节。 */
  keyBlackMatteFrame(data, w, h) {
    const n = w * h;
    if (!this.keyStateBuf || this.keyStateBuf.length !== n) {
      this.keyStateBuf = new Uint8Array(n);
      this.keyQueueBuf = new Int32Array(n);
    }
    const state = this.keyStateBuf;
    const queue = this.keyQueueBuf;
    state.fill(0);
    let head = 0;
    let tail = 0;

    const isBgColor = (idx) => {
      const o = idx << 2;
      const r = data[o];
      const g = data[o + 1];
      const b = data[o + 2];
      const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
      if (maxC <= 14) return true;
      if (maxC <= 22) {
        const minC = r < g ? (r < b ? r : b) : g < b ? g : b;
        return maxC - minC <= 8;
      }
      return false;
    };

    const enqueue = (idx) => {
      if (state[idx] !== 0) return;
      if (!isBgColor(idx)) return;
      state[idx] = 2;
      queue[tail++] = idx;
    };

    for (let x = 0; x < w; x++) {
      enqueue(x);
      enqueue((h - 1) * w + x);
    }
    for (let y = 1; y < h - 1; y++) {
      enqueue(y * w);
      enqueue(y * w + (w - 1));
    }

    while (head < tail) {
      const idx = queue[head++];
      state[idx] = 1;
      data[(idx << 2) + 3] = 0;
      const x = idx % w;
      const y = (idx - x) / w;
      if (x > 0) enqueue(idx - 1);
      if (x + 1 < w) enqueue(idx + 1);
      if (y > 0) enqueue(idx - w);
      if (y + 1 < h) enqueue(idx + w);
    }

    // 清理呆毛发环等微小封闭黑孔（仅针对纯黑 maxC <= 4，前景描边不受影响）
    for (let y = 1; y < h - 1; y++) {
      const row = y * w;
      for (let x = 1; x < w - 1; x++) {
        const idx = row + x;
        if (state[idx] === 1) continue;
        const o = idx << 2;
        const r = data[o];
        const g = data[o + 1];
        const b = data[o + 2];
        const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
        if (maxC <= 4) {
          data[o + 3] = 0;
          state[idx] = 1;
        }
      }
    }

    // 轮廓外沿 1px 抗锯齿柔化：消除预乘黑边在浅色/深色背景上的发灰毛刺
    for (let y = 1; y < h - 1; y++) {
      const row = y * w;
      for (let x = 1; x < w - 1; x++) {
        const idx = row + x;
        if (state[idx] === 1) continue;
        if (
          state[idx - 1] !== 1 &&
          state[idx + 1] !== 1 &&
          state[idx - w] !== 1 &&
          state[idx + w] !== 1
        ) {
          continue;
        }
        const o = idx << 2;
        const r = data[o];
        const g = data[o + 1];
        const b = data[o + 2];
        const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
        if (maxC <= 44) {
          const t = Math.max(0, Math.min(1, (maxC - 12) / 32));
          data[o + 3] = Math.round(t * 255);
        }
      }
    }
  },

  /** 把当前前台视频帧渲染到透明 Canvas（按模式决定纯 blit 或边界连通抠像）。 */
  renderCanvasFrame(force) {
    if (!this.canvasEl || this.canvasMode === 'none') return;
    const video = this.front === 0 ? this.videoA : this.videoB;
    if (!video || video.readyState < 2 || !(video.videoWidth > 0) || !(video.videoHeight > 0)) return;

    if (!this.alphaProbeDone) {
      this.probeVideoAlpha(video);
      if (this.canvasMode === 'none') return;
    }

    const ct = video.currentTime;
    if (!force && !this.canvasForceRedraw && video === this.canvasLastVideo && ct === this.canvasLastTime) {
      return;
    }
    this.canvasLastVideo = video;
    this.canvasLastTime = ct;
    this.canvasForceRedraw = false;

    if (!this.canvasCtx) {
      this.canvasCtx = this.canvasEl.getContext('2d', { willReadFrequently: true, alpha: true });
    }
    const ctx = this.canvasCtx;
    if (!ctx) return;
    const w = this.canvasEl.width;
    const h = this.canvasEl.height;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(video, 0, 0, w, h);

    if (this.canvasMode === 'keyed' || this.canvasMode === 'probing') {
      try {
        const img = ctx.getImageData(0, 0, w, h);
        const d = img.data;
        // probing 阶段仅在四角呈不透明黑底时即时抠像，确保首帧也不闪黑块
        const needKey =
          this.canvasMode === 'keyed' ||
          (d[3] >= 220 && Math.max(d[0], d[1], d[2]) <= 24);
        if (needKey) {
          this.keyBlackMatteFrame(d, w, h);
          ctx.putImageData(img, 0, 0);
        }
      } catch {
        this.setCanvasMode('blit');
      }
    }
  },

  startCanvasLoop() {
    if (!IS_BROWSER_MODE || !this.canvasEl || this.canvasMode === 'none') return;
    if (document.hidden || this.captured) return;
    this.stopCanvasLoop();
    const video = this.front === 0 ? this.videoA : this.videoB;

    const tick = () => {
      this.canvasRaf = null;
      this.canvasRvfcId = null;
      this.canvasRvfcVideo = null;
      if (this.canvasMode === 'none' || document.hidden || this.captured) return;
      this.renderCanvasFrame(false);
      this.scheduleNextCanvasTick();
    };

    this.renderCanvasFrame(true);
    if (video && typeof video.requestVideoFrameCallback === 'function' && !video.paused) {
      this.canvasRvfcVideo = video;
      this.canvasRvfcId = video.requestVideoFrameCallback(tick);
    } else {
      this.canvasRaf = requestAnimationFrame(tick);
    }
  },

  scheduleNextCanvasTick() {
    if (this.canvasMode === 'none' || document.hidden || this.captured) return;
    const video = this.front === 0 ? this.videoA : this.videoB;
    const tick = () => {
      this.canvasRaf = null;
      this.canvasRvfcId = null;
      this.canvasRvfcVideo = null;
      if (this.canvasMode === 'none' || document.hidden || this.captured) return;
      this.renderCanvasFrame(false);
      this.scheduleNextCanvasTick();
    };
    if (video && typeof video.requestVideoFrameCallback === 'function' && !video.paused) {
      this.canvasRvfcVideo = video;
      this.canvasRvfcId = video.requestVideoFrameCallback(tick);
    } else {
      this.canvasRaf = requestAnimationFrame(tick);
    }
  },

  stopCanvasLoop() {
    if (this.canvasRaf !== null) {
      cancelAnimationFrame(this.canvasRaf);
      this.canvasRaf = null;
    }
    if (
      this.canvasRvfcId !== null &&
      this.canvasRvfcVideo &&
      typeof this.canvasRvfcVideo.cancelVideoFrameCallback === 'function'
    ) {
      try {
        this.canvasRvfcVideo.cancelVideoFrameCallback(this.canvasRvfcId);
      } catch {
        /* 忽略 */
      }
    }
    this.canvasRvfcId = null;
    this.canvasRvfcVideo = null;
  },

  syncCanvasLoopState() {
    if (this.canvasMode === 'none') return;
    if (document.hidden || this.captured) {
      this.stopCanvasLoop();
    } else {
      this.startCanvasLoop();
    }
  },

  /** 移动端若自动播放被系统策略拦截，挂一次性用户触控解锁确保首次触摸立刻起播。 */
  armAutoplayUnlock() {
    if (!IS_BROWSER_MODE || this.autoplayUnlockBound) return;
    this.autoplayUnlockBound = true;
    const unlock = () => {
      this.autoplayUnlockBound = false;
      const front = this.front === 0 ? this.videoA : this.videoB;
      if (front && !this.captured && !this.frozen) {
        front.play().then(() => this.syncCanvasLoopState()).catch(() => {});
      }
    };
    window.addEventListener('pointerdown', unlock, { once: true, passive: true });
    window.addEventListener('touchstart', unlock, { once: true, passive: true });
  },

  switchTo(next, nextOnce, playbackId, url) {
    if (!next) return;
    const pending = this.pending;
    if (pending && pending.anim === next && pending.once === nextOnce) {
      // 防重命中（单动画点击时目标=当前动画，不重播）：仍消费 Q 弹标记，压当前前台元素，
      // 保证「点击唯一动画」时挤压反馈不丢（与浏览器同构）。
      if (this.pendingSquash) {
        this.pendingSquash = false;
        this.startSquash(this.activeVisualEl());
      }
      // 这次点播的目标本来就在播（没换源但确实在播）→ 如实回 playing，否则调用方只能干等 timeout
      if (playbackId) {
        this.playback = playbackId;
        this.reportPlayback(playbackId, 'playing');
      }
      return;
    }
    const gen = ++this.gen;
    this.pending = { anim: next, once: nextOnce, gen };
    const target = this.front === 0 ? this.videoB : this.videoA;
    const el = target;
    if (!el) return;
    // 素材地址两条路：url 形态直接用第三方给的完整地址（宿主已把 scheme 卡在 http/https，
    // 不经 bridge、也不拼 BASE）；name 形态按「素材根 + 名字」拼。
    el.src = url || this.assetBase + encodeURIComponent(next) + (S.ANIMATION_EXT || '.webm');
    el.loop = !nextOnce;
    el.muted = true;
    el.defaultMuted = true;
    el.autoplay = true;
    el.playsInline = true;
    el.setAttribute('playsinline', '');
    el.setAttribute('webkit-playsinline', '');
    el.onended = nextOnce ? () => this.handleEnded() : null;
    // 加载兜底（同浏览器端 10s 超时）：素材加载失败或卡住时必须释放 pending，否则它永久挂起——
    // 相同目标会被防重分支吞掉、不同目标靠 gen 覆盖，表现就是「点了没反应」。
    const loadGuard = (why) => {
      if (!this.pending || this.pending.gen !== gen) return;
      this.pending = null;
      console.warn('[dsh-pet] 素材加载失败 pet=' + this.pet.id + ' anim=' + next + '：' + why + '（已释放本次切换）');
      // 播放回执：这一段没能播起来 → 如实回 failed（而不是让调用方干等到 timeout）
      if (playbackId) {
        if (this.playback === playbackId) this.playback = null;
        this.reportPlayback(playbackId, 'failed', why === 'video error' ? 'decode-error' : 'asset-load');
      }
      if (typeof notifyHostPetReady === 'function') notifyHostPetReady('video-error');
    };
    const loadTimer = window.setTimeout(() => loadGuard('10s 超时'), 10000);
    el.onerror = () => {
      window.clearTimeout(loadTimer);
      loadGuard('video error');
    };
    el.load();
    const onReady = () => {
      el.removeEventListener('loadeddata', onReady);
      window.clearTimeout(loadTimer);
      el.onerror = null;
      if (this.pending && this.pending.gen !== gen) return;
      const old = this.front === 0 ? this.videoA : this.videoB;
      const isFirstReveal = typeof hostPetReadySent !== 'undefined' && !hostPetReadySent;
      if (isFirstReveal) {
        // 首次出画在宿主 loading 遮罩之下完成，跳过 180ms 淡入过渡确保撤幕瞬间即完全不透明
        el.style.transition = 'none';
        el.classList.add('is-front');
        void el.offsetWidth;
        el.style.transition = '';
      } else {
        el.classList.add('is-front');
      }
      if (old && old !== el) {
        old.classList.remove('is-front');
        old.onended = null;
        old.pause();
        // 被换下去的那一段若属第三方点播且没播完 → 如实回 cancelled（被新点播顶掉由宿主受理时标记，
        // 这里补的是点击/拖拽/碎碎念/余额/工作状态/空闲回收这类非点播打断）。
        if (this.playback && this.playback !== playbackId) {
          this.reportPlayback(this.playback, 'cancelled', 'superseded');
        }
      }
      this.front = this.front === 0 ? 1 : 0;
      this.pending = null;
      this.playback = playbackId || null;
      this.syncVisualFacing();
      const signalFirstFrameReady = (reason) => {
        if (typeof notifyHostPetReady !== 'function' || hostPetReadySent) return;
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          notifyHostPetReady(reason);
        };
        if (this.canvasMode !== 'none') {
          this.canvasForceRedraw = true;
          this.renderCanvasFrame(true);
          requestAnimationFrame(() => requestAnimationFrame(finish));
          return;
        }
        // 原生 <video> 模式：等待真实视频帧呈现到合成器（带 240ms 兜底防后台标签挂起）
        const fallback = window.setTimeout(finish, 240);
        if (typeof el.requestVideoFrameCallback === 'function') {
          el.requestVideoFrameCallback(() => {
            window.clearTimeout(fallback);
            requestAnimationFrame(finish);
          });
        } else {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              window.clearTimeout(fallback);
              finish();
            });
          });
        }
      };
      el.play()
        .then(() => {
          // 只有 play() 兑现才代表确实开始出画（loadeddata 只代表可解码）
          if (playbackId) this.reportPlayback(playbackId, 'playing');
          if (!this.alphaProbeDone) {
            // 等待首帧解码完成后执行一次轻量化 VP9 alpha 探针
            if (typeof el.requestVideoFrameCallback === 'function') {
              el.requestVideoFrameCallback(() => this.probeVideoAlpha(el));
            } else {
              requestAnimationFrame(() => this.probeVideoAlpha(el));
            }
          }
          if (this.canvasMode !== 'none') {
            this.canvasForceRedraw = true;
            this.startCanvasLoop();
          }
          signalFirstFrameReady('video-frame');
        })
        .catch(() => {
          this.armAutoplayUnlock();
          signalFirstFrameReady('autoplay-blocked-frame');
          // 自动播放被拒 / 元素不可播：如实回 failed，不改播放控制
          if (!playbackId) return;
          if (this.playback === playbackId) this.playback = null;
          this.reportPlayback(playbackId, 'failed', 'play-rejected');
        });
      // 点击 Q 弹：等新动画就位后才压（压的是新点击动画的首帧，与浏览器一致）
      if (this.pendingSquash) {
        this.pendingSquash = false;
        this.startSquash(this.activeVisualEl());
      }
      if (this.pendingMove) this.startMoveDrive(el);
    };
    el.addEventListener('loadeddata', onReady);
    if (el.readyState >= 2) onReady();
  },

  playOnce(name, playbackId, url) {
    this.anim = name;
    this.once = true;
    this.switchTo(name, true, playbackId, url);
  },

  // 直接播一个外部地址。单独一个方法、不复用 onMenuAction：那套是菜单语义（文字类强制朝左的镜像
  // 修正、移动类走真实位移），裸地址没有这些属性。这里只停掉漫游并换源播一次，播完回到正常动画链；
  // 地址本身同时是 pending 的防重键与日志标识。
  playUrlOnce(url, playbackId) {
    this.stopMove();
    this.playOnce(url, playbackId, url);
  },

  /**
   * 占用锁：冻结 / 解冻（与浏览器同一套语义）。
   *
   * 冻结期间只挡四件事，且都在渲染端：随机链、当前自播动画（暂停定帧）、自动来源的余额与
   * 工作状态表现（见 events.js 的 onBalanceTick / onWorkTick / showBalanceNotice）、屏上的任务
   * 状态气泡（锁生效就收掉，解冻不补亮）。
   * 显式指令（say / anim / position / throw）一概不挡——那正是占用要保护的东西。
   */
  applyFreeze(next) {
    if (this.frozen === next) return;
    this.frozen = next;
    const el = this.front === 0 ? this.videoA : this.videoB;
    const stamp = '[dsh-pet] ' + new Date().toTimeString().slice(0, 8) + ' pet=' + this.pet.id;
    if (next) {
      // 停住正在播的那一段：宿主停不掉一段视频，完全静止只能由渲染端执行；只堵随机链入口不够，
      // 那个入口要等动画播完才被调用。
      this.stopMove();
      if (el) el.pause();
      if (typeof this.stopCanvasLoop === 'function') this.stopCanvasLoop();
      // 播放回执：冻结打断了正在播的第三方点播 → 如实回 cancelled，而不是让它一直挂着 playing
      // （挂 wait=ended 的调用方会白等一个 timeout）。解冻走的是回 idle/恢复档位，不会把它接回来。
      // 先清 this.playback 再上报，免得后续换源又当成「被顶掉」再报一次。
      const interrupted = this.playback;
      if (interrupted) {
        this.playback = null;
        this.reportPlayback(interrupted, 'cancelled', 'frozen');
      }
      // 任务状态气泡：锁一生效就收掉，解冻不补亮
      if (this.workTimer !== null) window.clearTimeout(this.workTimer);
      this.workTimer = null;
      this.workOn = false;
      this.renderBubble();
      console.log(stamp + ' 占用锁生效：冻结（随机链停 + 当前动画暂停 + 任务状态气泡收起）');
      return;
    }
    console.log(stamp + ' 占用锁解除：恢复');
    if (typeof this.syncCanvasLoopState === 'function') this.syncCanvasLoopState();
    // 解冻：睡姿优先接回（冻结只暂停、没换源，续播即可），其次非终态工作状态回档位循环，
    // 否则回 idle 一次，播完由 handleEnded 接回随机链。
    if (this.resumeSleepAnim()) return;
    if (this.resumeWorkStatusAnim()) return;
    if (this.animations.idle.length) this.playOnce(S.pick(this.animations.idle, this.anim));
  },

  /**
   * 锁叶子 → 冻结 / 解冻。
   *
   * expiresAt 已经过去 = 没有锁：窗口重载后拿到的陈旧叶子必须这么判，不能只看 locked。
   * 宿主不会到点推「锁没了」，所以这里自己定时解除，两端的「到点」因此同源。
   */
  setLock(state) {
    if (this.lockTimer !== null) {
      window.clearTimeout(this.lockTimer);
      this.lockTimer = null;
    }
    const expiresAt = state && state.locked === true ? state.expiresAt : 0;
    this.applyFreeze(expiresAt > Date.now());
    if (expiresAt <= Date.now()) return;
    this.lockTimer = window.setTimeout(
      () => {
        this.lockTimer = null;
        this.applyFreeze(false);
      },
      Math.max(0, expiresAt - Date.now()),
    );
  },

  /**
   * 睡觉叶子 → 进睡 / 醒来（与 setLock 同风格：只认叶子里的值，不往回写）。
   *
   * 三段名由宿主挑定，这里照播不重挑——自己挑会让两端播到不同的一套（蹲着入睡、趴着醒来）。
   * 醒来不立刻清睡觉态：`end` 还得播一遍，清态与回随机链都在 handleEnded 里收尾。
   * @param state - `{ sleeping: true, start, loop, end }` 或 `{ sleeping: false }`。
   */
  setSleep(state) {
    if (!state) return;
    const stamp = '[dsh-pet] ' + new Date().toTimeString().slice(0, 8) + ' pet=' + this.pet.id;
    if (!state.sleeping) {
      // 没在睡：醒来是幂等的空操作（重复叶子、老宿主，或叫醒一个本来醒着的宠物）
      if (!this.sleeping || this.sleepPhase === 'end') return;
      // 入睡过渡里被叫醒：取消这次入睡，不播「起来」——它不是真的睡着过。
      // 这里不换源：点击路径已自己播了点击回应；菜单叫醒时当前「开始」播完会自然回随机链。
      if (this.sleepPhase === 'start') {
        this.sleeping = false;
        this.sleepSet = null;
        this.sleepPhase = null;
        console.log(stamp + ' 入睡被打断：不播起来');
        return;
      }
      this.sleepPhase = 'end';
      this.stopMove();
      this.playOnce(this.sleepSet.end);
      console.log(stamp + ' 醒来：播 ' + this.sleepSet.end + ' 一遍');
      return;
    }
    // 已在睡（含正在播「起来」的过渡段）：重复叶子不重放，保持原套
    if (this.sleeping) return;
    this.sleeping = true;
    this.sleepSet = { start: state.start, loop: state.loop, end: state.end };
    this.sleepPhase = 'start';
    this.stopMove();
    // 与占用锁同一口径：进睡就把任务状态气泡收掉（醒来不补亮，等下一次状态变化再对齐）
    if (this.workTimer !== null) window.clearTimeout(this.workTimer);
    this.workTimer = null;
    this.workOn = false;
    this.renderBubble();
    this.playOnce(state.start);
    console.log(stamp + ' 进睡：' + state.start + ' → ' + state.loop);
  },

  /**
   * 请求进睡 / 叫醒：只发请求，画面等 sleep 叶子回来才动（三段名由宿主挑定）。
   *
   * 点击与右键菜单共用这一条路径；失败只记日志，不弹框——菜单动作不该打断用户。
   * @param action - `'sleep'` = 睡下，`'wake'` = 叫醒。
   */
  postSleepAction(action) {
    const route = action === 'wake' ? '/wake' : '/sleep';
    S.postAction(BASE + route + '?pet=' + encodeURIComponent(this.pet.id)).then((ok) => {
      if (!ok) console.error('[dsh-pet] ' + (action === 'wake' ? '叫醒' : '进睡') + '请求未成功 pet=' + this.pet.id);
    });
  },

  // 动画链（纯逻辑在 shared）
  playIdle() {
    // 占用锁：锁生效时不掷骰。这里是随机链的唯一入口（动画播完才会走到），一句判断就把随机动画、
    // 随机转向与自主走位一起停住——宠物停在最后一帧，等持锁者的下一条指令（走 /anim，不经这里）。
    if (this.frozen) return;
    if (this.isPetDormant && this.isPetDormant()) return;
    // 睡觉：随机链整个停住——不掷骰、不自己走、不自己翻朝向。醒来时 setSleep 先播 end，
    // 播完由 handleEnded 清掉睡觉态再回到这里（那时 sleeping 已经为 false）。
    if (this.sleeping) return;
    this.stopMove();
    const { animations, animationWeights } = { animations: this.animations, animationWeights: this.weights };
    const roll = Math.random();
    // 宠物固定：掷骰时把「转向 / 移动」两档权重按 0 算，随机链不再让宠物自己翻朝向或走开；
    // 菜单点播与 /anim 不走这里，不受影响。
    const k = S.rollKind(roll, animationWeights, { fixed: this.pet.fixedEnabled });
    let next;
    if (k === 'idle') {
      next = S.pick(animations.idle, this.anim);
    } else if (k === 'turn') {
      next = S.pick(animations.turn, this.anim);
    } else if (k === 'move') {
      const moved = this.tryMove();
      if (moved === false) {
        const act = S.pickCategoryAction(animations.categories, animations.idle, this.facing, this.anim);
        next = act.name;
      } else if (typeof moved === 'string') {
        next = moved;
      } else {
        // 已有一场移动进行中：重播当前动画，不另设（绝不加载不存在的动作）
        this.playOnce(this.anim);
        return;
      }
    } else {
      const act = S.pickCategoryAction(animations.categories, animations.idle, this.facing, this.anim);
      next = act.name;
    }
    this.playOnce(next);
  },

  handleEnded() {
    // 播放回执：前台视频真的播完了 → 如实回 ended。放在拖拽守卫之前——「播完了」是既成事实，
    // 拖拽守卫管的是动画链怎么推进，不该影响回执的准确性。
    if (this.playback) {
      const done = this.playback;
      this.playback = null; // 先清再上报：后续链式换源不该把它当成「被打断」
      this.reportPlayback(done, 'ended');
    }
    if (this.isPetDormant && this.isPetDormant()) return;
    // 睡觉：动画链的推进归睡觉状态机（start 播完 → loop；end 播完 → 清态回随机链）。
    // 放在拖拽守卫之前：睡着时拖拽不换动画、睡姿照播，start 播完必须照常切 loop，否则松手就停在末帧。
    // 这几条分支都提前 return，其余 ended 逻辑（事件轮换、朝向翻转、随机链）在被拦住时一律不执行。
    if (this.sleeping) {
      const set = this.sleepSet;
      if (set && this.sleepPhase === 'start') {
        this.sleepPhase = 'loop';
        this.anim = set.loop;
        this.once = false;
        this.switchTo(set.loop, false); // 循环段：loop=true、不挂 onended，永远不再触发这里
        return;
      }
      if (this.sleepPhase === 'end') {
        // 醒来收尾：先清睡觉态再回随机链，否则 playIdle 会被自己的门禁挡住
        this.sleeping = false;
        this.sleepSet = null;
        this.sleepPhase = null;
        this.playIdle();
        return;
      }
      // loop 段本不该有 ended；真收到说明前台被别的动画（本地菜单点播）顶掉过，接回睡姿，别停在末帧
      if (set && this.anim !== set.loop) {
        this.anim = set.loop;
        this.once = false;
        this.switchTo(set.loop, false);
      }
      return;
    }
    if (this.dragState.active) return;
    // 占用锁：冻结期间动画链一律不推进，事件动画播完就停在最后一帧。下面几条路都会换源播放，
    // 而它们读的是实时 workState、与 workTick 无关，onWorkTick 的门禁拦不住——尤其「事件动画播完
    // 恢复档位」：持锁者每投一次带 anim 的气泡，说话动画播完就把工作状态动画点回来。
    // 播放回执已在上面上报，不受这一行影响。
    if (this.frozen) return;
    const { animations } = { animations: this.animations };
    // 事件动画播完：回 idle（与 drag/clicks 同分支，不进随机链）；气泡由定时器自动消失，与动画解耦
    const isEvent = S.isEventAnim(animations.events, this.anim);
    if (isEvent) {
      // 工作状态多候选档位：播完一段自动轮换到下一候选，长时间状态不单段重复；仅非终态档位轮换，
      // 终态播完即止；单候选档位由 loop 无限循环（不触发 ended，走不到这里）。
      const nonTerminal = this.workState && this.workState !== 'success' && this.workState !== 'error';
      const nextWork = nonTerminal ? S.nextWorkStatusAnim(animations.events?.workStatus ?? [], this.anim) : null;
      if (nextWork !== null) {
        console.log(
          '[dsh-pet] ' +
            new Date().toTimeString().slice(0, 8) +
            ' pet=' +
            this.pet.id +
            ' workStatus 档内轮换: ' +
            this.anim +
            ' -> ' +
            nextWork,
        );
        this.playOnce(nextWork); // 继续播一遍（once=true）→ ended 再轮换
        return;
      }
      // 非 workStatus 事件动画（余额/碎碎念）播完：workStatus 仍非终态 → 立即恢复档位循环动画，
      // 不进随机链（长事件期间状态不变，随机链会一直播到状态切换才被拉回）
      if (this.resumeWorkStatusAnim()) return;
      if (animations.idle.length) this.playOnce(S.pick(animations.idle, this.anim));
      return;
    }
    if (animations.turn.includes(this.anim)) {
      const next = this.facing === 'left' ? 'right' : 'left';
      this.facing = next; // 立即同步：翻转后的 pickNext 用新朝向过滤 noMirror
    }
    if (animations.drag.includes(this.anim) || animations.clicks.includes(this.anim)) {
      // 互动动画播完：workStatus 非终态时恢复状态循环，否则回 idle（与浏览器同一语义）
      if (this.resumeWorkStatusAnim()) return;
      if (animations.idle.length) this.playOnce(S.pick(animations.idle, this.anim));
      return;
    }
    this.playIdle();
  },

  // 互动/事件动画播完后恢复工作状态档位循环：非终态 → 按当前档位重选动画（避开当前段）；
  // 终态/空闲 → false 不接管，调用方走原逻辑。
  resumeWorkStatusAnim() {
    // 占用锁：冻结期间不许由这条路把工作状态动画点回来——它读的是实时 workState，与 workTick 无关，
    // 持锁者每投一次带 anim 的气泡，说话动画播完就会走到这里。解冻路径是先置 frozen=false 再调它。
    if (this.frozen) return false;
    // 睡觉：自动来源不接管动画——睡姿循环整段归睡觉状态机，醒来由 end 播完回随机链。
    if (this.sleeping) return false;
    const state = this.workState;
    if (!state || state === 'success' || state === 'error') return false;
    const pool = this.animations.events?.workStatus;
    if (!pool || pool.length === 0) return false;
    const idx = S.WORK_STATUS_INDEX[state];
    const slot = pool[idx];
    if (slot === undefined) return false;
    const name = S.pickSlot(slot, this.anim); // 避开当前正播动画（避免连续重复）
    console.log(
      '[dsh-pet] ' + new Date().toTimeString().slice(0, 8) + ' pet=' + this.pet.id + ' 恢复工作状态动画: ' + name,
    );
    const rotating = Array.isArray(slot) && slot.length > 1;
    if (rotating)
      this.playOnce(name); // 多候选：播完由 handleEnded 轮换
    else this.switchTo(name, false); // 单候选：无限循环
    return true;
  },

  // 睡觉期间被冻结暂停的那段接回播放（冻结只 pause、不换源，原地续播即可，start 播完照样能走 handleEnded）。
  // 不在睡返回 false，让调用方继续走它原来的恢复路径。
  resumeSleepAnim() {
    if (!this.sleeping) return false;
    const el = this.front === 0 ? this.videoA : this.videoB;
    if (el) el.play().catch(() => {});
    return true;
  },

  // 漫游（rAF 驱动，动画首尾各 leadSec/tailSec 秒原地不动；几何在 shared/planMove）。
  // preferredName 传入时固定用该动画（菜单点播移动动画），否则与随机链一致随机选。
  tryMove(preferredName, playbackId) {
    if (this.moveRef !== null || this.pendingMove || this.throwRef !== null) return true;
    const moves = this.animations.moves;
    const actions = moves.actions;
    if (!actions.length) return false;
    const chosen = preferredName
      ? actions.find((a) => a.name === preferredName) || null
      : actions[Math.floor(Math.random() * actions.length)];
    if (!chosen) return false;
    const mp = Object.assign({}, moves.default, chosen.params || {});
    // 朝向 → 走路方向：只看当前 facing。turn 播完会立即同步朝向，所以这里不能再做 XOR 修正，
    // 否则方向会多翻一次（镜像朝右、人往左走）。
    const dir = this.facing === 'right' ? 1 : -1;
    const W = VIEW.w;
    const H = VIEW.h;
    const distScale = this.size / S.PET_REF_WIDTH;
    const cx = this.currentCenterX();
    const cy = this.currentCenterY();
    // 落点按显示器判定：默认走并集（能骑缝跨屏，但走不进外接矩形里的空洞）。confineToScreen 开启时
    // 只按宠物现在所在那块屏判定，屏缝与空洞一样当墙、越界那一步直接取消。抛掷是逐帧物理边界，
    // 漫游是一次性落点规划、没有反弹语义；宠物落在空洞里时 resolveRect 取最近那块屏，仍走得动。
    const wanderArea = this.confineToScreen ? S.resolveRect(AREAS, cx, cy) : null;
    const plan = S.planMove({
      cx,
      cy,
      W,
      H,
      dir,
      minDist: mp.minDist * distScale,
      maxDist: mp.maxDist * distScale,
      margin: mp.margin, // 同 position() 的 marginX/marginY：配置值不再乘 scale
      halfW: this.halfW,
      sideAllow: this.sideAllow,
      areas: wanderArea ? [wanderArea] : AREAS,
    });
    if (!plan) return false;
    this.pendingMove = { ...plan, dir, leadSec: mp.leadSec, tailSec: mp.tailSec };
    this.anim = chosen.name;
    this.once = true;
    this.switchTo(chosen.name, true, playbackId);
    return chosen.name;
  },
});
