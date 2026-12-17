/**
 * 右键菜单：打开/关闭、叶子动作派发，以及菜单里用到的自绘节点渲染。
 *
 * PetSprite 由 sprite.js 定义，本文件只往原型上挂方法，必须在其后加载。
 * 菜单结构与文案来自 shared-core（两端同一份）；这里只决定点下去之后做什么。
 * @module dsh-pet/runtime/electron-helper/sprite-menu
 */
'use strict';

// 菜单首项文案随宿主形态变：桌面应用唤起主窗口，独立模式打开本机 AI 设置页，web 宿主打开站点。
const OPEN_LABEL = { desktop: '打开软件', standalone: '打开 AI 设置', web: '打开网站' };

/** 睡觉拒绝台词的气泡时长（ms）：比默认 10s 略短，它只是「被打扰了」的一句回绝。 */
const SLEEP_REFUSE_BUBBLE_MS = 8000;

/**
 * 触屏 / 窄屏下钻式菜单挂载：
 * - 单面板渲染，支持点击分支向下钻取并用「‹ 返回」回到上一级，无需 hover 即可畅选全部子菜单（动作、配图、桌宠大小等）；
 * - 带透明遮罩，点外部立即关闭且不误触宿主页按钮；所有菜单项最小高度 40px，适配手机与平板手指点击。
 */
function mountTouchMenu(opts) {
  const { tree, x, y, clamp, title, onAction, onClose } = opts;
  const c =
    clamp && Number.isFinite(clamp.x + clamp.y + clamp.w + clamp.h)
      ? clamp
      : { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight };

  const backdrop = document.createElement('div');
  backdrop.className = 'pet-touch-menu-backdrop';
  backdrop.addEventListener('contextmenu', (e) => e.preventDefault());

  const panel = document.createElement('div');
  panel.className = 'pet-touch-menu';
  panel.setAttribute('role', 'menu');
  panel.addEventListener('contextmenu', (e) => e.preventDefault());

  const head = document.createElement('div');
  head.className = 'pet-touch-menu-head';
  const list = document.createElement('div');
  list.className = 'pet-touch-menu-list';
  panel.appendChild(head);
  panel.appendChild(list);

  const stack = [{ title: title || '桌宠菜单', nodes: tree }];
  const openedAt = performance.now();
  let closed = false;

  const positionPanel = () => {
    const pad = 10;
    const pw = panel.offsetWidth || 240;
    const ph = panel.offsetHeight || 260;
    const maxL = Math.max(c.x + pad, c.x + c.w - pw - pad);
    const maxT = Math.max(c.y + pad, c.y + c.h - ph - pad);
    // 靠近屏幕底半区时优先向上展开，避免压住手指或被底部栏遮挡
    const preferTop = y > c.y + c.h * 0.52 ? y - ph - 12 : y + 10;
    const preferLeft = x > c.x + c.w * 0.55 ? x - pw + 24 : x - 24;
    panel.style.left = Math.round(Math.max(c.x + pad, Math.min(preferLeft, maxL))) + 'px';
    panel.style.top = Math.round(Math.max(c.y + pad, Math.min(preferTop, maxT))) + 'px';
  };

  const close = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKeyDown, true);
    backdrop.remove();
    panel.remove();
    if (onClose) onClose();
  };

  const onKeyDown = (e) => {
    if (closed) return;
    if (e.key === 'Escape') close();
  };

  const renderLevel = () => {
    const cur = stack[stack.length - 1];
    head.innerHTML = '';
    if (stack.length > 1) {
      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'pet-touch-menu-back';
      backBtn.textContent = '‹ 返回';
      backBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (stack.length > 1) {
          stack.pop();
          renderLevel();
        }
      });
      head.appendChild(backBtn);
    }
    const titleEl = document.createElement('span');
    titleEl.className = 'pet-touch-menu-title';
    titleEl.textContent = cur.title;
    head.appendChild(titleEl);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'pet-touch-menu-close';
    closeBtn.setAttribute('aria-label', '关闭菜单');
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      close();
    });
    head.appendChild(closeBtn);

    list.innerHTML = '';
    list.scrollTop = 0;
    for (const node of cur.nodes) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pet-touch-menu-item';
      const isBranch = Array.isArray(node.children);
      if (!isBranch && node.thumb) {
        const img = document.createElement('img');
        img.className = 'pet-touch-menu-thumb';
        img.src = node.thumb;
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        btn.appendChild(img);
        btn.classList.add('is-pic');
      }
      const lbl = document.createElement('span');
      lbl.className = 'pet-touch-menu-label';
      lbl.textContent = node.label;
      btn.appendChild(lbl);
      if (isBranch) {
        const arrow = document.createElement('span');
        arrow.className = 'pet-touch-menu-arrow';
        arrow.textContent = '›';
        btn.appendChild(arrow);
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          stack.push({ title: node.label, nodes: node.children });
          renderLevel();
        });
      } else {
        if (node.hint && !/Ctrl|Cmd|Shift|Alt|键/i.test(node.hint)) {
          const hint = document.createElement('span');
          hint.className = 'pet-touch-menu-hint';
          hint.textContent = node.hint;
          btn.appendChild(hint);
        }
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          close();
          onAction(node);
        });
      }
      list.appendChild(btn);
    }
    positionPanel();
  };

  // 防长按松手瞬间落到遮罩上导致菜单秒关：留 140ms 宽限
  const onBackdropDismiss = (e) => {
    if (performance.now() - openedAt < 140) return;
    e.preventDefault();
    e.stopPropagation();
    close();
  };
  backdrop.addEventListener('pointerdown', onBackdropDismiss);
  backdrop.addEventListener('click', onBackdropDismiss);

  document.body.appendChild(backdrop);
  document.body.appendChild(panel);
  document.addEventListener('keydown', onKeyDown, true);
  renderLevel();

  return { el: panel, close };
}

