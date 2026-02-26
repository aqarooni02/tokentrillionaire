import Phaser from 'phaser';
import { DatabaseManager } from '../db/DatabaseManager';
import { SimulationEngine } from '../core/SimulationEngine';
import { GPUSystem } from '../systems/GPUSystem';
import { JobSystem } from '../systems/JobSystem';

export class BootScene extends Phaser.Scene {
    private loadingText!: Phaser.GameObjects.Text;
    private barFill!: Phaser.GameObjects.Rectangle;
    private barWidth: number = 300;

    constructor() {
        super({ key: 'BootScene' });
    }

    create(): void {
        console.log('[BOOT] BootScene create() called');

        const { width, height } = this.scale;

        // Dark background with loading text
        this.cameras.main.setBackgroundColor('#0a0a1a');

        const titleText = this.add
            .text(width / 2, height / 2 - 60, 'GPU TYCOON', {
                fontFamily: 'Courier New, monospace',
                fontSize: '42px',
                color: '#00ff88',
            })
            .setOrigin(0.5);

        this.add
            .text(width / 2, height / 2, 'Token Trillionaire', {
                fontFamily: 'Courier New, monospace',
                fontSize: '20px',
                color: '#6366f1',
            })
            .setOrigin(0.5);

        this.loadingText = this.add
            .text(width / 2, height / 2 + 60, 'Initializing...', {
                fontFamily: 'Courier New, monospace',
                fontSize: '14px',
                color: '#888888',
            })
            .setOrigin(0.5);

        // Loading bar
        const barHeight = 6;
        this.add.rectangle(width / 2, height / 2 + 90, this.barWidth, barHeight, 0x222222);
        this.barFill = this.add
            .rectangle(width / 2 - this.barWidth / 2, height / 2 + 90, 0, barHeight, 0x00ff88)
            .setOrigin(0, 0.5);

        // Pulsing animation on title
        this.tweens.add({
            targets: titleText,
            alpha: { from: 1, to: 0.7 },
            duration: 800,
            yoyo: true,
            repeat: -1,
        });

        console.log('[BOOT] UI elements created, starting async init...');

        // Run async init without making create() async
        this.initGame().catch((err) => {
            console.error('[BOOT] Fatal initialization error:', err);
            this.loadingText.setText('Error: ' + String(err));
            this.loadingText.setColor('#ff4444');
        });
    }

    private async initGame(): Promise<void> {
        try {
            // Step 1: Init database
            console.log('[BOOT] Initializing DatabaseManager...');
            this.loadingText.setText('Loading database...');
            const db = new DatabaseManager();
            await db.init();
            this.barFill.width = this.barWidth * 0.4;
            console.log('[BOOT] Database initialized');

            // Step 2: Init simulation engine
            this.loadingText.setText('Loading game state...');
            const engine = new SimulationEngine(db);
            await engine.initialize();
            this.barFill.width = this.barWidth * 0.7;
            console.log('[BOOT] SimulationEngine initialized');

            // Step 3: Init game subsystems
            this.loadingText.setText('Starting systems...');
            const gpuSystem = new GPUSystem();
            const jobSystem = new JobSystem();
            this.barFill.width = this.barWidth;
            this.loadingText.setText('Ready!');
            console.log('[BOOT] All systems ready');

            // Store in registry for other scenes
            this.registry.set('db', db);
            this.registry.set('engine', engine);
            this.registry.set('gpuSystem', gpuSystem);
            this.registry.set('jobSystem', jobSystem);

            // Expose for debugging
            (window as any).__db = db;
            (window as any).__engine = engine;

            // Brief pause to show "Ready!" text
            await new Promise((r) => setTimeout(r, 500));

            // Transition to game
            console.log('[BOOT] Transitioning to GameScene...');
            this.scene.start('GameScene');
            this.scene.start('UIScene');
        } catch (err) {
            console.error('[BOOT] Initialization failed:', err);
            this.loadingText.setText('Error: ' + String(err));
            this.loadingText.setColor('#ff4444');
        }
    }
}
