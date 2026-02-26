export class SoundSystem {
    private ctx: AudioContext | null = null;
    private enabled = true;
    private volume = 0.5;

    constructor() {
        // AudioContext is created lazily on first interaction to comply with browser policies
    }

    public init(): void {
        if (!this.ctx) {
            this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
        }
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
    }

    public toggleMute(): boolean {
        this.enabled = !this.enabled;
        return this.enabled;
    }

    private playTone(frequency: number, type: OscillatorType, duration: number, volMultiplier: number = 1.0): void {
        if (!this.enabled || !this.ctx) return;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(frequency, this.ctx.currentTime);

        const v = this.volume * volMultiplier;
        gain.gain.setValueAtTime(v, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + duration);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start();
        osc.stop(this.ctx.currentTime + duration);
    }

    public playClick(): void {
        this.playTone(600, 'sine', 0.1, 0.4);
    }

    public playBuy(): void {
        if (!this.enabled || !this.ctx) return;
        this.playTone(800, 'square', 0.1, 0.3);
        setTimeout(() => this.playTone(1200, 'square', 0.15, 0.3), 100);
    }

    public playError(): void {
        this.playTone(150, 'sawtooth', 0.2, 0.5);
    }

    public playAssignJob(): void {
        this.playTone(400, 'sine', 0.1, 0.4);
        setTimeout(() => this.playTone(600, 'sine', 0.1, 0.4), 80);
    }

    public playUpgrade(): void {
        if (!this.enabled || !this.ctx) return;
        this.playTone(400, 'sine', 0.1, 0.3);
        setTimeout(() => this.playTone(600, 'sine', 0.1, 0.3), 100);
        setTimeout(() => this.playTone(800, 'sine', 0.2, 0.3), 200);
    }

    public playCrash(): void {
        if (!this.enabled || !this.ctx) return;
        this.playTone(100, 'sawtooth', 0.5, 0.8);
    }

    public playTierUp(): void {
        if (!this.enabled || !this.ctx) return;
        const freqs = [300, 400, 500, 600, 800];
        freqs.forEach((f, i) => {
            setTimeout(() => this.playTone(f, 'square', 0.2, 0.3), i * 150);
        });
    }

    public playPrestige(): void {
        if (!this.enabled || !this.ctx) return;
        const freqs = [500, 700, 900, 1200, 1500, 2000];
        freqs.forEach((f, i) => {
            setTimeout(() => this.playTone(f, 'sine', 0.3, 0.4), i * 100);
        });
    }
}