Object.assign(PetSprite.prototype, {
  buildPetMenuTree() {
    // 桌面专属工具根项 + 共享菜单树（动作 → 分类 → 具体动画）。碎碎念/对话无条件显示：手动触发
    // 不受 whisperEnabled 限制（该字段只影响自动轮询）。首项文案与去向随宿主形态变，见 OPEN_LABEL。
    // 顺序：打开软件 / 余额 / 待办 / 碎碎念 / 对话 / 配图 / 睡觉 → 动作树 → 显示位置 / 重载配置 / 回到初始位置。
    const tools = IS_BROWSER_MODE
      ? [
          {
            label: '打开 AI 设置',
            action: 'open-site',
            hint: OPEN_SHORTCUT_HINT,
          },
          // 独立模式无余额接口，浏览器嵌入下改接 EZ-Up 后端「今日学习统计」与「学习计划」
          { label: '今日学习统计', action: 'study-stats' },
          { label: '学习计划', action: 'study-plan' },
          { label: '待办事项', action: 'todo', hint: S.TODO_HOTKEY_HINT },
          { label: '碎碎念', action: 'whisper' },
          { label: '对话', action: 'chat', hint: S.CHAT_HOTKEY_HINT },
        ]
      : [
          {
            label: OPEN_LABEL[OPEN_TARGET],
            action: 'open-site',
            hint: OPEN_SHORTCUT_HINT,
          },
          // 「查看余额」无条件显示：关了 balanceEnabled 的宠物也能点，手动请求不受开关限制，点了一定给答复。
          { label: '查看余额', action: 'show-balance' },
          // 「待办事项」是待办面板的唯一入口（单击宠物不再弹面板），排在余额之后。
          { label: '待办事项', action: 'todo', hint: S.TODO_HOTKEY_HINT },
          { label: '碎碎念', action: 'whisper' },
          { label: '对话', action: 'chat', hint: S.CHAT_HOTKEY_HINT },
        ];
    const memeBranch = S.buildMemeBranch(this.pet, (name) => S.memeThumbUrl(BASE, this.pet.assetRoot, name));
    if (memeBranch) tools.push(memeBranch);
    if (Array.isArray(this.animations.sleep) && this.animations.sleep.length > 0) {
      if (this.sleeping) tools.push({ label: '起来', action: 'wake', hint: S.SLEEP_HOTKEY_HINT });
      else tools.push({ label: '睡觉', action: 'sleep', hint: S.SLEEP_HOTKEY_HINT });
    }
    const tail = IS_BROWSER_MODE
      ? [
          {
            label: '桌宠大小',
            children: [
              { label: '小', action: 'set-size-preset', preset: 'sm', hint: currentSizePreset === 'sm' ? '当前' : '' },
              { label: '中', action: 'set-size-preset', preset: 'md', hint: currentSizePreset === 'md' ? '当前' : '' },
              { label: '大', action: 'set-size-preset', preset: 'lg', hint: currentSizePreset === 'lg' ? '当前' : '' },
            ],
          },
          { label: '隐藏桌宠', action: 'hide-pet' },
          { label: '刷新桌宠', action: 'reload' },
          { label: '回到初始位置', action: 'home' },
        ]
      : [
          S.displayMenuBranch(),
          { label: '重载配置', action: 'reload' },
          { label: '回到初始位置', action: 'home' },
        ];
    const more = S.buildMoreBranch(this.menuItems);
    return tools.concat(S.buildMenuTree(this.animations), tail, more ? [more] : []);
  },

  /** 在视口坐标 (x, y) 打开宠物菜单：移动端 / 平板端 / 窄屏自动采用下钻式触屏菜单，桌面宽屏沿用经典级联右键菜单。 */
  openMenuAt(x, y, opts) {
    if (this.menuOpen) this.closeMenu();
    if (this.captured && typeof this.openCapsuleMenuAt === 'function') {
      this.openCapsuleMenuAt(x, y, opts);
      return;
    }
    this.stopThrow(); // 菜单弹出前停住飞行中的宠物
    this.stopMove(); // 菜单悬停期间宠物不漫游
    const tree = this.buildPetMenuTree();
    if (!tree.length) return;
    const useTouchMenu =
      IS_BROWSER_MODE && (Boolean(opts && opts.isTouch) || isCoarseTouchEnvironment() || VIEW.w < 680);
    this.menuOpen = true;
    this.menuIsTouch = useTouchMenu;
    this.setTip(false);
    this.setInteractive(true); // 菜单是窗口内 DOM：悬停/操作期间整窗保持可交互，关闭后恢复命中区穿透
    this.syncInputBusy();
    window.__dshPetDebug.menuOpen = true;
    const mountOpts = {
      tree,
      x: Number.isFinite(x) ? x : this.pos.x + this.halfW,
      y: Number.isFinite(y) ? y : this.pos.y + this.halfH,
      title: this.pet.name || '桌宠菜单',
      // 只允许在「窗口 ∩ 工作区」内显示：宠物贴边时外扩余量伸出屏幕，菜单走进那里会被 OS 裁掉
      clamp: this.visibleClampRect(),
      onAction: (leaf) => this.onMenuAction(leaf),
      // 菜单被点外/Esc 关闭（非菜单项路径）：同样复位可交互标记，恢复命中区判定
      onClose: () => {
        this.menuOpen = false;
        this.menuIsTouch = false;
        this.menuClose = null;
        window.__dshPetDebug.menuOpen = false;
        this.syncInputBusy();
        if (!this.inputBusy()) this.setInteractive(false);
      },
    };
    const m = useTouchMenu ? mountTouchMenu(mountOpts) : S.mountContextMenu(mountOpts);
    this.menuClose = m.close;
    this.syncInputRegions(); // mount 完成布局后才能读取菜单矩形
  },

  onContextMenu(e) {
    e.preventDefault();
    const d = this.dragState;
    if (d.dragging || this.justDragged || this.menuOpen || this.touchMenuJustOpened) return;
    // 安卓 / 鸿蒙浏览器在长按未松手（d.active === true）时会直接派发 contextmenu：
    // 不再错误拦截，而是先干净中止按压状态再弹出触屏菜单。
    if (d.active && !d.dragging) {
      this.triggerTouchContextMenu(e.clientX, e.clientY);
      return;
    }
    const isTouch = Boolean(e._fromTouch) || isCoarseTouchEnvironment();
    this.openMenuAt(e.clientX, e.clientY, { isTouch });
  },

  /** keepFacing = 调用方已显式指定朝向：跳过下面「文字类动画点播前强制朝左」的镜像修正，显式值优先。 */
  onMenuAction(leaf, keepFacing, fromHost) {
    this.closeMenu();
    if (!leaf || typeof leaf !== 'object') return;
    if (leaf.action === 'set-size-preset') {
      this.applySizePreset(leaf.preset);
      return;
    }
    if (leaf.action === 'hide-pet') {
      if (IS_BROWSER_MODE && typeof this.captureIntoCapsule === 'function') {
        this.captureIntoCapsule();
      }
      return;
    }
    // 睡觉：打扰类动作在点击这一刻就拒绝——弹一句台词，什么都不执行。持锁时让路（锁=控制权交给第三方）。
    // 对话弹窗、待办面板、点播动画都是渲染端行为，宿主闸门拦不到；两端用同一份放行判定。
    if (this.sleeping && !this.frozen && !fromHost && !S.isSleepAllowedAction(leaf.action)) {
      const pool = Array.isArray(this.pet.sleepRefuseTexts) ? this.pet.sleepRefuseTexts : [];
      const text = pool[Math.floor(Math.random() * pool.length)];
      if (text !== undefined) this.showWhisper(text, undefined, undefined, SLEEP_REFUSE_BUBBLE_MS, false);
      return;
    }
    if (leaf.action === 'third-party') {
      // 第三方菜单项：只把 (owner, label) 交给宿主，具体做什么由注册方自己查 /menu/events。
      // 带上宠物 id——同一条菜单项在不同宠物上被点，注册方要能分辨是哪只。
      if (leaf.owner) {
        S.postAction(BASE + '/menu/click', { owner: leaf.owner, label: leaf.label, pet: this.pet.id }).catch(() => {
          /* 上报失败不影响本地：注册方下次轮询自然拿不到这次触发 */
        });
      }
      return;
    }
    if (leaf.action === 'open-site') {
      if (IS_BROWSER_MODE) postInputState({ action: 'open-ai-settings' });
      else if (window.petBridge) window.petBridge.openDshSite(ORIGIN); // 系统默认浏览器打开（等效 Ctrl+点击链接）
      return;
    }
    if (leaf.action === 'study-stats') {
      if (IS_BROWSER_MODE) postInputState({ action: 'study-stats' });
      return;
    }
    if (leaf.action === 'study-plan') {
      if (IS_BROWSER_MODE) postInputState({ action: 'study-plan' });
      return;
    }
    if (leaf.action === 'show-balance') {
      if (IS_BROWSER_MODE) return;
      this.showBalanceFromMenu(); // 立即拉余额并展示（无需等 1s 触发轮询，展示路径与周期触发一致）
      return;
    }
    if (leaf.action === 'sleep' || leaf.action === 'wake') {
      // 只发请求，画面等 sleep 叶子回来才动：三段名与时机都由宿主/渲染端状态机决定（见 setSleep）
      this.postSleepAction(leaf.action);
      return;
    }
    if (leaf.action === 'whisper') {
      // leaf.image 只在「配图」菜单的子项上出现：指定这一句用哪张图，其余入口不带（仍随机抽图）。
      this.showWhisperFromMenu(leaf.image); // 立即让 host 强制新生成一句并展示（绕过节流；展示路径与周期触发一致）
      return;
    }
    if (leaf.action === 'chat') {
      this.showChatFromMenu(); // 打开对话弹窗（记忆经 host /chat 读写，浏览器/桌面同一实例共享）
      return;
    }
    if (leaf.action === 'todo') {
      this.toggleTodo(); // 打开待办面板（右键菜单入口）
      return;
    }
    if (leaf.action === 'home') {
      this.goHome(); // 停漫游/移动，清会话位置，回配置角落
      return;
    }
    if (leaf.action === 'set-display') {
      this.setPetDisplay(leaf.display); // 改这只宠物的显示位置：写 display 配置，由宿主重载生效
      return;
    }
    if (leaf.action === 'reload') {
      this.reloadDesktop(); // 请宿主重启桌面 Helper：全部桌面宠物窗口按最新配置重建
      return;
    }
    if (!leaf.anim) return;
    // 回执归属：这一段若来自第三方点播，编号跟着换源走（自播动画传 null）
    const playbackId = typeof leaf.playbackId === 'string' && leaf.playbackId ? leaf.playbackId : null;
    // 文字类（noMirror）朝右是镜像的：点播前强制朝左，避免文字镜像。keepFacing 时跳过（显式值优先）。
    if (!keepFacing && S.isNoMirrorAnimation(this.animations.categories, leaf.anim) && this.facing === 'right') {
      this.facing = 'left';
    }
    // 点播移动动画：走真实移动（与随机游走同一套），只有「选哪个动画」由菜单决定；挪不动则退化纯播放。
    if (this.animations.moves.actions.some((a) => a.name === leaf.anim)) {
      const moved = this.tryMove(leaf.anim, playbackId);
      if (moved === false) this.playOnce(leaf.anim, playbackId);
      // moved === true = 已有移动/抛掷在进行中（没换源）：本段不会真的播起来 → 如实回 failed/busy
      else if (moved === true && playbackId) this.reportPlayback(playbackId, 'failed', 'busy');
      return;
    }
    this.playOnce(leaf.anim, playbackId);
  },

  closeMenu() {
    if (this.menuClose) {
      this.menuClose();
      this.menuClose = null;
    }
    this.menuOpen = false;
    this.menuIsTouch = false;
    if (this.ballEl) this.ballEl.classList.remove('is-menu-open');
    window.__dshPetDebug.menuOpen = false;
    this.syncInputBusy(); // 菜单关：若没有别的占用（拖拽/弹窗）则交还常规判定
    if (!this.inputBusy()) this.setInteractive(false);
  },

  // 「查看余额」菜单：POST 动作让宿主刷新余额。结果这里什么都不用做——写叶子会让版本号变，
  // 挂着的长轮询那一拍立刻返回并展示（同一展示路径）。数据只有一个出口（S），菜单只负责让它刷新。
  // 不做 balanceEnabled 门控：手动请求不受开关限制，关了余额的宠物被点一次也该看到数据。
  showBalanceFromMenu() {
    S.postAction(BALANCE_URL)
      .then((ok) => {
        if (!ok) console.warn('[dsh-pet] 菜单查看余额：刷新动作未成功');
      })
      .catch((e) => {
        console.error('[dsh-pet] 菜单查看余额异常', e);
      });
  },

  // 「碎碎念」菜单：POST 动作让宿主立即新生成一句（写进 S）。动作不回文本，文本随版本号变化由
  // 挂着的长轮询送达。手动触发不受 whisperEnabled 限制（该字段只关自动周期）。
  // image 给了就只用这张（「配图」菜单点的是具体某张）：不在池内宿主回 unknown-image，本端只记日志。
  showWhisperFromMenu(image) {
    // surface 必填：本窗口就是桌面端
    // 桌面窗口是 file://，语音接口得走 bridge 绝对地址；念不念由 say.voiceTo 决定，
    // 本端身份在启动时已经 S.setSurface('desktop') 登记过。
    S.setVoiceBase(BASE);
    // 图名是配置里的中文键，必须编码（可能含空格与全角字符）
    const pic = image ? '&image=' + encodeURIComponent(image) : '';
    S.postAction(WHISPER_URL + '?pet=' + encodeURIComponent(this.pet.id) + '&surface=' + PET_SURFACE + pic)
      .then((ok) => {
        if (!ok)
          console.warn('[dsh-pet] 菜单碎碎念：生成动作未成功 pet=' + this.pet.id + (image ? ' image=' + image : ''));
      })
      .catch((e) => {
        console.warn('[dsh-pet] 菜单碎碎念异常', e);
      });
  },

  // 「对话」菜单：最简输入框（shared 组件）——回车发送后弹窗消失，回复用碎碎念同款显示（说话动画 +
  // 气泡 10s），只多一步用户输入。记忆经宿主 /chat 读写，同一实例的浏览器与桌面共享。
  // 弹窗跟随身体命中区 this.hit（桌宠在视频中间，视频框右上角 ≠ 宠物右上角），超出视口自动夹回；
  // 弹窗是窗口内 DOM，期间整窗保持可交互，关闭后恢复命中区穿透。
  /** 悬停时粘贴一张图：弹窗没开就带着图打开，开着就塞进去；纯文字交给系统自己处理。 */
  onPasteImage(e) {
    if (IS_BROWSER_MODE) return;
    if (!this.hoverBody) return;
    // 焦点在输入框里是正常粘贴，抢了会把文字粘丢——那种情况弹窗自己会接
    const active = document.activeElement;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.isContentEditable)) return;
    const file = S.firstImageFromClipboard(e.clipboardData);
    if (!file) return;
    e.preventDefault();
    if (this.chatMount) {
      void this.chatMount.setImageFile(file);
      return;
    }
    this.showChatFromMenu(file);
  },

  /** 截一帧（主进程取宠物所在屏）；形状与浏览器侧 EncodedImage 一致，拿不到就抛给调用方决定。 */
  async captureEncoded() {
    if (!window.petBridge || typeof window.petBridge.captureScreen !== 'function') {
      throw new Error('当前环境不支持截屏');
    }
    const shot = await window.petBridge.captureScreen();
    if (!shot) throw new Error('没有取到屏幕画面');
    return {
      base64: shot.data,
      mediaType: shot.mediaType,
      bytes: shot.bytes,
      width: shot.width,
      height: shot.height,
      resized: true,
      previewUrl: 'data:' + shot.mediaType + ';base64,' + shot.data,
    };
  },

  /** 截图快捷键：弹窗开着就把图塞进当前弹窗，没开就带着图打开；截不到也开弹窗把原因写出来。 */
  async screenshotFromShortcut() {
    let encoded;
    try {
      encoded = await this.captureEncoded();
    } catch (error) {
      const reason = '截屏失败：' + (error && error.message ? error.message : error);
      if (this.chatMount) {
        this.chatMount.flash(reason);
        return;
      }
      this.showChatFromMenu();
      if (this.chatMount) this.chatMount.flash(reason);
      return;
    }
    if (this.chatMount) {
      this.chatMount.setEncoded(encoded);
      return;
    }
    this.showChatFromMenu(undefined, encoded);
  },

  showChatFromMenu(image, encoded) {
    if (IS_BROWSER_MODE) {
      const hr = this.hit ? this.hit.getBoundingClientRect() : null;
      postInputState({
        action: 'open-pet-chat',
        anchor:
          hr && hr.width > 0 && hr.height > 0
            ? { x: hr.left, y: hr.top, width: hr.width, height: hr.height }
            : { x: this.pos.x, y: this.pos.y, width: this.size, height: this.height },
      });
      return;
    }
    if (this.chatMount) {
      this.chatMount.close();
      this.chatMount = null;
      return; // 已开着：先关旧的
    }
    // 语音接口同样走同源/bridge 地址；念不念由 say.voiceTo 决定（本端身份启动时已 setSurface(PET_SURFACE)）
    S.setVoiceBase(BASE);
    const m = S.mountChatDialog({
      petId: this.pet.id,
      baseUrl: BASE + '/chat',
      surface: PET_SURFACE,
      x: Math.max(4, this.hit.getBoundingClientRect().right + 6),
      y: Math.max(4, this.hit.getBoundingClientRect().top + 6),
      // 浏览器模式下后端 OpenAI 兼容链明确拒绝图片且独立模式无语音识别，禁用图片/截屏/语音输入
      ...(!IS_BROWSER_MODE && image ? { initialImage: image } : {}),
      ...(!IS_BROWSER_MODE && encoded ? { initialEncoded: encoded } : {}),
      ...(!IS_BROWSER_MODE ? { capture: () => this.captureEncoded() } : {}),
      ...(IS_BROWSER_MODE ? { hearUrl: '' } : {}),
      // 弹窗同菜单：浏览器模式按整个视口夹取，桌面端按「窗口 ∩ 工作区」夹取
      clamp: this.visibleClampRect(),
      onSent: () => {
        // 发送成功：回复已写进 S → 版本号变 → 挂着的长轮询立刻返回并弹气泡
        console.info('[dsh-pet] 对话已发送 pet=' + this.pet.id);
      },
      onClose: () => {
        this.chatMount = null;
        this.chatOpen = false;
        window.__dshPetDebug.chatOpen = false;
        this.syncInputBusy(); // 弹窗关：交还常规判定（菜单还开着的话仍保持忙）
        if (!this.menuOpen) this.setInteractive(false); // 无菜单时恢复命中区穿透
      },
    });
    if (IS_BROWSER_MODE && m && m.el) {
      // 拦截浏览器模式下对聊天框粘贴图片，避免贴进不可发送的附件
      m.el.addEventListener(
        'paste',
        (ev) => {
          if (S.firstImageFromClipboard(ev.clipboardData)) {
            ev.preventDefault();
            ev.stopImmediatePropagation();
          }
        },
        true,
      );
    }
    this.chatMount = m;
    this.chatOpen = true; // 穿透守卫：弹窗期间整窗保持可交互
    window.__dshPetDebug.chatOpen = true;
    this.syncInputBusy();
    this.setInteractive(true);
  },

  // 快捷键「按住 M 说话」的两端：按下时若没有弹窗就先开一个，再让它开录；松开只收尾、不关窗，
  // 识别结果落进输入框等用户确认（不自动发送）。
  startHearChat() {
    if (!this.chatMount) this.showChatFromMenu();
    if (this.chatMount) this.chatMount.startHear();
  },

  stopHearChat() {
    if (this.chatMount) this.chatMount.stopHear();
  },

  // 待办面板开关：面板占气泡槽（优先级最高），期间整窗保持可交互，关闭后交还命中区穿透。
  // 与浏览器半侧共用 shared/todo/panel，只有接口基址不同（桌面是 file:// 页面，必须绝对地址）。
  toggleTodo() {
    if (this.todoPanel) {
      this.closeTodo();
      return;
    }
    const panel = S.createTodoPanel({
      baseUrl: BASE + '/todos',
      onClose: () => this.closeTodo(),
      // 点宠物本体不收起：拖它走是常见需求，收起就没法一边看清单一边挪位置。
      keepOpenOn: (target) => typeof target?.closest === 'function' && target.closest('.pet-hit') !== null,
    });
    // replaceChildren 而不是 appendChild：气泡里还留着上一次渲染的行（碎碎念/余额），
    // 而 renderBubble 在面板开着时会提前返回、走不到清空那一步，不清就会叠在面板上方。
    this.bubble.replaceChildren(panel.el);
    this.todoPanel = panel;
    this.todoOpen = true;
    window.__dshPetDebug.todoOpen = true;
    this.renderBubble();
    this.syncInputBusy();
    this.setInteractive(true);
  },

  // 收起待办面板：摘掉面板节点、撤掉气泡变体类，再把槽位交回正常判定。
  closeTodo() {
    const panel = this.todoPanel;
    if (!panel) return;
    panel.dispose();
    this.todoPanel = null;
    this.todoOpen = false;
    window.__dshPetDebug.todoOpen = false;
    this.renderBubble();
    if (!this.menuOpen && !this.chatOpen) this.setInteractive(false);
  },

  // 「回到初始位置」菜单：停掉漫游/移动，清掉会话位置，回到配置角落
  goHome() {
    this.stopThrow();
    this.stopMove();
    this.customPos = null;
    this.position();
  },

  // 「重载配置」菜单：请宿主重启桌面 Helper，与设置页「保存」同一条重启路径（宿主 POST /reload →
  // syncDesktop）。不在渲染端就地重拉：窗口数量/display/size 由宿主按 DSH_PET_PETS 建，且全局轮询是
  // 一次性启动的（loopsStarted），就地重建会漏启新循环或留下旧定时器。
  // 本请求由即将被重启的进程发出，响应可能永远不回（宿主杀进程时回调地址已失效），故不 await、
  // 不重试，失败只记日志——重载本身就是把本进程换掉。
  reloadDesktop() {
    if (IS_BROWSER_MODE) {
      location.reload();
      return;
    }
    fetch(BASE + '/reload', { method: 'POST' }).catch((e) => {
      console.warn('[dsh-pet] 重载配置请求失败（宿主不可达？）', e);
    });
  },

  // 「显示位置」菜单：改这一只宠物的 display，写它自己的配置，再由宿主重载生效。取值直接来自菜单项，
  // 渲染端不做推导（当前状态以配置为准）。不就地开关窗：窗口是进程启动时按 DSH_PET_PETS 一次性建的。
  // 与 reloadDesktop 同一处境：选「仅网页/都不」时本进程会在重载中被换掉，故不 await、不重试。
  setPetDisplay(display) {
    if (IS_BROWSER_MODE || !display) return;
    fetch(BASE + '/pet-display', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: this.pet.id, display }),
    }).catch((e) => {
      console.warn('[dsh-pet] 显示位置请求失败（宿主不可达？）', e);
    });
  },

  /**
   * 自定义节点树 → DOM（custom 形态的渲染器）。
   *
   * tag 与样式白名单在 shared 的解析层已裁过，这里只做映射：不用 innerHTML，文本走 createTextNode，
   * 第三方内容因而没有注入面。样式键是 camelCase，直接赋给 el.style 即可。
   */
  renderTree(node) {
    const el = document.createElement(node.tag);
    if (node.style) {
      for (const [key, value] of Object.entries(node.style)) el.style[key] = value;
    }
    if (node.tag === 'img') {
      el.src = node.src || '';
      el.alt = '';
      return el;
    }
    // 文本与子节点可同时存在：先文本、后子节点（与 textContent + appendChild 的顺序一致）
    if (node.text) el.appendChild(document.createTextNode(node.text));
    for (const child of node.children || []) el.appendChild(this.renderTree(child));
    return el;
  },
});
