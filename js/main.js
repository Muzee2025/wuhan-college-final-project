/* ============================================================
   main.js —— 全部交互逻辑
   ------------------------------------------------------------
   按模块划分，每个模块是一个独立的「立即执行函数」或函数：

     1. 工具函数
     2. 导航（滚动变色 / 锚点高亮）
     3. 滚动入场动画（IntersectionObserver）
     4. 武院八景 3D 轮播
     5. 栖居武院 图片流渲染
     6. 食味武院 便当盒网格 + 筛选
     7. 校园文脉 时间轴
     8. 首页花瓣粒子（canvas）
     9. 鼠标视差
    10. 八景详情浮层（点开卡片看介绍）
    11. 背景音乐（首次交互后淡入）
    12. 启动

   数据全部来自 data.js（SCENERY / LIVING / FOODS / HISTORY / BGM）
   ============================================================ */

(function () {
  'use strict';

  /* ============================================================
     1. 工具函数
     ============================================================ */

  /** 选中单个元素 */
  const $ = (sel, root = document) => root.querySelector(sel);

  /** 选中多个元素，返回真数组 */
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  /** 限制数值范围 */
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

  /** 用户是否开启了「减少动态效果」 */
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* 模块之间互相要用的几个函数，挂在这个对象上。
     谁先初始化都不会出问题：用一个之前先判断有没有。 */
  const app = {};

  /* ------------------------------------------------------------
     图片原始尺寸表
     ------------------------------------------------------------
     给 <img> 补 width / height 属性用。值是每张图的真实像素尺寸。

     为什么需要：
     浏览器拿到 width/height 后，在图片解码完成之前就知道它的宽高比，
     可以提前把位置留出来。否则图片加载完成的瞬间可能引起一次重排。

     注意：本项目里加这两个属性**不会改变任何视觉效果**。
     因为 CSS 里已经写了
         img { width: 100%; height: 100%; object-fit: cover }
     图片的实际显示尺寸由容器决定，属性里的数字只作为「原始比例」的参考。
     换句话说，这是给浏览器的提示，不是布局依据。

     为什么放在 main.js 而不是 data.js：
     data.js 是内容数据，每条记录讲的是「这一景是什么」。
     宽高属于图片文件自身的属性，混进内容数据里会让那 8 条、8 条、6 条
     记录每条都多两个纯技术性的数字，读起来更费劲。
     单独一张表，改图片时只动这一处。
     ------------------------------------------------------------ */
  const IMG_SIZE = {
    'food-chuyuan-1.jpg': [915, 675],
    'food-chuyuan-2.jpg': [940, 670],
    'food-dish.jpg': [825, 1100],
    'food-hanyuan.jpg': [860, 460],
    'food-street.jpg': [1100, 825],
    'food-xiangcai.jpg': [465, 452],
    'hero-gate.jpg': [1920, 866],
    'life-balcony.jpg': [1100, 825],
    'life-corridor.jpg': [825, 1100],
    'life-dorm-bath.jpg': [1100, 825],
    'life-dorm-bed.jpg': [1100, 825],
    'life-dorm-gate.jpg': [825, 1100],
    'life-dorm-room.jpg': [825, 1100],
    'life-dorm-wash.jpg': [825, 1100],
    'life-laundry.jpg': [1100, 825],
    'view-bridge.jpg': [1300, 736],
    'view-lake.jpg': [731, 1300],
    'view-library.jpg': [1300, 647],
    'view-pavilion.jpg': [1300, 721],
    'view-penguin.jpg': [1300, 649],
    'view-pyramid.jpg': [979, 1300],
    'view-snow.jpg': [1300, 649],
    'view-tower.jpg': [731, 1300]
  };

  /** 从路径里取出文件名，查尺寸表，拼成 width/height 属性字符串 */
  function sizeAttrs(src) {
    const name = String(src).split('/').pop();
    const dim = IMG_SIZE[name];
    // 查不到就返回空字符串：宁可少两个属性，也不要写错尺寸
    return dim ? `width="${dim[0]}" height="${dim[1]}"` : '';
  }

  /* ============================================================
     2. 导航
     ------------------------------------------------------------
     2.1 滚动超过 80px 时给导航加 .is-scrolled（毛玻璃效果）
     2.2 滚动时高亮当前所在的板块（滚动监听 + 位置比较）
     ============================================================ */
  function initNav() {
    const nav = $('#nav');
    const links = $$('.nav__link');
    const sections = $$('main section[id]');


    /* ---------- 2.1 滚动状态 ---------- */
    let lastY = -1;

    /* 滚动进度条：已滚距离 / 可滚总距离 */
    const progress = $('#scroll-progress');

    function updateProgress() {
      if (!progress) return;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const pct = max > 0 ? (window.scrollY / max) * 100 : 0;
      progress.style.width = pct + '%';
    }

    function onScroll() {
      const y = window.scrollY;

      updateProgress();


      // 只在跨过阈值时才改 class，避免每帧都操作 DOM
      if (y > 80 && lastY <= 80) nav.classList.add('is-scrolled');
      if (y <= 80 && lastY > 80) nav.classList.remove('is-scrolled');
      lastY = y;

      updateActiveLink(y);
    }

    /* ---------- 2.2 高亮当前板块 ---------- */
    function updateActiveLink(y) {
      // 视口中线偏上一点的位置，用来判断"当前在看哪个板块"
      const probe = y + window.innerHeight * 0.35;

      let currentId = sections.length ? sections[0].id : '';

      sections.forEach((sec) => {
        if (sec.offsetTop <= probe) currentId = sec.id;
      });

      links.forEach((link) => {
        link.classList.toggle(
          'is-active',
          link.getAttribute('href') === '#' + currentId
        );
      });
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();


  }

  /* ============================================================
     3. 滚动入场动画
     ------------------------------------------------------------
     原理：IntersectionObserver 是浏览器原生的「元素进入视口」监听器。
          它比监听 scroll 再逐个算位置要省性能，因为计算在浏览器内部完成，
          而且是异步的，不会阻塞滚动。
          这里用 threshold 控制"露出多少才算进入"。
     ============================================================ */
  function initReveal() {
    const items = $$('.reveal');

    // 用户要求减少动画，或者浏览器不支持：直接全部显示
    if (reduceMotion || !('IntersectionObserver' in window)) {
      items.forEach((el) => el.classList.add('is-in'));
    } else {
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-in');
              io.unobserve(entry.target);   // 只播一次，之后不再观察
            }
          });
        },
        { threshold: 0.15, rootMargin: '0px 0px -8% 0px' }
      );

      items.forEach((el) => io.observe(el));
    }

    // 栖居板块的图片流元素（稍后渲染，用另一个 observer）
    // 这里先返回一个函数，供渲染完成后调用
    return function observeLiveItems() {
      const liveItems = $$('.live-item');

      if (reduceMotion || !('IntersectionObserver' in window)) {
        liveItems.forEach((el) => el.classList.add('is-in'));
        return;
      }

      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-in');
              io.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.2, rootMargin: '0px 0px -6% 0px' }
      );

      liveItems.forEach((el) => io.observe(el));
    };
  }

  /* ============================================================
     4. 武院八景 · 3D 卡片轮播
     ------------------------------------------------------------
     核心思路：
       把 8 张卡片都绝对定位在舞台正中心，
       然后按「这张卡离当前卡片有多远」计算一个偏移量 offset：
         offset = 0  → 正中，放大、加金边
         offset = ±1 → 左右各一张，倾斜、缩小、压暗
         offset ≥ 2  → 更远，几乎看不见
       因为父元素设了 perspective，rotateY 才有真实的立体感。

     交互：
       左右箭头 / 圆点 / 键盘 ←→ / 鼠标拖拽 / 触摸滑动 / 自动播放
     ============================================================ */
  function initCarousel() {
    const stage = $('#carousel-stage');
    const dotsBox = $('#carousel-dots');
    if (!stage) return;

    const total = SCENERY.length;
    let current = 0;          // 当前正中的索引
    let cards = [];           // 卡片 DOM
    let timer = null;         // 自动播放定时器
    // 刚拖过一下？拖动结束时置 true，等这一轮 click 走完再清掉。
    // 不加这个记号的话，拖 200px 翻页会顺手把详情也打开。
    let justDragged = false;

    /* ---------- 4.1 生成卡片 ---------- */
    SCENERY.forEach((item, i) => {
      const card = document.createElement('article');
      card.className = 'card';
      // role + tabindex 让键盘也能选中卡片：Tab 过去，Enter / 空格打开
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      card.setAttribute('aria-label', `打开「${item.name}」详情`);
      card.innerHTML = `
        <div class="card__media">
          <img src="${item.img}" ${sizeAttrs(item.img)} alt="${item.name}" draggable="false" loading="lazy">
        </div>
        <div class="card__body">
          <span class="card__tag">${item.tag}</span>
          <h3 class="card__name">${item.name}</h3>
          <p class="card__desc">${item.desc}</p>
          <span class="card__more">展开详情 →</span>
        </div>
      `;

      // 点击卡片：不是正中那张 → 先把它转到正中；已经是正中的 → 打开详情
      card.addEventListener('click', () => {
        if (justDragged) return;          // 刚才是拖动，不算点击
        if (i !== current) { goTo(i); return; }
        if (app.spot) app.spot.open(i);
      });

      // 键盘：Enter / 空格 等同于点击
      card.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();               // 空格默认会滚动页面，拦掉
        if (i !== current) { goTo(i); return; }
        if (app.spot) app.spot.open(i);
      });

      stage.appendChild(card);
      cards.push(card);
    });

    /* ---------- 4.2 生成圆点 ---------- */
    SCENERY.forEach((item, i) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'carousel__dot';
      dot.setAttribute('aria-label', `第 ${i + 1} 张：${item.name}`);
      dot.addEventListener('click', () => goTo(i));
      dotsBox.appendChild(dot);
    });

    const dots = $$('.carousel__dot', dotsBox);

    /* ---------- 4.3 布局：把卡片摆成弧线 ---------- */
    function layout() {
      const stepX = 210;    // 每远一张横向偏移多少
      const stepZ = 150;    // 每远一张纵深后退多少
      const stepRot = 32;   // 每远一张旋转多少度

      cards.forEach((card, i) => {
        // 关键：算「最短距离」，让首尾循环衔接
        let offset = i - current;
        if (offset > total / 2) offset -= total;
        if (offset < -total / 2) offset += total;

        const abs = Math.abs(offset);

        // 太远的卡片直接隐藏（省性能，也不会有元素叠在钩子上）
        if (abs > 2) {
          card.style.opacity = '0';
          card.style.pointerEvents = 'none';
          card.tabIndex = -1;             // 看不见的卡不该被 Tab 键选中
          // 这一段是提前 return 的，必须顺手把 is-active 摘掉：
          // 否则「一次跨 4 张」（正好差一半）时，这张已经藏起来的卡
          // 会保留上一次的金边状态，页面里就同时有两条金边了。
          card.classList.remove('is-active');
          card.style.transform =
            `translate(-50%, -50%) translateX(${offset * stepX}px) translateZ(-${abs * stepZ}px) ` +
            `rotateY(${offset > 0 ? -stepRot : stepRot}deg) scale(.7)`;
          return;
        }

        // 位移 + 纵深 + 旋转 + 缩放
        const x = offset * stepX;
        const z = -abs * stepZ;
        const rotY = offset === 0 ? 0 : (offset > 0 ? -stepRot : stepRot);
        const scale = offset === 0 ? 1 : (abs === 1 ? 0.8 : 0.64);

        card.style.transform =
          `translate(-50%, -50%) translateX(${x}px) translateZ(${z}px) ` +
          `rotateY(${rotY}deg) scale(${scale})`;

        // 越远越暗
        card.style.opacity = abs === 0 ? '1' : (abs === 1 ? '0.62' : '0.24');
        card.style.filter = abs === 0 ? 'none' : `brightness(.7)`;
        card.style.zIndex = String(100 - abs);
        card.style.pointerEvents = abs <= 2 ? 'auto' : 'none';

        // 只有正中那张能被 Tab 选中。
        // 如果五张可见的卡都设成 0，键盘用户要从八景里出得去
        // 就得连按 5 次 Tab，体验很差。两侧的卡想用键盘翻，
        // 按 ← → 就行（那才是「翻」这件事的键盘入口）。
        card.tabIndex = abs === 0 ? 0 : -1;

        // 只有正中的卡片带金边
        card.classList.toggle('is-active', abs === 0);
      });

      dots.forEach((dot, i) => dot.classList.toggle('is-active', i === current));
    }

    /* ---------- 4.4 切换 ---------- */
    function goTo(index) {
      current = (index + total) % total;    // 循环
      layout();
      restartAuto();
    }

    function next() { goTo(current + 1); }
    function prev() { goTo(current - 1); }

    $('#carousel-next').addEventListener('click', next);
    $('#carousel-prev').addEventListener('click', prev);

    /* ---------- 4.5 键盘左右键 ----------
       只在「正在看八景这一屏」时才响应左右键：
       1) 详情浮层开着的时候不响应 —— 那时用户是在读某一景，
          背后的轮播不该跟着换；
       2) 八景滚出屏幕之后也不响应，不然在别的地方按方向键
          画面外面会莫名其妙地翻。 */
    document.addEventListener('keydown', (e) => {
      if (anyViewerOpen()) return;

      // 输入框、文本域里按方向键是挪光标，不是翻页
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;

      // 判断八景舞台是否还在视野里
      const box = stage.getBoundingClientRect();
      const inView = box.bottom > 0 && box.top < window.innerHeight;
      if (!inView) return;

      if (e.key === 'ArrowLeft') prev();
      if (e.key === 'ArrowRight') next();
    });

    /* ---------- 4.6 鼠标拖拽 / 触摸滑动 ----------
       逻辑：按下时记 x，松开时比较差值。
             往左拖（差值为负）→ 看下一张；往右 → 上一张。
             超过 60px 才算有效滑动，避免误触。 */
    let startX = 0;
    let dragging = false;

    function dragStart(x) {
      startX = x;
      dragging = true;
      stopAuto();
    }

    function dragEnd(x) {
      if (!dragging) return;
      dragging = false;
      const dx = x - startX;

      if (Math.abs(dx) > 60) {
        if (dx < 0) next();
        else prev();
      } else {
        restartAuto();
      }

      // 位移超过 6px 就算「拖动」，不算「点击」。
      // click 在 mouseup 之后紧跟着触发，所以用 setTimeout(0)
      // 把清除排到它后面，这样这一次 click 就会被忽略掉。
      justDragged = Math.abs(dx) > 6;
      setTimeout(() => { justDragged = false; }, 0);
    }

    // 鼠标
    stage.addEventListener('mousedown', (e) => {
      e.preventDefault();
      dragStart(e.clientX);
    });
    window.addEventListener('mouseup', (e) => dragEnd(e.clientX));
    // 鼠标移出舞台后松开也要收尾
    window.addEventListener('mouseleave', () => { dragging = false; });

    // 触摸
    stage.addEventListener('touchstart', (e) => {
      dragStart(e.touches[0].clientX);
    }, { passive: true });

    stage.addEventListener('touchend', (e) => {
      dragEnd(e.changedTouches[0].clientX);
    }, { passive: true });

    /* ---------- 4.7 自动播放 ---------- */
    function startAuto() {
      if (reduceMotion) return;                     // 尊重系统设置
      if (anyViewerOpen()) return;                 // 任何详情浮层开着时不转
      if (timer) return;                            // 已经在跑了
      timer = setInterval(next, 5000);
    }

    function stopAuto() {
      clearInterval(timer);
      timer = null;
    }

    function restartAuto() {
      stopAuto();
      startAuto();
    }

    // 鼠标移上去就暂停，别打扰用户看
    stage.addEventListener('mouseenter', stopAuto);
    stage.addEventListener('mouseleave', startAuto);

    // 页面切到后台时暂停，省 CPU
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopAuto();
      else startAuto();
    });

    /* ---------- 4.8 窗口尺寸变化时重排 ---------- */
    window.addEventListener('resize', layout);

    /* ---------- 4.9 启动 ---------- */
    layout();
    startAuto();

    /* ---------- 4.10 给别的模块用的接口 ----------
       syncTo：把轮播对齐到某一张（详情浮层打开时用），
               只重排，不碰自动播放；
       pause / resume：浮层开着时暂停自动播放，关掉后继续。 */
    app.carousel = {
      syncTo(index) {
        current = (index + total) % total;
        layout();
      },
      pause: stopAuto,
      resume: startAuto
    };
  }

  /* ============================================================
     5. 栖居武院 · 渲染右侧图片流
     ------------------------------------------------------------
     这部分是纯渲染：把 LIVING 数组变成一个个 .live-item
     ============================================================ */
  function renderLiving() {
    const box = $('#live-stream');
    if (!box) return;

    LIVING.forEach((item) => {
      const el = document.createElement('article');
      el.className = 'live-item' + (item.tall ? ' live-item--tall' : '');

      el.innerHTML = `
        <div class="live-item__media">
          <img src="${item.img}" ${sizeAttrs(item.img)} alt="${item.title}" loading="lazy">
        </div>
        <div class="live-item__body">
          <span class="live-item__label">${item.label}</span>
          <h3 class="live-item__title">${item.title}</h3>
        </div>
        <p class="live-item__text">${item.text}</p>
      `;

      box.appendChild(el);
    });
  }

  /* ============================================================
     6. 食味武院 · 便当盒网格 + 筛选
     ============================================================ */
  function renderFoods() {
    const grid = $('#food-grid');
    const filterBox = $('#food-filters');
    if (!grid) return;

    /* ---------- 6.1 渲染格子 ---------- */
    /* 每个格子都是「一个能点的东西」：
       点开之后由 10.3 的浮层把它放大成一面大面板。
       和八景的卡片一样用 role="button" + tabindex="0"，
       而不用 <a href>（那意味着跳页）也不用 <button>
       （按钮的默认样式太多，要一条条改掉）。 */
    FOODS.forEach((item, i) => {
      const el = document.createElement('article');
      el.className = 'food-item'
        + (item.big ? ' food-item--big' : '')
        + (item.tall ? ' food-item--tall' : '');

      el.dataset.cat = item.cat;   // 供筛选用
      el.dataset.index = i;        // 供点开时定位是哪一格

      el.setAttribute('role', 'button');
      el.setAttribute('tabindex', '0');
      el.setAttribute('aria-label', item.name + '，点开看这道菜的介绍');

      /* 右上角那个放大图标是「这一格能点」的常驻提示。
         aria-hidden 掉：它纯粹是视觉提示，屏幕阅读器读一遍
         上面的 aria-label 就够了，不用把图标再念一次。 */
      el.innerHTML = `
        <img src="${item.img}" ${sizeAttrs(item.img)} alt="${item.name}" loading="lazy">
        <div class="food-item__veil"></div>
        <span class="food-item__zoom" aria-hidden="true">⤢</span>
        <div class="food-item__body">
          <span class="food-item__place">${item.place}</span>
          <h3 class="food-item__name">${item.name}</h3>
          <p class="food-item__dishes">${item.dishes.join(' · ')}</p>
          <p class="food-item__more">看看这菜 →</p>
        </div>
      `;

      /* 点击 = 打开。用鼠标点的时候拦一下默认行为，
         免得拖动时把图拖出来（图片默认是可拖的）。 */
      el.addEventListener('click', () => {
        if (app.dish) app.dish.open(i);
      });

      // 键盘：Enter / 空格都算「按了一下」
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();      // 空格默认会滚页面
          if (app.dish) app.dish.open(i);
        }
      });

      grid.appendChild(el);
    });

    /* ---------- 6.2 筛选 ----------
       点击标签 → 给对应格子加/去 .is-hidden
       用 data-cat 属性做匹配，不需要写一堆 if。
       顺带把「还剩几张」写进网格：CSS 靠这个数字
       决定筛选后是居中一张、并排两张，还是照常排。 */
    const filters = $$('.food__filter', filterBox);
    const items = $$('.food-item', grid);

    filters.forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.filter;

        // 切换按钮的选中态
        filters.forEach((b) => b.classList.toggle('is-active', b === btn));

        // 切换格子的显示，同时数一下还剩几张
        let shown = 0;
        items.forEach((item) => {
          const show = key === 'all' || item.dataset.cat === key;
          item.classList.toggle('is-hidden', !show);
          if (show) shown += 1;
        });

        // 只有「全部」才保留原来的 3×3 便当盒大格
        grid.classList.toggle('is-filtering', key !== 'all');
        grid.dataset.count = shown;
      });
    });
  }

  /* ============================================================
     7. 校园文脉 · 时间轴
     ------------------------------------------------------------
     7.1 渲染节点
     7.2 滚动时：
         - 计算时间轴已经滚过多少（百分比）
         - 把这个百分比设成中轴金线的高度
         - 给已经"到达"的节点加 .is-in 点亮
     ============================================================ */
  function initTimeline() {
    const wrap = $('#timeline');
    const itemsBox = $('#timeline-items');
    const fill = $('#timeline-fill');
    if (!wrap || !itemsBox) return;

    /* ---------- 7.1 渲染 ---------- */
    HISTORY.forEach((item) => {
      const el = document.createElement('div');
      el.className = 'tl-item';
      el.innerHTML = `
        <span class="tl-item__dot"></span>
        <div class="tl-item__content">
          <div class="tl-item__year">${item.year}</div>
          <h3 class="tl-item__title">${item.title}</h3>
          <p class="tl-item__text">${item.text}</p>
        </div>
      `;
      itemsBox.appendChild(el);
    });

    const items = $$('.tl-item', itemsBox);

    /* ---------- 7.2 滚动联动 ---------- */
    function update() {
      const rect = wrap.getBoundingClientRect();
      const vh = window.innerHeight;

      // 时间轴从「顶部进入视口下方」到「底部离开视口上方」之间的进度
      // 用视口中线作为"阅读线"，让金线跟着阅读位置长出来
      const readLine = vh * 0.55;
      const total = rect.height;

      // 阅读线在时间轴内部的位置（0 = 刚进入，total = 完全走过）
      const passed = clamp(readLine - rect.top, 0, total);
      const percent = total > 0 ? (passed / total) * 100 : 0;

      fill.style.height = percent + '%';

      // 节点点亮：用节点的实际位置和阅读线比
      items.forEach((item) => {
        const r = item.getBoundingClientRect();
        item.classList.toggle('is-in', r.top < readLine);
      });
    }

    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  }

  /* ============================================================
     8. 首页花瓣粒子（canvas）
     ------------------------------------------------------------
     原理：
       - canvas 是一块可以用 JS 逐帧绘制的画布
       - requestAnimationFrame 让浏览器在每次重绘前调用我们，
         帧率跟屏幕刷新率同步，比 setInterval 更顺滑也更省电
       - 每片花瓣有 x / y / 速度 / 旋转 / 大小，
         每帧 y 增加一点，飘出屏幕底部就回到顶部重新开始
     ============================================================ */
  function initPetals() {
    const canvas = $('#petal-canvas');
    if (!canvas || reduceMotion) return;   // 用户不想看动画就不画

    const ctx = canvas.getContext('2d');
    let W = 0;
    let H = 0;
    let petals = [];
    let rafId = null;

    const PETAL_COUNT = 42;

    /* ---------- 初始化一片花瓣 ---------- */
    function makePetal(randomY) {
      const size = 6 + Math.random() * 10;

      return {
        x: Math.random() * W,
        y: randomY ? Math.random() * H : -20,
        size,
        // 下落速度
        vy: 0.25 + Math.random() * 0.55,
        // 左右飘动幅度
        drift: 0.2 + Math.random() * 0.5,
        phase: Math.random() * Math.PI * 2,
        // 自转
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.02,
        // 透明度
        alpha: 0.12 + Math.random() * 0.3
      };
    }

    /* ---------- 调整画布尺寸 ----------
       注意 devicePixelRatio：高清屏上一个 CSS 像素对应多个物理像素，
       不处理的话画出来的东西会糊。 */
    function resize() {
      const dpr = window.devicePixelRatio || 1;
      W = window.innerWidth;
      H = window.innerHeight;

      canvas.width = W * dpr;
      canvas.height = H * dpr;
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);   // 缩放坐标系

      petals = Array.from({ length: PETAL_COUNT }, () => makePetal(true));
    }

    /* ---------- 画一片花瓣 ----------
       用两条二次贝塞尔曲线拼成一个"水滴形"花瓣：
       从顶端出发，往右下弯出去，再回到根部；
       左边镜像画回来。这样才有花瓣的尖头和圆肚。 */
    function drawPetal(p) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.globalAlpha = p.alpha;

      // 头部亮、根部暗，模拟受光
      const grad = ctx.createLinearGradient(0, -p.size, 0, p.size);
      grad.addColorStop(0, 'rgba(245, 226, 180, 1)');
      grad.addColorStop(.55, 'rgba(212, 176, 106, .9)');
      grad.addColorStop(1, 'rgba(150, 118, 66, .25)');
      ctx.fillStyle = grad;

      const w = p.size * 0.5;    // 花瓣宽度
      const h = p.size;          // 花瓣长度

      ctx.beginPath();
      ctx.moveTo(0, -h);                                  // 尖头
      ctx.quadraticCurveTo(w, -h * 0.42, 0, h * 0.62);    // 右半边
      ctx.quadraticCurveTo(-w, -h * 0.42, 0, -h);         // 左半边回到尖头
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    /* ---------- 每一帧 ---------- */
    function tick() {
      ctx.clearRect(0, 0, W, H);

      petals.forEach((p) => {
        // 往下飘
        p.y += p.vy;

        // 左右摇摆：用 sin 让它自然来回
        p.phase += 0.012;
        p.x += Math.sin(p.phase) * p.drift;

        // 自转
        p.angle += p.spin;

        // 飘出底部 → 回到顶部重新落
        if (p.y > H + 30) {
          p.y = -30;
          p.x = Math.random() * W;
        }

        // 飘出左右边界 → 从另一边回来
        if (p.x < -30) p.x = W + 30;
        if (p.x > W + 30) p.x = -30;

        drawPetal(p);
      });

      rafId = requestAnimationFrame(tick);
    }

    function start() {
      if (rafId === null) rafId = requestAnimationFrame(tick);
    }

    function stop() {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    /* 停止时把画布清空 —— 否则最后一帧会"冻"在屏幕上，
       滚到其它板块时还挂着一堆不动的花瓣，看着像脏点。 */
    function clear() {
      ctx.clearRect(0, 0, W, H);
    }

    /* ---------- 只在首屏可见时跑 ----------
       滚出首屏就把动画停掉，省 CPU。
       用 IntersectionObserver 观察首屏。 */
    const hero = $('#home');

    if ('IntersectionObserver' in window && hero) {
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              canvas.classList.remove('is-hidden');
              start();
            } else {
              canvas.classList.add('is-hidden');
              stop();
              clear();
            }
          });
        },
        { threshold: 0.05 }
      );
      io.observe(hero);
    } else {
      start();
    }

    window.addEventListener('resize', resize);

    resize();
    start();
  }

  /* ============================================================
     9. 鼠标视差（首屏背景轻微位移）
     ------------------------------------------------------------
     原理：监听 mousemove，拿到鼠标相对屏幕中心的位置，
          乘一个很小的系数，作为背景的 translateX / translateY。
          幅度很小（最多 12px），才有"呼吸感"而不是乱晃。
     ============================================================ */
  function initParallax() {
    if (reduceMotion) return;

    // 注意：要设置到「正在跑 kenburns 动画的那一层」上，
    // 因为 CSS 变量必须被同一元素的 transform 读到才生效
    const bg = $('.hero__bg-img');
    const hero = $('#home');
    if (!bg || !hero) return;

    let ticking = false;
    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;

    hero.addEventListener('mousemove', (e) => {
      const cx = window.innerWidth / 2;
      const cy = window.innerHeight / 2;

      // -1 ~ 1 之间的比例
      targetX = ((e.clientX - cx) / cx) * 12;
      targetY = ((e.clientY - cy) / cy) * 12;

      if (!ticking) {
        ticking = true;
        requestAnimationFrame(animate);
      }
    });

    /* 用缓动让移动更柔和（每帧靠近目标一点点） */
    function animate() {
      curX += (targetX - curX) * 0.08;
      curY += (targetY - curY) * 0.08;

      // 注意：kenburns 动画也在用 transform，
      // 这里用 CSS 变量 + 单独的一层位移避免冲突
      bg.style.setProperty('--px', curX.toFixed(2) + 'px');
      bg.style.setProperty('--py', curY.toFixed(2) + 'px');

      if (Math.abs(targetX - curX) > 0.1 || Math.abs(targetY - curY) > 0.1) {
        requestAnimationFrame(animate);
      } else {
        ticking = false;
      }
    }

    // 鼠标离开首屏时归位
    hero.addEventListener('mouseleave', () => {
      targetX = 0;
      targetY = 0;
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(animate);
      }
    });
  }

  /* ============================================================
     10. 详情浮层
     ------------------------------------------------------------
     八景点卡片、食味点格子 → 在原地放大成一面大面板。

     两处的动画一模一样，所以只写一个 makeViewer()，
     传进「用哪个浮层」和「怎么填内容」，各建一个实例：

       const spotViewer = makeViewer({ ... })   // 八景
       const dishViewer = makeViewer({ ... })   // 食味

     两边共享的东西：遮罩、缩放动画、锁滚动、焦点回收、
     三种关闭方式、Esc / Tab 的处理。
     两边不同的东西：面板宽高、填内容的方式（交给调用方）。

     10.1 建一个浮层（工厂）
     10.2 八景的填报函数
     10.3 食味的填报函数
     10.4 对外接口
     ============================================================ */

  /* ---------- 10.1 工厂 ---------- */
  /* 参数说明：
       root    : 浮层的根元素（#spot / #dish）
       render  : 填内容的函数，签名 render(index) → 返回 true 表示有内容
       origin  : 取「从哪儿长出来」的函数，返回一个矩形（卡片 / 格子）
       因为两处"从哪长出来"的来源不同（八景是 3D 变换过的卡片，
       食味是网格里普通的一个格子），所以把它做成参数。 */
  function makeViewer(options) {
    const root = options.root;
    if (!root) return null;

    const panel = $('.viewer__panel', root);
    const closeBtn = $('.viewer__close', root);
    const render = options.render;
    const getOrigin = options.getOrigin || (() => null);

    let active = -1;          // 当前打开的是第几条，-1 表示关着
    let lastFocus = null;     // 打开之前焦点在哪，关掉时还回去
    let closeTimer = 0;       // 关闭动画的收尾定时器

    const isOpen = () => active >= 0;

    /* ---------- 打开 ---------- */
    function open(i) {
      if (!render(i)) return;         // 这条数据不存在，直接不开

      // 上一次关闭可能还在等 300ms 收尾，先取消掉，
      // 否则会出现「面板缩到一半又被顶回去」的错位
      clearTimeout(closeTimer);
      root.classList.remove('is-closing');

      // 第一步：先让它挂在页面上（display: block），但还没到位
      root.classList.add('is-on');
      root.setAttribute('aria-hidden', 'false');

      /* 第二步（关键）：把缩放原点改成被点那个元素的中心。
         面板本身始终是屏幕正中的，只有 transform-origin 变了，
         于是「由小变大」看起来就像是「从那张卡里长出来」。

         为什么不用「让面板飞到卡片位置」那种做法：
         那样要改 translate，缩放还不是等比的，字会被拉胖拉瘦；
         改原点只需要一行，而且字永远是正比例缩放。 */
      const card = getOrigin(i);
      if (card) {
        /* 注意：这里不能用 getBoundingClientRect() 去量面板。
           此刻面板正处在 scale(.48) 的缩小状态，rect 量到的是
           「已经缩过」的框，算出来的原点会偏到卡片左上方去。
           transform-origin 用的是元素自己的坐标系（左上角为原点、
           不受 transform 影响），所以要用 offsetLeft / offsetWidth
           这种「布局尺寸」来算。 */
        const rootRect = root.getBoundingClientRect();
        // 面板未缩放时的左上角（left:50% + translate(-50%)）
        const panelLeft = rootRect.left + panel.offsetLeft - panel.offsetWidth / 2;
        const panelTop = rootRect.top + panel.offsetTop - panel.offsetHeight / 2;

        panel.style.transformOrigin =
          (card.left + card.width / 2 - panelLeft) + 'px ' +
          (card.top + card.height / 2 - panelTop) + 'px';
      } else {
        panel.style.transformOrigin = '50% 50%';
      }

      // 第三步：下一帧再加 is-open，浏览器才有机会先渲染
      // 起始状态（scale .48），再过渡到 scale 1 —— 不加这一帧
      // 的话两个状态会在同一帧合并，动画直接跳过去了。
      requestAnimationFrame(() => root.classList.add('is-open'));

      lockScroll(true);

      /* 记住「关掉以后焦点该回哪儿」。
         用元素本身而不是 document.activeElement：鼠标点的时候
         我们拦了默认行为（防止拖动选中文字），浏览器就不会把
         焦点交给它，activeElement 还停在 body 上。 */
      lastFocus = options.trigger ? options.trigger(i) : document.activeElement;
      if (closeBtn) closeBtn.focus();

      active = i;
    }

    /* ---------- 关闭 ---------- */
    function close() {
      if (!isOpen()) return;          // 本来就关着：连按两次也不会出错

      active = -1;
      root.classList.remove('is-open');   // 缩回去
      root.classList.add('is-closing');   // 顺便把过渡时间改短
      root.setAttribute('aria-hidden', 'true');

      lockScroll(false);

      // 动画演完（0.28s）再真正从页面上撤掉，留一点余量
      closeTimer = setTimeout(() => {
        root.classList.remove('is-on', 'is-closing');
      }, 300);

      // 焦点回到刚才点的那个元素，键盘用户可以接着操作
      if (lastFocus && lastFocus.focus) lastFocus.focus();

      if (options.onClose) options.onClose();
    }

    /* ---------- 锁滚动 ---------- */
    /* 只加一个类，靠 CSS 的 overflow: hidden 拦住滚轮。
       因为没有改过 scrollTop，关掉之后滚动位置天然还在原处，
       不需要再「记住 / 恢复」一次 scrollY。 */
    function lockScroll(on) {
      document.documentElement.classList.toggle('is-locked', on);
    }

    /* ---------- 三种关闭方式 ---------- */
    // 遮罩 + 右上角的 ×（都带 data-close 属性）
    $$('[data-close]', root).forEach((el) => {
      el.addEventListener('click', close);
    });

    /* ---------- 键盘 ---------- */
    document.addEventListener('keydown', (e) => {
      if (!isOpen()) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        close();
        return;
      }

      // Tab 只在这个浮层里转，不跑到背后那页去
      if (e.key === 'Tab') {
        e.preventDefault();
        if (closeBtn) closeBtn.focus();
      }
    });

    return { open, close, isOpen };
  }


  /* ---------- 10.2 八景：填内容 + 建实例 ---------- */
  function initSpotViewer() {
    const root = $('#spot');
    if (!root) return null;

    const img = $('#spot-img');
    const tagEl = $('#spot-tag');
    const indexEl = $('#spot-index');
    const nameEl = $('#spot-name');
    const introEl = $('#spot-intro');
    const pointsEl = $('#spot-points');

    function render(i) {
      const item = SCENERY[i];
      if (!item) return false;

      img.src = item.img;
      img.alt = item.name;
      tagEl.textContent = item.tag;
      // 序号补成两位数：01 / 08
      indexEl.textContent = String(i + 1).padStart(2, '0') + ' / ' + String(SCENERY.length).padStart(2, '0');
      nameEl.textContent = item.name;

      // 正文：一个段落一个 <p>。
      // 每次都先清空再重建，避免上一个景的文字残留下来。
      introEl.innerHTML = '';
      item.intro.forEach((text) => {
        const p = document.createElement('p');
        p.textContent = text;
        introEl.appendChild(p);
      });

      // 看点：一条一个 <li>
      pointsEl.innerHTML = '';
      item.points.forEach((text) => {
        const li = document.createElement('li');
        li.textContent = text;
        pointsEl.appendChild(li);
      });

      return true;
    }

    const viewer = makeViewer({
      root,
      render,
      // 卡片被 3D 变换过，用 getBoundingClientRect 拿它此刻的实际位置
      getOrigin: (i) => {
        const card = $$('.card')[i];
        return card ? card.getBoundingClientRect() : null;
      },
      trigger: (i) => $$('.card')[i] || document.activeElement,
      onClose: () => {
        if (app.carousel) app.carousel.resume();
      }
    });

    // 打开时把轮播对齐到这一张并暂停自动播放（放在这里是因为
    // 只有八景和轮播联动，食味没有轮播）
    if (viewer) {
      const rawOpen = viewer.open;
      viewer.open = function (i) {
        if (app.carousel) {
          app.carousel.syncTo(i);
          app.carousel.pause();
        }
        rawOpen(i);
      };
    }

    app.spot = viewer;
    return viewer;
  }


  /* ---------- 10.3 食味：填内容 + 建实例 ---------- */
  function initDishViewer() {
    const root = $('#dish');
    if (!root) return null;

    const img = $('#dish-img');
    const mediaEl = root.querySelector('.viewer__media');
    const placeEl = $('#dish-place');
    const indexEl = $('#dish-index');
    const nameEl = $('#dish-name');
    const introEl = $('#dish-intro');
    const menuEl = $('#dish-menu');
    const tipEl = $('#dish-tip');

    function render(i) {
      const item = FOODS[i];
      if (!item) return false;

      img.src = item.img;
      img.alt = item.name;

      /* 把同一张图交给 CSS 当「模糊底」。
         用 img.src（浏览器已经解析成绝对地址）而不是 item.img：
         相对路径写进内联样式后，是相对 css/style.css 解析的，
         会差一层目录。图片已经加载过，这里不会再发一次请求。 */
      mediaEl.style.setProperty('--fill', 'url("' + img.src + '")');

      placeEl.textContent = item.place;
      indexEl.textContent = String(i + 1).padStart(2, '0') + ' / ' + String(FOODS.length).padStart(2, '0');
      nameEl.textContent = item.name;

      introEl.innerHTML = '';
      item.intro.forEach((text) => {
        const p = document.createElement('p');
        p.textContent = text;
        introEl.appendChild(p);
      });

      /* 招牌：每条是「菜名 + 口感」两行。
         八景的 li 里只有纯文字，这里多一层 <b> 和 <span>，
         结构不同，所以两份 HTML 各写各的 —— 但外层类名
         .viewer__points 是一样的，菱形小点、字号、行高都共用。 */
      menuEl.innerHTML = '';
      item.menu.forEach((dish) => {
        const li = document.createElement('li');

        const row = document.createElement('span');
        row.className = 'menu__row';

        const b = document.createElement('b');
        b.textContent = dish.name;

        const note = document.createElement('span');
        note.className = 'menu__note';
        note.textContent = dish.note;

        row.appendChild(b);
        row.appendChild(note);
        li.appendChild(row);
        menuEl.appendChild(li);
      });

      tipEl.textContent = item.tip;

      return true;
    }

    const viewer = makeViewer({
      root,
      render,
      // 格子是普通的网格元素，没有 3D 变换，但可能正在做显影动画，
      // 统一用 getBoundingClientRect 拿实际位置最稳妥
      getOrigin: (i) => {
        const cell = $$('.food-item')[i];
        return cell ? cell.getBoundingClientRect() : null;
      },
      trigger: (i) => $$('.food-item')[i] || document.activeElement
    });

    app.dish = viewer;
    return viewer;
  }


  /* ---------- 10.4 对外接口 ---------- */
  /* app.spot / app.dish 在上面两个 init 里已经挂好了：
       app.spot.open(i) / close() / isOpen()
       app.dish.open(i) / close() / isOpen()
     有的地方只关心「有没有浮层开着」（自动播放要停、方向键别翻页），
     不关心是哪一个，所以统一收成一个判断，不用每处写两遍。 */
  function anyViewerOpen() {
    return !!((app.spot && app.spot.isOpen()) || (app.dish && app.dish.isOpen()));
  }

  /* ============================================================
     11. 背景音乐
     ------------------------------------------------------------
     这一节要解决的是三件互相牵制的事：

     1. 浏览器不让页面一打开就出声
        Chrome / Safari 都有「自动播放策略」：用户还没跟页面
        交互过（没点过、没按过键），带着声音去 play() 会被拒绝，
        返回一个 reject 的 Promise。这不是 bug，是策略，
        没法绕过 —— 只能等用户第一次点击或滚动之后再放。

     2. 但不能因此就做个「点我播放」的显眼提示
        那会把一个铺底功能变成页面主角。所以做成：
        用户随手滚一下、点一下任何地方，音乐自己慢慢起来，
        用户根本没意识到自己"批准"了它。

     3. 用户关掉之后，不能下次打开又自己响
        记在 localStorage 里。

     淡入为什么用 setInterval 而不是 requestAnimationFrame：
     rAF 在标签页切到后台时会暂停。如果用户淡入到一半切走了，
     音量会永远卡在半路。setInterval 不受这个影响。
     ============================================================ */

  const BGM_KEY = 'bgm-off';   // localStorage 里记「用户主动关过」的键名
  const FADE_IN_MS = 4000;     // 淡入 4 秒：慢到听不出"开始"，只感觉本来就有
  const FADE_OUT_MS = 3000;    // 淡出比淡入短一点，关的时候要干脆
  const FADE_STEP_MS = 80;     // 每 80ms 调一次音量，足够平滑

  /** 读偏好。隐私模式下 localStorage 会抛错，所以包一层。 */
  function bgmWantsOff() {
    try {
      return localStorage.getItem(BGM_KEY) === '1';
    } catch (e) {
      return false;            // 读不到就当没关过，功能照常用
    }
  }

  function bgmRemember(off) {
    try {
      if (off) localStorage.setItem(BGM_KEY, '1');
      else localStorage.removeItem(BGM_KEY);
    } catch (e) {
      /* 写不进去就算了：这一次照样能用，只是下次记不住 */
    }
  }

  function initBgm() {
    const el = $('#bgm');
    const btn = $('#bgm-toggle');

    /* 没有音频元素、没有按钮、或者 data.js 里没写 BGM，
       就直接什么也不做 —— 页面其他部分照常工作。 */
    if (!el || !btn || typeof BGM === 'undefined') return;

    el.volume = 0;

    const target = clamp(BGM.volume, 0, 1);
    let timer = null;            // 当前正在跑的淡入/淡出
    let userOff = bgmWantsOff(); // 用户是否主动关过
    let started = false;         // 是否已经启动过（首次交互只认一次）

    /** 停掉正在跑的淡入淡出 */
    function stopFade() {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    }

    /**
     * 把音量从当前值渐变到 to。
     * done 是渐变结束后的回调。
     */
    function fadeTo(to, ms, done) {
      stopFade();
      const from = el.volume;
      const steps = Math.max(1, Math.round(ms / FADE_STEP_MS));
      let i = 0;

      timer = setInterval(function () {
        i++;
        /* 万一中途被暂停了（比如切到后台），立刻收手，
           否则会在静音状态下把音量"空推"到目标值 */
        if (el.paused && to > 0) {
          stopFade();
          return;
        }
        el.volume = clamp(from + (to - from) * (i / steps), 0, 1);
        if (i >= steps) {
          stopFade();
          if (done) done();
        }
      }, FADE_STEP_MS);
    }

    /** 按钮外观跟着播放状态走 */
    function paint(playing) {
      btn.classList.toggle('is-playing', playing);
      btn.setAttribute('aria-pressed', playing ? 'true' : 'false');
      btn.setAttribute('aria-label', playing ? '关闭背景音乐' : '播放背景音乐');
    }

    /** 播放（带淡入）。失败就把按钮拨回关闭态，不抛错。 */
    function play() {
      const p = el.play();
      /* play() 在新浏览器里返回 Promise；老的可能返回 undefined，
         所以先判断一下再挂 catch，不然会 TypeError。 */
      if (p && typeof p.catch === 'function') {
        p.catch(function (err) {
          /* 最常见的两种：NotAllowedError（还没交互）、
             NotSupportedError（文件读不到）。
             两种都只是"这次放不了"，不该让页面报错。 */
          paint(false);
          stopFade();
          el.volume = 0;
          console.warn('[bgm] 无法播放背景音乐：', err && err.name);
        });
      }
      paint(true);
      fadeTo(target, FADE_IN_MS);
    }

    /** 暂停（带淡出），淡完再真正停 */
    function stop() {
      paint(false);
      fadeTo(0, FADE_OUT_MS, function () {
        el.pause();
        el.currentTime = 0;      // 下次从头开始，不从半截接
      });
    }

    /* ---------- 11.1 首次交互才启动 ---------- */
    /* click 和 scroll 都只认第一次（once: true），
       哪个先来都行。不监听 mousemove —— 鼠标只是划过、
       页面没有任何变化的动作，不该被当成"用户同意了"。 */
    function onFirstTouch() {
      if (started) return;
      started = true;
      document.removeEventListener('click', onFirstTouch);
      document.removeEventListener('scroll', onFirstTouch);

      if (userOff) return;       // 用户以前关过，就别自作主张打开
      play();
    }

    /* 如果用户第一次点的正好是这个按钮，交给下面的按钮处理，
       不要在这里抢先启动一次（会出现"开了又关"的抖动）。 */
    function onFirstTouchSafe(ev) {
      if (ev && ev.target && btn.contains(ev.target)) return;
      onFirstTouch();
    }

    document.addEventListener('click', onFirstTouchSafe);
    document.addEventListener('scroll', onFirstTouch, { passive: true });

    /* ---------- 11.2 按钮开关 ---------- */
    btn.addEventListener('click', function () {
      started = true;            // 手动点过，就不再等"首次交互"了
      document.removeEventListener('click', onFirstTouchSafe);
      document.removeEventListener('scroll', onFirstTouch);

      const nowPlaying = btn.classList.contains('is-playing');
      if (nowPlaying) {
        userOff = true;
        bgmRemember(true);
        stop();
      } else {
        userOff = false;
        bgmRemember(false);
        play();
      }
    });

    /* ---------- 11.3 切到后台就停 ---------- */
    /* 用户看不见页面的时候还响着，是件很讨厌的事。
       回来时直接续播，不再淡入一次 —— 反复淡入会显得很吵。 */
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        stopFade();
        el.pause();
      } else if (!userOff && started) {
        const p = el.play();
        if (p && typeof p.catch === 'function') p.catch(function () {});
        el.volume = target;      // 回来直接回到目标音量，不重新爬坡
        paint(true);
      }
    });

    /* ---------- 11.4 音频本身出问题时，把按钮收起来 ---------- */
    /* 比如文件被删了、路径写错了。这时候留一个点了没反应的
       按钮在角落里，比没有按钮更糟。 */
    el.addEventListener('error', function () {
      btn.style.display = 'none';
      console.warn('[bgm] 音频加载失败，已隐藏开关');
    });

    paint(false);
  }

  /* ============================================================
     12. 启动
     ------------------------------------------------------------
     顺序很重要：先把 DOM 渲染出来，再挂观察器
     ============================================================ */
  function boot() {
    initNav();

    const observeLiveItems = initReveal();

    /* 浮层要先建好：下面渲染出来的卡片和格子在绑定点击时
       会用到 app.spot / app.dish。建浮层不依赖这些元素，
       只是往外暴露两个 open() 而已。 */
    initSpotViewer();
    initDishViewer();

    // 渲染各板块的内容
    renderLiving();
    renderFoods();

    // 栖居的图片刚渲染出来，现在给它们挂入场观察
    observeLiveItems();

    initCarousel();
    initTimeline();
    initPetals();
    initParallax();

    /* 放最后：它不依赖别的模块，但别的模块也不等它，
       万一音频出问题，前面该渲染的都渲染完了。 */
    initBgm();
  }

  // DOM 加载完再执行
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
