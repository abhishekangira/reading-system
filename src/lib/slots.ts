import type { Slot } from './types';

/** Display names for the two reading slots. */
export const slotName = (s: Slot) => (s === 'primary' ? 'Main' : 'Side');
