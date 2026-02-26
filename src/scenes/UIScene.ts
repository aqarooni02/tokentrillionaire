import Phaser from 'phaser';
import { SimulationEngine } from '../core/SimulationEngine';
import { GPUSystem } from '../systems/GPUSystem';
import { JobSystem, JOB_CATALOG } from '../systems/JobSystem';
import { EconomySystem } from '../systems/EconomySystem';
import { UpgradeSystem, UPGRADE_CATALOG } from '../systems/UpgradeSystem';
import { IGPUModel, IGameEvent, IJobTemplate } from '../types';

export class UIScene extends Phaser.Scene {
    private engine!: SimulationEngine;
    private gpuSystem!: GPUSystem;
    private jobSystem!: JobSystem;
    private economySystem: EconomySystem = new EconomySystem();
    private upgradeSystem: UpgradeSystem = new UpgradeSystem();

    // HUD elements
    private moneyText!: Phaser.GameObjects.Text;
    private incomeText!: Phaser.GameObjects.Text;
    private tierText!: Phaser.GameObjects.Text;
    private gpuCountText!: Phaser.GameObjects.Text;
    private utilText!: Phaser.GameObjects.Text;
    private prestigeText!: Phaser.GameObjects.Text;
    private eventBanner!: Phaser.GameObjects.Container;
    private eventBannerText!: Phaser.GameObjects.Text;
    private autosaveIndicator!: Phaser.GameObjects.Text;

    // Panels
    private shopContainer!: Phaser.GameObjects.Container;
    private upgradeContainer!: Phaser.GameObjects.Container;
    private jobSelectorContainer!: Phaser.GameObjects.Container;
    private prestigeContainer!: Phaser.GameObjects.Container;

    private shopOpen = false;
    private upgradeOpen = false;
    private jobSelectorOpen = false;
    private prestigeOpen = false;
    private jobSelectorGpuId = -1;

    constructor() {
        super({ key: 'UIScene' });
    }

    create(): void {
        this.engine = this.registry.get('engine') as SimulationEngine;
        this.gpuSystem = this.registry.get('gpuSystem') as GPUSystem;
        this.jobSystem = this.registry.get('jobSystem') as JobSystem;

        const { width, height } = this.scale;

        // ===== TOP HUD BAR =====
        this.add.rectangle(width / 2, 0, width, 80, 0x0d0d2b, 0.95).setOrigin(0.5, 0);
        this.add.rectangle(width / 2, 80, width, 2, 0x6366f1).setOrigin(0.5, 0.5);

        // Title
        this.add.text(20, 8, '⚡ GPU TYCOON', {
            fontFamily: 'Courier New, monospace',
            fontSize: '16px',
            color: '#00ff88',
            fontStyle: 'bold',
        });

        // Money display
        this.moneyText = this.add.text(20, 30, '$500.00', {
            fontFamily: 'Courier New, monospace',
            fontSize: '20px',
            color: '#fbbf24',
            fontStyle: 'bold',
        });

        // Income per second
        this.incomeText = this.add.text(20, 55, '+$0.00/s', {
            fontFamily: 'Courier New, monospace',
            fontSize: '12px',
            color: '#22c55e',
        });

        // Prestige points
        this.prestigeText = this.add.text(240, 55, '', {
            fontFamily: 'Courier New, monospace',
            fontSize: '11px',
            color: '#a78bfa',
        });

        // Lifetime earnings
        const earningsLabel = this.add.text(240, 30, '', {
            fontFamily: 'Courier New, monospace',
            fontSize: '11px',
            color: '#64748b',
        });

        // Tier
        this.tierText = this.add.text(width - 200, 8, 'TIER 1', {
            fontFamily: 'Courier New, monospace',
            fontSize: '16px',
            color: '#6366f1',
            fontStyle: 'bold',
        });

        // GPU count
        this.gpuCountText = this.add.text(width - 200, 30, 'GPUs: 0/4', {
            fontFamily: 'Courier New, monospace',
            fontSize: '12px',
            color: '#94a3b8',
        });

        // Utilization
        this.utilText = this.add.text(width - 200, 48, 'Util: 0%', {
            fontFamily: 'Courier New, monospace',
            fontSize: '12px',
            color: '#94a3b8',
        });

        // Autosave indicator
        this.autosaveIndicator = this.add
            .text(width - 10, 68, '', {
                fontFamily: 'Courier New, monospace',
                fontSize: '10px',
                color: '#22c55e',
            })
            .setOrigin(1, 0.5)
            .setAlpha(0);

        // ===== EVENT BANNER =====
        this.eventBanner = this.add.container(width / 2, -50);
        const bannerBg = this.add.rectangle(0, 0, 500, 40, 0x1e1b4b, 0.95).setStrokeStyle(1, 0x6366f1);
        this.eventBannerText = this.add
            .text(0, 0, '', {
                fontFamily: 'Courier New, monospace',
                fontSize: '13px',
                color: '#fbbf24',
            })
            .setOrigin(0.5);
        this.eventBanner.add([bannerBg, this.eventBannerText]);

        // ===== BOTTOM BUTTONS =====
        this.createBottomBar();

        // ===== PANELS (initially hidden) =====
        this.createShopPanel();
        this.createUpgradePanel();
        this.createJobSelectorPanel();
        this.createPrestigePanel();

        // ===== EVENT LISTENERS =====
        this.engine.eventBus.on('tick', () => {
            this.updateHUD();
            earningsLabel.setText(`Earned: $${this.formatMoney(this.engine.state.player.lifetime_earnings)}`);
        });
        this.engine.eventBus.on('autosaved', () => this.flashAutosave());
        this.engine.eventBus.on('event-triggered', (event: IGameEvent) => this.showEventBanner(event));
        this.engine.eventBus.on('event-expired', () => this.hideEventBanner());
        this.engine.eventBus.on('offline-earnings', (earnings: number) => this.showOfflineEarnings(earnings));
        this.engine.eventBus.on('tier-up', (data: { from: number; to: number }) => this.showTierUp(data));
        this.engine.eventBus.on('gpu-crashed', () => this.showCrashNotification());
        this.engine.eventBus.on('show-job-selector', (gpuId: number) => this.openJobSelector(gpuId));
    }

