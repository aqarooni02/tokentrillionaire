import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { GameScene } from './scenes/GameScene';
import { UIScene } from './scenes/UIScene';
import { EventScene } from './scenes/EventScene';

console.log('[MAIN] GPU Tycoon starting...');

const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.CANVAS,
    parent: 'game-container',
    width: 960,
    height: 640,
    backgroundColor: '#0a0a1a',
    scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [BootScene, GameScene, UIScene, EventScene],
};

console.log('[MAIN] Creating Phaser game...');
new Phaser.Game(config);
console.log('[MAIN] Phaser game created');
