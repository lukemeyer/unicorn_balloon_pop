import { Container, Text, TextStyle, Graphics } from 'pixi.js';

export class Lobby extends Container {
    constructor(onStart, onToggleSource, onToggleBackground, onToggleDebug) {
        super();
        this.onStart = onStart;
        this.onToggleSource = onToggleSource;
        this.onToggleBackground = onToggleBackground;
        this.onToggleDebug = onToggleDebug;
        this.init();
    }

    init() {
        // Title
        const titleStyle = new TextStyle({
            fontFamily: 'Arial',
            fontSize: 60,
            fontStyle: 'italic',
            fontWeight: 'bold',
            fill: '#ffffff',
            stroke: { color: '#4a1850', width: 5 },
            dropShadow: true,
            dropShadowColor: '#000000',
            dropShadowBlur: 4,
            dropShadowAngle: Math.PI / 6,
            dropShadowDistance: 6,
        });

        const title = new Text({ text: 'Unicorn Balloon Pop', style: titleStyle });
        title.anchor.set(0.5);
        title.x = window.innerWidth / 2;
        title.y = window.innerHeight * 0.2;
        this.addChild(title);

        // Instructions
        const instructionsStyle = new TextStyle({
            fontFamily: 'Arial',
            fontSize: 24,
            fill: '#ffffff',
            align: 'center',
            dropShadow: true,
            dropShadowColor: '#000000',
            dropShadowDistance: 2,
        });

        const instructions = new Text({
            text: 'Pop balloons with your unicorn horn!\nMove your head to control the unicorn.',
            style: instructionsStyle
        });
        instructions.anchor.set(0.5);
        instructions.x = window.innerWidth / 2;
        instructions.y = window.innerHeight * 0.35;
        this.addChild(instructions);

        // Start Button
        this.createStartButton();

        // Options Panel
        this.createOptionsPanel();
    }

    createStartButton() {
        this.startButton = new Container();
        this.startButton.interactive = true;
        this.startButton.cursor = 'pointer';
        this.startButton.x = window.innerWidth / 2;
        this.startButton.y = window.innerHeight * 0.55;

        const btnBg = new Graphics();
        this.drawButton(btnBg, 0xff0088);
        this.startButton.addChild(btnBg);

        const btnText = new Text({ text: 'START', style: { fontFamily: 'Arial', fontSize: 36, fill: 'white', fontWeight: 'bold' } });
        btnText.anchor.set(0.5);
        this.startButton.addChild(btnText);

        this.startButton.on('pointerdown', () => {
            if (this.onStart) this.onStart();
        });

        this.startButton.on('pointerover', () => {
            this.startButton.scale.set(1.1);
            this.drawButton(btnBg, 0xff00aa);
        });

        this.startButton.on('pointerout', () => {
            this.startButton.scale.set(1);
            this.drawButton(btnBg, 0xff0088);
        });

        this.addChild(this.startButton);

        // Progress Ring
        this.progressRing = new Graphics();
        this.startButton.addChild(this.progressRing);
    }

    createOptionsPanel() {
        this.optionsPanel = new Container();
        this.optionsPanel.x = window.innerWidth / 2;
        this.optionsPanel.y = window.innerHeight * 0.75;
        this.addChild(this.optionsPanel);

        // Panel Background
        const panelBg = new Graphics();
        panelBg.roundRect(-250, -100, 500, 200, 20);
        panelBg.fill({ color: 0x000000, alpha: 0.5 });
        panelBg.stroke({ width: 2, color: 0xffffff });
        this.optionsPanel.addChild(panelBg);

        // Panel Title
        const panelTitle = new Text({ text: 'OPTIONS', style: { fontFamily: 'Arial', fontSize: 24, fill: 'white', fontWeight: 'bold' } });
        panelTitle.anchor.set(0.5, 0);
        panelTitle.y = -90;
        this.optionsPanel.addChild(panelTitle);

        // Toggles
        this.videoToggle = this.createToggle("Use Camera", -150, -40, () => this.onToggleSource && this.onToggleSource());
        this.optionsPanel.addChild(this.videoToggle);

        this.bgToggle = this.createToggle("Show Background", 150, -40, () => this.onToggleBackground && this.onToggleBackground());
        this.optionsPanel.addChild(this.bgToggle);

        this.debugToggle = this.createToggle("Debug Mode", 0, 40, () => this.onToggleDebug && this.onToggleDebug());
        this.optionsPanel.addChild(this.debugToggle);

        this.updateToggleVisuals();
    }

    createToggle(label, x, y, callback) {
        const container = new Container();
        container.x = x;
        container.y = y;
        container.interactive = true;
        container.cursor = 'pointer';

        const bg = new Graphics();
        container.addChild(bg);
        container.bg = bg; // Store ref

        const text = new Text({ text: label, style: { fontFamily: 'Arial', fontSize: 18, fill: 'white' } });
        text.anchor.set(0.5);
        container.addChild(text);

        container.on('pointerdown', callback);
        return container;
    }

    updateToggleVisuals() {
        // Redraw toggles based on state
        // This requires state to be stored or passed. 
        // We use the set*State methods to update specific toggles.
    }

    drawToggleState(container, isActive) {
        if (!container || !container.bg) return;
        const color = isActive ? 0x00cc00 : 0xcc0000;
        const graphics = container.bg;
        graphics.clear();
        graphics.roundRect(-90, -20, 180, 40, 10);
        graphics.fill(color);
        graphics.stroke({ width: 2, color: 0xffffff });
    }

    getStartButtonBounds() {
        return this.startButton.getBounds();
    }

    setProgress(progress) {
        this.progressRing.clear();
        if (progress > 0) {
            this.progressRing.arc(0, 0, 60, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * progress));
            this.progressRing.stroke({ width: 6, color: 0x00FF00 });
        }
    }

    setToggleState(isCamera) {
        // Camera ON = Green, Video Mock = Red
        this.drawToggleState(this.videoToggle, isCamera);
    }

    setBackgroundState(isBackground) {
        // Background ON = Green
        this.drawToggleState(this.bgToggle, isBackground);
    }

    setDebugState(isDebug) {
        // Debug ON = Green
        this.drawToggleState(this.debugToggle, isDebug);
    }

    drawButton(graphics, color) {
        graphics.clear();
        graphics.roundRect(-100, -40, 200, 80, 20);
        graphics.fill(color);
        graphics.stroke({ width: 4, color: 0xffffff });
    }
}