    // =================== BOTTOM BAR ===================
    private createBottomBar(): void {
        const { width, height } = this.scale;
        const barY = height - 50;

        this.add.rectangle(width / 2, barY, width, 50, 0x0d0d2b, 0.95).setOrigin(0.5, 0);
        this.add.rectangle(width / 2, barY, width, 2, 0x6366f1).setOrigin(0.5, 0.5);

        const btnY = barY + 25;
        const spacing = width / 5;

        this.createButton(spacing * 0.5, btnY, '🛒 GPU SHOP', '#00ff88', () => this.toggleShop());
        this.createButton(spacing * 1.5, btnY, '⬆️ UPGRADES', '#a78bfa', () => this.toggleUpgrades());
        this.createButton(spacing * 2.5, btnY, '📊 STATS', '#3b82f6', () => this.showStats());
        this.createButton(spacing * 3.5, btnY, '🏆 PRESTIGE', '#fbbf24', () => this.togglePrestige());
        this.createButton(spacing * 4.5, btnY, '🔄 RESET', '#ef4444', () => {
            this.engine.reset();
            (this.scene.get('GameScene') as any).rebuildGPUCards();
        });
    }

    private createButton(x: number, y: number, label: string, color: string, onClick: () => void): Phaser.GameObjects.Container {
        const container = this.add.container(x, y);
        const bg = this.add
            .rectangle(0, 0, 130, 32, 0x1a1a3e)
            .setStrokeStyle(1, Phaser.Display.Color.HexStringToColor(color).color)
            .setInteractive({ useHandCursor: true });

        const text = this.add
            .text(0, 0, label, {
                fontFamily: 'Courier New, monospace',
                fontSize: '11px',
                color: color,
                fontStyle: 'bold',
            })
            .setOrigin(0.5);

        container.add([bg, text]);

        bg.on('pointerover', () => {
            bg.setFillStyle(0x2a2a5e);
            this.tweens.add({ targets: container, scaleX: 1.05, scaleY: 1.05, duration: 100 });
        });
        bg.on('pointerout', () => {
            bg.setFillStyle(0x1a1a3e);
            this.tweens.add({ targets: container, scaleX: 1, scaleY: 1, duration: 100 });
        });
        bg.on('pointerdown', onClick);

        return container;
    }

    // =================== GPU SHOP ===================
    private createShopPanel(): void {
        const { width, height } = this.scale;
        const pw = Math.min(450, width - 40);
        const ph = height - 180;
        this.shopContainer = this.add.container(width / 2, height + ph);

        const bg = this.add.rectangle(0, 0, pw, ph, 0x0d0d2b, 0.98).setStrokeStyle(2, 0x6366f1);
        this.shopContainer.add(bg);

        const title = this.add.text(0, -ph / 2 + 20, '🛒 GPU SHOP', {
            fontFamily: 'Courier New, monospace', fontSize: '18px', color: '#00ff88', fontStyle: 'bold',
        }).setOrigin(0.5);
        this.shopContainer.add(title);

        const closeBtn = this.add.text(pw / 2 - 20, -ph / 2 + 10, '✕', {
            fontFamily: 'Courier New, monospace', fontSize: '20px', color: '#ef4444',
        }).setOrigin(0.5).setInteractive({ useHandCursor: true });
        closeBtn.on('pointerdown', () => this.toggleShop());
        this.shopContainer.add(closeBtn);
    }

