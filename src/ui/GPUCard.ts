import Phaser from 'phaser';
import { IGPU } from '../types';
import { GameState } from '../core/GameState';
import { JobSystem } from '../systems/JobSystem';
import { SimulationEngine } from '../core/SimulationEngine';
import { GPUSystem } from '../systems/GPUSystem';

export class GPUCard extends Phaser.GameObjects.Container {
    private bg!: Phaser.GameObjects.Rectangle;
    private statusGlow!: Phaser.GameObjects.Rectangle;
    private nameText!: Phaser.GameObjects.Text;
    private specText!: Phaser.GameObjects.Text;
    private loadBar!: Phaser.GameObjects.Rectangle;
    private loadBarBg!: Phaser.GameObjects.Rectangle;
    private heatBar!: Phaser.GameObjects.Rectangle;
    private heatBarBg!: Phaser.GameObjects.Rectangle;
    private statusText!: Phaser.GameObjects.Text;
    private incomeText!: Phaser.GameObjects.Text;
    private jobCountText!: Phaser.GameObjects.Text;
    private repairBtn?: Phaser.GameObjects.Text;
    private cardWidth: number;
    private cardHeight: number;
    gpuId: number;

    constructor(
        scene: Phaser.Scene,
        x: number,
        y: number,
        cardWidth: number,
        cardHeight: number,
        gpu: IGPU,
        state: GameState,
        private jobSystem: JobSystem,
        private engine: SimulationEngine
    ) {
        super(scene, x, y);
        this.cardWidth = cardWidth;
        this.cardHeight = cardHeight;
        this.gpuId = gpu.id;

        // Glow behind card
        this.statusGlow = scene.add
            .rectangle(cardWidth / 2, cardHeight / 2, cardWidth + 4, cardHeight + 4, 0x00ff88, 0.15)
            .setOrigin(0.5);
        this.add(this.statusGlow);

        // Card background
        this.bg = scene.add
            .rectangle(cardWidth / 2, cardHeight / 2, cardWidth, cardHeight, 0x111133, 0.95)
            .setStrokeStyle(1, 0x334155)
            .setOrigin(0.5)
            .setInteractive({ useHandCursor: true });
        this.add(this.bg);

        // GPU Name
        this.nameText = scene.add
            .text(12, 10, gpu.model_name, {
                fontFamily: 'Courier New, monospace',
                fontSize: '14px',
                color: '#e2e8f0',
                fontStyle: 'bold',
            });
        this.add(this.nameText);

        // Specs line
        this.specText = scene.add
            .text(12, 28, `VRAM: ${gpu.vram}GB | CP: ${gpu.compute_power}`, {
                fontFamily: 'Courier New, monospace',
                fontSize: '10px',
                color: '#64748b',
            });
        this.add(this.specText);

        // Status text (Active / Crashed)
        this.statusText = scene.add
            .text(cardWidth - 12, 10, gpu.is_active ? '● ONLINE' : '⚠ CRASHED', {
                fontFamily: 'Courier New, monospace',
                fontSize: '10px',
                color: gpu.is_active ? '#22c55e' : '#ef4444',
                fontStyle: 'bold',
            })
            .setOrigin(1, 0);
        this.add(this.statusText);

        // Income text
        this.incomeText = scene.add
            .text(cardWidth - 12, 28, '', {
                fontFamily: 'Courier New, monospace',
                fontSize: '10px',
                color: '#fbbf24',
            })
            .setOrigin(1, 0);
        this.add(this.incomeText);

        // Load bar
        const barY = 55;
        const barWidth = cardWidth - 120;
        const loadLabel = scene.add.text(12, barY - 2, 'LOAD', {
            fontFamily: 'Courier New, monospace',
            fontSize: '9px',
            color: '#475569',
        }).setOrigin(0, 0.5);
        this.add(loadLabel);

        this.loadBarBg = scene.add.rectangle(50, barY, barWidth, 8, 0x1e1e3e).setOrigin(0, 0.5);
        this.loadBar = scene.add.rectangle(50, barY, 0, 8, 0x3b82f6).setOrigin(0, 0.5);
        this.add(this.loadBarBg);
        this.add(this.loadBar);

        // Heat bar
        const heatY = 72;
        const heatLabel = scene.add.text(12, heatY - 2, 'HEAT', {
            fontFamily: 'Courier New, monospace',
            fontSize: '9px',
            color: '#475569',
        }).setOrigin(0, 0.5);
        this.add(heatLabel);

        this.heatBarBg = scene.add.rectangle(50, heatY, barWidth, 8, 0x1e1e3e).setOrigin(0, 0.5);
        this.heatBar = scene.add.rectangle(50, heatY, 0, 8, 0x22c55e).setOrigin(0, 0.5);
        this.add(this.heatBarBg);
        this.add(this.heatBar);

        // Job count + action buttons
        const jobs = state.getJobsForGPU(gpu.id);
        this.jobCountText = scene.add
            .text(12, 92, `Jobs: ${jobs.length}`, {
                fontFamily: 'Courier New, monospace',
                fontSize: '10px',
                color: '#94a3b8',
            });
        this.add(this.jobCountText);

        // Add Job button
        const addJobBtn = scene.add
            .text(cardWidth - 130, 92, '[+ Job]', {
                fontFamily: 'Courier New, monospace',
                fontSize: '10px',
                color: '#22c55e',
            })
            .setInteractive({ useHandCursor: true });
        addJobBtn.on('pointerover', () => addJobBtn.setColor('#4ade80'));
        addJobBtn.on('pointerout', () => addJobBtn.setColor('#22c55e'));
        addJobBtn.on('pointerdown', () => {
            this.engine.eventBus.emit('show-job-selector', this.gpuId);
        });
        this.add(addJobBtn);

        // Remove Job button
        const removeJobBtn = scene.add
            .text(cardWidth - 75, 92, '[- Job]', {
                fontFamily: 'Courier New, monospace',
                fontSize: '10px',
                color: '#f97316',
            })
            .setInteractive({ useHandCursor: true });
        removeJobBtn.on('pointerover', () => removeJobBtn.setColor('#fb923c'));
        removeJobBtn.on('pointerout', () => removeJobBtn.setColor('#f97316'));
        removeJobBtn.on('pointerdown', () => {
            const currentJobs = this.engine.state.getJobsForGPU(this.gpuId);
            if (currentJobs.length > 0) {
                const lastJob = currentJobs[currentJobs.length - 1];
                this.jobSystem.removeJob(this.engine.state, lastJob.id);
                console.log(`[GPU ${this.gpuId}] Removed job: ${lastJob.job_type}`);
            }
        });
        this.add(removeJobBtn);

        // Sell button
        const sellBtn = scene.add
            .text(cardWidth - 25, 92, '[X]', {
                fontFamily: 'Courier New, monospace',
                fontSize: '10px',
                color: '#ef4444',
            })
            .setInteractive({ useHandCursor: true });
        sellBtn.on('pointerover', () => sellBtn.setColor('#f87171'));
        sellBtn.on('pointerout', () => sellBtn.setColor('#ef4444'));
        sellBtn.on('pointerdown', () => {
            const gpuSys = new GPUSystem();
            const refund = gpuSys.sellGPU(this.engine.state, this.gpuId);
            if (refund > 0) {
                console.log(`[GPU ${this.gpuId}] Sold for $${refund.toFixed(0)}`);
            }
            this.engine.eventBus.emit('gpu-removed', this.gpuId);
        });
        this.add(sellBtn);

        // Repair button (only appears when crashed)
        if (!gpu.is_active) {
            this.createRepairButton(gpu);
        }

        scene.add.existing(this);
    }

