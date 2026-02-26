import { IGameEvent, IActiveEvent } from '../types';
import { GameState } from '../core/GameState';
import { EventBus } from '../core/EventBus';

const EVENT_CATALOG: IGameEvent[] = [
    {
        key: 'traffic_surge',
        title: '🚀 Traffic Surge!',
        description: 'A viral app is driving massive demand for compute. Income doubled!',
        probability: 0.02,
        duration_ticks: 30,
        multiplier_type: 'income',
        multiplier_value: 2.0,
    },
    {
        key: 'cooling_failure',
        title: '🌡️ Cooling Malfunction',
        description: 'The cooling system is struggling. Efficiency reduced by half.',
        probability: 0.015,
        duration_ticks: 20,
        multiplier_type: 'efficiency',
        multiplier_value: 0.5,
    },
    {
        key: 'crypto_boom',
        title: '💰 Crypto Boom!',
        description: 'Cryptocurrency prices are soaring! Mining income increased by 150%.',
        probability: 0.015,
        duration_ticks: 45,
        multiplier_type: 'income',
        multiplier_value: 1.5,
    },
    {
        key: 'power_spike',
        title: '⚡ Power Grid Spike',
        description: 'Unstable power supply is stressing hardware. Reliability drops.',
        probability: 0.01,
        duration_ticks: 15,
        multiplier_type: 'reliability',
        multiplier_value: 0.7,
    },
    {
        key: 'ai_hype',
        title: '🤖 AI Hype Wave',
        description: 'Everyone wants AI compute! Income boosted by 80%.',
        probability: 0.02,
        duration_ticks: 40,
        multiplier_type: 'income',
        multiplier_value: 1.8,
    },
    {
        key: 'heat_wave',
        title: '🔥 Heat Wave',
        description: 'Ambient temperatures are extreme. GPU cooling is less effective.',
        probability: 0.01,
        duration_ticks: 25,
        multiplier_type: 'heat',
        multiplier_value: 1.5,
    },
];

export class EventSystem {
    tick(state: GameState, eventBus: EventBus): void {
        // Decrement active events
        for (let i = state.activeEvents.length - 1; i >= 0; i--) {
            state.activeEvents[i].remaining_ticks--;
            if (state.activeEvents[i].remaining_ticks <= 0) {
                const expired = state.activeEvents.splice(i, 1)[0];
                eventBus.emit('event-expired', expired.event);
                console.log(`[EVENT] Expired: ${expired.event.title}`);
            }
        }

        // Roll for new events (max 2 active at once)
        if (state.activeEvents.length < 2) {
            for (const eventDef of EVENT_CATALOG) {
                // Don't stack the same event
                if (state.activeEvents.some((ae) => ae.event.key === eventDef.key)) continue;

                if (Math.random() < eventDef.probability) {
                    const activeEvent: IActiveEvent = {
                        event: eventDef,
                        remaining_ticks: eventDef.duration_ticks,
                    };
                    state.activeEvents.push(activeEvent);
                    eventBus.emit('event-triggered', eventDef);
                    console.log(`[EVENT] Triggered: ${eventDef.title}`);
                    break; // Only one new event per tick
                }
            }
        }
    }
}
