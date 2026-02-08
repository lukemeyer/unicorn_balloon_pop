import { Application, Assets, Sprite, Container, Text, TextStyle, Graphics } from 'pixi.js';
import { Vision } from './Vision.js';
import { Avatar } from './Avatar.js';
import { MeshAvatar } from './MeshAvatar.js';
import { Utils } from './Utils.js';
import { Balloon } from './Balloon.js';
import { Lobby } from './Lobby.js';

export class Game {
    constructor() {
        this.app = null;
        this.vision = null;
        this.avatars = new Map(); // id -> Avatar
        this.videoSprite = null;
        this.state = 'LOBBY';
        this.balloons = [];
        this.score = 0;
        this.timeLeft = 60;
        this.sheet = null;
        this.background = null;
        this.lobby = null;
        this.uiContainer = null;
        this.countdownValue = 3;
        this.showBackground = true; // Default: Show Background
        this.debugMode = false; // Default: Hide Debug Visuals
        this.usePlaceholder = false; // Default: Use Camera Feed
    }

    async init() {
        // Initialize PIXI
        this.app = new Application();
        await this.app.init({ resizeTo: window, backgroundAlpha: 0 }); // Transparent for AR overlay
        document.getElementById('app').appendChild(this.app.canvas);

        // Load Assets
        try {
            this.sheet = await Assets.load('/character_sprites.json');
            this.meshTexture = await Assets.load('/unicorn_tpose.png');
            this.bgTexture = await Assets.load('/background.png');
            this.balloonSheet = await Assets.load('/balloons.json');
            // this.uiTexture = await Assets.load('/UI_elements.png'); 
        } catch (e) {
            console.error("Failed to load assets:", e);
        }

        // Check for placeholder param (override default if present)
        const urlParams = new URLSearchParams(window.location.search);
        if (urlParams.has('placeholder')) {
            this.usePlaceholder = urlParams.get('placeholder') === 'true';
        }
        if (urlParams.has('debug')) {
            this.debugMode = urlParams.get('debug') === 'true';
        }
        this.useMeshAvatar = true; // Enable by default for testing, or toggle via UI/URL

        // Create Vision
        this.vision = new Vision('camera-video');
        try {
            await this.vision.init(this.usePlaceholder ? 'video' : 'camera');
        } catch (e) {
            console.warn("Vision init failed (likely camera permission), falling back to mock:", e);
        }

        // Setup Scene
        await this.setupScene();

        this.lobby = new Lobby(
            this.startCountdown.bind(this),
            this.toggleVideoSource.bind(this),
            this.toggleBackground.bind(this),
            this.toggleDebug.bind(this)
        );
        this.lobby.setToggleState(!this.usePlaceholder); // Set initial source toggle state
        this.lobby.setBackgroundState(this.showBackground); // Set initial background toggle state
        this.lobby.setDebugState(this.debugMode); // Set initial debug toggle state
        this.app.stage.addChild(this.lobby);

        // Start Loop
        this.app.ticker.add(this.update.bind(this));
    }

    async setupScene() {
        // Background Layer (Video Feed Rendering could be here if we grab texture from video element)
        // But for AR, we usually want the video behind everything.
        // Since we hid the video element but kept it playing, checking if we need to render it manually.
        // We can create a Sprite from the video element directly using PIXI.Texture.from(videoElement)
        // Background Layer
        // The video feed is handled by the HTML video element with z-index -1.
        // We don't need to load it as a texture here unless we want to manipulate it in Pixi.
        // If we did, we would use Texture.from(videoElement), not Assets.load().
        // For now, we leave it as is since the DOM element provides the background.

        // Background Layer
        this.backgroundContainer = new Container();
        this.app.stage.addChild(this.backgroundContainer);

        if (this.bgTexture) {
            this.backgroundSprite = new Sprite(this.bgTexture);
            // Scale to cover
            const scaleX = window.innerWidth / this.bgTexture.width;
            const scaleY = window.innerHeight / this.bgTexture.height;
            const scale = Math.max(scaleX, scaleY);
            this.backgroundSprite.scale.set(scale);
            this.backgroundSprite.anchor.set(0.5);
            this.backgroundSprite.position.set(window.innerWidth / 2, window.innerHeight / 2);

            this.backgroundSprite.visible = this.showBackground;
            this.backgroundContainer.addChild(this.backgroundSprite);
        }

        this.avatarContainer = new Container();
        this.app.stage.addChild(this.avatarContainer);

        this.balloonContainer = new Container();
        this.app.stage.addChild(this.balloonContainer);

        this.uiContainer = new Container();
        this.app.stage.addChild(this.uiContainer);

        this.createHUD();
        this.updateHUD();
    }

