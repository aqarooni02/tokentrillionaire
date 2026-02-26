import Phaser from 'phaser';
import { SimulationEngine } from '../core/SimulationEngine';
import { GPUSystem } from '../systems/GPUSystem';
import { JobSystem } from '../systems/JobSystem';
import { GPUCard } from '../ui/GPUCard';
import { IGPU } from '../types';

export class GameScene extends Phaser.Scene {
    private engine!: SimulationEngine;
    private gpuSystem!: GPUSystem;
    private jobSystem!: JobSystem;
    private gpuCards: Map<number, GPUCard> = new Map();
    private gpuContainer!: Phaser.GameObjects.Container;
    private scrollY: number = 0;
    private emptyStateText?: Phaser.GameObjects.Text;
    private emptySubText?: Phaser.GameObjects.Text;
    private moneyParticles: Phaser.GameObjects.Text[] = [];
    private scanLineGraphics?: Phaser.GameObjects.Graphics;
    private gridGraphics?: Phaser.GameObjects.Graphics;
    private gridOffset: number = 0;

    constructor() {
        super({ key: 'GameScene' });
    }

    create(): void {
        this.engine = this.registry.get('engine') as SimulationEngine;
        this.gpuSystem = this.registry.get('gpuSystem') as GPUSystem;
        this.jobSystem = this.registry.get('jobSystem') as JobSystem;

        const { width, height } = this.scale;

        this.cameras.main.setBackgroundColor('#07071a');

        // Animated cyberpunk grid
        this.gridGraphics = this.add.graphics();
        this.drawAnimatedGrid();

        // Scanline overlay for CRT effect
        this.scanLineGraphics = this.add.graphics();
        this.drawScanLines();

        // GPU rack container (scrollable area between HUD and bottom bar)
        // HUD = top 85px, bottom bar = bottom 55px
        this.gpuContainer = this.add.container(0, 95);

        // Render existing GPUs
        this.rebuildGPUCards();

        // Listen for simulation events
        this.engine.eventBus.on('tick', () => {
            this.updateGPUCards();
            this.spawnMoneyParticle();
            this.gridOffset += 0.3;
            this.drawAnimatedGrid();
        });

        this.engine.eventBus.on('gpu-added', () => this.rebuildGPUCards());
        this.engine.eventBus.on('gpu-removed', () => this.rebuildGPUCards());
        this.engine.eventBus.on('gpu-crashed', (gpu: IGPU) => this.flashCrashEffect(gpu));

        // Start the engine
        this.engine.start();

        // Mouse wheel scroll for GPU list
        this.input.on('wheel', (_pointer: any, _gos: any, _dx: number, dy: number) => {
            this.scrollY -= dy * 0.5;
            const usableHeight = height - 150; // subtract HUD and bottom bar
            const contentHeight = Math.ceil(this.engine.state.gpus.length / this.getCardsPerRow()) * 140;
            const maxScroll = Math.max(0, contentHeight - usableHeight);
            this.scrollY = Phaser.Math.Clamp(this.scrollY, -maxScroll, 0);
            this.gpuContainer.y = 95 + this.scrollY;
        });
    }

    private getCardsPerRow(): number {
        const { width } = this.scale;
        const cardWidth = this.getCardWidth();
        return Math.max(1, Math.floor((width - 30) / (cardWidth + 15)));
    }

    private getCardWidth(): number {
        const { width } = this.scale;
        if (width >= 900) return 280;
        if (width >= 700) return 250;
        return width - 40;
    }

    private drawAnimatedGrid(): void {
        if (!this.gridGraphics) return;
        this.gridGraphics.clear();
        const { width, height } = this.scale;

        // Perspective grid with animation
        this.gridGraphics.lineStyle(1, 0x1a1a4e, 0.15);
        const spacing = 50;
        const offset = this.gridOffset % spacing;

        // Vertical lines
        for (let x = -offset; x < width + spacing; x += spacing) {
            this.gridGraphics.moveTo(x, 0);
            this.gridGraphics.lineTo(x, height);
        }
        // Horizontal lines
        for (let y = -offset; y < height + spacing; y += spacing) {
            this.gridGraphics.moveTo(0, y);
            this.gridGraphics.lineTo(width, y);
        }
        this.gridGraphics.strokePath();

        // Subtle vignette gradient corners
        this.gridGraphics.fillStyle(0x050510, 0.6);
        this.gridGraphics.fillRect(0, 0, 30, height);
        this.gridGraphics.fillRect(width - 30, 0, 30, height);
    }