    private toggleShop(): void {
        if (this.upgradeOpen) this.toggleUpgrades();
        if (this.prestigeOpen) this.togglePrestige();
        this.shopOpen = !this.shopOpen;
        const { height } = this.scale;
        const ph = height - 180;

        if (this.shopOpen) {
            this.refreshShopItems();
            this.tweens.add({ targets: this.shopContainer, y: height / 2 + 10, duration: 300, ease: 'Back.easeOut' });
        } else {
            this.tweens.add({ targets: this.shopContainer, y: height + ph, duration: 200, ease: 'Cubic.easeIn' });
        }
    }

    private refreshShopItems(): void {
        while (this.shopContainer.length > 3) {
            const child = this.shopContainer.getAt(3) as Phaser.GameObjects.GameObject;
            this.shopContainer.remove(child, true);
        }

        const { width, height } = this.scale;
        const pw = Math.min(450, width - 40);
        const ph = height - 180;
        const models = this.gpuSystem.getAvailableModels(this.engine.state.player.tier_level);
        const maxSlots = this.engine.getMaxGPUSlots();
        const currentGPUs = this.engine.state.gpus.length;

        // Capacity info
        const capText = this.add.text(0, -ph / 2 + 42, `GPU Slots: ${currentGPUs}/${maxSlots}`, {
            fontFamily: 'Courier New, monospace', fontSize: '11px',
            color: currentGPUs >= maxSlots ? '#ef4444' : '#64748b',
        }).setOrigin(0.5);
        this.shopContainer.add(capText);

        models.forEach((model, i) => {
            const yOffset = -ph / 2 + 65 + i * 46;
            const canAfford = this.engine.state.player.money >= model.purchase_cost && currentGPUs < maxSlots;

            const itemBg = this.add
                .rectangle(0, yOffset, pw - 40, 40, canAfford ? 0x1a1a3e : 0x111122)
                .setStrokeStyle(1, canAfford ? 0x334155 : 0x1e1e2e)
                .setInteractive({ useHandCursor: canAfford });

            const nameText = this.add.text(-pw / 2 + 35, yOffset - 8, model.model_name, {
                fontFamily: 'Courier New, monospace', fontSize: '13px',
                color: canAfford ? '#e2e8f0' : '#475569', fontStyle: 'bold',
            }).setOrigin(0, 0.5);

            const specText = this.add.text(-pw / 2 + 35, yOffset + 8,
                `VRAM: ${model.vram}GB | CP: ${model.compute_power} | T${model.tier}`, {
                fontFamily: 'Courier New, monospace', fontSize: '10px',
                color: canAfford ? '#64748b' : '#334155',
            }).setOrigin(0, 0.5);

            const priceText = this.add.text(pw / 2 - 35, yOffset, `$${model.purchase_cost.toLocaleString()}`, {
                fontFamily: 'Courier New, monospace', fontSize: '13px',
                color: canAfford ? '#fbbf24' : '#475569', fontStyle: 'bold',
            }).setOrigin(1, 0.5);

            if (canAfford) {
                itemBg.on('pointerover', () => itemBg.setFillStyle(0x2a2a5e));
                itemBg.on('pointerout', () => itemBg.setFillStyle(0x1a1a3e));
                itemBg.on('pointerdown', () => {
                    const gpu = this.gpuSystem.buyGPU(this.engine.state, model.key);
                    if (gpu) {
                        console.log(`[UI] Bought GPU: ${gpu.model_name}`);
                        const availJobs = this.jobSystem.getAvailableJobs(this.engine.state.player.tier_level);
                        for (const jt of availJobs) {
                            if (jt.compute_usage <= gpu.compute_power && jt.vram_usage <= gpu.vram) {
                                this.jobSystem.assignJob(this.engine.state, gpu.id, jt.key);
                                break;
                            }
                        }
                        this.engine.eventBus.emit('gpu-added', gpu);
                        this.refreshShopItems();
                    }
                });
            }
            this.shopContainer.add([itemBg, nameText, specText, priceText]);
        });
    }

    // =================== UPGRADE SHOP ===================
    private createUpgradePanel(): void {
        const { width, height } = this.scale;
        const pw = Math.min(480, width - 40);
        const ph = height - 180;
        this.upgradeContainer = this.add.container(width / 2, height + ph);

        const bg = this.add.rectangle(0, 0, pw, ph, 0x0d0d2b, 0.98).setStrokeStyle(2, 0xa78bfa);
        this.upgradeContainer.add(bg);

        const title = this.add.text(0, -ph / 2 + 20, '⬆️ UPGRADES', {
            fontFamily: 'Courier New, monospace', fontSize: '18px', color: '#a78bfa', fontStyle: 'bold',
        }).setOrigin(0.5);
        this.upgradeContainer.add(title);

        const closeBtn = this.add.text(pw / 2 - 20, -ph / 2 + 10, '✕', {
            fontFamily: 'Courier New, monospace', fontSize: '20px', color: '#ef4444',
        }).setOrigin(0.5).setInteractive({ useHandCursor: true });
        closeBtn.on('pointerdown', () => this.toggleUpgrades());
        this.upgradeContainer.add(closeBtn);
    }

