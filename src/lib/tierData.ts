// Generated from the PoE 2 game data export (RePoE, client 1.0.0.4.3) and cross-checked
// against poe2db.tw on 2026-12-16. Patch: Path of Exile 2 1.0.0b.
// Used only when pasted item text has no roll ranges (plain Ctrl+C).

export interface FlatTier { tier: number; name: string; ilvl: number; min: [number, number]; max: [number, number] }
export interface RangeTier { tier: number; name: string; ilvl: number; range: [number, number] }
export interface HybridTier { tier: number; name: string; ilvl: number; incPhys: [number, number]; accuracy: [number, number] }

export interface TierTables {
  flatPhys: FlatTier[];
  flatFire: FlatTier[];
  flatCold: FlatTier[];
  flatLightning: FlatTier[];
  incPhys: RangeTier[];
  hybridPhysAcc: HybridTier[];
  attackSpeed: RangeTier[];
}

export const TIER_DATA_PATCH = "1.0.0b";

const FLAT_PHYS_ONE_HAND: FlatTier[] = [
  { tier: 1, name: "Flaring", ilvl: 75, min: [26, 39], max: [44, 66] },
  { tier: 2, name: "Tempered", ilvl: 65, min: [21, 31], max: [36, 53] },
  { tier: 3, name: "Razor-sharp", ilvl: 60, min: [16, 24], max: [28, 42] },
  { tier: 4, name: "Annealed", ilvl: 54, min: [13, 20], max: [23, 35] },
  { tier: 5, name: "Gleaming", ilvl: 46, min: [10, 15], max: [18, 26] },
  { tier: 6, name: "Honed", ilvl: 33, min: [8, 12], max: [14, 21] },
  { tier: 7, name: "Polished", ilvl: 16, min: [6, 9], max: [11, 16] },
  { tier: 8, name: "Burnished", ilvl: 8, min: [4, 6], max: [7, 11] },
  { tier: 9, name: "Glinting", ilvl: 1, min: [1, 2], max: [4, 5] },
];

const FLAT_FIRE_ONE_HAND: FlatTier[] = [
  { tier: 1, name: "Carbonising", ilvl: 81, min: [88, 101], max: [133, 154] },
  { tier: 2, name: "Cremating", ilvl: 75, min: [62, 85], max: [101, 129] },
  { tier: 3, name: "Blasting", ilvl: 65, min: [47, 59], max: [74, 97] },
  { tier: 4, name: "Incinerating", ilvl: 60, min: [35, 44], max: [56, 71] },
  { tier: 5, name: "Scorching", ilvl: 54, min: [25, 33], max: [38, 54] },
  { tier: 6, name: "Flaming", ilvl: 46, min: [20, 24], max: [32, 37] },
  { tier: 7, name: "Burning", ilvl: 33, min: [13, 19], max: [21, 29] },
  { tier: 8, name: "Smoking", ilvl: 16, min: [7, 11], max: [13, 19] },
  { tier: 9, name: "Smouldering", ilvl: 8, min: [4, 6], max: [7, 10] },
  { tier: 10, name: "Heated", ilvl: 1, min: [1, 2], max: [3, 5] },
];

const FLAT_COLD_ONE_HAND: FlatTier[] = [
  { tier: 1, name: "Crystalising", ilvl: 81, min: [72, 81], max: [110, 123] },
  { tier: 2, name: "Entombing", ilvl: 75, min: [55, 69], max: [83, 106] },
  { tier: 3, name: "Polar", ilvl: 65, min: [40, 53], max: [62, 80] },
  { tier: 4, name: "Glaciated", ilvl: 60, min: [31, 38], max: [47, 59] },
  { tier: 5, name: "Frozen", ilvl: 54, min: [22, 29], max: [34, 44] },
  { tier: 6, name: "Freezing", ilvl: 46, min: [17, 20], max: [26, 32] },
  { tier: 7, name: "Frigid", ilvl: 33, min: [11, 15], max: [17, 24] },
  { tier: 8, name: "Icy", ilvl: 16, min: [6, 9], max: [10, 16] },
  { tier: 9, name: "Chilled", ilvl: 8, min: [3, 5], max: [6, 9] },
  { tier: 10, name: "Frosted", ilvl: 1, min: [1, 2], max: [3, 4] },
];

const FLAT_LIGHTNING_ONE_HAND: FlatTier[] = [
  { tier: 1, name: "Vapourising", ilvl: 81, min: [1, 12], max: [202, 234] },
  { tier: 2, name: "Electrocuting", ilvl: 75, min: [1, 10], max: [157, 196] },
  { tier: 3, name: "Discharging", ilvl: 65, min: [1, 8], max: [111, 152] },
  { tier: 4, name: "Shocking", ilvl: 60, min: [1, 6], max: [85, 107] },
  { tier: 5, name: "Arcing", ilvl: 54, min: [1, 4], max: [63, 82] },
  { tier: 6, name: "Sparking", ilvl: 46, min: [1, 3], max: [55, 60] },
  { tier: 7, name: "Crackling", ilvl: 33, min: [1, 2], max: [36, 52] },
  { tier: 8, name: "Snapping", ilvl: 16, min: [1, 2], max: [20, 30] },
  { tier: 9, name: "Buzzing", ilvl: 8, min: [1, 1], max: [13, 19] },
  { tier: 10, name: "Humming", ilvl: 1, min: [1, 1], max: [4, 6] },
];

