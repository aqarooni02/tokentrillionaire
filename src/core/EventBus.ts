import { SimEventType } from '../types';

type Listener = (...args: any[]) => void;

export class EventBus {
    private listeners: Map<SimEventType, Listener[]> = new Map();

    on(event: SimEventType, listener: Listener): void {
        if (!this.listeners.has(event)) {
            this.listeners.set(event, []);
        }
        this.listeners.get(event)!.push(listener);
    }

    off(event: SimEventType, listener: Listener): void {
        const list = this.listeners.get(event);
        if (!list) return;
        const idx = list.indexOf(listener);
        if (idx !== -1) list.splice(idx, 1);
    }

    emit(event: SimEventType, ...args: any[]): void {
        const list = this.listeners.get(event);
        if (!list) return;
        for (const listener of list) {
            listener(...args);
        }
    }

    clear(): void {
        this.listeners.clear();
    }
}
