export const formatChips = (n: number): string => n.toLocaleString('en-US');

export const humanPhase = (phase: string): string => phase.replace(/_/g, ' ');