    createHUD() {
        // Style shared by HUD elements
        const hudTextStyle = new TextStyle({
            fontFamily: 'Arial', // Could use a custom font if available
            fontSize: 28,
            fill: '#ffffff',
            fontWeight: 'bold',
            stroke: { color: '#4a1850', width: 4 }, // Dark purple stroke
            dropShadow: true,
            dropShadowColor: '#000000',
            dropShadowBlur: 2,
            dropShadowAngle: Math.PI / 4,
            dropShadowDistance: 3,
        });

        // 1. Exit Button (Top-Left)
        this.exitButton = new Container();
        this.exitButton.interactive = true;
        this.exitButton.cursor = 'pointer';
        this.exitButton.position.set(20, 20); // Top-left margin
        this.uiContainer.addChild(this.exitButton);

        const exitBg = new Graphics();
        exitBg.roundRect(0, 0, 100, 50, 15);
        exitBg.fill(0xff0055); // Red-Pink
        exitBg.stroke({ width: 3, color: 0xffffff });
        this.exitButton.addChild(exitBg);

        const exitText = new Text({ text: 'EXIT', style: { ...hudTextStyle, fontSize: 20 } });
        exitText.anchor.set(0.5);
        exitText.position.set(50, 25);
        this.exitButton.addChild(exitText);

        this.exitButton.on('pointerdown', () => this.resetToLobby());
        this.exitButton.on('pointerover', () => { exitBg.tint = 0xdddddd; }); // Hover effect
        this.exitButton.on('pointerout', () => { exitBg.tint = 0xffffff; });

        // 2. Timer (Top-Center)
        this.timerContainer = new Container();
        this.timerContainer.position.set(window.innerWidth / 2, 45);
        this.uiContainer.addChild(this.timerContainer);

        const timerBg = new Graphics();
        timerBg.roundRect(-80, -25, 160, 50, 25);
        timerBg.fill({ color: 0x4a1850, alpha: 0.8 }); // Dark Purple, see-through
        timerBg.stroke({ width: 3, color: 0xffd700 }); // Gold border
        this.timerContainer.addChild(timerBg);

        this.timerText = new Text({ text: '60', style: { ...hudTextStyle, fontSize: 36, fill: '#ffd700' } });
        this.timerText.anchor.set(0.5);
        this.timerContainer.addChild(this.timerText);

        // 3. Score (Top-Right)
        this.scoreContainer = new Container();
        this.scoreContainer.position.set(window.innerWidth - 20, 20);
        this.uiContainer.addChild(this.scoreContainer);

        // Score needs to grow, so maybe right-aligned text without fixed bg?
        // Or a panel that aligns right.
        this.scoreText = new Text({ text: 'Score: 0', style: hudTextStyle });
        this.scoreText.anchor.set(1, 0); // Top-Right anchor
        this.scoreContainer.addChild(this.scoreText);

        // Optional: Balloon count below score
        this.balloonCountText = new Text({ text: 'Balloons: 0', style: { ...hudTextStyle, fontSize: 20 } });
        this.balloonCountText.anchor.set(1, 0);
        this.balloonCountText.position.set(0, 40);
        this.scoreContainer.addChild(this.balloonCountText);

        // Center Message (Countdown / Game Over) - Keep existing logic but style match
        this.centerText = new Text({ text: '', style: { ...hudTextStyle, fontSize: 80, fill: '#ff0088', stroke: { color: '#ffffff', width: 8 } } });
        this.centerText.anchor.set(0.5);
        this.centerText.position.set(window.innerWidth / 2, window.innerHeight / 2);
        this.uiContainer.addChild(this.centerText);

        // Initial Visibility
        this.toggleHUD(false);
    }

    toggleHUD(visible) {
        this.exitButton.visible = visible;
        this.timerContainer.visible = visible;
        this.scoreContainer.visible = visible;
    }

    startCountdown() {
        if (this.lobby) this.lobby.visible = false;
        this.state = 'COUNTDOWN';
        this.countdownValue = 3;
        this.centerText.visible = true;
        this.centerText.text = "3";

        let interval = setInterval(() => {
            if (this.state !== 'COUNTDOWN') {
                clearInterval(interval);
                return;
            }
            this.countdownValue--;
            if (this.countdownValue > 0) {
                this.centerText.text = this.countdownValue.toString();
            } else if (this.countdownValue === 0) {
                this.centerText.text = "GO!";
            } else {
                clearInterval(interval);
                this.startGame();
            }
        }, 1000);
    }

    startGame() {
        this.state = 'PLAYING';
        this.centerText.visible = false;
        this.score = 0;
        this.timeLeft = 60;
        this.toggleHUD(true);

        // Reset balloons
        this.balloons.forEach(b => {
            this.balloonContainer.removeChild(b);
            b.destroy(); // clean up
        });
        this.balloons = [];

        this.updateHUD();
    }