    private toggleUpgrades(): void {
        if (this.shopOpen) this.toggleShop();
        if (this.prestigeOpen) this.togglePrestige();
        this.upgradeOpen = !this.upgradeOpen;
        const { height } = this.scale;
        const ph = height - 180;

        if (this.upgradeOpen) {
            this.refreshUpgradeItems();
            this.tweens.add({ targets: this.upgradeContainer, y: height / 2 + 10, duration: 300, ease: 'Back.easeOut' });
        } else {
            this.tweens.add({ targets: this.upgradeContainer, y: height + ph, duration: 200, ease: 'Cubic.easeIn' });
        }
    }

    private refreshUpgradeItems(): void {
        while (this.upgradeContainer.length > 3) {
            const child = this.upgradeContainer.getAt(3) as Phaser.GameObjects.GameObject;
            this.upgradeContainer.remove(child, true);
        }

        const { width, height } = this.scale;
        const pw = Math.min(480, width - 40);
        const ph = height - 180;
        const upgrades = this.upgradeSystem.getAvailableUpgrades(this.engine.state.player.tier_level);

        upgrades.forEach((def, i) => {
            const yOffset = -ph / 2 + 50 + i * 48;
            const currentLevel = this.upgradeSystem.getUpgradeLevel(this.engine.state, def.key);
            const cost = this.upgradeSystem.getUpgradeCost(def, currentLevel);
            const maxed = currentLevel >= def.maxLevel;
            const canAfford = !maxed && this.engine.state.player.money >= cost;

            const itemBg = this.add
                .rectangle(0, yOffset, pw - 40, 42, canAfford ? 0x1a1a3e : 0x111122)
                .setStrokeStyle(1, canAfford ? 0x6d28d9 : 0x1e1e2e)
                .setInteractive({ useHandCursor: canAfford });

            // Icon + name
            const nameText = this.add.text(-pw / 2 + 30, yOffset - 9,
                `${def.icon} ${def.name}`, {
                fontFamily: 'Courier New, monospace', fontSize: '12px',
                color: canAfford ? '#e2e8f0' : '#475569', fontStyle: 'bold',
            }).setOrigin(0, 0.5);

            // Description + level
            const levelStr = maxed ? 'MAXED' : `Lv ${currentLevel}/${def.maxLevel}`;
            const descText = this.add.text(-pw / 2 + 30, yOffset + 9,
                `${def.description} · ${levelStr}`, {
                fontFamily: 'Courier New, monospace', fontSize: '9px',
                color: maxed ? '#22c55e' : '#64748b',
            }).setOrigin(0, 0.5);

            // Price
            const priceStr = maxed ? '✓ MAX' : `$${cost.toLocaleString()}`;
            const priceText = this.add.text(pw / 2 - 30, yOffset, priceStr, {
                fontFamily: 'Courier New, monospace', fontSize: '12px',
                color: maxed ? '#22c55e' : canAfford ? '#fbbf24' : '#475569', fontStyle: 'bold',
            }).setOrigin(1, 0.5);

            if (canAfford) {
                itemBg.on('pointerover', () => itemBg.setFillStyle(0x2a2a5e));
                itemBg.on('pointerout', () => itemBg.setFillStyle(0x1a1a3e));
                itemBg.on('pointerdown', () => {
                    if (this.upgradeSystem.buyUpgrade(this.engine.state, def.key)) {
                        this.refreshUpgradeItems();
                        this.showUpgradeFlash(def.icon + ' ' + def.name);
                    }
                });
            }

            this.upgradeContainer.add([itemBg, nameText, descText, priceText]);
        });
    }

    // =================== JOB SELECTOR ===================
    private createJobSelectorPanel(): void {
        const { width, height } = this.scale;
        const pw = 380;
        const ph = 350;
        this.jobSelectorContainer = this.add.container(width / 2, height + ph);

        const bg = this.add.rectangle(0, 0, pw, ph, 0x0d0d2b, 0.98).setStrokeStyle(2, 0x3b82f6);
        this.jobSelectorContainer.add(bg);

        const title = this.add.text(0, -ph / 2 + 20, '📋 ASSIGN JOB', {
            fontFamily: 'Courier New, monospace', fontSize: '16px', color: '#3b82f6', fontStyle: 'bold',
        }).setOrigin(0.5);
        this.jobSelectorContainer.add(title);

        const closeBtn = this.add.text(pw / 2 - 20, -ph / 2 + 10, '✕', {
            fontFamily: 'Courier New, monospace', fontSize: '20px', color: '#ef4444',
        }).setOrigin(0.5).setInteractive({ useHandCursor: true });
        closeBtn.on('pointerdown', () => this.closeJobSelector());
        this.jobSelectorContainer.add(closeBtn);
    }

