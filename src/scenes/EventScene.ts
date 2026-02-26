import Phaser from 'phaser';

// EventScene is launched as a modal overlay when a major event triggers.
// Currently, events are shown via the UIScene banner; this scene
// can be expanded for full-modal event interactions.
export class EventScene extends Phaser.Scene {
    constructor() {
        super({ key: 'EventScene' });
    }

    create(): void {
        // Placeholder — will be expanded for interactive event modals
    }
}
