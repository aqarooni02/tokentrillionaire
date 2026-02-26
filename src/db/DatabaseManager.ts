import type { Database } from 'sql.js';
import { IGameState, IPlayerState, IGPU, IJob, IUpgrade } from '../types';

const DB_STORAGE_KEY = 'gpu_tycoon_db';

export class DatabaseManager {
    private db: Database | null = null;

    async init(): Promise<void> {
        console.log('[DB] Starting sql.js initialization...');

        // Dynamic import — handle CJS/ESM interop for sql.js
        const sqlModule = await import('sql.js');
        const initFn = typeof sqlModule === 'function'
            ? sqlModule
            : typeof (sqlModule as any).default === 'function'
                ? (sqlModule as any).default
                : (sqlModule as any).initSqlJs || (sqlModule as any).default?.default;

        if (typeof initFn !== 'function') {
            console.error('[DB] sql.js module shape:', Object.keys(sqlModule), typeof sqlModule);
            throw new Error('Could not find initSqlJs function in sql.js module');
        }

        const SQL = await initFn({
            locateFile: () => '/sql-wasm.wasm',
        });

        console.log('[DB] sql.js loaded, creating database...');

        // Try to restore from localStorage
        const saved = localStorage.getItem(DB_STORAGE_KEY);
        if (saved) {
            try {
                const binaryString = atob(saved);
                const buf = new Uint8Array(binaryString.length);
                for (let i = 0; i < binaryString.length; i++) {
                    buf[i] = binaryString.charCodeAt(i);
                }
                this.db = new SQL.Database(buf);
                console.log('[DB] Restored database from localStorage');
            } catch (e) {
                console.warn('[DB] Failed to restore, creating new database', e);
                this.db = new SQL.Database();
            }
        } else {
            this.db = new SQL.Database();
            console.log('[DB] Created new database');
        }

        this.initTables();
    }

    private initTables(): void {
        if (!this.db) return;

        this.db.run(`
      CREATE TABLE IF NOT EXISTS player_state (
        id INTEGER PRIMARY KEY DEFAULT 1,
        money REAL DEFAULT 500,
        lifetime_earnings REAL DEFAULT 0,
        tier_level INTEGER DEFAULT 1,
        tick_time INTEGER DEFAULT 0,
        prestige_points INTEGER DEFAULT 0,
        last_tick_timestamp INTEGER DEFAULT 0
      );
    `);

        this.db.run(`
      CREATE TABLE IF NOT EXISTS gpus (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        model_name TEXT NOT NULL,
        vram INTEGER NOT NULL,
        compute_power REAL NOT NULL,
        heat_efficiency REAL NOT NULL,
        reliability REAL NOT NULL,
        purchase_cost REAL NOT NULL,
        is_active INTEGER DEFAULT 1,
        current_heat REAL DEFAULT 0,
        current_load REAL DEFAULT 0
      );
    `);

        this.db.run(`
      CREATE TABLE IF NOT EXISTS jobs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        job_type TEXT NOT NULL,
        vram_usage INTEGER NOT NULL,
        compute_usage REAL NOT NULL,
        income_per_tick REAL NOT NULL,
        assigned_gpu_id INTEGER NOT NULL,
        FOREIGN KEY (assigned_gpu_id) REFERENCES gpus(id)
      );
    `);

        this.db.run(`
      CREATE TABLE IF NOT EXISTS upgrades (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        upgrade_key TEXT NOT NULL UNIQUE,
        level INTEGER DEFAULT 1,
        multiplier_value REAL DEFAULT 1.0
      );
    `);

        // Ensure player_state row exists
        const result = this.db.exec('SELECT COUNT(*) as cnt FROM player_state');
        if (result.length > 0 && result[0].values[0][0] === 0) {
            this.db.run('INSERT INTO player_state (id) VALUES (1)');
        }

        console.log('[DB] Tables initialized');
    }

    loadGameState(): IGameState {
        if (!this.db) throw new Error('Database not initialized');

        const playerResult = this.db.exec('SELECT * FROM player_state WHERE id = 1');
        const playerRow = playerResult[0]?.values[0];
        const player: IPlayerState = playerRow
            ? {
                id: playerRow[0] as number,
                money: playerRow[1] as number,
                lifetime_earnings: playerRow[2] as number,
                tier_level: playerRow[3] as number,
                tick_time: playerRow[4] as number,
                prestige_points: playerRow[5] as number,
                last_tick_timestamp: playerRow[6] as number,
            }
            : {
                id: 1,
                money: 500,
                lifetime_earnings: 0,
                tier_level: 1,
                tick_time: 0,
                prestige_points: 0,
                last_tick_timestamp: Date.now(),
            };

        const gpuResult = this.db.exec('SELECT * FROM gpus');
        const gpus: IGPU[] = (gpuResult[0]?.values || []).map((row) => ({
            id: row[0] as number,
            model_name: row[1] as string,
            vram: row[2] as number,
            compute_power: row[3] as number,
            heat_efficiency: row[4] as number,
            reliability: row[5] as number,
            purchase_cost: row[6] as number,
            is_active: row[7] as number,
            current_heat: row[8] as number,
            current_load: row[9] as number,
        }));

        const jobResult = this.db.exec('SELECT * FROM jobs');
        const jobs: IJob[] = (jobResult[0]?.values || []).map((row) => ({
            id: row[0] as number,
            job_type: row[1] as string,
            vram_usage: row[2] as number,
            compute_usage: row[3] as number,
            income_per_tick: row[4] as number,
            assigned_gpu_id: row[5] as number,
        }));

        const upgradeResult = this.db.exec('SELECT * FROM upgrades');
        const upgrades: IUpgrade[] = (upgradeResult[0]?.values || []).map((row) => ({
            id: row[0] as number,
            upgrade_key: row[1] as string,
            level: row[2] as number,
            multiplier_value: row[3] as number,
        }));

        return { player, gpus, jobs, upgrades };
    }