    private openJobSelector(gpuId: number): void {
        this.jobSelectorGpuId = gpuId;
        this.jobSelectorOpen = true;
        this.refreshJobSelectorItems();
        const { height } = this.scale;
        this.tweens.add({ targets: this.jobSelectorContainer, y: height / 2, duration: 250, ease: 'Back.easeOut' });
    }

    private closeJobSelector(): void {
        this.jobSelectorOpen = false;
        const { height } = this.scale;
        this.tweens.add({ targets: this.jobSelectorContainer, y: height + 350, duration: 200, ease: 'Cubic.easeIn' });
    }

    private refreshJobSelectorItems(): void {
        while (this.jobSelectorContainer.length > 3) {
            const child = this.jobSelectorContainer.getAt(3) as Phaser.GameObjects.GameObject;
            this.jobSelectorContainer.remove(child, true);
        }

        const pw = 380;
        const ph = 350;
        const gpu = this.engine.state.getGPUById(this.jobSelectorGpuId);
        if (!gpu) return;

        const availVRAM = this.engine.state.getAvailableVRAMForGPU(gpu.id);
        const availCompute = this.engine.state.getAvailableComputeForGPU(gpu.id);

        // GPU info line
        const infoText = this.add.text(0, -ph / 2 + 42,
            `${gpu.model_name} | Free VRAM: ${availVRAM}GB | Free CP: ${availCompute}`, {
            fontFamily: 'Courier New, monospace', fontSize: '10px', color: '#64748b',
        }).setOrigin(0.5);
        this.jobSelectorContainer.add(infoText);

        const jobs = this.jobSystem.getAvailableJobs(this.engine.state.player.tier_level);

        jobs.forEach((jt, i) => {
            const yOffset = -ph / 2 + 65 + i * 40;
            const fits = jt.vram_usage <= availVRAM && jt.compute_usage <= availCompute;

            const itemBg = this.add
                .rectangle(0, yOffset, pw - 40, 34, fits ? 0x1a1a3e : 0x111122)
                .setStrokeStyle(1, fits ? 0x1e40af : 0x1e1e2e)
                .setInteractive({ useHandCursor: fits });

            const nameText = this.add.text(-pw / 2 + 30, yOffset - 6, jt.job_type, {
                fontFamily: 'Courier New, monospace', fontSize: '11px',
                color: fits ? '#e2e8f0' : '#475569', fontStyle: 'bold',
            }).setOrigin(0, 0.5);

            const specText = this.add.text(-pw / 2 + 30, yOffset + 8,
                `VRAM: ${jt.vram_usage}GB | CP: ${jt.compute_usage} | +$${jt.income_per_tick}/s`, {
                fontFamily: 'Courier New, monospace', fontSize: '9px',
                color: fits ? '#22c55e' : '#334155',
            }).setOrigin(0, 0.5);

            if (fits) {
                itemBg.on('pointerover', () => itemBg.setFillStyle(0x1e3a5f));
                itemBg.on('pointerout', () => itemBg.setFillStyle(0x1a1a3e));
                itemBg.on('pointerdown', () => {
                    const job = this.jobSystem.assignJob(this.engine.state, this.jobSelectorGpuId, jt.key);
                    if (job) {
                        console.log(`[UI] Assigned job: ${job.job_type} to GPU ${this.jobSelectorGpuId}`);
                        this.refreshJobSelectorItems();
                    }
                });
            }

            this.jobSelectorContainer.add([itemBg, nameText, specText]);
        });
    }

    // =================== PRESTIGE PANEL ===================
    private createPrestigePanel(): void {
        const { width, height } = this.scale;
        const pw = 400;
        const ph = 300;
        this.prestigeContainer = this.add.container(width / 2, height + ph);

        const bg = this.add.rectangle(0, 0, pw, ph, 0x0d0d2b, 0.98).setStrokeStyle(2, 0xfbbf24);
        this.prestigeContainer.add(bg);

        const title = this.add.text(0, -ph / 2 + 20, '🏆 PRESTIGE', {
            fontFamily: 'Courier New, monospace', fontSize: '18px', color: '#fbbf24', fontStyle: 'bold',
        }).setOrigin(0.5);
        this.prestigeContainer.add(title);

        const closeBtn = this.add.text(pw / 2 - 20, -ph / 2 + 10, '✕', {
            fontFamily: 'Courier New, monospace', fontSize: '20px', color: '#ef4444',
        }).setOrigin(0.5).setInteractive({ useHandCursor: true });
        closeBtn.on('pointerdown', () => this.togglePrestige());
        this.prestigeContainer.add(closeBtn);
    }

