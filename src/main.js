// src/main.js
import { Game } from './Game.js';

// Wait for the DOM to load
document.addEventListener('DOMContentLoaded', async () => {
    const game = new Game();
    await game.init();
});