    saveGameState(state: IGameState): void {
        if (!this.db) throw new Error('Database not initialized');

        this.db.run(
            `UPDATE player_state SET
        money = ?, lifetime_earnings = ?, tier_level = ?,
        tick_time = ?, prestige_points = ?, last_tick_timestamp = ?
      WHERE id = 1`,
            [
                state.player.money,
                state.player.lifetime_earnings,
                state.player.tier_level,
                state.player.tick_time,
                state.player.prestige_points,
                state.player.last_tick_timestamp,
            ]
        );

        this.db.run('DELETE FROM gpus');
        for (const gpu of state.gpus) {
            this.db.run(
                `INSERT INTO gpus (id, model_name, vram, compute_power, heat_efficiency, reliability, purchase_cost, is_active, current_heat, current_load)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [gpu.id, gpu.model_name, gpu.vram, gpu.compute_power, gpu.heat_efficiency, gpu.reliability, gpu.purchase_cost, gpu.is_active, gpu.current_heat, gpu.current_load]
            );
        }

        this.db.run('DELETE FROM jobs');
        for (const job of state.jobs) {
            this.db.run(
                `INSERT INTO jobs (id, job_type, vram_usage, compute_usage, income_per_tick, assigned_gpu_id)
         VALUES (?, ?, ?, ?, ?, ?)`,
                [job.id, job.job_type, job.vram_usage, job.compute_usage, job.income_per_tick, job.assigned_gpu_id]
            );
        }

        this.db.run('DELETE FROM upgrades');
        for (const upgrade of state.upgrades) {
            this.db.run(
                `INSERT INTO upgrades (id, upgrade_key, level, multiplier_value)
         VALUES (?, ?, ?, ?)`,
                [upgrade.id, upgrade.upgrade_key, upgrade.level, upgrade.multiplier_value]
            );
        }

        this.persist();
    }

    resetGameState(): void {
        if (!this.db) return;
        this.db.run('DELETE FROM jobs');
        this.db.run('DELETE FROM gpus');
        this.db.run('DELETE FROM upgrades');
        this.db.run('DELETE FROM player_state');
        this.db.run('INSERT INTO player_state (id) VALUES (1)');
        this.persist();
        console.log('[DB] Game state reset');
    }

    insertGPU(gpu: Omit<IGPU, 'id'>): number {
        if (!this.db) throw new Error('Database not initialized');
        this.db.run(
            `INSERT INTO gpus (model_name, vram, compute_power, heat_efficiency, reliability, purchase_cost, is_active, current_heat, current_load)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [gpu.model_name, gpu.vram, gpu.compute_power, gpu.heat_efficiency, gpu.reliability, gpu.purchase_cost, gpu.is_active, gpu.current_heat, gpu.current_load]
        );
        const result = this.db.exec('SELECT last_insert_rowid()');
        this.persist();
        return result[0].values[0][0] as number;
    }

    insertJob(job: Omit<IJob, 'id'>): number {
        if (!this.db) throw new Error('Database not initialized');
        this.db.run(
            `INSERT INTO jobs (job_type, vram_usage, compute_usage, income_per_tick, assigned_gpu_id)
       VALUES (?, ?, ?, ?, ?)`,
            [job.job_type, job.vram_usage, job.compute_usage, job.income_per_tick, job.assigned_gpu_id]
        );
        const result = this.db.exec('SELECT last_insert_rowid()');
        this.persist();
        return result[0].values[0][0] as number;
    }

    deleteGPU(id: number): void {
        if (!this.db) return;
        this.db.run('DELETE FROM jobs WHERE assigned_gpu_id = ?', [id]);
        this.db.run('DELETE FROM gpus WHERE id = ?', [id]);
        this.persist();
    }

    deleteJob(id: number): void {
        if (!this.db) return;
        this.db.run('DELETE FROM jobs WHERE id = ?', [id]);
        this.persist();
    }

    persist(): void {
        if (!this.db) return;
        try {
            const data = this.db.export();
            let binary = '';
            const chunkSize = 8192;
            for (let i = 0; i < data.length; i += chunkSize) {
                const chunk = data.subarray(i, Math.min(i + chunkSize, data.length));
                binary += String.fromCharCode.apply(null, Array.from(chunk));
            }
            const base64 = btoa(binary);
            localStorage.setItem(DB_STORAGE_KEY, base64);
        } catch (e) {
            console.warn('[DB] Failed to persist to localStorage:', e);
        }
    }
}