    private togglePrestige(): void {
        if (this.shopOpen) this.toggleShop();
        if (this.upgradeOpen) this.toggleUpgrades();
        this.prestigeOpen = !this.prestigeOpen;
        const { height } = this.scale;

        if (this.prestigeOpen) {
            this.refreshPrestigePanel();
            this.tweens.add({ targets: this.prestigeContainer, y: height / 2, duration: 300, ease: 'Back.easeOut' });
        } else {
            this.tweens.add({ targets: this.prestigeContainer, y: height + 300, duration: 200, ease: 'Cubic.easeIn' });
        }
    }

    private refreshPrestigePanel(): void {
        while (this.prestigeContainer.length > 3) {
            const child = this.prestigeContainer.getAt(3) as Phaser.GameObjects.GameObject;
            this.prestigeContainer.remove(child, true);
        }

        const pw = 400;
        const ph = 300;
        const state = this.engine.state;
        const lifetime = state.player.lifetime_earnings;
        const currentPoints = state.player.prestige_points;
        const canPrestige = lifetime >= 100_000;
        const pointsToEarn = canPrestige ? Math.floor(Math.sqrt(lifetime / 10000)) : 0;
        const currentMult = this.engine.getPrestigeMultiplier();

        const infoLines = [
            `Current Points: ${currentPoints}`,
            `Income Boost: ${((currentMult - 1) * 100).toFixed(0)}% (+5% per point)`,
            '',
            `Lifetime Earnings: $${this.formatMoney(lifetime)}`,
            `Requirement: $100K lifetime earnings`,
            '',
            canPrestige
                ? `Prestige now for ${pointsToEarn} points!`
                : `Need $${this.formatMoney(100_000 - lifetime)} more to prestige`,
        ];

        infoLines.forEach((line, i) => {
            const y = -ph / 2 + 55 + i * 20;
            const text = this.add.text(0, y, line, {
                fontFamily: 'Courier New, monospace', fontSize: '11px',
                color: line.startsWith('Prestige now') ? '#fbbf24' : '#94a3b8',
            }).setOrigin(0.5);
            this.prestigeContainer.add(text);
        });

        // Prestige button
        if (canPrestige) {
            const btnBg = this.add
                .rectangle(0, ph / 2 - 40, 200, 36, 0x78350f)
                .setStrokeStyle(2, 0xfbbf24)
                .setInteractive({ useHandCursor: true });
            const btnText = this.add.text(0, ph / 2 - 40, '🏆 PRESTIGE NOW', {
                fontFamily: 'Courier New, monospace', fontSize: '13px', color: '#fbbf24', fontStyle: 'bold',
            }).setOrigin(0.5);

            btnBg.on('pointerover', () => btnBg.setFillStyle(0x92400e));
            btnBg.on('pointerout', () => btnBg.setFillStyle(0x78350f));
            btnBg.on('pointerdown', () => {
                const result = this.engine.prestige();
                if (result) {
                    this.togglePrestige();
                    (this.scene.get('GameScene') as any).rebuildGPUCards();
                    this.showPrestigeAnimation(result.earned);
                    this.engine.start();
                }
            });
            this.prestigeContainer.add([btnBg, btnText]);
        }
    }

    // =================== HUD UPDATE ===================
    private updateHUD(): void {
        const state = this.engine.state;
        const breakdown = this.economySystem.getIncomeBreakdown(state);

        this.moneyText.setText(`$${this.formatMoney(state.player.money)}`);
        this.incomeText.setText(`${breakdown.net >= 0 ? '+' : ''}$${this.formatMoney(breakdown.net)}/s`);
        this.incomeText.setColor(breakdown.net >= 0 ? '#22c55e' : '#ef4444');

        this.tierText.setText(`TIER ${state.player.tier_level}`);

        const maxSlots = this.engine.getMaxGPUSlots();
        this.gpuCountText.setText(`GPUs: ${state.gpus.length}/${maxSlots} (${state.getActiveGPUs().length} active)`);

        const util = state.getUtilization() * 100;
        this.utilText.setText(`Util: ${util.toFixed(1)}%`);
        this.utilText.setColor(util > 80 ? '#ef4444' : util > 50 ? '#fbbf24' : '#22c55e');

        // Prestige info
        const pp = state.player.prestige_points;
        this.prestigeText.setText(pp > 0 ? `★ ${pp} prestige (${((this.engine.getPrestigeMultiplier() - 1) * 100).toFixed(0)}% boost)` : '');

        // Active events display
        if (state.activeEvents.length > 0) {
            const evt = state.activeEvents[0];
            this.eventBannerText.setText(`${evt.event.title} (${evt.remaining_ticks}s)`);
        }
    }

