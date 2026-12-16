export interface ExampleItem {
  label: string;
  text: string;
}

export const EXAMPLES: ExampleItem[] = [
  {
    label: "Physical two-hand sword",
    text: `Item Class: Two Hand Swords
Rarity: Rare
Empyrean Scratch
Balanced Longsword
--------
Physical Damage: 333-447 (augmented)
Critical Hit Chance: 5.00%
Attacks per Second: 1.20
--------
Requires: Level 79, 104 (unmet) Str, 74 Dex
--------
Sockets: S S
--------
Item Level: 84
--------
36% increased Physical Damage (rune)
--------
Grants Skill: Parry
--------
{ Prefix Modifier "Gleaming" (Tier: 5) — Damage, Physical, Attack }
Adds 19(13-20) to 25(23-34) Physical Damage
{ Prefix Modifier "Tyrannical" (Tier: 2) — Damage, Physical, Attack }
164(155-169)% increased Physical Damage
{ Desecrated Prefix Modifier "Ulaman's" (Tier: 1) — Damage, Attack }
98(86-99)% increased Damage if you have used a skill from Ready Stance Recently
{ Suffix Modifier "of the Gladiator" (Tier: 2) }
Causes 70(61-70)% increased Stun Buildup
{ Suffix Modifier "of the Leopard" (Tier: 3) — Attribute }
+27(25-27) to Dexterity
{ Crafted Suffix Modifier "of the Essence" (Tier: 1) — Attack }
+3 to Level of all Attack Skills
`,
  },
];
