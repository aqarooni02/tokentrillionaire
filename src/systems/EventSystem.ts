import { IGameEvent, IActiveEvent } from '../types';
import { GameState } from '../core/GameState';
import { EventBus } from '../core/EventBus';

const EVENT_CATALOG: IGameEvent[] = [
    // Positive income events
    {
        key: 'traffic_surge',
        title: '🚀 Traffic Surge!',
        description: 'A viral app is driving massive demand. Income ×2!',
        probability: 0.018,
        duration_ticks: 30,
        multiplier_type: 'income',
        multiplier_value: 2.0,
    },
    {
        key: 'crypto_boom',
        title: '💰 Crypto Boom!',
        description: 'Crypto prices soaring! Mining income ×1.5',
        probability: 0.015,
        duration_ticks: 45,
        multiplier_type: 'income',
        multiplier_value: 1.5,
    },
    {
        key: 'ai_hype',
        title: '🤖 AI Hype Wave',
        description: 'Everyone wants AI compute! Income ×1.8',
        probability: 0.02,
        duration_ticks: 40,
        multiplier_type: 'income',
        multiplier_value: 1.8,
    },
    {
        key: 'gov_contract',
        title: '🏛️ Government Contract',
        description: 'Secured a government compute contract! Income ×2.5',
        probability: 0.005,
        duration_ticks: 60,
        multiplier_type: 'income',
        multiplier_value: 2.5,
    },
    {
        key: 'nft_craze',
        title: '🎨 NFT Craze',
        description: 'NFT minting demand explodes! Efficiency ×1.5',
        probability: 0.012,
        duration_ticks: 35,
        multiplier_type: 'efficiency',
        multiplier_value: 1.5,
    },

    // Negative events
    {
        key: 'cooling_failure',
        title: '🌡️ Cooling Malfunction',
        description: 'Cooling system struggling. Efficiency ×0.5',
        probability: 0.012,
        duration_ticks: 20,
        multiplier_type: 'efficiency',
        multiplier_value: 0.5,
    },
    {
        key: 'power_spike',
        title: '⚡ Power Grid Spike',
        description: 'Unstable power! Reliability drops.',
        probability: 0.008,
        duration_ticks: 15,
        multiplier_type: 'reliability',
        multiplier_value: 0.7,
    },
    {
        key: 'heat_wave',
        title: '🔥 Heat Wave',
        description: 'Extreme temperatures. GPUs run hotter.',
        probability: 0.01,
        duration_ticks: 25,
        multiplier_type: 'heat',
        multiplier_value: 1.5,
    },
    {
        key: 'ddos_attack',
        title: '🛡️ DDoS Attack!',
        description: 'Under attack! Efficiency reduced by 40%.',
        probability: 0.008,
        duration_ticks: 15,
        multiplier_type: 'efficiency',
        multiplier_value: 0.6,
    },
    {
        key: 'crypto_crash',
        title: '📉 Crypto Crash',
        description: 'Market downturn. Income reduced by 30%.',
        probability: 0.01,
        duration_ticks: 30,
        multiplier_type: 'income',
        multiplier_value: 0.7,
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
                if (state.activeEvents.some((ae) => ae.event.key === eventDef.key)) continue;

                // Scale probability with tier (more events at higher tiers)
                const scaledProb = eventDef.probability * (1 + state.player.tier_level * 0.1);
                if (Math.random() < scaledProb) {
                    const activeEvent: IActiveEvent = {
                        event: eventDef,
                        remaining_ticks: eventDef.duration_ticks,
                    };
                    state.activeEvents.push(activeEvent);
                    eventBus.emit('event-triggered', eventDef);
                    console.log(`[EVENT] Triggered: ${eventDef.title}`);
                    break;
                }
            }
        }
    }
}
