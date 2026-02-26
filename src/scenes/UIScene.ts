import Phaser from 'phaser';
import { SimulationEngine } from '../core/SimulationEngine';
import { GPUSystem } from '../systems/GPUSystem';
import { JobSystem, JOB_CATALOG } from '../systems/JobSystem';
import { EconomySystem } from '../systems/EconomySystem';
import { UpgradeSystem, UPGRADE_CATALOG } from '../systems/UpgradeSystem';
import { IGPUModel, IGameEvent, IJobTemplate } from '../types';

const FONT = 'Courier New, monospace';
const HUD_HEIGHT = 85;
const BAR_HEIGHT = 55;

export class UIScene extends Phaser.Scene {
    private engine!: SimulationEngine;
    private gpuSystem!: GPUSystem;
    private jobSystem!: JobSystem;
    private economySystem = new EconomySystem();
    private upgradeSystem = new UpgradeSystem();

    // HUD
    private moneyText!: Phaser.GameObjects.Text;
    private incomeText!: Phaser.GameObjects.Text;
    private tierText!: Phaser.GameObjects.Text;
    private gpuCountText!: Phaser.GameObjects.Text;
    private utilText!: Phaser.GameObjects.Text;
    private earningsText!: Phaser.GameObjects.Text;
    private prestigeText!: Phaser.GameObjects.Text;
    private autosaveIndicator!: Phaser.GameObjects.Text;

    // Event banner
    private eventBanner!: Phaser.GameObjects.Container;
    private eventBannerBg!: Phaser.GameObjects.Rectangle;
    private eventBannerText!: Phaser.GameObjects.Text;

    // Overlay & active panel
    private overlay!: Phaser.GameObjects.Rectangle;
    private activePanel: Phaser.GameObjects.Container | null = null;
    private activePanelName: string = '';

    // Job selector state
    private jobSelectorGpuId = -1;

    constructor() {
        super({ key: 'UIScene' });
    }

    create(): void {
        this.engine = this.registry.get('engine') as SimulationEngine;
        this.gpuSystem = this.registry.get('gpuSystem') as GPUSystem;
        this.jobSystem = this.registry.get('jobSystem') as JobSystem;
        const { width, height } = this.scale;

        // ===== OVERLAY (click-to-close backdrop for panels) =====
        this.overlay = this.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0)
            .setInteractive()
            .setDepth(90)
            .setVisible(false);
        this.overlay.on('pointerdown', () => this.closeActivePanel());

        // ===== TOP HUD =====
        this.createHUD();

        // ===== EVENT BANNER =====
        this.createEventBanner();

        // ===== BOTTOM BAR =====
        this.createBottomBar();