    // =================== NOTIFICATIONS ===================
    private showTierUp(data: { from: number; to: number }): void {
        const { width, height } = this.scale;
        const tierNames = ['', 'BUDGET', 'CONSUMER', 'PROSUMER', 'DATACENTER', 'EXOTIC'];

        const container = this.add.container(width / 2, height / 2);
        const bg = this.add.rectangle(0, 0, 350, 120, 0x1e1b4b, 0.95).setStrokeStyle(2, 0xfbbf24);
        const icon = this.add.text(0, -25, '🎉', { fontSize: '32px' }).setOrigin(0.5);
        const titleText = this.add.text(0, 10, `TIER ${data.to} UNLOCKED!`, {
            fontFamily: 'Courier New, monospace', fontSize: '18px', color: '#fbbf24', fontStyle: 'bold',
        }).setOrigin(0.5);
        const subText = this.add.text(0, 35, `Welcome to ${tierNames[data.to]} tier!`, {
            fontFamily: 'Courier New, monospace', fontSize: '12px', color: '#94a3b8',
        }).setOrigin(0.5);

        container.add([bg, icon, titleText, subText]);
        container.setAlpha(0).setScale(0.5);

        this.tweens.add({
            targets: container,
            alpha: 1,
            scaleX: 1,
            scaleY: 1,
            duration: 400,
            ease: 'Back.easeOut',
            onComplete: () => {
                this.tweens.add({
                    targets: container,
                    alpha: 0,
                    y: height / 2 - 30,
                    delay: 2500,
                    duration: 600,
                    onComplete: () => container.destroy(),
                });
            },
        });
    }

    private showCrashNotification(): void {
        const { width } = this.scale;
        const text = this.add.text(width / 2, 130, '⚠ GPU CRASHED! Click card to repair', {
            fontFamily: 'Courier New, monospace', fontSize: '13px', color: '#ef4444',
            backgroundColor: '#1a0a0a', padding: { x: 12, y: 6 },
        }).setOrigin(0.5).setAlpha(0);

        this.tweens.add({
            targets: text,
            alpha: 1,
            duration: 300,
            onComplete: () => {
                this.tweens.add({
                    targets: text, alpha: 0, delay: 3000, duration: 800,
                    onComplete: () => text.destroy(),
                });
            },
        });
    }

    private showUpgradeFlash(name: string): void {
        const { width } = this.scale;
        const text = this.add.text(width / 2, 130, `⬆️ ${name} upgraded!`, {
            fontFamily: 'Courier New, monospace', fontSize: '13px', color: '#a78bfa',
            backgroundColor: '#1b0b3b', padding: { x: 12, y: 6 },
        }).setOrigin(0.5).setAlpha(0);

        this.tweens.add({
            targets: text,
            alpha: 1, y: 120, duration: 300,
            onComplete: () => {
                this.tweens.add({
                    targets: text, alpha: 0, delay: 1500, duration: 600,
                    onComplete: () => text.destroy(),
                });
            },
        });
    }

    private showPrestigeAnimation(points: number): void {
        const { width, height } = this.scale;
        const container = this.add.container(width / 2, height / 2);
        const bg = this.add.rectangle(0, 0, 400, 150, 0x1e1b4b, 0.98).setStrokeStyle(2, 0xfbbf24);
        const icon = this.add.text(0, -35, '🏆', { fontSize: '36px' }).setOrigin(0.5);
        const title = this.add.text(0, 5, 'PRESTIGE!', {
            fontFamily: 'Courier New, monospace', fontSize: '24px', color: '#fbbf24', fontStyle: 'bold',
        }).setOrigin(0.5);
        const sub = this.add.text(0, 35, `Earned ${points} prestige points!`, {
            fontFamily: 'Courier New, monospace', fontSize: '14px', color: '#94a3b8',
        }).setOrigin(0.5);
        const bonus = this.add.text(0, 55, `Total: ${this.engine.state.player.prestige_points} pts (+${((this.engine.getPrestigeMultiplier() - 1) * 100).toFixed(0)}% income)`, {
            fontFamily: 'Courier New, monospace', fontSize: '11px', color: '#a78bfa',
        }).setOrigin(0.5);

        container.add([bg, icon, title, sub, bonus]);
        container.setAlpha(0).setScale(0.3);

        this.tweens.add({
            targets: container,
            alpha: 1, scaleX: 1, scaleY: 1, duration: 500, ease: 'Back.easeOut',
            onComplete: () => {
                this.tweens.add({
                    targets: container, alpha: 0, delay: 3000, duration: 800,
                    onComplete: () => container.destroy(),
                });
            },
        });
    }

