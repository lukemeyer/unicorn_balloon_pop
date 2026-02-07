import { Container, Graphics } from 'pixi.js';

export class Balloon extends Container {
    constructor(x, y, color = 0xFF0000) {
        super();
        this.x = x;
        this.y = y;
        this.radius = 30;
        this.active = true;
        this.vy = 2 + Math.random() * 2; // Falling speed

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

    update() {
        this.y += this.vy;
    }
}