const INC_PHYS: RangeTier[] = [
  { tier: 1, name: "Merciless", ilvl: 82, range: [170, 179] },
  { tier: 2, name: "Tyrannical", ilvl: 75, range: [155, 169] },
  { tier: 3, name: "Cruel", ilvl: 60, range: [135, 154] },
  { tier: 4, name: "Bloodthirsty", ilvl: 46, range: [110, 134] },
  { tier: 5, name: "Vicious", ilvl: 33, range: [85, 109] },
  { tier: 6, name: "Wicked", ilvl: 16, range: [65, 84] },
  { tier: 7, name: "Serrated", ilvl: 8, range: [50, 64] },
  { tier: 8, name: "Heavy", ilvl: 1, range: [40, 49] },
];

const HYBRID_PHYS_ACC: HybridTier[] = [
  { tier: 1, name: "Dictator's", ilvl: 81, incPhys: [75, 79], accuracy: [175, 200] },
  { tier: 2, name: "Emperor's", ilvl: 70, incPhys: [65, 74], accuracy: [150, 174] },
  { tier: 3, name: "Conqueror's", ilvl: 65, incPhys: [55, 64], accuracy: [124, 149] },
  { tier: 4, name: "Champion's", ilvl: 54, incPhys: [45, 54], accuracy: [98, 123] },
  { tier: 5, name: "Mercenary's", ilvl: 38, incPhys: [35, 44], accuracy: [73, 97] },
  { tier: 6, name: "Reaver's", ilvl: 23, incPhys: [25, 34], accuracy: [47, 72] },
  { tier: 7, name: "Journeyman's", ilvl: 14, incPhys: [20, 24], accuracy: [21, 46] },
  { tier: 8, name: "Squire's", ilvl: 8, incPhys: [15, 19], accuracy: [16, 20] },
];

const ATTACK_SPEED: RangeTier[] = [
  { tier: 1, name: "of Celebration", ilvl: 77, range: [26, 28] },
  { tier: 2, name: "of Infamy", ilvl: 60, range: [23, 25] },
  { tier: 3, name: "of Fame", ilvl: 45, range: [20, 22] },
  { tier: 4, name: "of Acclaim", ilvl: 37, range: [17, 19] },
  { tier: 5, name: "of Renown", ilvl: 30, range: [14, 16] },
  { tier: 6, name: "of Mastery", ilvl: 22, range: [11, 13] },
  { tier: 7, name: "of Ease", ilvl: 11, range: [8, 10] },
  { tier: 8, name: "of Skill", ilvl: 1, range: [5, 7] },
];

const ATTACK_SPEED_BOW: RangeTier[] = [
  { tier: 1, name: "of Acclaim", ilvl: 37, range: [17, 19] },
  { tier: 2, name: "of Renown", ilvl: 30, range: [14, 16] },
  { tier: 3, name: "of Mastery", ilvl: 22, range: [11, 13] },
  { tier: 4, name: "of Ease", ilvl: 11, range: [8, 10] },
  { tier: 5, name: "of Skill", ilvl: 1, range: [5, 7] },
];

const FLAT_PHYS_TWO_HAND: FlatTier[] = [
  { tier: 1, name: "Flaring", ilvl: 75, min: [34, 51], max: [58, 86] },
  { tier: 2, name: "Tempered", ilvl: 65, min: [27, 41], max: [46, 69] },
  { tier: 3, name: "Razor-sharp", ilvl: 60, min: [21, 32], max: [36, 54] },
  { tier: 4, name: "Annealed", ilvl: 54, min: [17, 27], max: [30, 45] },
  { tier: 5, name: "Gleaming", ilvl: 46, min: [13, 20], max: [23, 34] },
  { tier: 6, name: "Honed", ilvl: 33, min: [10, 16], max: [18, 28] },
  { tier: 7, name: "Polished", ilvl: 16, min: [7, 11], max: [14, 21] },
  { tier: 8, name: "Burnished", ilvl: 8, min: [5, 8], max: [9, 14] },
  { tier: 9, name: "Glinting", ilvl: 1, min: [2, 3], max: [5, 7] },
];

const FLAT_FIRE_TWO_HAND: FlatTier[] = [
  { tier: 1, name: "Carbonising", ilvl: 81, min: [123, 143], max: [187, 216] },
  { tier: 2, name: "Cremating", ilvl: 75, min: [93, 119], max: [142, 182] },
  { tier: 3, name: "Blasting", ilvl: 65, min: [67, 89], max: [102, 137] },
  { tier: 4, name: "Incinerating", ilvl: 60, min: [51, 64], max: [77, 98] },
  { tier: 5, name: "Scorching", ilvl: 54, min: [36, 49], max: [54, 74] },
  { tier: 6, name: "Flaming", ilvl: 46, min: [27, 34], max: [41, 52] },
  { tier: 7, name: "Burning", ilvl: 33, min: [17, 25], max: [27, 39] },
  { tier: 8, name: "Smoking", ilvl: 16, min: [10, 16], max: [17, 26] },
  { tier: 9, name: "Smouldering", ilvl: 8, min: [5, 9], max: [9, 15] },
  { tier: 10, name: "Heated", ilvl: 1, min: [2, 4], max: [5, 7] },
];