    async toggleVideoSource() {
        this.usePlaceholder = !this.usePlaceholder;
        const sourceType = this.usePlaceholder ? 'video' : 'camera';
        try {
            await this.vision.setSource(sourceType);
            if (this.lobby) {
                this.lobby.setToggleState(!this.usePlaceholder);
            }
        } catch (e) {
            console.error("Failed to switch source:", e);
            // Revert state if failed
            this.usePlaceholder = !this.usePlaceholder;
        }
    }

    toggleBackground() {
        this.showBackground = !this.showBackground;
        if (this.backgroundSprite) {
            this.backgroundSprite.visible = this.showBackground;
        }

        // Also toggle the visibility of the camera video element in the DOM
        const videoElement = document.getElementById('camera-video');
        if (videoElement) {
            videoElement.style.opacity = this.showBackground ? '0' : '1';
        }

        if (this.lobby) {
            this.lobby.setBackgroundState(this.showBackground);
        }
    }

    toggleDebug() {
        this.debugMode = !this.debugMode;
        if (this.lobby) {
            this.lobby.setDebugState(this.debugMode);
        }
    }

    endGame() {
        this.state = 'SUMMARY';
        this.centerText.visible = true;
        this.centerText.text = `GAME OVER\nScore: ${this.score}`;

        // Auto restart after 5s or click?
        setTimeout(() => {
            if (this.state === 'SUMMARY') {
                this.resetToLobby();
            }
        }, 8000);
    }

    resetToLobby() {
        this.state = 'LOBBY';
        this.centerText.visible = false;
        if (this.lobby) this.lobby.visible = true;

        // Clear balloons
        this.balloons.forEach(b => {
            this.balloonContainer.removeChild(b);
            b.destroy();
        });
        this.balloons = [];
        this.updateHUD();
    }

    updateHUD() {
        if (this.state === 'PLAYING') {
            this.scoreText.text = `Score: ${this.score}`;
            if (this.balloonCountText) this.balloonCountText.text = `Balloons: ${this.balloons.length}`;

            this.timerText.text = Math.ceil(this.timeLeft).toString();

            // Pulse timer if low
            if (this.timeLeft <= 10) {
                this.timerText.style.fill = '#ff0000';
            } else {
                this.timerText.style.fill = '#ffd700';
            }

            this.toggleHUD(true);
        } else {
            this.toggleHUD(false);
        }
    }