    private showStats(): void {
        const { width, height } = this.scale;
        const state = this.engine.state;
        const breakdown = this.economySystem.getIncomeBreakdown(state);

        const lines = [
            '📊 GAME STATISTICS',
            '',
            `Money: $${this.formatMoney(state.player.money)}`,
            `Lifetime Earned: $${this.formatMoney(state.player.lifetime_earnings)}`,
            `Tier: ${state.player.tier_level} | Prestige: ${state.player.prestige_points} pts`,
            '',
            `GPUs: ${state.gpus.length} (${state.getActiveGPUs().length} active)`,
            `Jobs Running: ${state.jobs.length}`,
            `Utilization: ${(state.getUtilization() * 100).toFixed(1)}%`,
            '',
            `Income: +$${this.formatMoney(breakdown.gross)}/s`,
            `Maintenance: -$${this.formatMoney(breakdown.maintenance)}/s`,
            `Net: ${breakdown.net >= 0 ? '+' : ''}$${this.formatMoney(breakdown.net)}/s`,
            `Multipliers: ×${breakdown.multipliers.income.toFixed(2)} income, ×${breakdown.multipliers.efficiency.toFixed(2)} eff`,
            '',
            `Upgrades: ${state.upgrades.length}`,
            `Play Time: ${Math.floor(state.player.tick_time / 60)}m ${state.player.tick_time % 60}s`,
        ];

        const container = this.add.container(width / 2, height / 2);
        const bg = this.add.rectangle(0, 0, 400, lines.length * 18 + 40, 0x0d0d2b, 0.98).setStrokeStyle(2, 0x3b82f6);
        container.add(bg);

        lines.forEach((line, i) => {
            const y = -((lines.length * 18) / 2) + 15 + i * 18;
            const isHeader = i === 0;
            const text = this.add.text(0, y, line, {
                fontFamily: 'Courier New, monospace',
                fontSize: isHeader ? '14px' : '11px',
                color: isHeader ? '#3b82f6' : '#94a3b8',
                fontStyle: isHeader ? 'bold' : 'normal',
            }).setOrigin(0.5);
            container.add(text);
        });

        container.setAlpha(0);
        const closeBg = this.add.rectangle(0, 0, 400, lines.length * 18 + 40, 0x000000, 0.01)
            .setInteractive({ useHandCursor: true });
        closeBg.on('pointerdown', () => {
            this.tweens.add({
                targets: container, alpha: 0, duration: 200, onComplete: () => container.destroy(),
            });
        });
        container.add(closeBg);

        this.tweens.add({ targets: container, alpha: 1, duration: 300 });
    }

    // =================== UTILITY ===================
    private formatMoney(value: number): string {
        if (value >= 1_000_000_000) return (value / 1_000_000_000).toFixed(2) + 'B';
        if (value >= 1_000_000) return (value / 1_000_000).toFixed(2) + 'M';
        if (value >= 10_000) return (value / 1_000).toFixed(2) + 'K';
        return value.toFixed(2);
    }

    private flashAutosave(): void {
        this.autosaveIndicator.setText('💾 Saved');
        this.autosaveIndicator.setAlpha(1);
        this.tweens.add({ targets: this.autosaveIndicator, alpha: 0, duration: 1500, delay: 500 });
    }

    private showEventBanner(event: IGameEvent): void {
        this.eventBannerText.setText(event.title);
        this.tweens.add({ targets: this.eventBanner, y: 100, duration: 400, ease: 'Back.easeOut' });
    }

    private hideEventBanner(): void {
        if (this.engine.state.activeEvents.length === 0) {
            this.tweens.add({ targets: this.eventBanner, y: -50, duration: 300, ease: 'Cubic.easeIn' });
        }
    }

    private showOfflineEarnings(earnings: number): void {
        if (earnings <= 0) return;
        const { width, height } = this.scale;
        const text = this.add
            .text(width / 2, height / 2, `💰 Offline Earnings: $${this.formatMoney(earnings)}`, {
                fontFamily: 'Courier New, monospace', fontSize: '20px', color: '#fbbf24',
                backgroundColor: '#0d0d2b', padding: { x: 20, y: 10 },
            })
            .setOrigin(0.5)
            .setAlpha(0);

        this.tweens.add({
            targets: text, alpha: 1, y: height / 2 - 20, duration: 500, ease: 'Cubic.easeOut',
            onComplete: () => {
                this.tweens.add({
                    targets: text, alpha: 0, delay: 2500, duration: 800, onComplete: () => text.destroy(),
                });
            },
        });
    }
}
