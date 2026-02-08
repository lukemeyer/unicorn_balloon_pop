import { Container, Graphics, Sprite } from 'pixi.js';

export class Balloon extends Container {
    constructor(x, y, color = 0xFF0000, texture = null) {
        super();
        this.x = x;
        this.y = y;
        this.radius = 30;
        this.active = true;
        this.baseVy = 2 + Math.random() * 2; // Initial fall speed
        this.vy = this.baseVy;
        this.vx = (Math.random() - 0.5) * 1.5; // Horizontal drift (-0.75 to 0.75)

        // Rotation (Osmosis)
        this.maxRotation = (5 + Math.random() * 10) * (Math.PI / 180); // 5-15 degrees
        this.oscillationSpeed = 0.02 + Math.random() * 0.03;
        this.oscillationOffset = Math.random() * Math.PI * 2;

        this.lift = 0; // Current lift force (negative vy)

        if (texture) {
            this.sprite = new Sprite(texture);
            this.sprite.anchor.set(0.5);
            // Check if we need to scale? Defaults to 1 for now.
            // Ensure radius matches visual.
            this.radius = Math.min(texture.width, texture.height) / 2;
            this.addChild(this.sprite);
        } else {
            // Draw simple balloon for now if no asset
            this.graphics = new Graphics();
            this.graphics.circle(0, 0, this.radius);
            this.graphics.fill(color);

            // String
            this.graphics.moveTo(0, this.radius);
            this.graphics.lineTo(0, this.radius + 20);
            this.graphics.stroke({ width: 2, color: 0xFFFFFF });

            this.addChild(this.graphics);
        }
    }

    update() {
        // Horizontal Drift
        this.x += this.vx;

        // Rotation: Gentle swaying
        const time = Date.now() * 0.001;
        this.rotation = Math.sin(time * 2 + this.oscillationOffset) * this.maxRotation;

        // Lift (Wind Resistance / Buoyancy)
        // Occasional upward force (slowing down fall)
        if (Math.random() < 0.005) { // 0.5% chance per frame to START a breeze
            // Add a small upward impulse that accumulates
            this.lift -= 0.5;
        }

        // Return to normal speed (decay lift)
        // We want 'lift' to be negative (upward) and decay back to 0
        this.lift *= 0.98; // Slow decay for smooth return

        // Clamp lift so it doesn't fly up too fast
        this.lift = Math.max(this.lift, -this.baseVy); // Don't float UP, just hover stop

        // Apply total vertical velocity
        this.y += this.baseVy + this.lift;
    }
}
