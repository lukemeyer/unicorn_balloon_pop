import { Container, Text, TextStyle, Graphics } from 'pixi.js';

export class Lobby extends Container {
    constructor(onStart, onToggleSource, onToggleBackground) {
        super();
        this.onStart = onStart;
        this.onToggleSource = onToggleSource;
        this.onToggleBackground = onToggleBackground;
        this.init();
    }

    init() {
        const style = new TextStyle({
            fontFamily: 'Arial',
            fontSize: 60,
            fontStyle: 'italic',
            fontWeight: 'bold',
            fill: '#ffffff', // single color
            stroke: { color: '#4a1850', width: 5 },
            dropShadow: true,
            dropShadowColor: '#000000',
            dropShadowBlur: 4,
            dropShadowAngle: Math.PI / 6,
            dropShadowDistance: 6,
        });

        const title = new Text({ text: 'Unicorn Balloon Pop', style });
        title.anchor.set(0.5);
        title.x = window.innerWidth / 2;
        title.y = window.innerHeight * 0.3; // 30% down
        this.addChild(title);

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
        instructions.y = window.innerHeight * 0.45;
        this.addChild(instructions);

        // Start Button
        this.startButton = new Container();
        this.startButton.interactive = true;
        this.startButton.cursor = 'pointer';
        this.startButton.x = window.innerWidth / 2;
        this.startButton.y = window.innerHeight * 0.65;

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
            this.drawButton(btnBg, 0xff00aa); // Lighter color
        });

        this.startButton.on('pointerout', () => {
            this.startButton.scale.set(1);
            this.drawButton(btnBg, 0xff0088); // Original color
        });

        this.addChild(this.startButton);

        // Toggle Video Source Button
        this.toggleButton = new Container();
        this.toggleButton.interactive = true;
        this.toggleButton.cursor = 'pointer';
        this.toggleButton.x = window.innerWidth - 150;
        this.toggleButton.y = 50;

        const toggleBg = new Graphics();
        this.drawToggleButton(toggleBg, 0x333333);
        this.toggleButton.addChild(toggleBg);

        this.toggleText = new Text({ text: 'Switch to Video', style: { fontFamily: 'Arial', fontSize: 20, fill: 'white' } });
        this.toggleText.anchor.set(0.5);
        this.toggleButton.addChild(this.toggleText);

        this.toggleButton.on('pointerdown', () => {
            if (this.onToggleSource) this.onToggleSource();
        });

        this.addChild(this.toggleButton);

        // Toggle Background Button
        this.bgButton = new Container();
        this.bgButton.interactive = true;
        this.bgButton.cursor = 'pointer';
        this.bgButton.x = window.innerWidth - 150;
        this.bgButton.y = 110; // Below the first toggle

        const bgBtnGraphics = new Graphics();
        this.drawToggleButton(bgBtnGraphics, 0x333333);
        this.bgButton.addChild(bgBtnGraphics);

        this.bgToggleText = new Text({ text: 'Switch to Background', style: { fontFamily: 'Arial', fontSize: 20, fill: 'white' } });
        this.bgToggleText.anchor.set(0.5);
        this.bgButton.addChild(this.bgToggleText);

        this.bgButton.on('pointerdown', () => {
            if (this.onToggleBackground) this.onToggleBackground();
        });

        this.addChild(this.bgButton);

        // Progress Ring
        this.progressRing = new Graphics();
        this.startButton.addChild(this.progressRing);
    }

    getStartButtonBounds() {
        return this.startButton.getBounds();
    }

    setProgress(progress) {
        // progress 0 to 1
        this.progressRing.clear();
        if (progress > 0) {
            this.progressRing.circle(0, 0, 50); // simplified ring
            this.progressRing.stroke({ width: 6, color: 0x00FF00 });

            // Draw arc? Pixi graphics arc.
            this.progressRing.clear();
            this.progressRing.arc(0, 0, 50, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * progress));
            this.progressRing.stroke({ width: 6, color: 0x00FF00 });
        }
    }

    setToggleState(isCamera) {
        if (this.toggleText) {
            this.toggleText.text = isCamera ? 'Switch to Video' : 'Switch to Camera';
        }
    }

    setBackgroundState(isBackground) {
        if (this.bgToggleText) {
            this.bgToggleText.text = isBackground ? 'Switch to AR' : 'Switch to Background';
        }
    }

    drawButton(graphics, color) {
        graphics.clear();
        graphics.roundRect(-100, -40, 200, 80, 20);
        graphics.fill(color);
        graphics.stroke({ width: 4, color: 0xffffff });
    }

    drawToggleButton(graphics, color) {
        graphics.clear();
        graphics.roundRect(-100, -25, 200, 50, 10);
        graphics.fill(color);
        graphics.stroke({ width: 2, color: 0xffffff });
    }
}