    private createRepairButton(gpu: IGPU): void {
        const repairCost = gpu.purchase_cost * 0.15;
        this.repairBtn = this.scene.add
            .text(this.cardWidth / 2, this.cardHeight - 8, `🔧 REPAIR ($${repairCost.toFixed(0)})`, {
                fontFamily: 'Courier New, monospace',
                fontSize: '11px',
                color: '#fbbf24',
                backgroundColor: '#1a1a3e',
                padding: { x: 8, y: 3 },
            })
            .setOrigin(0.5, 1)
            .setInteractive({ useHandCursor: true });

        this.repairBtn.on('pointerover', () => this.repairBtn?.setColor('#fcd34d'));
        this.repairBtn.on('pointerout', () => this.repairBtn?.setColor('#fbbf24'));
        this.repairBtn.on('pointerdown', () => {
            const gpuSys = new GPUSystem();
            if (gpuSys.repairGPU(this.engine.state, this.gpuId)) {
                console.log(`[GPU ${this.gpuId}] Repaired!`);
                this.repairBtn?.destroy();
                this.repairBtn = undefined;
            }
        });
        this.add(this.repairBtn);

        // Pulsing red glow for crashed GPUs
        this.scene.tweens.add({
            targets: this.statusGlow,
            alpha: { from: 0.1, to: 0.3 },
            duration: 600,
            yoyo: true,
            repeat: -1,
        });
    }

    updateFromState(gpu: IGPU, state: GameState): void {
        const barWidth = this.cardWidth - 120;

        // Load bar
        this.loadBar.width = gpu.current_load * barWidth;
        this.loadBar.setFillStyle(
            gpu.current_load > 0.8 ? 0xef4444 : gpu.current_load > 0.5 ? 0xfbbf24 : 0x3b82f6
        );

        // Heat bar
        this.heatBar.width = gpu.current_heat * barWidth;
        const heatColor =
            gpu.current_heat > 0.8
                ? 0xef4444
                : gpu.current_heat > 0.5
                    ? 0xfbbf24
                    : 0x22c55e;
        this.heatBar.setFillStyle(heatColor);

        // Status
        this.statusText.setText(gpu.is_active ? '● ONLINE' : '⚠ CRASHED');
        this.statusText.setColor(gpu.is_active ? '#22c55e' : '#ef4444');

        // Glow color
        this.statusGlow.setFillStyle(
            gpu.is_active === 0
                ? 0xef4444
                : gpu.current_heat > 0.8
                    ? 0xfbbf24
                    : 0x00ff88,
            0.12
        );

        // Show repair button dynamically
        if (gpu.is_active === 0 && !this.repairBtn) {
            this.createRepairButton(gpu);
        } else if (gpu.is_active === 1 && this.repairBtn) {
            this.repairBtn.destroy();
            this.repairBtn = undefined;
        }

        // Income
        const jobs = state.getJobsForGPU(gpu.id);
        const income = jobs.reduce((s, j) => s + j.income_per_tick, 0);
        this.incomeText.setText(income > 0 ? `+$${income.toFixed(1)}/s` : '');

        // Job count
        this.jobCountText.setText(`Jobs: ${jobs.length}`);
    }
}