    private drawScanLines(): void {
        if (!this.scanLineGraphics) return;
        this.scanLineGraphics.clear();
        const { width, height } = this.scale;

        // Subtle horizontal scan lines
        this.scanLineGraphics.lineStyle(1, 0x000000, 0.04);
        for (let y = 0; y < height; y += 3) {
            this.scanLineGraphics.moveTo(0, y);
            this.scanLineGraphics.lineTo(width, y);
        }
        this.scanLineGraphics.strokePath();
        this.scanLineGraphics.setDepth(1000); // Always on top
    }

    rebuildGPUCards(): void {
        // Clear existing
        this.gpuCards.forEach((card) => card.destroy());
        this.gpuCards.clear();
        this.gpuContainer.removeAll(true);

        // Remove empty state text
        this.emptyStateText?.destroy();
        this.emptySubText?.destroy();
        this.emptyStateText = undefined;
        this.emptySubText = undefined;

        const { width, height } = this.scale;

        if (this.engine.state.gpus.length === 0) {
            // Show empty state
            this.emptyStateText = this.add.text(width / 2, (height - 150) / 2, '🖥️ No GPUs Yet', {
                fontFamily: 'Courier New, monospace',
                fontSize: '24px',
                color: '#334155',
            }).setOrigin(0.5);
            this.gpuContainer.add(this.emptyStateText);

            this.emptySubText = this.add.text(width / 2, (height - 150) / 2 + 35,
                'Click "GPU SHOP" below to buy your first GPU!', {
                fontFamily: 'Courier New, monospace',
                fontSize: '12px',
                color: '#1e293b',
            }).setOrigin(0.5);
            this.gpuContainer.add(this.emptySubText);

            // Pulse animation
            this.tweens.add({
                targets: this.emptyStateText,
                alpha: { from: 1, to: 0.4 },
                duration: 1200,
                yoyo: true,
                repeat: -1,
            });
            return;
        }

        const cardWidth = this.getCardWidth();
        const cardHeight = 130;
        const cardsPerRow = this.getCardsPerRow();
        const totalWidth = cardsPerRow * (cardWidth + 15) - 15;
        const startX = (width - totalWidth) / 2;

        this.engine.state.gpus.forEach((gpu, index) => {
            const row = Math.floor(index / cardsPerRow);
            const col = index % cardsPerRow;
            const x = startX + col * (cardWidth + 15);
            const y = row * (cardHeight + 10);

            const card = new GPUCard(
                this, x, y, cardWidth, cardHeight,
                gpu, this.engine.state, this.jobSystem, this.engine
            );
            this.gpuContainer.add(card);
            this.gpuCards.set(gpu.id, card);

            // Entrance animation
            card.setAlpha(0).setScale(0.9);
            this.tweens.add({
                targets: card,
                alpha: 1,
                scaleX: 1,
                scaleY: 1,
                duration: 300,
                delay: index * 50,
                ease: 'Back.easeOut',
            });
        });
    }

    private updateGPUCards(): void {
        for (const gpu of this.engine.state.gpus) {
            const card = this.gpuCards.get(gpu.id);
            if (card) {
                card.updateFromState(gpu, this.engine.state);
            }
        }
    }

    private spawnMoneyParticle(): void {
        const state = this.engine.state;
        if (state.gpus.length === 0) return;

        // Get a random active GPU card position
        const activeGPUs = state.getActiveGPUs();
        if (activeGPUs.length === 0) return;

        const randomGPU = activeGPUs[Math.floor(Math.random() * activeGPUs.length)];
        const card = this.gpuCards.get(randomGPU.id);
        if (!card) return;

        const jobs = state.getJobsForGPU(randomGPU.id);
        const income = jobs.reduce((s, j) => s + j.income_per_tick, 0);
        if (income <= 0) return;

        // Spawn floating money text
        const worldX = card.x + 50 + Math.random() * 100;
        const worldY = card.y + this.gpuContainer.y + 20;

        const particle = this.add.text(worldX, worldY, `+$${income.toFixed(1)}`, {
            fontFamily: 'Courier New, monospace',
            fontSize: '11px',
            color: '#22c55e',
        }).setAlpha(0.8);

        this.tweens.add({
            targets: particle,
            y: worldY - 30,
            alpha: 0,
            duration: 1200,
            ease: 'Cubic.easeOut',
            onComplete: () => particle.destroy(),
        });
    }

    private flashCrashEffect(gpu: IGPU): void {
        const card = this.gpuCards.get(gpu.id);
        if (!card) return;

        // Red flash on the whole screen
        const { width, height } = this.scale;
        const flash = this.add.rectangle(width / 2, height / 2, width, height, 0xff0000, 0.1);
        this.tweens.add({
            targets: flash,
            alpha: 0,
            duration: 500,
            onComplete: () => flash.destroy(),
        });

        // Shake the card
        this.tweens.add({
            targets: card,
            x: card.x + 5,
            duration: 50,
            yoyo: true,
            repeat: 5,
        });
    }
}