    async update(ticker) {
        try {
            // 1. Detect Poses (Always run tracking)
            const poses = await this.vision.detect();

            // 2. Update Avatars
            const activeIds = new Set();
            poses.forEach((pose, index) => {
                const id = pose.id || `p_${index}`;
                activeIds.add(id);

                let avatar = this.avatars.get(id);
                if (!avatar) {
                    if (this.useMeshAvatar && this.meshTexture) {
                        avatar = new MeshAvatar(this.meshTexture);
                        this.avatarContainer.addChild(avatar);
                        this.avatars.set(id, avatar);
                    } else if (this.sheet && this.sheet.textures) {
                        avatar = new Avatar(this.sheet.textures);
                        this.avatarContainer.addChild(avatar);
                        this.avatars.set(id, avatar);
                    }
                }
                if (avatar) {
                    if (avatar.debug) avatar.debug.visible = this.debugMode;
                    avatar.update(pose);
                }
            });

            for (const [id, avatar] of this.avatars) {
                if (!activeIds.has(id)) {
                    this.avatarContainer.removeChild(avatar);
                    this.avatars.delete(id);
                }
            }

            if (this.state === 'LOBBY') {
                if (this.lobby) {
                    this.lobby.visible = true;

                    // Virtual Button Logic
                    const bounds = this.lobby.getStartButtonBounds();
                    let hovering = false;

                    for (const [id, avatar] of this.avatars) {
                        // Check Hand or Horn
                        const pointsToCheck = [];

                        if (avatar instanceof MeshAvatar) {
                            // MeshAvatar collision zones
                            const zones = avatar.getCollisionZones();
                            zones.forEach(z => pointsToCheck.push(z)); // {x,y} objects
                        } else {
                            // Sprite Avatar
                            if (avatar.parts.horn) pointsToCheck.push(avatar.parts.horn.getGlobalPosition());
                            if (avatar.parts.arm_left_lower) pointsToCheck.push(avatar.parts.arm_left_lower.getGlobalPosition());
                            if (avatar.parts.arm_right_lower) pointsToCheck.push(avatar.parts.arm_right_lower.getGlobalPosition());
                        }

                        // Simple point in rect check
                        for (const p of pointsToCheck) {
                            if (p.x >= bounds.x && p.x <= bounds.x + bounds.width &&
                                p.y >= bounds.y && p.y <= bounds.y + bounds.height) {
                                hovering = true;
                                break;
                            }
                        }
                        if (hovering) break;
                    }

                    if (hovering) {
                        this.buttonHoverTime = (this.buttonHoverTime || 0) + 1; // 1 frame
                        const progress = Math.min(this.buttonHoverTime / 120, 1); // 2 seconds at 60fps
                        this.lobby.setProgress(progress);

                        if (progress >= 1 && !this.starting) {
                            this.starting = true;
                            this.startCountdown();
                        }
                    } else {
                        this.buttonHoverTime = 0;
                        this.lobby.setProgress(0);
                        this.starting = false;
                    }
                }
                return;
            }

            if (this.state === 'PLAYING') {
                // Timer
                this.timeLeft -= (ticker.deltaMS / 1000);

                if (this.timeLeft <= 0) {
                    this.endGame();
                    return;
                }

                // Balloons
                if (Math.random() < 0.02) {
                    // Calculate Active Play Area Width (Same logic as Avatar scaling)
                    const srcW = 1280;
                    const srcH = 720;
                    const screenH = window.innerHeight;
                    const screenW = window.innerWidth;

                    const scaleY = 0.6;
                    const activeHeight = screenH * scaleY;
                    const activeWidth = activeHeight * (srcW / srcH);
                    const startX = (screenW - activeWidth) / 2;

                    // Spawn within active width, with some padding
                    const spawnX = startX + Math.random() * activeWidth;

                    // Pick random balloon frame
                    let texture = null;
                    if (this.balloonSheet && this.balloonSheet.textures) {
                        const frames = Object.keys(this.balloonSheet.textures);
                        const frameName = frames[Math.floor(Math.random() * frames.length)];
                        texture = this.balloonSheet.textures[frameName];
                    }

                    const b = new Balloon(spawnX, -50, 0xFF0000, texture);
                    this.balloons.push(b);
                    this.balloonContainer.addChild(b);
                }

                for (let i = this.balloons.length - 1; i >= 0; i--) {
                    const b = this.balloons[i];
                    b.update();

                    let popped = false;
                    for (const [id, avatar] of this.avatars) {
                        const zones = avatar.getCollisionZones();
                        const balloonPos = b.getGlobalPosition();

                        for (const zone of zones) {
                            const dist = Utils.getDistance({ x: zone.x, y: zone.y }, balloonPos);

                            // Balloon radius approx 50
                            if (dist < zone.radius + 50) {
                                popped = true;
                                this.score += 10;
                                this.addFloatingText(balloonPos.x, balloonPos.y, "+10");
                                break;
                            }
                        }
                        if (popped) break;
                    }

                    if (popped) {
                        this.balloonContainer.removeChild(b);
                        this.balloons.splice(i, 1);
                        b.destroy();
                        continue; // Next balloon
                    }

                    if (b.y > window.innerHeight) { // Dynamic fallback
                        this.balloonContainer.removeChild(b);
                        this.balloons.splice(i, 1);
                        b.destroy();
                    }
                }

                this.updateHUD();

                // Debug Zones
                if (this.debugMode) {
                    let allZones = [];
                    for (const [id, avatar] of this.avatars) {
                        allZones = allZones.concat(avatar.getCollisionZones());
                    }
                    this.drawDebugZones(allZones);
                } else if (this.debugGraphics) {
                    this.debugGraphics.clear();
                }
            }

        } catch (e) {
            console.error("Game Loop Error:", e);
        }
    }

    addFloatingText(x, y, text) {
        const style = new TextStyle({
            fontFamily: 'Arial',
            fontSize: 40,
            fill: '#ffff00',
            stroke: { color: '#000000', width: 4 },
            dropShadow: true
        });
        const t = new Text({ text, style });
        t.anchor.set(0.5);
        t.position.set(x, y);
        this.uiContainer.addChild(t);

        let duration = 60; // frames
        const animate = () => {
            duration--;
            t.y -= 2;
            t.alpha = duration / 60;
            if (duration <= 0) {
                this.uiContainer.removeChild(t);
                this.app.ticker.remove(animate);
                t.destroy();
            }
        };
        this.app.ticker.add(animate);
    }

    drawDebugZones(zones) {
        if (!this.debugGraphics) {
            this.debugGraphics = new Graphics();
            this.app.stage.addChild(this.debugGraphics);
        }
        this.debugGraphics.clear();
        this.debugGraphics.alpha = 0.5;
        zones.forEach(zone => {
            this.debugGraphics.circle(zone.x, zone.y, zone.radius);
            this.debugGraphics.fill(0xff0000); // Red
        });
    }
}