        // ===== LISTENERS =====
        this.engine.eventBus.on('tick', () => this.updateHUD());
        this.engine.eventBus.on('autosaved', () => this.flashAutosave());
        this.engine.eventBus.on('event-triggered', (e: IGameEvent) => this.showEventBanner(e));
        this.engine.eventBus.on('event-expired', () => this.hideEventBanner());
        this.engine.eventBus.on('offline-earnings', (e: number) => this.showNotification(`💰 Offline Earnings: $${this.fmt(e)}`, '#fbbf24'));
        this.engine.eventBus.on('tier-up', (d: { from: number; to: number }) => this.showTierUp(d));
        this.engine.eventBus.on('gpu-crashed', () => this.showNotification('⚠ GPU CRASHED — Click it to repair!', '#ef4444'));
        this.engine.eventBus.on('show-job-selector', (id: number) => this.openJobSelector(id));
    }

    // ═══════════════════════════ HUD ═══════════════════════════
    private createHUD(): void {
        const { width } = this.scale;
        // Background
        this.add.rectangle(width / 2, 0, width, HUD_HEIGHT, 0x080820, 0.97).setOrigin(0.5, 0).setDepth(80);
        // Gradient line
        const g = this.add.graphics().setDepth(80);
        g.fillGradientStyle(0x6366f1, 0x00ff88, 0x6366f1, 0x00ff88, 1, 1, 1, 1);
        g.fillRect(0, HUD_HEIGHT - 2, width, 2);

        // Left section
        this.add.text(16, 8, '⚡ GPU TYCOON', {
            fontFamily: FONT, fontSize: '14px', color: '#00ff88', fontStyle: 'bold',
        }).setDepth(81);

        this.moneyText = this.add.text(16, 28, '$500.00', {
            fontFamily: FONT, fontSize: '22px', color: '#fbbf24', fontStyle: 'bold',
        }).setDepth(81);

        this.incomeText = this.add.text(16, 55, '+$0.00/s', {
            fontFamily: FONT, fontSize: '11px', color: '#22c55e',
        }).setDepth(81);

        this.prestigeText = this.add.text(16, 70, '', {
            fontFamily: FONT, fontSize: '10px', color: '#a78bfa',
        }).setDepth(81);

        // Center section
        this.earningsText = this.add.text(width / 2, 55, '', {
            fontFamily: FONT, fontSize: '10px', color: '#475569',
        }).setOrigin(0.5, 0).setDepth(81);

        // Right section
        this.tierText = this.add.text(width - 16, 8, 'TIER 1', {
            fontFamily: FONT, fontSize: '16px', color: '#6366f1', fontStyle: 'bold',
        }).setOrigin(1, 0).setDepth(81);

        this.gpuCountText = this.add.text(width - 16, 30, 'GPUs: 0/4', {
            fontFamily: FONT, fontSize: '11px', color: '#94a3b8',
        }).setOrigin(1, 0).setDepth(81);

        this.utilText = this.add.text(width - 16, 46, 'Util: 0.0%', {
            fontFamily: FONT, fontSize: '11px', color: '#94a3b8',
        }).setOrigin(1, 0).setDepth(81);

        this.autosaveIndicator = this.add.text(width - 16, 66, '', {
            fontFamily: FONT, fontSize: '9px', color: '#22c55e',
        }).setOrigin(1, 0).setAlpha(0).setDepth(81);
    }

    // ═══════════════════════════ EVENT BANNER ═══════════════════════════
    private createEventBanner(): void {
        const { width } = this.scale;
        this.eventBanner = this.add.container(width / 2, HUD_HEIGHT - 20).setDepth(85).setAlpha(0);
        this.eventBannerBg = this.add.rectangle(0, 0, 420, 28, 0x1e1b4b, 0.92).setStrokeStyle(1, 0x6366f1);
        this.eventBannerText = this.add.text(0, 0, '', {
            fontFamily: FONT, fontSize: '11px', color: '#fbbf24',
        }).setOrigin(0.5);
        this.eventBanner.add([this.eventBannerBg, this.eventBannerText]);
    }

    // ═══════════════════════════ BOTTOM BAR ═══════════════════════════
    private createBottomBar(): void {
        const { width, height } = this.scale;
        const barY = height - BAR_HEIGHT;

        this.add.rectangle(width / 2, barY, width, BAR_HEIGHT, 0x080820, 0.97).setOrigin(0.5, 0).setDepth(80);
        const g = this.add.graphics().setDepth(80);
        g.fillGradientStyle(0x00ff88, 0x6366f1, 0x00ff88, 0x6366f1, 1, 1, 1, 1);
        g.fillRect(0, barY, width, 2);

        const buttons = [
            { label: '🛒 SHOP', color: '#00ff88', action: () => this.openShop() },
            { label: '⬆ UPGRADES', color: '#a78bfa', action: () => this.openUpgrades() },
            { label: '📊 STATS', color: '#3b82f6', action: () => this.openStats() },
            { label: '🏆 PRESTIGE', color: '#fbbf24', action: () => this.openPrestige() },
            { label: '🔄 RESET', color: '#ef4444', action: () => { this.engine.reset(); (this.scene.get('GameScene') as any).rebuildGPUCards(); } },
        ];

        const btnWidth = Math.min(120, (width - 20) / buttons.length - 8);
        const totalBtns = buttons.length * (btnWidth + 8) - 8;
        const startX = (width - totalBtns) / 2 + btnWidth / 2;

        buttons.forEach((btn, i) => {
            const x = startX + i * (btnWidth + 8);
            const y = barY + BAR_HEIGHT / 2 + 1;
            this.createBarButton(x, y, btnWidth, btn.label, btn.color, btn.action);
        });
    }

    private createBarButton(x: number, y: number, w: number, label: string, color: string, onClick: () => void): void {
        const bg = this.add.rectangle(x, y, w, 32, 0x12122e)
            .setStrokeStyle(1, Phaser.Display.Color.HexStringToColor(color).color)
            .setInteractive({ useHandCursor: true })
            .setDepth(81);

        const text = this.add.text(x, y, label, {
            fontFamily: FONT, fontSize: '10px', color, fontStyle: 'bold',
        }).setOrigin(0.5).setDepth(81);

        bg.on('pointerover', () => { bg.setFillStyle(0x222255); text.setScale(1.05); });
        bg.on('pointerout', () => { bg.setFillStyle(0x12122e); text.setScale(1); });
        bg.on('pointerdown', onClick);
    }

    // ═══════════════════════════ PANEL SYSTEM ═══════════════════════════
    // Only ONE panel at a time. Overlay closes it.

    private openPanel(name: string, buildFn: (container: Phaser.GameObjects.Container, pw: number, ph: number) => void): void {
        if (this.activePanelName === name) { this.closeActivePanel(); return; }
        this.closeActivePanel();

        const { width, height } = this.scale;
        const pw = Math.min(460, width - 30);
        const ph = Math.min(height - HUD_HEIGHT - BAR_HEIGHT - 20, 450);
        const cx = width / 2;
        const cy = HUD_HEIGHT + (height - HUD_HEIGHT - BAR_HEIGHT) / 2;

        // Show overlay
        this.overlay.setVisible(true);
        this.tweens.add({ targets: this.overlay, fillAlpha: 0.4, duration: 200 });

        const container = this.add.container(cx, cy).setDepth(100);

        // Panel BG with rounded feel
        const bg = this.add.rectangle(0, 0, pw, ph, 0x0a0a28, 0.98).setStrokeStyle(2, 0x6366f1);
        container.add(bg);

        buildFn(container, pw, ph);

        // Close button
        const closeBtn = this.add.text(pw / 2 - 16, -ph / 2 + 8, '✕', {
            fontFamily: FONT, fontSize: '18px', color: '#ef4444',
        }).setOrigin(0.5, 0).setInteractive({ useHandCursor: true });
        closeBtn.on('pointerdown', () => this.closeActivePanel());
        closeBtn.on('pointerover', () => closeBtn.setColor('#f87171'));
        closeBtn.on('pointerout', () => closeBtn.setColor('#ef4444'));
        container.add(closeBtn);

        // Entrance animation
        container.setAlpha(0).setScale(0.92);
        this.tweens.add({ targets: container, alpha: 1, scaleX: 1, scaleY: 1, duration: 200, ease: 'Cubic.easeOut' });

        this.activePanel = container;
        this.activePanelName = name;
    }

    private closeActivePanel(): void {
        if (!this.activePanel) return;
        const panel = this.activePanel;
        this.activePanel = null;
        this.activePanelName = '';

        this.tweens.add({
            targets: panel, alpha: 0, scaleX: 0.95, scaleY: 0.95, duration: 150,
            onComplete: () => panel.destroy(),
        });
        this.tweens.add({ targets: this.overlay, fillAlpha: 0, duration: 150, onComplete: () => this.overlay.setVisible(false) });
    }

    // ═══════════════════════════ GPU SHOP ═══════════════════════════
    private openShop(): void {
        this.openPanel('shop', (c, pw, ph) => {
            c.add(this.add.text(0, -ph / 2 + 18, '🛒 GPU SHOP', {
                fontFamily: FONT, fontSize: '16px', color: '#00ff88', fontStyle: 'bold',
            }).setOrigin(0.5));

            const models = this.gpuSystem.getAvailableModels(this.engine.state.player.tier_level);
            const maxSlots = this.engine.getMaxGPUSlots();
            const current = this.engine.state.gpus.length;

            c.add(this.add.text(0, -ph / 2 + 40, `Slots: ${current}/${maxSlots}`, {
                fontFamily: FONT, fontSize: '10px', color: current >= maxSlots ? '#ef4444' : '#64748b',
            }).setOrigin(0.5));

            const startY = -ph / 2 + 60;
            const itemH = 44;
            models.forEach((model, i) => {
                const y = startY + i * itemH;
                if (y + itemH / 2 > ph / 2 - 10) return; // don't draw outside panel

                const canAfford = this.engine.state.player.money >= model.purchase_cost && current < maxSlots;
                const itemBg = this.add.rectangle(0, y, pw - 30, itemH - 4, canAfford ? 0x111138 : 0x0c0c20)
                    .setStrokeStyle(1, canAfford ? 0x1e3a5f : 0x151530)
                    .setInteractive({ useHandCursor: canAfford });

                c.add(itemBg);
                c.add(this.add.text(-pw / 2 + 28, y - 8, model.model_name, {
                    fontFamily: FONT, fontSize: '12px', color: canAfford ? '#e2e8f0' : '#3b3b5c', fontStyle: 'bold',
                }).setOrigin(0, 0.5));
                c.add(this.add.text(-pw / 2 + 28, y + 8, `VRAM:${model.vram}GB | CP:${model.compute_power} | T${model.tier}`, {
                    fontFamily: FONT, fontSize: '9px', color: canAfford ? '#64748b' : '#2a2a44',
                }).setOrigin(0, 0.5));
                c.add(this.add.text(pw / 2 - 28, y, `$${model.purchase_cost.toLocaleString()}`, {
                    fontFamily: FONT, fontSize: '12px', color: canAfford ? '#fbbf24' : '#3b3b5c', fontStyle: 'bold',
                }).setOrigin(1, 0.5));

                if (canAfford) {
                    itemBg.on('pointerover', () => itemBg.setFillStyle(0x1a1a50));
                    itemBg.on('pointerout', () => itemBg.setFillStyle(0x111138));
                    itemBg.on('pointerdown', () => {
                        const gpu = this.gpuSystem.buyGPU(this.engine.state, model.key);
                        if (gpu) {
                            const avail = this.jobSystem.getAvailableJobs(this.engine.state.player.tier_level);
                            for (const jt of avail) {
                                if (jt.compute_usage <= gpu.compute_power && jt.vram_usage <= gpu.vram) {
                                    this.jobSystem.assignJob(this.engine.state, gpu.id, jt.key);
                                    break;
                                }
                            }
                            this.engine.eventBus.emit('gpu-added', gpu);
                            this.showNotification(`🛒 Purchased ${gpu.model_name}!`, '#00ff88');
                            this.closeActivePanel();
                            this.openShop(); // refresh
                        }
                    });
                }
            });
        });
    }

    // ═══════════════════════════ UPGRADES ═══════════════════════════
    private openUpgrades(): void {
        this.openPanel('upgrades', (c, pw, ph) => {
            c.add(this.add.text(0, -ph / 2 + 18, '⬆ UPGRADES', {
                fontFamily: FONT, fontSize: '16px', color: '#a78bfa', fontStyle: 'bold',
            }).setOrigin(0.5));

            const upgrades = this.upgradeSystem.getAvailableUpgrades(this.engine.state.player.tier_level);
            const startY = -ph / 2 + 48;
            const itemH = 46;

            upgrades.forEach((def, i) => {
                const y = startY + i * itemH;
                if (y + itemH / 2 > ph / 2 - 10) return;

                const lvl = this.upgradeSystem.getUpgradeLevel(this.engine.state, def.key);
                const cost = this.upgradeSystem.getUpgradeCost(def, lvl);
                const maxed = lvl >= def.maxLevel;
                const canAfford = !maxed && this.engine.state.player.money >= cost;

                const itemBg = this.add.rectangle(0, y, pw - 30, itemH - 4, canAfford ? 0x111138 : 0x0c0c20)
                    .setStrokeStyle(1, canAfford ? 0x4c1d95 : 0x151530)
                    .setInteractive({ useHandCursor: canAfford });
                c.add(itemBg);

                c.add(this.add.text(-pw / 2 + 28, y - 10, `${def.icon} ${def.name}`, {
                    fontFamily: FONT, fontSize: '11px', color: canAfford ? '#e2e8f0' : maxed ? '#22c55e' : '#3b3b5c', fontStyle: 'bold',
                }).setOrigin(0, 0.5));

                const lvlStr = maxed ? '✓MAX' : `Lv${lvl}/${def.maxLevel}`;
                c.add(this.add.text(-pw / 2 + 28, y + 6, `${def.description}`, {
                    fontFamily: FONT, fontSize: '8px', color: '#475569',
                }).setOrigin(0, 0.5));
                c.add(this.add.text(-pw / 2 + 28, y + 18, lvlStr, {
                    fontFamily: FONT, fontSize: '8px', color: maxed ? '#22c55e' : '#64748b',
                }).setOrigin(0, 0.5));

                const priceStr = maxed ? '✓' : `$${cost.toLocaleString()}`;
                c.add(this.add.text(pw / 2 - 28, y, priceStr, {
                    fontFamily: FONT, fontSize: '12px', color: maxed ? '#22c55e' : canAfford ? '#fbbf24' : '#3b3b5c', fontStyle: 'bold',
                }).setOrigin(1, 0.5));

                if (canAfford) {
                    itemBg.on('pointerover', () => itemBg.setFillStyle(0x1a1a50));
                    itemBg.on('pointerout', () => itemBg.setFillStyle(0x111138));
                    itemBg.on('pointerdown', () => {
                        if (this.upgradeSystem.buyUpgrade(this.engine.state, def.key)) {
                            this.showNotification(`⬆ ${def.name} upgraded!`, '#a78bfa');
                            this.closeActivePanel();
                            this.openUpgrades(); // refresh
                        }
                    });
                }
            });
        });
    }

    // ═══════════════════════════ JOB SELECTOR ═══════════════════════════
    private openJobSelector(gpuId: number): void {
        this.jobSelectorGpuId = gpuId;
        this.openPanel('jobs', (c, pw, ph) => {
            const gpu = this.engine.state.getGPUById(gpuId);
            if (!gpu) return;

            c.add(this.add.text(0, -ph / 2 + 18, `📋 ASSIGN JOB — ${gpu.model_name}`, {
                fontFamily: FONT, fontSize: '14px', color: '#3b82f6', fontStyle: 'bold',
            }).setOrigin(0.5));

            const availV = this.engine.state.getAvailableVRAMForGPU(gpuId);
            const availC = this.engine.state.getAvailableComputeForGPU(gpuId);
            c.add(this.add.text(0, -ph / 2 + 38, `Free: ${availV}GB VRAM | ${availC} CP`, {
                fontFamily: FONT, fontSize: '10px', color: '#475569',
            }).setOrigin(0.5));

            const jobs = this.jobSystem.getAvailableJobs(this.engine.state.player.tier_level);
            const startY = -ph / 2 + 58;
            const itemH = 38;

            jobs.forEach((jt, i) => {
                const y = startY + i * itemH;
                if (y + itemH / 2 > ph / 2 - 10) return;

                const fits = jt.vram_usage <= availV && jt.compute_usage <= availC;
                const itemBg = this.add.rectangle(0, y, pw - 30, itemH - 4, fits ? 0x111138 : 0x0c0c20)
                    .setStrokeStyle(1, fits ? 0x1e40af : 0x151530)
                    .setInteractive({ useHandCursor: fits });
                c.add(itemBg);

                c.add(this.add.text(-pw / 2 + 28, y - 6, jt.job_type, {
                    fontFamily: FONT, fontSize: '11px', color: fits ? '#e2e8f0' : '#3b3b5c', fontStyle: 'bold',
                }).setOrigin(0, 0.5));
                c.add(this.add.text(-pw / 2 + 28, y + 8, `V:${jt.vram_usage}GB CP:${jt.compute_usage}`, {
                    fontFamily: FONT, fontSize: '8px', color: fits ? '#475569' : '#2a2a44',
                }).setOrigin(0, 0.5));
                c.add(this.add.text(pw / 2 - 28, y, `+$${jt.income_per_tick}/s`, {
                    fontFamily: FONT, fontSize: '11px', color: fits ? '#22c55e' : '#2a2a44', fontStyle: 'bold',
                }).setOrigin(1, 0.5));

                if (fits) {
                    itemBg.on('pointerover', () => itemBg.setFillStyle(0x1a1a50));
                    itemBg.on('pointerout', () => itemBg.setFillStyle(0x111138));
                    itemBg.on('pointerdown', () => {
                        const job = this.jobSystem.assignJob(this.engine.state, gpuId, jt.key);
                        if (job) {
                            this.showNotification(`📋 ${job.job_type} assigned!`, '#3b82f6');
                            this.closeActivePanel();
                        }
                    });
                }
            });
        });
    }

    // ═══════════════════════════ PRESTIGE ═══════════════════════════
    private openPrestige(): void {
        this.openPanel('prestige', (c, pw, ph) => {
            c.add(this.add.text(0, -ph / 2 + 18, '🏆 PRESTIGE', {
                fontFamily: FONT, fontSize: '16px', color: '#fbbf24', fontStyle: 'bold',
            }).setOrigin(0.5));

            const s = this.engine.state;
            const lifetime = s.player.lifetime_earnings;
            const pts = s.player.prestige_points;
            const mult = this.engine.getPrestigeMultiplier();
            const canPrestige = lifetime >= 100_000;
            const toEarn = canPrestige ? Math.floor(Math.sqrt(lifetime / 10000)) : 0;

            const lines: [string, string][] = [
                ['Prestige Points:', `${pts}`],
                ['Income Boost:', `+${((mult - 1) * 100).toFixed(0)}% (5% per pt)`],
                ['', ''],
                ['Lifetime Earned:', `$${this.fmt(lifetime)}`],
                ['Requirement:', '$100K lifetime'],
                ['', ''],
                canPrestige
                    ? ['You can prestige for:', `${toEarn} points!`]
                    : ['Need more:', `$${this.fmt(Math.max(0, 100_000 - lifetime))}`],
            ];

            lines.forEach(([label, value], i) => {
                const y = -ph / 2 + 55 + i * 22;
                if (label) {
                    c.add(this.add.text(-pw / 4, y, label, {
                        fontFamily: FONT, fontSize: '11px', color: '#94a3b8',
                    }).setOrigin(0, 0.5));
                    c.add(this.add.text(pw / 4, y, value, {
                        fontFamily: FONT, fontSize: '11px', color: '#e2e8f0', fontStyle: 'bold',
                    }).setOrigin(1, 0.5));
                }
            });

            // Warning text
            c.add(this.add.text(0, ph / 2 - 70, canPrestige ? 'This will reset GPUs, jobs & upgrades!' : '', {
                fontFamily: FONT, fontSize: '9px', color: '#f97316',
            }).setOrigin(0.5));

            if (canPrestige) {
                const btnBg = this.add.rectangle(0, ph / 2 - 40, 200, 34, 0x78350f)
                    .setStrokeStyle(2, 0xfbbf24)
                    .setInteractive({ useHandCursor: true });
                const btnTxt = this.add.text(0, ph / 2 - 40, '🏆 PRESTIGE NOW', {
                    fontFamily: FONT, fontSize: '12px', color: '#fbbf24', fontStyle: 'bold',
                }).setOrigin(0.5);
                btnBg.on('pointerover', () => btnBg.setFillStyle(0x92400e));
                btnBg.on('pointerout', () => btnBg.setFillStyle(0x78350f));
                btnBg.on('pointerdown', () => {
                    const result = this.engine.prestige();
                    if (result) {
                        this.closeActivePanel();
                        (this.scene.get('GameScene') as any).rebuildGPUCards();
                        this.showPrestigeAnim(result.earned);
                        this.engine.start();
                    }
                });
                c.add([btnBg, btnTxt]);

                // Pulsing glow
                this.tweens.add({ targets: btnBg, alpha: { from: 1, to: 0.7 }, duration: 600, yoyo: true, repeat: -1 });
            }
        });
    }

    // ═══════════════════════════ STATS ═══════════════════════════
    private openStats(): void {
        this.openPanel('stats', (c, pw, ph) => {
            c.add(this.add.text(0, -ph / 2 + 18, '📊 STATISTICS', {
                fontFamily: FONT, fontSize: '16px', color: '#3b82f6', fontStyle: 'bold',
            }).setOrigin(0.5));

            const s = this.engine.state;
            const b = this.economySystem.getIncomeBreakdown(s);

            const rows: [string, string, string][] = [
                ['💰', 'Balance', `$${this.fmt(s.player.money)}`],
                ['📈', 'Lifetime Earned', `$${this.fmt(s.player.lifetime_earnings)}`],
                ['🏅', 'Tier', `${s.player.tier_level}`],
                ['★', 'Prestige Points', `${s.player.prestige_points}`],
                ['', '', ''],
                ['🖥️', 'GPUs', `${s.gpus.length} (${s.getActiveGPUs().length} active)`],
                ['📋', 'Jobs Running', `${s.jobs.length}`],
                ['📊', 'Utilization', `${(s.getUtilization() * 100).toFixed(1)}%`],
                ['', '', ''],
                ['💵', 'Gross Income', `+$${this.fmt(b.gross)}/s`],
                ['🔧', 'Maintenance', `-$${this.fmt(b.maintenance)}/s`],
                ['📐', 'Net Income', `${b.net >= 0 ? '+' : ''}$${this.fmt(b.net)}/s`],
                ['', '', ''],
                ['×', 'Income Mult', `×${b.multipliers.income.toFixed(2)}`],
                ['×', 'Efficiency Mult', `×${b.multipliers.efficiency.toFixed(2)}`],
                ['×', 'Prestige Mult', `×${b.multipliers.prestige.toFixed(2)}`],
                ['', '', ''],
                ['⏱', 'Play Time', `${Math.floor(s.player.tick_time / 60)}m ${s.player.tick_time % 60}s`],
                ['⬆', 'Upgrades Owned', `${s.upgrades.length}`],
            ];

            rows.forEach(([icon, label, value], i) => {
                const y = -ph / 2 + 42 + i * 18;
                if (y > ph / 2 - 10) return;
                if (!label) return; // spacer

                c.add(this.add.text(-pw / 2 + 28, y, `${icon} ${label}`, {
                    fontFamily: FONT, fontSize: '10px', color: '#94a3b8',
                }).setOrigin(0, 0.5));
                c.add(this.add.text(pw / 2 - 28, y, value, {
                    fontFamily: FONT, fontSize: '10px', color: '#e2e8f0', fontStyle: 'bold',
                }).setOrigin(1, 0.5));
            });
        });
    }

    // ═══════════════════════════ HUD UPDATE ═══════════════════════════
    private updateHUD(): void {
        const s = this.engine.state;
        const b = this.economySystem.getIncomeBreakdown(s);
        this.moneyText.setText(`$${this.fmt(s.player.money)}`);
        this.incomeText.setText(`${b.net >= 0 ? '+' : ''}$${this.fmt(b.net)}/s`);
        this.incomeText.setColor(b.net >= 0 ? '#22c55e' : '#ef4444');
        this.earningsText.setText(`Earned: $${this.fmt(s.player.lifetime_earnings)}`);
        this.tierText.setText(`TIER ${s.player.tier_level}`);
        const max = this.engine.getMaxGPUSlots();
        this.gpuCountText.setText(`GPUs: ${s.gpus.length}/${max} (${s.getActiveGPUs().length} on)`);
        const u = s.getUtilization() * 100;
        this.utilText.setText(`Util: ${u.toFixed(1)}%`);
        this.utilText.setColor(u > 80 ? '#ef4444' : u > 50 ? '#fbbf24' : '#22c55e');
        const pp = s.player.prestige_points;
        this.prestigeText.setText(pp > 0 ? `★ ${pp}pts (+${((this.engine.getPrestigeMultiplier() - 1) * 100).toFixed(0)}%)` : '');
        if (s.activeEvents.length > 0) {
            const e = s.activeEvents[0];
            this.eventBannerText.setText(`${e.event.title} (${e.remaining_ticks}s)`);
        }
    }

    // ═══════════════════════════ NOTIFICATIONS ═══════════════════════════
    private showNotification(text: string, color: string): void {
        const { width } = this.scale;
        const t = this.add.text(width / 2, HUD_HEIGHT + 12, text, {
            fontFamily: FONT, fontSize: '12px', color,
            backgroundColor: '#0a0a28', padding: { x: 14, y: 6 },
        }).setOrigin(0.5, 0).setAlpha(0).setDepth(200);

        this.tweens.add({
            targets: t, alpha: 1, y: HUD_HEIGHT + 8, duration: 250, ease: 'Cubic.easeOut',
            onComplete: () => {
                this.tweens.add({ targets: t, alpha: 0, y: HUD_HEIGHT + 2, delay: 2000, duration: 500, onComplete: () => t.destroy() });
            },
        });
    }

    private showTierUp(d: { from: number; to: number }): void {
        const names = ['', 'BUDGET', 'CONSUMER', 'PROSUMER', 'DATACENTER', 'EXOTIC'];
        const { width, height } = this.scale;
        const cy = HUD_HEIGHT + (height - HUD_HEIGHT - BAR_HEIGHT) / 2;

        const c = this.add.container(width / 2, cy).setDepth(200);
        c.add(this.add.rectangle(0, 0, 340, 100, 0x1e1b4b, 0.96).setStrokeStyle(2, 0xfbbf24));
        c.add(this.add.text(0, -20, '🎉 TIER UP!', { fontFamily: FONT, fontSize: '20px', color: '#fbbf24', fontStyle: 'bold' }).setOrigin(0.5));
        c.add(this.add.text(0, 10, `TIER ${d.to} — ${names[d.to]} unlocked!`, { fontFamily: FONT, fontSize: '13px', color: '#e2e8f0' }).setOrigin(0.5));
        c.add(this.add.text(0, 30, 'New GPUs, jobs & upgrades available!', { fontFamily: FONT, fontSize: '10px', color: '#94a3b8' }).setOrigin(0.5));

        c.setAlpha(0).setScale(0.5);
        this.tweens.add({
            targets: c, alpha: 1, scaleX: 1, scaleY: 1, duration: 400, ease: 'Back.easeOut',
            onComplete: () => { this.tweens.add({ targets: c, alpha: 0, delay: 3000, duration: 600, onComplete: () => c.destroy() }); },
        });
    }

    private showPrestigeAnim(points: number): void {
        const { width, height } = this.scale;
        const cy = HUD_HEIGHT + (height - HUD_HEIGHT - BAR_HEIGHT) / 2;

        const c = this.add.container(width / 2, cy).setDepth(200);
        c.add(this.add.rectangle(0, 0, 380, 130, 0x1e1b4b, 0.98).setStrokeStyle(2, 0xfbbf24));
        c.add(this.add.text(0, -30, '🏆', { fontSize: '36px' }).setOrigin(0.5));
        c.add(this.add.text(0, 10, 'PRESTIGE!', { fontFamily: FONT, fontSize: '22px', color: '#fbbf24', fontStyle: 'bold' }).setOrigin(0.5));
        c.add(this.add.text(0, 35, `+${points} prestige points earned!`, { fontFamily: FONT, fontSize: '12px', color: '#94a3b8' }).setOrigin(0.5));

        c.setAlpha(0).setScale(0.3);
        this.tweens.add({
            targets: c, alpha: 1, scaleX: 1, scaleY: 1, duration: 500, ease: 'Back.easeOut',
            onComplete: () => { this.tweens.add({ targets: c, alpha: 0, delay: 3000, duration: 800, onComplete: () => c.destroy() }); },
        });
    }

    private showEventBanner(event: IGameEvent): void {
        this.eventBannerText.setText(`${event.title}`);
        this.eventBanner.setAlpha(0);
        this.tweens.add({ targets: this.eventBanner, alpha: 1, y: HUD_HEIGHT + 16, duration: 300, ease: 'Back.easeOut' });
    }

    private hideEventBanner(): void {
        if (this.engine.state.activeEvents.length === 0) {
            this.tweens.add({ targets: this.eventBanner, alpha: 0, y: HUD_HEIGHT - 20, duration: 200 });
        }
    }

    private flashAutosave(): void {
        this.autosaveIndicator.setText('💾 Saved');
        this.autosaveIndicator.setAlpha(1);
        this.tweens.add({ targets: this.autosaveIndicator, alpha: 0, duration: 1200, delay: 400 });
    }

    private fmt(v: number): string {
        if (v >= 1e12) return (v / 1e12).toFixed(2) + 'T';
        if (v >= 1e9) return (v / 1e9).toFixed(2) + 'B';
        if (v >= 1e6) return (v / 1e6).toFixed(2) + 'M';
        if (v >= 1e4) return (v / 1e3).toFixed(2) + 'K';
        return v.toFixed(2);
    }
}
