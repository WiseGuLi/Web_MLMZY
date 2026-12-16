(function () {
    'use strict';

    class ParchmentBurnReveal {
        constructor(options) {
            options = options || {};
            this.config = Object.assign({
                igniteButton: '#pbr-ignite-btn',
                skipButton: '#pbr-skip-btn',
                igniteLayer: '#pbr-ignite-layer',
                resetButtons: ['#bottom-reset'],
                restLineRatio: 0.81,
                contourRoughness: 1.0,
                igniteSpeed: 540,
                maxBurnSpeed: 420,
                maxDpr: 2,
                startSkipped: false,
                cover: {
                    eyebrow: '1976 — 2026 · 纪念专题',
                    title: '纪念毛泽东逝世50周年',
                    motto: '星星之火，可以燎原',
                    subtitleDesktop: '点击下方启封按钮 · 点燃纸页展开阅读',
                    subtitleMobile: '点击启封 · 点燃纸页展开阅读'
                },
                renderCover: null,
                onIgniteStart: null,
                onScrollUnlocked: null,
                onBurnComplete: null,
                onReset: null
            }, options);

            this.config.cover = Object.assign({
                eyebrow: '1976 — 2026 · 纪念专题',
                title: '纪念毛泽东逝世50周年',
                motto: '星星之火，可以燎原',
                subtitleDesktop: '点击下方启封按钮 · 点燃纸页展开阅读',
                subtitleMobile: '点击启封 · 点燃纸页展开阅读'
            }, options.cover || {});

            this.state = {
                phase: 'locked', // 'locked' | 'igniting' | 'scrolling' | 'skipped'
                width: window.innerWidth,
                height: window.innerHeight,
                dpr: Math.min(window.devicePixelRatio || 1, this.config.maxDpr),
                scrollY: 0,
                docHeight: 1,
                maxScroll: 1,

                igniteOriginX: window.innerWidth * 0.5,
                igniteOriginY: window.innerHeight * 0.62,
                igniteRadius: 0,
                igniteMaxRadius: 1200,
                igniteVelocity: 0,

                targetBurnY: -180,
                currentBurnY: -180,
                prevBurnY: -180,
                burnVelocity: 0,
                completedNotified: false,

                heat: 0,
                emberHeat: 0,
                prevHeat: 0,

                rafId: null,
                lastFrameTime: performance.now(),
                startTime: performance.now(),
                destroyed: false,
                webglReady: false
            };

            this.sparks = [];
            this.ashes = [];
            this.smokes = [];
            this.MAX_SPARKS = 32;
            this.MAX_ASHES = 22;
            this.MAX_SMOKES = 18;

            // 13 处非均匀聚簇火舌（带独立纵向偏移、横向微抖与偏斜）
            this.flameSeeds = [
                { base: 0.055, speed: 0.011, phase: 0.3, scale: 0.80, yOff: 3.5, xJit: 7.0, lean: -1.6 },
                { base: 0.125, speed: -0.015, phase: 1.4, scale: 1.10, yOff: 5.4, xJit: 9.5, lean: 1.9 },
                { base: 0.175, speed: 0.018, phase: 2.3, scale: 0.74, yOff: -2.6, xJit: 7.5, lean: 2.3 },
                { base: 0.275, speed: -0.012, phase: 3.6, scale: 0.98, yOff: 4.2, xJit: 9.0, lean: -2.0 },
                { base: 0.355, speed: 0.016, phase: 4.5, scale: 1.16, yOff: 6.2, xJit: 10.5, lean: 1.3 },
                { base: 0.410, speed: -0.019, phase: 5.4, scale: 0.78, yOff: -3.2, xJit: 7.0, lean: -2.6 },
                { base: 0.515, speed: 0.013, phase: 0.9, scale: 1.18, yOff: 5.0, xJit: 11.5, lean: 1.0 },
                { base: 0.570, speed: -0.014, phase: 2.1, scale: 0.86, yOff: 2.4, xJit: 7.5, lean: 2.5 },
                { base: 0.675, speed: 0.017, phase: 3.4, scale: 1.06, yOff: 5.8, xJit: 10.0, lean: -1.7 },
                { base: 0.740, speed: -0.016, phase: 4.8, scale: 0.76, yOff: -2.4, xJit: 8.5, lean: -2.2 },
                { base: 0.825, speed: 0.014, phase: 1.7, scale: 1.00, yOff: 4.4, xJit: 9.0, lean: 1.6 },
                { base: 0.895, speed: -0.013, phase: 2.9, scale: 0.92, yOff: 3.2, xJit: 7.5, lean: -1.2 },
                { base: 0.950, speed: 0.012, phase: 4.1, scale: 0.76, yOff: 2.0, xJit: 6.0, lean: 1.4 }
            ];

            this.gl = null;
            this.program = null;
            this.coverTex = null;
            this.uLoc = {};

            this._bindHandlers();
            this._mountDOM();
            this.state.webglReady = this._initWebGL();

            if (!this.state.webglReady || this.config.startSkipped) {
                this.skip();
                return;
            }

            this._lockScroll(true);
            window.scrollTo(0, 0);
            this._handleResize();
        }

        // ==================== 公共 API ====================
        getPhase() {
            return this.state.phase;
        }

        skip() {
            if (this.state.destroyed) return;
            if (this.state.rafId !== null) {
                cancelAnimationFrame(this.state.rafId);
                this.state.rafId = null;
            }
            this.state.phase = 'skipped';
            this._lockScroll(false);
            this.sparks.length = 0;
            this.ashes.length = 0;
            this.smokes.length = 0;
            if (this.pCtx) {
                this.pCtx.clearRect(0, 0, this.state.width, this.state.height);
            }
            if (this.glCanvas) this.glCanvas.classList.add('pbr-hidden');
            if (this.particleCanvas) this.particleCanvas.classList.add('pbr-hidden');
            if (this.igniteLayer) this.igniteLayer.classList.add('hidden');
            if (this.igniteBtn) this.igniteBtn.classList.add('ignited');
        }

        ignite(clientX, clientY) {
            if (this.state.phase !== 'locked' || this.state.destroyed || !this.state.webglReady) return;

            let ox = clientX;
            let oy = clientY;
            if (typeof ox !== 'number' || typeof oy !== 'number') {
                if (this.igniteBtn) {
                    const rect = this.igniteBtn.getBoundingClientRect();
                    ox = rect.left + rect.width * 0.5;
                    oy = rect.top + rect.height * 0.5;
                } else {
                    ox = this.state.width * 0.5;
                    oy = this.state.height * 0.58;
                }
            }

            const sy = window.scrollY || window.pageYOffset || 0;
            this.state.scrollY = sy;
            this.state.igniteOriginX = ox;
            this.state.igniteOriginY = oy + sy;
            this.state.igniteRadius = 6;
            this.state.igniteVelocity = this.config.igniteSpeed * 0.55;

            const restBurnY = sy + this.state.height * this.config.restLineRatio;
            this.state.currentBurnY = restBurnY;
            this.state.targetBurnY = restBurnY;
            this.state.prevBurnY = restBurnY;

            const corners = [
                [0, sy],
                [this.state.width, sy],
                [0, restBurnY + 60],
                [this.state.width, restBurnY + 60]
            ];
            let maxD = 0;
            for (let i = 0; i < corners.length; i++) {
                const dx = corners[i][0] - this.state.igniteOriginX;
                const dy = corners[i][1] - this.state.igniteOriginY;
                const d = Math.hypot(dx, dy);
                if (d > maxD) maxD = d;
            }
            this.state.igniteMaxRadius = maxD + 115;

            this.state.phase = 'igniting';
            this.state.heat = 0.85;
            this.state.emberHeat = 0.9;

            if (this.igniteBtn) this.igniteBtn.classList.add('ignited');
            if (this.igniteLayer) this.igniteLayer.classList.add('hidden');

            if (typeof this.config.onIgniteStart === 'function') {
                this.config.onIgniteStart({ x: ox, y: oy });
            }

            this._wakeLoop();
        }

        reset() {
            if (this.state.destroyed || !this.state.webglReady) return;
            if (this.state.rafId !== null) {
                cancelAnimationFrame(this.state.rafId);
                this.state.rafId = null;
            }

            if (this.glCanvas) this.glCanvas.classList.remove('pbr-hidden');
            if (this.particleCanvas) this.particleCanvas.classList.remove('pbr-hidden');

            window.scrollTo({ top: 0, behavior: 'auto' });
            this._lockScroll(true);

            this.state.phase = 'locked';
            this.state.scrollY = 0;
            this.state.igniteRadius = 0;
            this.state.igniteVelocity = 0;
            this.state.targetBurnY = -180;
            this.state.currentBurnY = -180;
            this.state.prevBurnY = -180;
            this.state.burnVelocity = 0;
            this.state.heat = 0;
            this.state.emberHeat = 0;
            this.state.prevHeat = 0;
            this.state.completedNotified = false;

            this.sparks.length = 0;
            this.ashes.length = 0;
            this.smokes.length = 0;
            if (this.pCtx) {
                this.pCtx.clearRect(0, 0, this.state.width, this.state.height);
            }

            if (this.igniteBtn) this.igniteBtn.classList.remove('ignited');
            if (this.igniteLayer) this.igniteLayer.classList.remove('hidden');

            this._handleResize();

            if (typeof this.config.onReset === 'function') {
                this.config.onReset();
            }
        }

        destroy() {
            this.state.destroyed = true;
            if (this.state.rafId !== null) {
                cancelAnimationFrame(this.state.rafId);
                this.state.rafId = null;
            }
            this._lockScroll(false);

            window.removeEventListener('scroll', this._onScroll);
            window.removeEventListener('resize', this._onResize);
            window.removeEventListener('wheel', this._onPreventScroll);
            window.removeEventListener('touchmove', this._onPreventScroll);
            window.removeEventListener('keydown', this._onPreventKeyScroll);

            if (this.igniteBtn) {
                this.igniteBtn.removeEventListener('click', this._onIgniteClick);
            }
            if (this.skipBtn) {
                this.skipBtn.removeEventListener('click', this._onSkipClick);
            }
            this.resetBtns.forEach((btn) => btn.removeEventListener('click', this._onResetClick));

            if (this.glCanvas && this.glCanvas.parentNode) this.glCanvas.parentNode.removeChild(this.glCanvas);
            if (this.particleCanvas && this.particleCanvas.parentNode) this.particleCanvas.parentNode.removeChild(this.particleCanvas);
        }

        // ==================== 同步噪声函数（与 GLSL 逐比特一致） ====================
        _fract(x) {
            return x - Math.floor(x);
        }

        _hash11(p) {
            return this._fract(Math.sin(p * 127.1 + 311.7) * 43758.5453123);
        }

        _vnoise1(x) {
            const i = Math.floor(x);
            const f = x - i;
            const u = f * f * (3.0 - 2.0 * f);
            return (this._hash11(i) * (1.0 - u) + this._hash11(i + 1.0) * u) * 2.0 - 1.0;
        }

        _macroContour(docX, burnY) {
            const r = this.config.contourRoughness;
            const p = burnY * 0.00072;
            const warp = this._vnoise1(docX * 0.0016 + p * 0.85 + 7.2) * 58.0;
            const wx = docX + warp;
            return r * (
                this._vnoise1(wx * 0.0021 + p * 1.15) * 24.0 +
                this._vnoise1(wx * 0.0052 - p * 1.65 + 19.3) * 15.5 +
                this._vnoise1(wx * 0.0128 + p * 2.35 + 47.1) * 8.4 +
                this._vnoise1(docX * 0.0290 - p * 3.10 + 83.7) * 4.2 +
                this._vnoise1(docX * 0.0620 + p * 4.20 + 112.5) * 2.1
            );
        }

        _radialContour(ang, radius) {
            const r = this.config.contourRoughness;
            const amp = Math.min(1, radius / 36.0);
            return amp * r * (
                this._vnoise1(ang * 2.8 + radius * 0.0045 + 4.1) * 18.0 +
                this._vnoise1(ang * 6.5 - radius * 0.0075 + 19.7) * 10.5 +
                this._vnoise1(ang * 14.0 + radius * 0.011 + 43.2) * 5.2
            );
        }

        // ==================== DOM 与滚动锁 ====================
        _bindHandlers() {
            this._onScroll = () => this._handleScroll();
            this._onResize = () => this._handleResize();
            this._onIgniteClick = () => this.ignite();
            this._onSkipClick = () => this.skip();
            this._onResetClick = () => this.reset();
            this._onPreventScroll = (e) => {
                if (this.state.phase === 'locked' || this.state.phase === 'igniting') {
                    e.preventDefault();
                }
            };
            this._onPreventKeyScroll = (e) => {
                if (this.state.phase === 'locked' || this.state.phase === 'igniting') {
                    const keys = ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Space', ' ', 'Home', 'End'];
                    if (keys.includes(e.key) || keys.includes(e.code)) {
                        e.preventDefault();
                    }
                }
            };
        }

        _mountDOM() {
            this.glCanvas = document.createElement('canvas');
            this.glCanvas.className = 'pbr-canvas pbr-gl-canvas';
            this.glCanvas.setAttribute('aria-hidden', 'true');

            this.particleCanvas = document.createElement('canvas');
            this.particleCanvas.className = 'pbr-canvas pbr-particle-canvas';
            this.particleCanvas.setAttribute('aria-hidden', 'true');
            this.pCtx = this.particleCanvas.getContext('2d');

            document.body.appendChild(this.glCanvas);
            document.body.appendChild(this.particleCanvas);

            this.igniteBtn = document.querySelector(this.config.igniteButton);
            this.skipBtn = document.querySelector(this.config.skipButton);
            this.igniteLayer = document.querySelector(this.config.igniteLayer);
            this.resetBtns = [];
            (this.config.resetButtons || []).forEach((sel) => {
                document.querySelectorAll(sel).forEach((el) => {
                    if (!this.resetBtns.includes(el)) this.resetBtns.push(el);
                });
            });

            window.addEventListener('scroll', this._onScroll, { passive: true });
            window.addEventListener('resize', this._onResize);
            window.addEventListener('wheel', this._onPreventScroll, { passive: false });
            window.addEventListener('touchmove', this._onPreventScroll, { passive: false });
            window.addEventListener('keydown', this._onPreventKeyScroll, { passive: false });

            if (this.igniteBtn) {
                this.igniteBtn.addEventListener('click', this._onIgniteClick);
            }
            if (this.skipBtn) {
                this.skipBtn.addEventListener('click', this._onSkipClick);
            }
            this.resetBtns.forEach((btn) => btn.addEventListener('click', this._onResetClick));
        }

        _lockScroll(locked) {
            document.documentElement.classList.toggle('pbr-scroll-locked', locked);
            document.body.classList.toggle('pbr-scroll-locked', locked);
        }

        // ==================== 程序化手工羊皮纸与纪念封面纹理 ====================
        _createParchmentTextureCanvas() {
            const S = 1024;
            const c = document.createElement('canvas');
            c.width = S;
            c.height = S;
            const ctx = c.getContext('2d');

            ctx.fillStyle = '#efe5cf';
            ctx.fillRect(0, 0, S, S);

            // 手工纸横向帘纹
            for (let y = 0; y < S; y += 4) {
                const alpha = (y % 8 === 0) ? 0.022 : 0.012;
                ctx.fillStyle = `rgba(130, 102, 68, ${alpha})`;
                ctx.fillRect(0, y, S, 1);
            }

            // 无缝 3×3 周期陈旧斑驳与茶渍云团
            for (let i = 0; i < 82; i++) {
                const cx = Math.random() * S;
                const cy = Math.random() * S;
                const r = 65 + Math.random() * 210;
                const roll = Math.random();
                let colorInner;
                if (roll < 0.48) {
                    colorInner = `rgba(186, 152, 106, ${0.04 + Math.random() * 0.065})`;
                } else if (roll < 0.78) {
                    colorInner = `rgba(255, 250, 236, ${0.055 + Math.random() * 0.075})`;
                } else {
                    colorInner = `rgba(154, 118, 76, ${0.032 + Math.random() * 0.045})`;
                }

                for (let ox = -1; ox <= 1; ox++) {
                    for (let oy = -1; oy <= 1; oy++) {
                        const gx = cx + ox * S;
                        const gy = cy + oy * S;
                        const grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, r);
                        grad.addColorStop(0, colorInner);
                        grad.addColorStop(1, 'rgba(239, 229, 207, 0)');
                        ctx.fillStyle = grad;
                        ctx.beginPath();
                        ctx.arc(gx, gy, r, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }
            }

            // 交错纸浆纤维
            ctx.lineCap = 'round';
            for (let i = 0; i < 3600; i++) {
                const x = Math.random() * S;
                const y = Math.random() * S;
                const len = 3 + Math.random() * 19;
                const ang = Math.random() * Math.PI * 2;
                const curve = (Math.random() - 0.5) * 4;
                const mx = x + Math.cos(ang) * len * 0.5 - Math.sin(ang) * curve;
                const my = y + Math.sin(ang) * len * 0.5 + Math.cos(ang) * curve;
                const ex = x + Math.cos(ang) * len;
                const ey = y + Math.sin(ang) * len;

                const t = Math.random();
                if (t < 0.45) {
                    ctx.strokeStyle = 'rgba(136, 108, 72, 0.08)';
                } else if (t < 0.90) {
                    ctx.strokeStyle = 'rgba(255, 252, 244, 0.145)';
                } else {
                    ctx.strokeStyle = 'rgba(104, 78, 48, 0.085)';
                }
                ctx.lineWidth = 0.55 + Math.random() * 0.75;
                ctx.beginPath();
                ctx.moveTo(x, y);
                ctx.quadraticCurveTo(mx, my, ex, ey);
                ctx.stroke();
            }

            // 氧化褐斑
            for (let i = 0; i < 140; i++) {
                const x = Math.random() * S;
                const y = Math.random() * S;
                const r = 0.8 + Math.random() * 2.4;
                ctx.fillStyle = `rgba(128, 86, 44, ${0.06 + Math.random() * 0.11})`;
                ctx.beginPath();
                ctx.arc(x, y, r, 0, Math.PI * 2);
                ctx.fill();
            }

            // 微观纸面颗粒
            for (let i = 0; i < 7200; i++) {
                const x = Math.random() * S;
                const y = Math.random() * S;
                ctx.fillStyle = Math.random() > 0.5
                    ? 'rgba(116, 90, 60, 0.05)'
                    : 'rgba(255, 253, 246, 0.075)';
                ctx.fillRect(x, y, 1.3, 1.3);
            }

            return c;
        }

        _createCoverTextCanvas(vw, vh) {
            const dpr = this.state.dpr;
            const c = document.createElement('canvas');
            c.width = Math.max(1, Math.floor(vw * dpr));
            c.height = Math.max(1, Math.floor(vh * dpr));
            const ctx = c.getContext('2d');
            ctx.scale(dpr, dpr);

            if (typeof this.config.renderCover === 'function') {
                this.config.renderCover(ctx, vw, vh);
                return c;
            }

            const cx = vw * 0.5;
            const cy = vh * 0.43;
            const isMobile = vw < 640;
            const cover = this.config.cover;

            // 外框与内细框（典籍扉页质感）
            const padX = isMobile ? 20 : Math.max(36, vw * 0.07);
            const padTop = isMobile ? 76 : 92;
            const padBottom = isMobile ? 24 : 38;
            const boxW = Math.max(200, vw - padX * 2);
            const boxH = Math.max(260, vh - padTop - padBottom);

            ctx.strokeStyle = 'rgba(158, 20, 20, 0.24)';
            ctx.lineWidth = 1.2;
            ctx.strokeRect(padX, padTop, boxW, boxH);

            ctx.strokeStyle = 'rgba(158, 20, 20, 0.12)';
            ctx.lineWidth = 1;
            ctx.strokeRect(padX + 7, padTop + 7, boxW - 14, boxH - 14);

            // 五角星徽记
            ctx.fillStyle = 'rgba(158, 20, 20, 0.86)';
            ctx.font = `700 ${isMobile ? 20 : 24}px "Noto Serif SC", "Songti SC", serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('★', cx, cy - (isMobile ? 88 : 104));

            // 装饰短线
            ctx.strokeStyle = 'rgba(158, 20, 20, 0.34)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(cx - 56, cy - (isMobile ? 64 : 74));
            ctx.lineTo(cx + 56, cy - (isMobile ? 64 : 74));
            ctx.stroke();

            // 年份眉题
            ctx.fillStyle = 'rgba(158, 20, 20, 0.88)';
            ctx.font = `600 ${isMobile ? 12 : 13}px system-ui, -apple-system, "PingFang SC", sans-serif`;
            ctx.fillText(cover.eyebrow, cx, cy - (isMobile ? 42 : 48));

            // 主标题
            ctx.fillStyle = 'rgba(29, 25, 22, 0.92)';
            const titleSize = isMobile ? Math.min(28, Math.floor(vw * 0.072)) : 44;
            ctx.font = `700 ${titleSize}px "Noto Serif SC", "Source Han Serif SC", "Songti SC", "STSong", Georgia, serif`;
            ctx.fillText(cover.title, cx, cy + (isMobile ? 4 : 6));

            // 副题箴言
            if (cover.motto) {
                ctx.fillStyle = 'rgba(130, 32, 24, 0.82)';
                ctx.font = `600 ${isMobile ? 14 : 17}px "Noto Serif SC", "Songti SC", serif`;
                ctx.fillText(cover.motto, cx, cy + (isMobile ? 44 : 56));
            }

            // 操作提示
            ctx.fillStyle = 'rgba(92, 72, 52, 0.78)';
            const subSize = isMobile ? 12.5 : 14;
            ctx.font = `400 ${subSize}px system-ui, -apple-system, "PingFang SC", sans-serif`;
            ctx.fillText(isMobile ? cover.subtitleMobile : cover.subtitleDesktop, cx, cy + (isMobile ? 76 : 92));

            return c;
        }

        // ==================== WebGL1 着色器初始化 ====================
        _initWebGL() {
            const gl = this.glCanvas.getContext('webgl', {
                alpha: true,
                premultipliedAlpha: true,
                antialias: false,
                powerPreference: 'high-performance'
            });
            if (!gl) return false;
            this.gl = gl;

            const vsSrc = `
                attribute vec2 a_pos;
                void main() {
                    gl_Position = vec4(a_pos, 0.0, 1.0);
                }
            `;

            const fsSrc = `
                precision highp float;

                uniform sampler2D u_paperTex;
                uniform sampler2D u_coverTex;
                uniform vec2 u_resolution;
                uniform vec2 u_viewport;
                uniform float u_dpr;
                uniform float u_scrollY;
                uniform float u_burnY;
                uniform float u_time;
                uniform float u_heat;
                uniform float u_emberHeat;
                uniform float u_roughness;
                uniform float u_igniteMode;
                uniform vec2 u_igniteOrigin;
                uniform float u_igniteRadius;

                float hash11(float p) {
                    return fract(sin(p * 127.1 + 311.7) * 43758.5453123);
                }

                float vnoise1(float x) {
                    float i = floor(x);
                    float f = fract(x);
                    float u = f * f * (3.0 - 2.0 * f);
                    return mix(hash11(i), hash11(i + 1.0), u) * 2.0 - 1.0;
                }

                float hash21(vec2 p) {
                    p = fract(p * vec2(123.34, 456.21));
                    p += dot(p, p + 45.32);
                    return fract(p.x * p.y);
                }

                float noise(vec2 p) {
                    vec2 i = floor(p);
                    vec2 f = fract(p);
                    vec2 u = f * f * (3.0 - 2.0 * f);
                    return mix(
                        mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
                        mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
                        u.y
                    );
                }

                float fbm(vec2 p) {
                    float v = 0.0;
                    float a = 0.52;
                    v += a * noise(p); p = p * 2.03 + vec2(17.1, 31.7); a *= 0.5;
                    v += a * noise(p); p = p * 2.05 + vec2(11.3, 47.9); a *= 0.5;
                    v += a * noise(p);
                    return v;
                }

                float macroContour(float docX, float burnY) {
                    float p = burnY * 0.00072;
                    float warp = vnoise1(docX * 0.0016 + p * 0.85 + 7.2) * 58.0;
                    float wx = docX + warp;
                    return u_roughness * (
                        vnoise1(wx * 0.0021 + p * 1.15) * 24.0 +
                        vnoise1(wx * 0.0052 - p * 1.65 + 19.3) * 15.5 +
                        vnoise1(wx * 0.0128 + p * 2.35 + 47.1) * 8.4 +
                        vnoise1(docX * 0.0290 - p * 3.10 + 83.7) * 4.2 +
                        vnoise1(docX * 0.0620 + p * 4.20 + 112.5) * 2.1
                    );
                }

                float radialContour(float ang, float radius) {
                    float amp = clamp(radius / 36.0, 0.0, 1.0);
                    return amp * u_roughness * (
                        vnoise1(ang * 2.8 + radius * 0.0045 + 4.1) * 18.0 +
                        vnoise1(ang * 6.5 - radius * 0.0075 + 19.7) * 10.5 +
                        vnoise1(ang * 14.0 + radius * 0.011 + 43.2) * 5.2
                    );
                }

                float smax(float a, float b, float k) {
                    float h = max(k - abs(a - b), 0.0) / k;
                    return max(a, b) + h * h * k * 0.25;
                }

                void main() {
                    vec2 screenPx = vec2(gl_FragCoord.x, u_resolution.y - gl_FragCoord.y) / u_dpr;
                    vec2 docPx = vec2(screenPx.x, screenPx.y + u_scrollY);

                    float jagged = (noise(docPx * 0.12) - 0.5) * 5.8
                                 + (noise(docPx * 0.31) - 0.5) * 2.8
                                 + (noise(docPx * 0.74) - 0.5) * 1.2;

                    float dLine = (docPx.y - u_burnY) + macroContour(docPx.x, u_burnY) + jagged;
                    float d = dLine;

                    if (u_igniteMode > 0.5) {
                        vec2 rel = docPx - u_igniteOrigin;
                        float dist = length(rel);
                        float ang = atan(rel.y, rel.x);
                        float rFade = smoothstep(0.0, 26.0, u_igniteRadius);
                        float dCircle = dist - u_igniteRadius + radialContour(ang, u_igniteRadius) + jagged * 0.85 * rFade;
                        d = smax(dCircle, dLine, 30.0);
                    }

                    if (d < -18.0) {
                        discard;
                    }

                    float heat = clamp(u_heat, 0.0, 1.0);
                    float emberHeat = clamp(u_emberHeat, 0.0, 1.0);

                    if (d < -0.7) {
                        float shadowDist = -d;
                        float contact = exp(-shadowDist * 0.50) * 0.44;
                        float ambient = exp(-shadowDist * 0.16) * 0.24;
                        float shadowA = clamp(contact + ambient, 0.0, 0.64);
                        gl_FragColor = vec4(0.0, 0.0, 0.0, shadowA);
                        return;
                    }

                    float curlMask = exp(-max(d, 0.0) * 0.075);
                    float buckle = (noise(vec2(docPx.x * 0.025, docPx.y * 0.02)) - 0.5) * 2.0;
                    vec2 warpedDocPx = docPx + vec2(buckle * curlMask * 2.4, -curlMask * 4.4);

                    vec2 paperUV = warpedDocPx / 1024.0;
                    vec3 paper = texture2D(u_paperTex, paperUV).rgb;
                    float lumC = dot(paper, vec3(0.299, 0.587, 0.114));
                    float lumX = dot(texture2D(u_paperTex, paperUV + vec2(1.6 / 1024.0, 0.0)).rgb, vec3(0.299, 0.587, 0.114));
                    float lumY = dot(texture2D(u_paperTex, paperUV + vec2(0.0, 1.6 / 1024.0)).rgb, vec3(0.299, 0.587, 0.114));

                    float nx = screenPx.x / max(1.0, u_viewport.x);
                    paper *= 1.0 - 0.10 * pow(abs(nx * 2.0 - 1.0), 2.3);

                    if (warpedDocPx.y >= 0.0 && warpedDocPx.y <= u_viewport.y) {
                        vec2 coverUV = vec2(warpedDocPx.x / u_viewport.x, warpedDocPx.y / u_viewport.y);
                        vec4 ink = texture2D(u_coverTex, coverUV);
                        paper = mix(paper, ink.rgb, ink.a);
                    }

                    float curlSlope = curlMask * (1.0 - smoothstep(0.0, 3.5, d)) * -0.55
                                    + smoothstep(2.0, 10.0, d) * exp(-max(d - 6.0, 0.0) * 0.11) * 0.42;
                    vec3 normal = normalize(vec3((lumC - lumX) * 3.4, (lumC - lumY) * 3.4 + curlSlope, 1.0));
                    vec3 lightDir = normalize(vec3(-0.18, -0.42, 0.89));
                    paper *= clamp(dot(normal, lightDir), 0.72, 1.14);

                    float fiberFbm = fbm(vec2(docPx.x * 0.075, docPx.y * 0.032));
                    float charCrack = fbm(docPx * 0.24);
                    float fineGrain = noise(docPx * 0.55);

                    float charW = 4.4 + 3.8 * noise(vec2(docPx.x * 0.038, docPx.y * 0.022));
                    float scorchEnd = charW + 15.0 + 19.0 * fiberFbm;
                    float dryEnd = scorchEnd + 22.0;

                    vec3 col = paper;
                    if (d < dryEnd) {
                        float dryT = 1.0 - smoothstep(scorchEnd * 0.7, dryEnd, d);
                        vec3 toasted = paper * vec3(0.96, 0.87, 0.71);
                        col = mix(col, toasted, dryT * 0.45);
                    }

                    if (d < scorchEnd) {
                        float sT = 1.0 - smoothstep(charW * 0.9, scorchEnd, d);
                        float streak = clamp(sT + (fiberFbm - 0.5) * 0.36, 0.0, 1.0);
                        vec3 warmAmber = vec3(0.68, 0.41, 0.16);
                        vec3 roastedBrown = vec3(0.36, 0.19, 0.08);
                        vec3 espresso = vec3(0.16, 0.09, 0.055);

                        vec3 scorchCol = mix(warmAmber, roastedBrown, smoothstep(0.25, 0.72, streak));
                        scorchCol = mix(scorchCol, espresso, smoothstep(0.70, 0.98, streak));
                        col = mix(col, scorchCol, smoothstep(0.0, 0.95, sT) * 0.90);
                    }

                    if (d < charW + 1.5) {
                        float cT = 1.0 - smoothstep(charW - 1.8, charW + 0.6, d);
                        vec3 deepChar = vec3(0.055, 0.044, 0.039);
                        vec3 matteChar = vec3(0.115, 0.095, 0.086);
                        vec3 charCol = mix(deepChar, matteChar, smoothstep(0.3, 0.8, charCrack));
                        float crackDark = smoothstep(0.46, 0.53, abs(charCrack - 0.5) * 2.0);
                        charCol *= (0.72 + 0.28 * crackDark);

                        float ashEdge = (1.0 - smoothstep(0.2, 1.85, d)) * (0.45 + 0.55 * fineGrain);
                        vec3 mineralAsh = vec3(0.36, 0.34, 0.32);
                        charCol = mix(charCol, mineralAsh, ashEdge * (0.58 - 0.32 * heat));

                        col = mix(col, charCol, cT * 0.98);
                    }

                    float localPersist = noise(vec2(docPx.x * 0.031, docPx.y * 0.019));
                    float localEmber = clamp((emberHeat - localPersist * 0.38) / 0.62, 0.0, 1.0);
                    float activeGlow = max(heat, localEmber * 0.82);

                    if (d >= 0.0 && d <= 14.5 && activeGlow > 0.005) {
                        float creep1 = noise(vec2(docPx.x * 0.026 - u_time * 0.28, docPx.y * 0.022 + u_time * 0.22));
                        float creep2 = noise(vec2(docPx.x * 0.095 + u_time * 0.48, docPx.y * 0.065 - u_time * 0.34));
                        float crackGlow = 1.0 - smoothstep(0.0, 0.26, abs(charCrack - 0.48));
                        float flicker = 0.78 + 0.22 * sin(u_time * 6.4 + docPx.x * 0.085 + localPersist * 6.28);

                        float hotspot = smoothstep(0.30, 0.84, creep1 * 0.60 + creep2 * 0.40);
                        float emberShift = (creep1 - 0.45) * 4.2 + (creep2 - 0.5) * 2.1;
                        float coreProfile = 1.0 - smoothstep(0.25, 5.4, max(0.0, d - emberShift));

                        float emberVal = clamp((hotspot * 0.85 + crackGlow * 0.38 * hotspot) * coreProfile * flicker * activeGlow, 0.0, 1.0);

                        vec3 cherryRed = vec3(0.55, 0.06, 0.01);
                        vec3 vividOrange = vec3(1.0, 0.32, 0.03);
                        vec3 brightGold = vec3(1.0, 0.74, 0.26);
                        vec3 whiteHot = vec3(1.0, 0.96, 0.82);

                        vec3 emberCol = mix(cherryRed, vividOrange, smoothstep(0.12, 0.48, emberVal));
                        emberCol = mix(emberCol, brightGold, smoothstep(0.48, 0.80, emberVal));
                        emberCol = mix(emberCol, whiteHot, smoothstep(0.82, 0.98, emberVal));

                        col = mix(col, emberCol, smoothstep(0.04, 0.48, emberVal));

                        float bounceProfile = smoothstep(1.5, 4.5, d) * exp(-max(d - 3.5, 0.0) * 0.24);
                        float bouncePower = hotspot * bounceProfile * (0.28 + 0.72 * heat) * (0.7 + 0.6 * fineGrain);
                        col += vec3(0.52, 0.17, 0.03) * bouncePower * 0.45;
                    }

                    float holeCut = 1.0;
                    if (d < 3.0) {
                        float holeNoise = noise(docPx * 0.60 + vec2(3.1, 7.4));
                        float holeThresh = 0.75 + (d / 3.0) * 0.23;
                        holeCut = 1.0 - smoothstep(holeThresh, holeThresh + 0.08, holeNoise);
                    }

                    float edgeAlpha = smoothstep(-0.65, 0.75, d) * holeCut;
                    gl_FragColor = vec4(col * edgeAlpha, edgeAlpha);
                }
            `;

            const vs = this._compileShader(gl.VERTEX_SHADER, vsSrc);
            const fs = this._compileShader(gl.FRAGMENT_SHADER, fsSrc);
            if (!vs || !fs) return false;

            const prog = gl.createProgram();
            gl.attachShader(prog, vs);
            gl.attachShader(prog, fs);
            gl.linkProgram(prog);
            if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;

            this.program = prog;
            gl.useProgram(prog);

            const buf = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, buf);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
                -1, -1, 1, -1, -1, 1,
                -1, 1, 1, -1, 1, 1
            ]), gl.STATIC_DRAW);

            const posLoc = gl.getAttribLocation(prog, 'a_pos');
            gl.enableVertexAttribArray(posLoc);
            gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

            const paperTex = gl.createTexture();
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, paperTex);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this._createParchmentTextureCanvas());
            gl.generateMipmap(gl.TEXTURE_2D);

            this.coverTex = gl.createTexture();
            this._uploadCoverTexture();

            this.uLoc = {
                paperTex: gl.getUniformLocation(prog, 'u_paperTex'),
                coverTex: gl.getUniformLocation(prog, 'u_coverTex'),
                resolution: gl.getUniformLocation(prog, 'u_resolution'),
                viewport: gl.getUniformLocation(prog, 'u_viewport'),
                dpr: gl.getUniformLocation(prog, 'u_dpr'),
                scrollY: gl.getUniformLocation(prog, 'u_scrollY'),
                burnY: gl.getUniformLocation(prog, 'u_burnY'),
                time: gl.getUniformLocation(prog, 'u_time'),
                heat: gl.getUniformLocation(prog, 'u_heat'),
                emberHeat: gl.getUniformLocation(prog, 'u_emberHeat'),
                roughness: gl.getUniformLocation(prog, 'u_roughness'),
                igniteMode: gl.getUniformLocation(prog, 'u_igniteMode'),
                igniteOrigin: gl.getUniformLocation(prog, 'u_igniteOrigin'),
                igniteRadius: gl.getUniformLocation(prog, 'u_igniteRadius')
            };

            gl.uniform1i(this.uLoc.paperTex, 0);
            gl.uniform1i(this.uLoc.coverTex, 1);
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
            return true;
        }

        _compileShader(type, src) {
            const gl = this.gl;
            const s = gl.createShader(type);
            gl.shaderSource(s, src);
            gl.compileShader(s);
            if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
                console.warn('WebGL 着色器编译失败:', gl.getShaderInfoLog(s));
                gl.deleteShader(s);
                return null;
            }
            return s;
        }

        _uploadCoverTexture() {
            if (!this.gl || !this.coverTex) return;
            const gl = this.gl;
            const coverCanvas = this._createCoverTextCanvas(this.state.width, this.state.height);
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, this.coverTex);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, coverCanvas);
        }

        // ==================== 2D 火舌与物理粒子绘制 ====================
        _drawSingleFlame(x, baseY, h, w, sway1, sway2, intensity, pulse) {
            const ctx = this.pCtx;
            const tipX = x + sway1 + sway2 * 0.65;
            const tipY = baseY - h;

            const blueH = Math.min(5.5, h * 0.24);
            const blueGrad = ctx.createRadialGradient(x, baseY, 0.3, x + sway1 * 0.08, baseY - blueH * 0.3, w * 1.15);
            blueGrad.addColorStop(0.0, `rgba(92, 138, 255, ${0.26 * intensity * pulse})`);
            blueGrad.addColorStop(1.0, 'rgba(60, 90, 220, 0)');
            ctx.fillStyle = blueGrad;
            ctx.beginPath();
            ctx.ellipse(x, baseY, w * 1.1, blueH * 0.65, 0, 0, Math.PI * 2);
            ctx.fill();

            const outerGrad = ctx.createLinearGradient(x, baseY + 1, tipX, tipY);
            outerGrad.addColorStop(0.0, `rgba(255, 86, 12, ${0.78 * intensity})`);
            outerGrad.addColorStop(0.45, `rgba(255, 146, 28, ${0.56 * intensity})`);
            outerGrad.addColorStop(0.82, `rgba(255, 198, 74, ${0.24 * intensity})`);
            outerGrad.addColorStop(1.0, 'rgba(255, 220, 120, 0)');

            ctx.fillStyle = outerGrad;
            ctx.beginPath();
            ctx.moveTo(x - w, baseY + 1);
            ctx.bezierCurveTo(
                x - w * 0.95 + sway1 * 0.25, baseY - h * 0.36,
                x - w * 0.25 + sway1 * 0.72, baseY - h * 0.72,
                tipX, tipY
            );
            ctx.bezierCurveTo(
                x + w * 0.35 + sway1 * 0.68, baseY - h * 0.68,
                x + w * 0.92 + sway1 * 0.22, baseY - h * 0.34,
                x + w, baseY + 1
            );
            ctx.closePath();
            ctx.fill();

            const innerH = h * 0.50;
            const innerW = w * 0.44;
            const innerTipX = x + sway1 * 0.48;
            const innerGrad = ctx.createLinearGradient(x, baseY, innerTipX, baseY - innerH);
            innerGrad.addColorStop(0.0, `rgba(255, 250, 224, ${0.86 * intensity})`);
            innerGrad.addColorStop(0.55, `rgba(255, 222, 132, ${0.52 * intensity})`);
            innerGrad.addColorStop(1.0, 'rgba(255, 190, 72, 0)');

            ctx.fillStyle = innerGrad;
            ctx.beginPath();
            ctx.moveTo(x - innerW, baseY + 0.5);
            ctx.quadraticCurveTo(x - innerW * 0.6 + sway1 * 0.16, baseY - innerH * 0.55, innerTipX, baseY - innerH);
            ctx.quadraticCurveTo(x + innerW * 0.6 + sway1 * 0.16, baseY - innerH * 0.55, x + innerW, baseY + 0.5);
            ctx.closePath();
            ctx.fill();
        }

        _drawTurbulentFlames(elapsedSec) {
            if (this.state.heat <= 0.10) return;
            const ctx = this.pCtx;
            const intensity = Math.min(1, (this.state.heat - 0.10) / 0.90);
            const draftBias = Math.sin(elapsedSec * 1.45) * 2.4 + Math.cos(elapsedSec * 2.9) * 1.2;

            ctx.save();
            ctx.globalCompositeOperation = 'lighter';

            if (this.state.phase === 'igniting') {
                const R = this.state.igniteRadius;
                const ox = this.state.igniteOriginX;
                const oy = this.state.igniteOriginY - this.state.scrollY;
                const floorYBase = this.state.currentBurnY - this.state.scrollY;
                const count = 16;

                for (let i = 0; i < count; i++) {
                    const baseAng = (i / count) * Math.PI * 2 + elapsedSec * 0.22;
                    const pulse = 0.52 + 0.30 * Math.sin(elapsedSec * 5.2 + i * 1.9) + 0.18 * Math.cos(elapsedSec * 10.4 - i * 2.7);
                    if (pulse < 0.26) continue;

                    const rOff = this._radialContour(baseAng, R);
                    const effectiveR = Math.max(4, R - rOff);
                    const px = ox + Math.cos(baseAng) * effectiveR;
                    let py = oy + Math.sin(baseAng) * effectiveR;

                    if (px < -20 || px > this.state.width + 20 || py < -30 || py > this.state.height + 30) continue;

                    const lineY = floorYBase - this._macroContour(px, this.state.currentBurnY);
                    if (py > lineY) {
                        py = lineY + Math.sin(elapsedSec * 3.8 + i) * 3.2 + 2.5;
                    } else {
                        py += Math.sin(elapsedSec * 4.1 + i * 2.3) * 3.0;
                    }

                    const scale = 0.78 + 0.38 * ((i * 37) % 10) / 10;
                    const h = (10 + 22 * intensity * pulse) * scale;
                    const w = (2.4 + 2.7 * intensity) * scale;
                    const sway1 = Math.sin(elapsedSec * 8.4 + i * 2.1) * 3.4 + draftBias;
                    const sway2 = Math.cos(elapsedSec * 13.8 - i * 1.7) * 2.1;

                    this._drawSingleFlame(px, py, h, w, sway1, sway2, intensity, pulse);
                }
            } else if (this.state.phase === 'scrolling') {
                const edgeScreenY = this.state.currentBurnY - this.state.scrollY;
                if (edgeScreenY >= -90 && edgeScreenY <= this.state.height + 90) {
                    for (let i = 0; i < this.flameSeeds.length; i++) {
                        const s = this.flameSeeds[i];
                        const pulse =
                            0.50 +
                            0.31 * Math.sin(elapsedSec * 4.3 + s.phase * 2.1) +
                            0.19 * Math.sin(elapsedSec * 9.7 - s.phase * 3.4);
                        if (pulse < 0.24) continue;

                        let u = (s.base + Math.sin(elapsedSec * 0.38 + s.phase) * 0.065 + elapsedSec * s.speed) % 1;
                        if (u < 0) u += 1;

                        const xOffset =
                            Math.sin(elapsedSec * 2.6 + s.phase * 3.1) * s.xJit +
                            Math.cos(elapsedSec * 5.8 - s.phase * 1.7) * (s.xJit * 0.40);
                        const x = Math.max(8, Math.min(this.state.width - 8, u * this.state.width + xOffset));

                        const dynamicYOff =
                            s.yOff +
                            Math.sin(elapsedSec * 3.2 + s.phase * 2.4) * 2.6 +
                            Math.cos(elapsedSec * 7.1 - s.phase * 1.3) * 1.3;
                        const baseY = edgeScreenY - this._macroContour(x, this.state.currentBurnY) + dynamicYOff;

                        const h = (9 + 21 * intensity * pulse) * s.scale;
                        const w = (2.3 + 2.7 * intensity) * s.scale;
                        const sway1 = Math.sin(elapsedSec * 8.2 + s.phase * 2.7) * (2.2 + 2.6 * intensity) + s.lean + draftBias * 0.75;
                        const sway2 = Math.cos(elapsedSec * 13.5 - s.phase * 1.9) * (1.3 + 1.9 * intensity);

                        this._drawSingleFlame(x, baseY, h, w, sway1, sway2, intensity, pulse);
                    }
                }
            }

            ctx.restore();
        }

        _sampleBurnEdgePoint() {
            if (this.state.phase === 'igniting') {
                const R = this.state.igniteRadius;
                const ox = this.state.igniteOriginX;
                const oy = this.state.igniteOriginY - this.state.scrollY;
                const floorYBase = this.state.currentBurnY - this.state.scrollY;

                for (let tries = 0; tries < 4; tries++) {
                    const ang = Math.random() * Math.PI * 2;
                    const effR = Math.max(4, R - this._radialContour(ang, R));
                    const x = ox + Math.cos(ang) * effR;
                    let y = oy + Math.sin(ang) * effR;
                    if (x >= 0 && x <= this.state.width && y >= -20 && y <= this.state.height + 20) {
                        const lineY = floorYBase - this._macroContour(x, this.state.currentBurnY);
                        if (y > lineY) y = lineY;
                        return { x, y };
                    }
                }
                return null;
            }

            const edgeScreenY = this.state.currentBurnY - this.state.scrollY;
            if (edgeScreenY < -90 || edgeScreenY > this.state.height + 90) return null;
            const x = Math.random() * this.state.width;
            const y = edgeScreenY - this._macroContour(x, this.state.currentBurnY) + (Math.random() - 0.5) * 6;
            return { x, y };
        }

        _spawnParticles(advancePx, dt) {
            if (this.state.phase === 'locked' || this.state.phase === 'skipped') return;

            if (advancePx > 0.25) {
                const sparkChance = Math.min(0.75, 0.24 + advancePx * 0.045);
                if (this.sparks.length < this.MAX_SPARKS && Math.random() < sparkChance) {
                    const pt = this._sampleBurnEdgePoint();
                    if (pt) {
                        this.sparks.push({
                            x: pt.x,
                            y: pt.y,
                            px: pt.x,
                            py: pt.y,
                            vx: (Math.random() - 0.5) * 1.1,
                            vy: -(1.1 + Math.random() * 2.0),
                            size: 0.75 + Math.random() * 1.3,
                            life: 1.0,
                            decay: 0.020 + Math.random() * 0.022,
                            phase: Math.random() * Math.PI * 2,
                            swayAmp: 0.22 + Math.random() * 0.45
                        });
                    }
                }

                const ashChance = Math.min(0.48, 0.14 + advancePx * 0.032);
                if (this.ashes.length < this.MAX_ASHES && Math.random() < ashChance) {
                    const pt = this._sampleBurnEdgePoint();
                    if (pt) {
                        this.ashes.push({
                            x: pt.x,
                            y: pt.y,
                            vx: (Math.random() - 0.5) * 0.75,
                            vy: -(0.35 + Math.random() * 1.0),
                            w: 2.2 + Math.random() * 3.8,
                            h: 1.4 + Math.random() * 2.4,
                            rot: Math.random() * Math.PI * 2,
                            vRot: (Math.random() - 0.5) * 0.11,
                            tumble: Math.random() * Math.PI * 2,
                            vTumble: 0.06 + Math.random() * 0.09,
                            life: 1.0,
                            decay: 0.0085 + Math.random() * 0.008,
                            ember: Math.random() < 0.35 ? 0.9 : 0.0,
                            phase: Math.random() * Math.PI * 2
                        });
                    }
                }
            }

            const isCoolingSmoke = this.state.prevHeat > this.state.heat && this.state.emberHeat > 0.15;
            const smokeProb = isCoolingSmoke
                ? 0.24 * dt * 60
                : (this.state.heat > 0.15 ? 0.10 * dt * 60 : 0);

            if (this.smokes.length < this.MAX_SMOKES && Math.random() < smokeProb) {
                const pt = this._sampleBurnEdgePoint();
                if (pt) {
                    this.smokes.push({
                        x: pt.x,
                        y: pt.y - 2,
                        vx: (Math.random() - 0.5) * 0.28,
                        vy: -(0.45 + Math.random() * 0.58),
                        radius: 7 + Math.random() * 10,
                        grow: 0.26 + Math.random() * 0.24,
                        alphaMax: isCoolingSmoke ? (0.065 + Math.random() * 0.045) : (0.04 + Math.random() * 0.03),
                        life: 1.0,
                        decay: 0.009 + Math.random() * 0.007,
                        phase: Math.random() * Math.PI * 2
                    });
                }
            }
        }

        _updateAndDraw2DLayer(dt, elapsedSec) {
            const ctx = this.pCtx;
            ctx.clearRect(0, 0, this.state.width, this.state.height);
            const step = dt * 60;

            for (let i = this.smokes.length - 1; i >= 0; i--) {
                const s = this.smokes[i];
                s.phase += 0.035 * step;
                s.x += (s.vx + Math.sin(s.phase) * 0.35) * step;
                s.y += s.vy * step;
                s.radius += s.grow * step;
                s.life -= s.decay * step;

                if (s.life <= 0 || s.y < -60) {
                    this.smokes.splice(i, 1);
                    continue;
                }

                const fadeIn = Math.min(1, (1 - s.life) * 5.0);
                const alpha = s.alphaMax * fadeIn * s.life * s.life;
                const grad = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.radius);
                grad.addColorStop(0.0, `rgba(176, 170, 162, ${alpha})`);
                grad.addColorStop(0.55, `rgba(138, 132, 126, ${alpha * 0.45})`);
                grad.addColorStop(1.0, 'rgba(120, 116, 112, 0)');
                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
                ctx.fill();
            }

            this._drawTurbulentFlames(elapsedSec);

            for (let i = this.ashes.length - 1; i >= 0; i--) {
                const a = this.ashes[i];
                a.phase += 0.05 * step;
                a.rot += a.vRot * step;
                a.tumble += a.vTumble * step;
                a.vy = a.vy * Math.pow(0.988, step) + 0.008 * step;
                a.x += (a.vx + Math.sin(a.phase) * 0.42) * step;
                a.y += a.vy * step;
                a.life -= a.decay * step;
                a.ember = Math.max(0, a.ember - 0.025 * step);

                if (a.life <= 0 || a.y < -30 || a.y > this.state.height + 30) {
                    this.ashes.splice(i, 1);
                    continue;
                }

                const scaleY = 0.25 + 0.75 * Math.abs(Math.cos(a.tumble));
                ctx.save();
                ctx.translate(a.x, a.y);
                ctx.rotate(a.rot);
                ctx.scale(1, scaleY);
                ctx.globalAlpha = Math.min(1, a.life * 1.4) * 0.85;

                ctx.fillStyle = '#25211e';
                ctx.beginPath();
                ctx.moveTo(-a.w * 0.5, -a.h * 0.35);
                ctx.lineTo(a.w * 0.2, -a.h * 0.5);
                ctx.lineTo(a.w * 0.55, a.h * 0.15);
                ctx.lineTo(a.w * 0.05, a.h * 0.5);
                ctx.lineTo(-a.w * 0.48, a.h * 0.25);
                ctx.closePath();
                ctx.fill();

                if (a.ember > 0.05) {
                    ctx.fillStyle = `rgba(255, 96, 20, ${a.ember})`;
                    ctx.beginPath();
                    ctx.arc(a.w * 0.25, 0, 0.9, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();
            }

            if (this.sparks.length > 0) {
                ctx.save();
                ctx.globalCompositeOperation = 'lighter';
                ctx.lineCap = 'round';
                for (let i = this.sparks.length - 1; i >= 0; i--) {
                    const p = this.sparks[i];
                    p.px = p.x;
                    p.py = p.y;
                    p.phase += 0.09 * step;
                    p.vy *= Math.pow(0.992, step);
                    p.x += (p.vx + Math.sin(p.phase) * p.swayAmp) * step;
                    p.y += p.vy * step;
                    p.life -= p.decay * step;

                    if (p.life <= 0 || p.y < -25) {
                        this.sparks.splice(i, 1);
                        continue;
                    }

                    let strokeColor;
                    if (p.life > 0.65) {
                        strokeColor = `rgba(255, 242, 196, ${p.life})`;
                    } else if (p.life > 0.32) {
                        strokeColor = `rgba(255, 142, 34, ${p.life})`;
                    } else {
                        strokeColor = `rgba(210, 48, 8, ${p.life * 1.1})`;
                    }

                    ctx.strokeStyle = strokeColor;
                    ctx.lineWidth = p.size;
                    ctx.beginPath();
                    ctx.moveTo(p.px, p.py);
                    ctx.lineTo(p.x, p.y);
                    ctx.stroke();
                }
                ctx.restore();
            }
        }

        // ==================== 燃烧状态推进与渲染循环 ====================
        _updateScrollTarget() {
            this.state.scrollY = window.scrollY || window.pageYOffset || 0;
            this.state.docHeight = document.documentElement.scrollHeight;
            this.state.maxScroll = Math.max(1, this.state.docHeight - this.state.height);

            if (this.state.phase !== 'scrolling') return;

            let targetY = this.state.scrollY + this.state.height * this.config.restLineRatio;
            const progress = Math.min(1, this.state.scrollY / this.state.maxScroll);
            if (progress > 0.90) {
                targetY = Math.max(targetY, this.state.docHeight + 220);
            }

            if (targetY > this.state.targetBurnY) {
                this.state.targetBurnY = targetY;
            }
        }

        _drawGL(elapsedSec) {
            if (!this.gl || !this.program || this.state.phase === 'skipped') return;
            const gl = this.gl;
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.useProgram(this.program);
            gl.uniform2f(this.uLoc.resolution, this.glCanvas.width, this.glCanvas.height);
            gl.uniform2f(this.uLoc.viewport, this.state.width, this.state.height);
            gl.uniform1f(this.uLoc.dpr, this.state.dpr);
            gl.uniform1f(this.uLoc.scrollY, this.state.scrollY);
            gl.uniform1f(this.uLoc.burnY, this.state.currentBurnY);
            gl.uniform1f(this.uLoc.time, elapsedSec);
            gl.uniform1f(this.uLoc.heat, this.state.heat);
            gl.uniform1f(this.uLoc.emberHeat, this.state.emberHeat);
            gl.uniform1f(this.uLoc.roughness, this.config.contourRoughness);
            gl.uniform1f(this.uLoc.igniteMode, this.state.phase === 'igniting' ? 1.0 : 0.0);
            gl.uniform2f(this.uLoc.igniteOrigin, this.state.igniteOriginX, this.state.igniteOriginY);
            gl.uniform1f(this.uLoc.igniteRadius, this.state.igniteRadius);
            gl.drawArrays(gl.TRIANGLES, 0, 6);
        }

        _wakeLoop() {
            if (this.state.rafId === null && !this.state.destroyed && this.state.phase !== 'skipped') {
                this.state.lastFrameTime = performance.now();
                this.state.rafId = requestAnimationFrame((now) => this._tick(now));
            }
        }

        _tick(now) {
            if (this.state.destroyed || this.state.phase === 'skipped') return;
            const dt = Math.min(0.05, (now - this.state.lastFrameTime) * 0.001);
            this.state.lastFrameTime = now;
            const elapsedSec = (now - this.state.startTime) * 0.001;

            this._updateScrollTarget();

            let advance = 0;
            let gap = 0;

            if (this.state.phase === 'igniting') {
                const remain = Math.max(0, this.state.igniteMaxRadius - this.state.igniteRadius);
                const targetSpd = Math.min(this.config.igniteSpeed, Math.max(220, remain * 2.2));
                this.state.igniteVelocity += (targetSpd - this.state.igniteVelocity) * (1 - Math.exp(-5.0 * dt));
                const stepR = this.state.igniteVelocity * dt;
                this.state.igniteRadius = Math.min(this.state.igniteMaxRadius, this.state.igniteRadius + stepR);
                advance = stepR;

                this.state.prevHeat = this.state.heat;
                this.state.heat += (0.95 - this.state.heat) * (1 - Math.exp(-6.0 * dt));
                this.state.emberHeat = Math.max(this.state.emberHeat, this.state.heat);

                if (this.state.igniteRadius >= this.state.igniteMaxRadius - 1) {
                    this.state.phase = 'scrolling';
                    this._lockScroll(false);
                    this._updateScrollTarget();
                    if (typeof this.config.onScrollUnlocked === 'function') {
                        this.config.onScrollUnlocked();
                    }
                }
            } else if (this.state.phase === 'scrolling') {
                this.state.prevBurnY = this.state.currentBurnY;
                gap = Math.max(0, this.state.targetBurnY - this.state.currentBurnY);
                const desiredSpeed = Math.min(gap * 2.05, this.config.maxBurnSpeed);
                const rate = desiredSpeed > this.state.burnVelocity ? 5.2 : 4.0;
                this.state.burnVelocity += (desiredSpeed - this.state.burnVelocity) * (1 - Math.exp(-rate * dt));
                this.state.burnVelocity = Math.min(this.state.burnVelocity, this.config.maxBurnSpeed);

                if (gap > 0.2 && this.state.burnVelocity > 0.5) {
                    this.state.currentBurnY = Math.min(this.state.targetBurnY, this.state.currentBurnY + this.state.burnVelocity * dt);
                    advance = this.state.currentBurnY - this.state.prevBurnY;
                } else if (gap <= 0.2) {
                    this.state.currentBurnY = this.state.targetBurnY;
                    this.state.burnVelocity *= Math.exp(-8.0 * dt);
                    if (this.state.burnVelocity < 0.2) this.state.burnVelocity = 0;
                }

                this.state.prevHeat = this.state.heat;
                const targetHeat = Math.min(1, this.state.burnVelocity / (this.config.maxBurnSpeed * 0.44));
                if (targetHeat > this.state.heat) {
                    this.state.heat += (targetHeat - this.state.heat) * (1 - Math.exp(-6.8 * dt));
                } else {
                    this.state.heat = Math.max(0, this.state.heat - dt * 0.72);
                }

                if (this.state.heat > this.state.emberHeat) {
                    this.state.emberHeat += (this.state.heat - this.state.emberHeat) * (1 - Math.exp(-5.0 * dt));
                } else {
                    this.state.emberHeat = Math.max(0, this.state.emberHeat - dt * 0.30);
                }

                if (!this.state.completedNotified && this.state.currentBurnY >= this.state.docHeight + 120) {
                    this.state.completedNotified = true;
                    if (typeof this.config.onBurnComplete === 'function') {
                        this.config.onBurnComplete();
                    }
                }
            }

            this._spawnParticles(advance, dt);
            this._drawGL(elapsedSec);
            this._updateAndDraw2DLayer(dt, elapsedSec);

            const isSettled =
                this.state.phase !== 'igniting' &&
                gap <= 0.2 &&
                this.state.burnVelocity < 0.2 &&
                this.state.heat <= 0.002 &&
                this.state.emberHeat <= 0.002 &&
                this.sparks.length === 0 &&
                this.ashes.length === 0 &&
                this.smokes.length === 0;

            if (isSettled) {
                this.state.rafId = null;
            } else {
                this.state.rafId = requestAnimationFrame((t) => this._tick(t));
            }
        }

        _handleScroll() {
            if (this.state.phase === 'skipped') return;
            if (this.state.phase !== 'scrolling') {
                if ((window.scrollY || window.pageYOffset || 0) !== 0) {
                    window.scrollTo(0, 0);
                }
                return;
            }
            this._updateScrollTarget();
            this._drawGL((performance.now() - this.state.startTime) * 0.001);
            this._wakeLoop();
        }

        _handleResize() {
            this.state.width = window.innerWidth;
            this.state.height = window.innerHeight;
            this.state.dpr = Math.min(window.devicePixelRatio || 1, this.config.maxDpr);

            this.glCanvas.width = Math.floor(this.state.width * this.state.dpr);
            this.glCanvas.height = Math.floor(this.state.height * this.state.dpr);
            if (this.gl) {
                this.gl.viewport(0, 0, this.glCanvas.width, this.glCanvas.height);
                this._uploadCoverTexture();
            }

            this.particleCanvas.width = Math.floor(this.state.width * this.state.dpr);
            this.particleCanvas.height = Math.floor(this.state.height * this.state.dpr);
            this.pCtx.setTransform(this.state.dpr, 0, 0, this.state.dpr, 0, 0);

            if (this.state.phase === 'skipped') return;

            this._updateScrollTarget();
            this._drawGL((performance.now() - this.state.startTime) * 0.001);
            if (this.state.phase !== 'locked') {
                this._wakeLoop();
            }
        }
    }

    window.ParchmentBurnReveal = ParchmentBurnReveal;

    function initMao50Page() {
        const prefersReducedMotion =
            window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const hasHash = Boolean(window.location.hash && window.location.hash.length > 1);

        window.parchmentBurnInstance = new ParchmentBurnReveal({
            igniteButton: '#pbr-ignite-btn',
            skipButton: '#pbr-skip-btn',
            igniteLayer: '#pbr-ignite-layer',
            resetButtons: ['#bottom-reset'],
            restLineRatio: 0.81,
            contourRoughness: 1.0,
            igniteSpeed: 540,
            maxBurnSpeed: 420,
            startSkipped: prefersReducedMotion || hasHash,
            cover: {
                eyebrow: '1976 — 2026 · 纪念专题',
                title: '纪念毛泽东逝世50周年',
                motto: '星星之火，可以燎原',
                subtitleDesktop: '点击下方启封按钮 · 点燃纸页展开阅读',
                subtitleMobile: '点击启封 · 点燃纸页展开阅读'
            }
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initMao50Page);
    } else {
        initMao50Page();
    }
})();
