import Phaser from 'phaser';
import { DatabaseManager } from '../db/DatabaseManager';
import { SimulationEngine } from '../core/SimulationEngine';
import { GPUSystem } from '../systems/GPUSystem';
import { JobSystem } from '../systems/JobSystem';
import { SoundSystem } from '../systems/SoundSystem';

export class BootScene extends Phaser.Scene {
    private loadingText!: Phaser.GameObjects.Text;
    private barFill!: Phaser.GameObjects.Rectangle;
    private barWidth: number = 280;
    private statusDots: Phaser.GameObjects.Text[] = [];

    constructor() {
        super({ key: 'BootScene' });
    }

    create(): void {
        console.log('[BOOT] BootScene create() called');
        const { width, height } = this.scale;

        this.cameras.main.setBackgroundColor('#050510');

        // Animated background grid
        const g = this.add.graphics();
        g.lineStyle(1, 0x111133, 0.2);
        for (let x = 0; x < width; x += 40) { g.moveTo(x, 0); g.lineTo(x, height); }
        for (let y = 0; y < height; y += 40) { g.moveTo(0, y); g.lineTo(width, y); }
        g.strokePath();

        // Logo icon
        const icon = this.add.text(width / 2, height / 2 - 100, '⚡', { fontSize: '48px' }).setOrigin(0.5);
        this.tweens.add({
            targets: icon, y: height / 2 - 95, duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
        });

        // Title
        const title = this.add.text(width / 2, height / 2 - 50, 'GPU TYCOON', {
            fontFamily: 'Courier New, monospace',
            fontSize: '38px',
            color: '#00ff88',
            fontStyle: 'bold',
        }).setOrigin(0.5);
        this.tweens.add({
            targets: title, alpha: { from: 1, to: 0.75 }, duration: 900, yoyo: true, repeat: -1,
        });

        // Subtitle
        this.add.text(width / 2, height / 2 - 10, 'TOKEN TRILLIONAIRE', {
            fontFamily: 'Courier New, monospace',
            fontSize: '16px',
            color: '#6366f1',
            letterSpacing: 4,
        }).setOrigin(0.5);

        // Loading text
        this.loadingText = this.add.text(width / 2, height / 2 + 50, 'Initializing...', {
            fontFamily: 'Courier New, monospace',
            fontSize: '12px',
            color: '#64748b',
        }).setOrigin(0.5);

        // Loading bar
        const barY = height / 2 + 75;
        this.add.rectangle(width / 2, barY, this.barWidth, 4, 0x1a1a3e).setOrigin(0.5);
        this.barFill = this.add.rectangle(
            width / 2 - this.barWidth / 2, barY, 0, 4, 0x00ff88
        ).setOrigin(0, 0.5);

        // Status dots
        for (let i = 0; i < 3; i++) {
            const dot = this.add.text(width / 2 - 10 + i * 10, height / 2 + 100, '●', {
                fontFamily: 'Courier New, monospace', fontSize: '8px', color: '#1a1a3e',
            }).setOrigin(0.5);
            this.statusDots.push(dot);
        }
        // Animate dots
        this.statusDots.forEach((dot, i) => {
            this.tweens.add({
                targets: dot, alpha: { from: 0.3, to: 1 }, duration: 400,
                yoyo: true, repeat: -1, delay: i * 200,
            });
        });

        // Version
        this.add.text(width / 2, height - 20, 'v0.1.0 — Early Access', {
            fontFamily: 'Courier New, monospace', fontSize: '9px', color: '#334155',
        }).setOrigin(0.5);

        console.log('[BOOT] UI elements created, starting async init...');

        this.initGame().catch((err) => {
            console.error('[BOOT] Fatal initialization error:', err);
            this.loadingText.setText('Error: ' + String(err));
            this.loadingText.setColor('#ff4444');
        });
    }

    private async initGame(): Promise<void> {
        try {
            // Step 1: Database
            console.log('[BOOT] Initializing DatabaseManager...');
            this.loadingText.setText('Loading database...');
            this.statusDots[0]?.setColor('#00ff88');
            const db = new DatabaseManager();
            await db.init();
            this.barFill.width = this.barWidth * 0.4;
            console.log('[BOOT] Database initialized');

            // Step 2: Simulation
            this.loadingText.setText('Loading game state...');
            this.statusDots[1]?.setColor('#00ff88');
            const engine = new SimulationEngine(db);
            await engine.initialize();
            this.barFill.width = this.barWidth * 0.7;
            console.log('[BOOT] SimulationEngine initialized');

            // Step 3: Systems
            this.loadingText.setText('Starting systems...');
            this.statusDots[2]?.setColor('#00ff88');
            const gpuSystem = new GPUSystem();
            const jobSystem = new JobSystem();
            const soundSystem = new SoundSystem();
            soundSystem.init();

            this.barFill.width = this.barWidth;
            this.loadingText.setText('READY');
            this.loadingText.setColor('#00ff88');
            console.log('[BOOT] All systems ready');

            // Store in registry
            this.registry.set('db', db);
            this.registry.set('engine', engine);
            this.registry.set('gpuSystem', gpuSystem);
            this.registry.set('jobSystem', jobSystem);
            this.registry.set('soundSystem', soundSystem);

            (window as any).__db = db;
            (window as any).__engine = engine;

            await new Promise((r) => setTimeout(r, 600));

            // Transition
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
