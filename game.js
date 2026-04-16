(function(){
    if (!CanvasRenderingContext2D.prototype.roundRect) {
        CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
            if (w < 2 * r) r = w / 2;
            if (h < 2 * r) r = h / 2;
            this.beginPath();
            this.moveTo(x + r, y);
            this.arcTo(x + w, y, x + w, y + h, r);
            this.arcTo(x + w, y + h, x, y + h, r);
            this.arcTo(x, y + h, x, y, r);
            this.arcTo(x, y, x + w, y, r);
            this.closePath();
            return this;
        };
    }

    const CONFIG = {
        WIDTH: 800,
        HEIGHT: 600,
        PADDLE_WIDTH: 100,
        PADDLE_HEIGHT: 16,
        BALL_RADIUS: 6,
        START_SPEED: 450,
        BLOCK_WIDTH: 76,
        BLOCK_HEIGHT: 32,
        BLOCK_RADIUS: 3,
        H_GAP: 4,
        V_GAP: 5,
        COLS: 9,
        ROWS: 5,
        POWERUP_WIDTH: 76,
        POWERUP_HEIGHT: 32,
        POWERUP_RADIUS: 3,
        MAX_DELTA: 0.033,
        POWERUP_SPEED: 180,
        FLOATING_TEXT_SPEED: 55,
        PARTICLE_SPEED_MULTIPLIER: 5,
        PADDLE_Y_OFFSET: 12,
        BALL_SPAWN_Y_OFFSET: 1,
        PADDLE_LAUNCH_OFFSET: 1,
        MIN_PADDLE_WIDTH: 50,
        MAX_PADDLE_WIDTH_OFFSET: 20,
        SPEED_MOD_SLOW: 0.5,
        SPEED_MOD_SPEED: 2.0,
        SHAKE_DURATION: 0.15,
        SHAKE_AMOUNT: 4,
        HARD_BLOCK_HP_LEVEL1: 2,
        HARD_BLOCK_HP_LEVEL2: [3, 2],
        SCORE_PER_BLOCK: 10,
        MAX_BOUNCE_ANGLE: Math.PI / 3,
        PADDLE_HIT_Y_OFFSET: 1,
        WALL_BOUNCE_OFFSET: 2,
        POWERUP_DEATH_CHANCE: 0.3,
        PADDLE_EXPAND_MOD: 1.6,
        PADDLE_SHRINK_MOD: 0.7,
        PIERCE_BALL_SCALE: 1.8
    };

    const GRADIENTS = {
        normal: ['#60a5fa', '#3b82f6'],
        hard:   ['#9ca3af', '#4b5563'],
        bonusSlow: ['#4ade80', '#22c55e'],
        bonusSpeed: ['#f87171', '#ef4444'],
        bonusExpand: ['#fbbf24', '#f59e0b'],
        bonusShrink: ['#f472b6', '#ec4899'],
        bonusExtraBall: ['#facc15', '#eab308'],
        bonusSticky: ['#2dd4bf', '#14b8a6'],
        bonusDeath: ['#ef4444', '#b91c1c'],
        bonusPierce: ['#fb923c', '#ea580c']
    };
    
    const BLOCK_ICON = {
        bonusSlow: '🐢', bonusSpeed: '🚀', bonusExpand: '⬅️➡️', bonusShrink: '➡️⬅️',
        bonusExtraBall: '➕🔴', bonusSticky: '🧲', bonusDeath: '💀', bonusPierce: '💥'
    };
    
    const POWER = {
        SLOW: 'slow', SPEED: 'speed', EXPAND: 'expand', SHRINK: 'shrink', EXTRA_BALL: 'extraBall',
        STICKY: 'sticky', DEATH: 'death', PIERCE: 'pierce'
    };

    const LEVEL_PATTERNS = [
        null,        
		{ layout: ["..HXHPH..", "HE.HBH.RH", "....K....", "....B....", ".D.....S."], hardHP: 2 },
        { layout: ["HSHHPHH.H", ".E...B...", "HKHDHXHRH", ".P...B...", "HSHHEHHKH"], hardHP: [3, 2] },
        { layout: ["HH.HH.HH.", "S.B.E.B.S", "HPHXHPHXH", "H.D.R.D.H", "BHHHBHHHB"], hardHP: 4 }
    ];

    const CHAR_TO_BLOCK = {
        '.': { type: 'normal', power: null },
        'H': { type: 'hard', power: null },
        '0': null,
        'S': { type: 'bonusSlow', power: POWER.SLOW },
        'D': { type: 'bonusSpeed', power: POWER.SPEED },
        'E': { type: 'bonusExpand', power: POWER.EXPAND },
        'R': { type: 'bonusShrink', power: POWER.SHRINK },
        'B': { type: 'bonusExtraBall', power: POWER.EXTRA_BALL },
        'K': { type: 'bonusSticky', power: POWER.STICKY },
        'X': { type: 'bonusDeath', power: POWER.DEATH },
        'P': { type: 'bonusPierce', power: POWER.PIERCE }
    };

    class GameState {
        constructor() {
            this.active = true;
            this.win = false;
            this.ballStuck = true;
            this.speedMod = 1;
            this.paddleMod = 1;
            this.pierceActive = false;
            this.stickyActive = false;
            this.activePowerupType = null;
            this.score = 0;
            this.level = 1;
        }
        reset(full = true) {
            this.active = true;
            this.win = false;
            this.ballStuck = true;
            if (full) {
                this.level = 1;
                this.score = 0;
                this.speedMod = 1;
                this.paddleMod = 1;
                this.pierceActive = false;
                this.stickyActive = false;
                this.activePowerupType = null;
            }
        }
    }

    class Ball {
        constructor(x, y, vx, vy, stuck, offsetX) {
            this.x = x;
            this.y = y;
            this.vx = vx;
            this.vy = vy;
            this.r = CONFIG.BALL_RADIUS;
            this.stuck = stuck;
            this.stuckOffsetX = offsetX;
        }
        update(delta, px, pw) {
            if (this.stuck) {
                this.x = px + this.stuckOffsetX;
                this.y = CONFIG.HEIGHT - CONFIG.PADDLE_HEIGHT - CONFIG.PADDLE_Y_OFFSET - this.r - CONFIG.BALL_SPAWN_Y_OFFSET;
            } else {
                this.x += this.vx * delta;
                this.y += this.vy * delta;
            }
        }
        launch(paddleX, paddleW, speedMod) {
            if (!this.stuck) return;
            this.stuck = false;
            const hitPos = this.stuckOffsetX / paddleW - 0.5;
            const angle = hitPos * CONFIG.MAX_BOUNCE_ANGLE;
            const spd = CONFIG.START_SPEED * speedMod;
            this.vx = Math.sin(angle) * spd;
            this.vy = -Math.cos(angle) * spd;
        }
        draw(ctx, pierceActive) {
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.r, 0, Math.PI*2);
            ctx.fillStyle = pierceActive ? '#ffaa44' : '#fff5b0';
            ctx.fill();
            ctx.strokeStyle = '#ffaa55';
            ctx.stroke();
        }
    }
    
    class Block {
        constructor(x, y, w, h, type, hp, power) {
            this.origX = x;
            this.origY = y;
            this.x = x;
            this.y = y;
            this.w = w;
            this.h = h;
            this.type = type;
            this.hp = hp;
            this.power = power;
            this.shakeTimer = 0;
        }
        updateShake(delta) {
            if (this.shakeTimer > 0) {
                this.shakeTimer -= delta;
                this.x = this.origX + (Math.random() - 0.5) * CONFIG.SHAKE_AMOUNT;
            } else {
                this.x = this.origX;
            }
        }
        draw(ctx) {
            const grad = ctx.createLinearGradient(this.x, this.y, this.x+this.w, this.y+this.h);
            const colors = GRADIENTS[this.type] || GRADIENTS.normal;
            grad.addColorStop(0, colors[0]);
            grad.addColorStop(1, colors[1]);
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.roundRect(this.x, this.y, this.w, this.h, CONFIG.BLOCK_RADIUS);
            ctx.fill();
            
            if (this.type === 'hard') {
                ctx.save();
                ctx.globalCompositeOperation = 'overlay';
                ctx.fillStyle = 'rgba(0,0,0,0.15)';
                ctx.restore();
                const metalGrad = ctx.createLinearGradient(this.x, this.y, this.x, this.y+this.h);
                metalGrad.addColorStop(0, 'rgba(255,255,255,0.3)');
                metalGrad.addColorStop(0.5, 'rgba(255,255,255,0)');
                metalGrad.addColorStop(1, 'rgba(0,0,0,0.2)');
                ctx.fillStyle = metalGrad;
                ctx.beginPath();
                ctx.roundRect(this.x, this.y, this.w, this.h, CONFIG.BLOCK_RADIUS);
                ctx.fill();
            }
            
            ctx.beginPath();
            ctx.roundRect(this.x, this.y, this.w, this.h, CONFIG.BLOCK_RADIUS);
            ctx.strokeStyle = 'rgba(255,255,255,0.4)';
            ctx.lineWidth = 1.5;
            ctx.stroke();
            
            if (this.type !== 'normal' && this.type !== 'hard') {
                const icon = BLOCK_ICON[this.type] || '?';
                ctx.font = `${Math.floor(this.h * 0.55)}px "Segoe UI Emoji", "Apple Color Emoji", monospace`;
                ctx.fillStyle = '#ffffff';
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText(icon, this.x + this.w/2, this.y + this.h/2);
            }
            if (this.type === 'hard' && this.hp > 1) {
                ctx.font = `bold ${Math.floor(this.h * 0.5)}px monospace`;
                ctx.fillStyle = '#ffffff';
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText(this.hp, this.x + this.w/2, this.y + this.h/2);
                ctx.textAlign = "left";
                ctx.textBaseline = "alphabetic";
            }
        }
        hit(game) {
            if (this.type === 'hard' && this.hp > 1) this.shakeTimer = CONFIG.SHAKE_DURATION;
            this.hp--;
            if (this.hp <= 0) {
                game.addExplosion(this.x+this.w/2, this.y+this.h/2);
                game.addFloatingText(this.x+this.w/2, this.y+this.h/2, '+10', '#ffdd77');
                game.addScore(CONFIG.SCORE_PER_BLOCK);
                if (this.power) {
                    game.powerups.push({
                        x: this.x+this.w/2 - CONFIG.POWERUP_WIDTH/2,
                        y: this.y+this.h/2 - CONFIG.POWERUP_HEIGHT/2,
                        type: this.power,
                        icon: BLOCK_ICON[this.type] || '?',
                        w: CONFIG.POWERUP_WIDTH,
                        h: CONFIG.POWERUP_HEIGHT,
                        vy: CONFIG.POWERUP_SPEED,
                        colorTop: GRADIENTS[this.type][0],
                        colorBottom: GRADIENTS[this.type][1],
                        deathSpawned: false
                    });
                }
                return true;
            }
            return false;
        }
    }

    class Game {
        constructor() {
            this.config = CONFIG;
            this.state = new GameState();
            this.canvas = document.getElementById('gameCanvas');
            this.ctx = this.canvas.getContext('2d');
            this.canvasWrapper = document.getElementById('canvasWrapper');
            this.scoreSpan = document.getElementById('scoreValue');
            this.levelSpan = document.getElementById('levelValue');
            this.hint = document.getElementById('startHint');
            this.paddle = {
                x: (CONFIG.WIDTH - CONFIG.PADDLE_WIDTH)/2,
                y: CONFIG.HEIGHT - CONFIG.PADDLE_HEIGHT - CONFIG.PADDLE_Y_OFFSET,
                w: CONFIG.PADDLE_WIDTH,
                h: CONFIG.PADDLE_HEIGHT
            };
            this.balls = [];
            this.blocks = [];
            this.powerups = [];
            this.effects = [];
            this.particles = [];
            this.lastTime = 0;
            this.originalBallRadius = CONFIG.BALL_RADIUS;
            this.setupEventListeners();
        }

        setupEventListeners() {
            document.addEventListener('mousemove', e => this.handleMove(e.clientX));
            document.addEventListener('touchmove', e => {
                if(e.touches[0]) this.handleMove(e.touches[0].clientX);
                if (!e.target.closest('.modal-window') && !e.target.closest('button')) e.preventDefault();
            }, { passive: false });
            document.addEventListener('touchstart', e => {
                if(e.touches[0]) this.handleMove(e.touches[0].clientX);
                if (!e.target.closest('.modal-window') && !e.target.closest('button')) {
                    this.launchAll();
                    e.preventDefault();
                }
            }, { passive: false });
            document.addEventListener('click', e => {
                if (e.target.closest('.modal-window') || e.target.closest('button')) return;
                this.launchAll();
            });
            window.addEventListener('keydown', e => {
                if (e.key === 'ArrowLeft' || e.key === 'a') {
                    this.paddle.x = Math.max(0, this.paddle.x - 30);
                }
                if (e.key === 'ArrowRight' || e.key === 'd') {
                    this.paddle.x = Math.min(CONFIG.WIDTH - this.paddle.w, this.paddle.x + 30);
                }
                if (e.key === ' ' || e.key === 'Space') {
                    e.preventDefault();
                    this.launchAll();
                }
            });
            document.addEventListener('visibilitychange', () => {
                if (document.hidden) {
                    this.lastTime = performance.now();
                }
            });
            window.addEventListener('resize', () => {
                this.constrainPaddle();
            });
        }

        handleMove(clientX) {
            const rect = this.canvas.getBoundingClientRect();
            const scale = this.canvas.width / rect.width;
            let canvasX = (clientX - rect.left) * scale;
            canvasX = Math.min(Math.max(canvasX, 0), CONFIG.WIDTH);
            this.paddle.x = Math.min(Math.max(canvasX - this.paddle.w/2, 0), CONFIG.WIDTH - this.paddle.w);
        }

        constrainPaddle() {
            this.paddle.w = Math.min(Math.max(this.paddle.w, CONFIG.MIN_PADDLE_WIDTH), CONFIG.WIDTH - CONFIG.MAX_PADDLE_WIDTH_OFFSET);
            if(this.paddle.x + this.paddle.w > CONFIG.WIDTH) this.paddle.x = CONFIG.WIDTH - this.paddle.w;
            if(this.paddle.x < 0) this.paddle.x = 0;
        }

        updateUI() {
            this.scoreSpan.innerText = this.state.score;
            this.levelSpan.innerText = this.state.level;
            this.hint.style.opacity = (this.balls.some(b => b.stuck) && this.state.active && !this.state.win && this.balls.length) ? '1' : '0';
        }

        showModal(text, buttonText, callback) {
            const modal = document.createElement('div');
            modal.className = 'modal-window';
            const textDiv = document.createElement('div');
            textDiv.className = 'modal-text';
            textDiv.innerText = text;
            const btn = document.createElement('button');
            btn.className = 'modal-btn';
            btn.innerText = buttonText;
            btn.onclick = () => {
                modal.remove();
                document.body.classList.remove('show-cursor');
                document.body.classList.add('hide-cursor');
                callback();
            };
            modal.append(textDiv, btn);
            this.canvasWrapper.appendChild(modal);
            document.body.classList.add('show-cursor');
            document.body.classList.remove('hide-cursor');
        }

        resetActivePowerup() {
            if (this.state.speedMod !== 1) {
                this.balls.forEach(b => { if(!b.stuck) { b.vx /= this.state.speedMod; b.vy /= this.state.speedMod; } });
                this.state.speedMod = 1;
            }
            if (this.state.paddleMod !== 1) {
                this.state.paddleMod = 1;
                this.paddle.w = CONFIG.PADDLE_WIDTH;
                this.constrainPaddle();
            }
            if (this.state.pierceActive) {
                this.state.pierceActive = false;
                this.balls.forEach(b => b.r = this.originalBallRadius);
            }
            if (this.state.stickyActive) {
                this.state.stickyActive = false;
            }
            this.state.activePowerupType = null;
        }

        clearPowerups() {
            this.resetActivePowerup();
            this.paddle.w = CONFIG.PADDLE_WIDTH;
            this.constrainPaddle();
            for(const b of this.balls) b.r = this.originalBallRadius;
        }

        restartLevel(keepScore = false) {
            this.lastTime = 0;
            this.state.active = true;
            this.state.win = false;
            if (!keepScore) this.state.score = 0;
            this.updateUI();
            this.clearPowerups();
            this.balls = [];
            this.powerups = [];
            this.effects = [];
            this.particles = [];
            this.paddle.x = (CONFIG.WIDTH - this.paddle.w)/2;
            this.balls.push(new Ball(
                this.paddle.x + this.paddle.w/2,
                this.paddle.y - CONFIG.BALL_RADIUS - CONFIG.BALL_SPAWN_Y_OFFSET,
                0, 0, true, this.paddle.w/2
            ));
            this.state.ballStuck = true;
            this.loadLevel(this.state.level);
            this.updateUI();
        }

        addScore(v) {
            this.state.score += v;
            this.updateUI();
        }

        addFloatingText(x, y, text, color) {
            this.effects.push({ x, y, text, color, life: 0.8 });
        }

        addExplosion(x, y) {
            for(let i=0; i<24; i++) {
                const a = Math.random() * Math.PI * 2;
                const s = Math.random() * 5 + 2;
                this.particles.push({
                    x, y,
                    vx: Math.cos(a)*s,
                    vy: Math.sin(a)*s,
                    life: 0.6,
                    size: Math.random()*4+2,
                    color: `hsl(${30+Math.random()*30}, 80%, 60%)`
                });
            }
        }

        addDeathFlame(x, y) {
            for(let i=0; i<6; i++) {
                const a = Math.random() * Math.PI * 2;
                const s = Math.random() * 3 + 1.5;
                this.particles.push({
                    x, y,
                    vx: Math.cos(a)*s,
                    vy: Math.sin(a)*s - 1.5,
                    life: 0.5,
                    size: Math.random()*4+2,
                    color: `hsl(${20+Math.random()*20}, 90%, 60%)`
                });
            }
        }

        buildLevel(lvl) {
            const patternIndex = ((lvl - 1) % (LEVEL_PATTERNS.length - 1)) + 1;
            const pattern = LEVEL_PATTERNS[patternIndex];
            const arr = [];
            const totalGridWidth = CONFIG.COLS * CONFIG.BLOCK_WIDTH + (CONFIG.COLS-1) * CONFIG.H_GAP;
            const startX = (CONFIG.WIDTH - totalGridWidth) / 2;
            const startY = 70;
            let hardIndex = 0;
            for(let r=0; r<CONFIG.ROWS; r++) {
                const rowStr = pattern.layout[r] || "";
                for(let c=0; c<CONFIG.COLS; c++) {
                    const char = rowStr[c] || ".";
                    const def = CHAR_TO_BLOCK[char] || { type: 'normal', power: null };
                    if (char === '0') continue;
                    let hp = def.type === 'hard' ? (Array.isArray(pattern.hardHP) ? pattern.hardHP[hardIndex % pattern.hardHP.length] : pattern.hardHP) : 1;
                    hardIndex++;
                    const x = startX + c * (CONFIG.BLOCK_WIDTH + CONFIG.H_GAP);
                    const y = startY + r * (CONFIG.BLOCK_HEIGHT + CONFIG.V_GAP);
                    arr.push(new Block(x, y, CONFIG.BLOCK_WIDTH, CONFIG.BLOCK_HEIGHT, def.type, hp, def.power));
                }
            }
            return arr;
        }

        loadLevel(lvl) {
            this.blocks = this.buildLevel(lvl);
        }

        applyPower(type) {
            if (type === POWER.DEATH) {
                this.state.active = false;
                this.state.win = false;
                this.showModal('ИГРА ОКОНЧЕНА', 'ЗАНОВО', () => this.restartLevel());
                this.updateUI();
                return;
            }
            if (type === POWER.EXTRA_BALL) {
                const angle = (Math.random()-0.5)*0.6;
                const spd = CONFIG.START_SPEED * this.state.speedMod;
                this.balls.push(new Ball(
                    this.paddle.x + this.paddle.w/2,
                    this.paddle.y - CONFIG.BALL_RADIUS - CONFIG.BALL_SPAWN_Y_OFFSET,
                    Math.sin(angle)*spd,
                    -Math.cos(angle)*spd,
                    false
                ));
                this.addFloatingText(CONFIG.WIDTH/2, CONFIG.HEIGHT-60, '+ МЯЧ', '#facc15');
                this.updateUI();
                return;
            }

            this.resetActivePowerup();

            switch(type) {
                case POWER.SLOW:
                    this.state.speedMod = CONFIG.SPEED_MOD_SLOW;
                    this.balls.forEach(b => { if(!b.stuck) { b.vx *= this.state.speedMod; b.vy *= this.state.speedMod; } });
                    this.addFloatingText(CONFIG.WIDTH/2, CONFIG.HEIGHT-60, 'ЗАМЕДЛЕНИЕ x0.5', '#a3e635');
                    break;
                case POWER.SPEED:
                    this.state.speedMod = CONFIG.SPEED_MOD_SPEED;
                    this.balls.forEach(b => { if(!b.stuck) { b.vx *= this.state.speedMod; b.vy *= this.state.speedMod; } });
                    this.addFloatingText(CONFIG.WIDTH/2, CONFIG.HEIGHT-60, 'УСКОРЕНИЕ x2', '#fca5a5');
                    break;
                case POWER.EXPAND:
                    this.state.paddleMod = CONFIG.PADDLE_EXPAND_MOD;
                    this.paddle.w = CONFIG.PADDLE_WIDTH * this.state.paddleMod;
                    this.constrainPaddle();
                    this.addFloatingText(CONFIG.WIDTH/2, CONFIG.HEIGHT-60, '+ РАЗМЕР', '#fbbf24');
                    break;
                case POWER.SHRINK:
                    this.state.paddleMod = CONFIG.PADDLE_SHRINK_MOD;
                    this.paddle.w = CONFIG.PADDLE_WIDTH * this.state.paddleMod;
                    this.constrainPaddle();
                    this.addFloatingText(CONFIG.WIDTH/2, CONFIG.HEIGHT-60, '- РАЗМЕР', '#f472b6');
                    break;
                case POWER.STICKY:
                    this.state.stickyActive = true;
                    this.addFloatingText(CONFIG.WIDTH/2, CONFIG.HEIGHT-60, 'ЛИПКАЯ ПЛАТФОРМА', '#2dd4bf');
                    break;
                case POWER.PIERCE:
                    this.state.pierceActive = true;
                    this.balls.forEach(b => b.r = this.originalBallRadius * CONFIG.PIERCE_BALL_SCALE);
                    this.addFloatingText(CONFIG.WIDTH/2, CONFIG.HEIGHT-60, 'ПРОБИВНОЙ', '#fb923c');
                    break;
            }
            this.state.activePowerupType = type;
        }

        applyPaddleHit(ball) {
            const hitPos = (ball.x - this.paddle.x) / this.paddle.w - 0.5;
            const angle = hitPos * CONFIG.MAX_BOUNCE_ANGLE;
            const speed = Math.hypot(ball.vx, ball.vy);
            ball.vx = Math.sin(angle) * speed;
            ball.vy = -Math.cos(angle) * speed;
            ball.y = this.paddle.y - ball.r - CONFIG.PADDLE_HIT_Y_OFFSET;
        }

        checkBallBlockCollision(ball, block) {
            return ball.x + ball.r > block.x &&
                   ball.x - ball.r < block.x + block.w &&
                   ball.y + ball.r > block.y &&
                   ball.y - ball.r < block.y + block.h;
        }

        resolveCollision(ball, block, pierceActive) {
            const left = (ball.x + ball.r) - block.x;
            const right = (block.x + block.w) - (ball.x - ball.r);
            const top = (ball.y + ball.r) - block.y;
            const bottom = (block.y + block.h) - (ball.y - ball.r);
            const minOverlap = Math.min(left, right, top, bottom);
            
            if (minOverlap === left || minOverlap === right) {
                if (!pierceActive) ball.vx = -ball.vx;
                ball.x = minOverlap === left ? block.x - ball.r - CONFIG.WALL_BOUNCE_OFFSET : block.x + block.w + ball.r + CONFIG.WALL_BOUNCE_OFFSET;
            } else {
                if (!pierceActive) ball.vy = -ball.vy;
                ball.y = minOverlap === top ? block.y - ball.r - CONFIG.WALL_BOUNCE_OFFSET : block.y + block.h + ball.r + CONFIG.WALL_BOUNCE_OFFSET;
            }
            return block.hit(this);
        }

        updatePhysics(delta) {
            for (let i = this.balls.length - 1; i >= 0; i--) {
                const b = this.balls[i];
                if (b.stuck) continue;
                
                if (b.x - b.r <= 0) { b.x = b.r; b.vx = -b.vx; }
                if (b.x + b.r >= CONFIG.WIDTH) { b.x = CONFIG.WIDTH - b.r; b.vx = -b.vx; }
                if (b.y - b.r <= 0) { b.y = b.r; b.vy = -b.vy; }
                if (b.y + b.r >= CONFIG.HEIGHT) {
                    this.balls.splice(i, 1);
                    this.updateUI();
                    continue;
                }
                
                if (b.vy > 0 &&
                    b.y + b.r >= this.paddle.y &&
                    b.y - b.r <= this.paddle.y + this.paddle.h &&
                    b.x + b.r >= this.paddle.x &&
                    b.x - b.r <= this.paddle.x + this.paddle.w) {
                    if (this.state.stickyActive && !b.stuck) {
                        b.stuck = true;
                        b.stuckOffsetX = b.x - this.paddle.x;
                        b.vx = 0;
                        b.vy = 0;
                        this.state.ballStuck = true;
                        this.updateUI();
                    } else {
                        this.applyPaddleHit(b);
                    }
                }
                
                for (let j = this.blocks.length - 1; j >= 0; j--) {
                    const bl = this.blocks[j];
                    if (this.checkBallBlockCollision(b, bl)) {
                        if (this.resolveCollision(b, bl, this.state.pierceActive)) {
                            this.blocks.splice(j, 1);
                        }
                    }
                }
            }
        }

        updatePowerups(delta) {
            this.powerups = this.powerups.filter(p => {
                p.y += p.vy * delta;
                if (p.type === POWER.DEATH && !p.deathSpawned) {
                    p.deathSpawned = true;
                    this.addDeathFlame(p.x + p.w/2, p.y + p.h/2);
                }
                if (p.y > CONFIG.HEIGHT + 50) return false;
                if (p.y + p.h >= this.paddle.y &&
                    p.y <= this.paddle.y + this.paddle.h &&
                    p.x + p.w >= this.paddle.x &&
                    p.x <= this.paddle.x + this.paddle.w) {
                    this.applyPower(p.type);
                    return false;
                }
                return true;
            });
        }

        updateEffects(delta) {
            this.effects = this.effects.filter(e => {
                e.life -= delta;
                e.y -= delta * CONFIG.FLOATING_TEXT_SPEED;
                return e.life > 0;
            });
            
            this.particles = this.particles.filter(p => {
                p.life -= delta;
                p.x += p.vx * delta * CONFIG.PARTICLE_SPEED_MULTIPLIER;
                p.y += p.vy * delta * CONFIG.PARTICLE_SPEED_MULTIPLIER;
                return p.life > 0;
            });
            
            for (const b of this.blocks) b.updateShake(delta);
        }

        checkLevelComplete() {
            if (this.blocks.length === 0 && this.state.active && !this.state.win) {
                this.state.active = false;
                this.state.win = true;
                const maxLevel = LEVEL_PATTERNS.length - 1;
                const isFinal = this.state.level >= maxLevel;
                this.showModal(
                    isFinal ? 'ВСЕ УРОВНИ ПРОЙДЕНЫ' : `УРОВЕНЬ ${this.state.level} ПРОЙДЕН`,
                    isFinal ? 'ЗАНОВО' : 'СЛЕДУЮЩИЙ УРОВЕНЬ',
                    () => {
                        this.state.level = isFinal ? 1 : this.state.level + 1;
                        this.state.win = false;
                        this.state.active = true;
                        this.restartLevel(true);
                        this.addFloatingText(CONFIG.WIDTH/2, CONFIG.HEIGHT/2, `УРОВЕНЬ ${this.state.level}`, '#facc15');
                        this.updateUI();
                    }
                );
                this.updateUI();
            }
            if (this.balls.length === 0 && this.state.active && !this.state.win) {
                this.state.active = false;
                this.showModal('ИГРА ОКОНЧЕНА', 'ЗАНОВО', () => this.restartLevel());
                this.updateUI();
            }
        }

        resetGame(full = true) {
            this.state.reset(full);
            this.balls = [];
            this.powerups = [];
            this.effects = [];
            this.particles = [];
            this.paddle.x = (CONFIG.WIDTH - this.paddle.w)/2;
            this.balls.push(new Ball(
                this.paddle.x + this.paddle.w/2,
                this.paddle.y - CONFIG.BALL_RADIUS - CONFIG.BALL_SPAWN_Y_OFFSET,
                0, 0, true, this.paddle.w/2
            ));
            this.state.ballStuck = true;
            this.loadLevel(this.state.level);
            this.updateUI();
        }

        launchAll() {
            if (!this.state.active) return;
            if (this.balls.some(b => b.stuck)) {
                this.balls.forEach(b => { if (b.stuck) b.launch(this.paddle.x, this.paddle.w, this.state.speedMod); });
                this.state.ballStuck = false;
                this.updateUI();
            }
        }

        draw() {
            const ctx = this.ctx;
            ctx.fillStyle = '#0b0e17';
            ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);
            
            for (const b of this.blocks) b.draw(ctx);
            
            const paddleGrad = ctx.createLinearGradient(this.paddle.x, this.paddle.y, this.paddle.x, this.paddle.y+this.paddle.h);
            paddleGrad.addColorStop(0, '#fcd34d');
            paddleGrad.addColorStop(1, '#f59e0b');
            ctx.fillStyle = paddleGrad;
            ctx.beginPath();
            ctx.roundRect(this.paddle.x, this.paddle.y, this.paddle.w, this.paddle.h, 8);
            ctx.fill();
            ctx.beginPath();
            ctx.roundRect(this.paddle.x, this.paddle.y, this.paddle.w, this.paddle.h, 8);
            ctx.strokeStyle = '#fef08a';
            ctx.lineWidth = 2;
            ctx.stroke();
            
            for (const b of this.balls) b.draw(ctx, this.state.pierceActive);
            
            for (const p of this.powerups) {
                const grad = ctx.createLinearGradient(p.x, p.y, p.x+p.w, p.y+p.h);
                grad.addColorStop(0, p.colorTop);
                grad.addColorStop(1, p.colorBottom);
                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.roundRect(p.x, p.y, p.w, p.h, CONFIG.POWERUP_RADIUS);
                ctx.fill();
                ctx.beginPath();
                ctx.roundRect(p.x, p.y, p.w, p.h, CONFIG.POWERUP_RADIUS);
                ctx.strokeStyle = 'white';
                ctx.lineWidth = 1.5;
                ctx.stroke();
                ctx.font = `${Math.floor(p.h * 0.55)}px "Segoe UI Emoji", "Apple Color Emoji", monospace`;
                ctx.fillStyle = '#ffffff';
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText(p.icon, p.x + p.w/2, p.y + p.h/2);
            }
            
            for (const e of this.effects) {
                ctx.font = 'bold 24px monospace';
                ctx.fillStyle = e.color;
                ctx.fillText(e.text, e.x-18, e.y-12);
            }
            for (const p of this.particles) {
                ctx.fillStyle = p.color || `rgba(255, 140, 50, ${p.life*1.2})`;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.size, 0, Math.PI*2);
                ctx.fill();
            }
        }

        update(delta) {
            if (this.state.active) {
                for (const b of this.balls) b.update(delta, this.paddle.x, this.paddle.w);
                this.updatePhysics(delta);
                this.updatePowerups(delta);
                this.updateEffects(delta);
                this.checkLevelComplete();
                this.updateUI();
            }
            this.draw();
        }

        loop(timestamp) {
            if (!this.lastTime) this.lastTime = timestamp;
            const delta = Math.min(this.config.MAX_DELTA, (timestamp - this.lastTime) / 1000);
            if (delta > 0) {
                this.update(delta);
            }
            this.lastTime = timestamp;
            requestAnimationFrame(ts => this.loop(ts));
        }

        init() {
            document.body.classList.add('hide-cursor');
            this.resetGame(true);
            requestAnimationFrame(ts => this.loop(ts));
        }
    }

    const game = new Game();
    game.init();
})();