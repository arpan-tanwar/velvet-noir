export type SlotSymbol =
  | 'VELVET_7'
  | 'WILD_NOIR'
  | 'DIAMOND'
  | 'CHAMPAGNE'
  | 'CIGAR'
  | 'CHERRY';

/**
 * 32-stop weighted reel strip for Vintage 3-Reel Noir Slots.
 * Exact theoretical RTP (enumerated over all 32^3 = 32,768 stop combinations) is
 * 31,210 / 32,768 = 95.245%.
 */
export const NOIR_REEL_STRIP: readonly SlotSymbol[] = [
  'CHERRY',     // 1
  'CIGAR',      // 2
  'CHAMPAGNE',  // 3
  'CIGAR',      // 4
  'DIAMOND',    // 5
  'CIGAR',      // 6
  'CHERRY',     // 7
  'WILD_NOIR',  // 8
  'CHAMPAGNE',  // 9
  'CIGAR',      // 10
  'CHERRY',     // 11
  'VELVET_7',   // 12
  'CIGAR',      // 13
  'CHAMPAGNE',  // 14
  'CIGAR',      // 15
  'DIAMOND',    // 16
  'CHERRY',     // 17
  'CIGAR',      // 18
  'CHAMPAGNE',  // 19
  'CIGAR',      // 20
  'CHERRY',     // 21
  'CIGAR',      // 22
  'DIAMOND',    // 23
  'CIGAR',      // 24
  'CHAMPAGNE',  // 25
  'CIGAR',      // 26
  'CHERRY',     // 27
  'CIGAR',      // 28
  'CHAMPAGNE',  // 29
  'CIGAR',      // 30
  'CHERRY',     // 31
  'VELVET_7',   // 32
];