const FLAT_COLD_TWO_HAND: FlatTier[] = [
  { tier: 1, name: "Crystalising", ilvl: 81, min: [102, 114], max: [154, 173] },
  { tier: 2, name: "Entombing", ilvl: 75, min: [77, 98], max: [115, 148] },
  { tier: 3, name: "Polar", ilvl: 65, min: [55, 74], max: [84, 111] },
  { tier: 4, name: "Glaciated", ilvl: 60, min: [42, 53], max: [64, 81] },
  { tier: 5, name: "Frozen", ilvl: 54, min: [29, 40], max: [45, 61] },
  { tier: 6, name: "Freezing", ilvl: 46, min: [23, 28], max: [35, 43] },
  { tier: 7, name: "Frigid", ilvl: 33, min: [15, 22], max: [23, 32] },
  { tier: 8, name: "Icy", ilvl: 16, min: [9, 13], max: [14, 22] },
  { tier: 9, name: "Chilled", ilvl: 8, min: [5, 8], max: [8, 13] },
  { tier: 10, name: "Frosted", ilvl: 1, min: [2, 3], max: [4, 6] },
];

const FLAT_LIGHTNING_TWO_HAND: FlatTier[] = [
  { tier: 1, name: "Vapourising", ilvl: 81, min: [1, 18], max: [283, 328] },
  { tier: 2, name: "Electrocuting", ilvl: 75, min: [1, 15], max: [219, 275] },
  { tier: 3, name: "Discharging", ilvl: 65, min: [1, 12], max: [154, 212] },
  { tier: 4, name: "Shocking", ilvl: 60, min: [1, 8], max: [117, 149] },
  { tier: 5, name: "Arcing", ilvl: 54, min: [1, 6], max: [85, 112] },
  { tier: 6, name: "Sparking", ilvl: 46, min: [1, 4], max: [73, 81] },
  { tier: 7, name: "Crackling", ilvl: 33, min: [1, 4], max: [48, 70] },
  { tier: 8, name: "Snapping", ilvl: 16, min: [1, 3], max: [28, 40] },
  { tier: 9, name: "Buzzing", ilvl: 8, min: [1, 2], max: [17, 25] },
  { tier: 10, name: "Humming", ilvl: 1, min: [1, 1], max: [6, 10] },
];

export const TIER_GROUPS: Record<string, { itemClasses: string[]; tables: TierTables }> = {
  oneHand: {
    itemClasses: ["One Hand Swords", "One Hand Maces", "One Hand Axes", "Spears", "Daggers", "Claws", "Flails"],
    tables: {
      flatPhys: FLAT_PHYS_ONE_HAND,
      flatFire: FLAT_FIRE_ONE_HAND,
      flatCold: FLAT_COLD_ONE_HAND,
      flatLightning: FLAT_LIGHTNING_ONE_HAND,
      incPhys: INC_PHYS,
      hybridPhysAcc: HYBRID_PHYS_ACC,
      attackSpeed: ATTACK_SPEED,
    },
  },
  bow: {
    itemClasses: ["Bows"],
    tables: {
      flatPhys: FLAT_PHYS_ONE_HAND,
      flatFire: FLAT_FIRE_ONE_HAND,
      flatCold: FLAT_COLD_ONE_HAND,
      flatLightning: FLAT_LIGHTNING_ONE_HAND,
      incPhys: INC_PHYS,
      hybridPhysAcc: HYBRID_PHYS_ACC,
      attackSpeed: ATTACK_SPEED_BOW,
    },
  },
  twoHand: {
    itemClasses: ["Two Hand Swords", "Two Hand Maces", "Two Hand Axes", "Quarterstaves", "Talismans"],
    tables: {
      flatPhys: FLAT_PHYS_TWO_HAND,
      flatFire: FLAT_FIRE_TWO_HAND,
      flatCold: FLAT_COLD_TWO_HAND,
      flatLightning: FLAT_LIGHTNING_TWO_HAND,
      incPhys: INC_PHYS,
      hybridPhysAcc: HYBRID_PHYS_ACC,
      attackSpeed: ATTACK_SPEED,
    },
  },
  crossbow: {
    itemClasses: ["Crossbows"],
    tables: {
      flatPhys: FLAT_PHYS_TWO_HAND,
      flatFire: FLAT_FIRE_TWO_HAND,
      flatCold: FLAT_COLD_TWO_HAND,
      flatLightning: FLAT_LIGHTNING_TWO_HAND,
      incPhys: INC_PHYS,
      hybridPhysAcc: HYBRID_PHYS_ACC,
      attackSpeed: ATTACK_SPEED_BOW,
    },
  },
};
