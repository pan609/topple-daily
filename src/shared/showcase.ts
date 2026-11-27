import type { Castle, Kind, Piece } from './types.ts';

// Retained as a compatibility URL; the same castle family now powers daily play.
export const SHOWCASE = 'powderworks';
export const SHOWCASE_SCOPE = 'daily';
export const TACTICS = [
  { name: 'Light the fuse', loadout: ['fire', 'splitter', 'iron'], hint: 'Burn the loft; change ammunition for the exposed keep.' },
  { name: 'Crack the crown', loadout: ['frost', 'iron', 'remote'], hint: 'Freeze the crown, shatter it, then finish the vault.' },
] satisfies { name: string; loadout: import('./types.ts').AmmoId[]; hint: string }[];

type Builder = (variant: boolean) => Castle;
function makeAdd(pieces: Piece[], prefix: string) {
  return (kind: Kind, x: number, y: number, w: number, h: number, id = `${prefix}-${pieces.length}`) => {
    pieces.push({ id, kind, x, y, w, h, angle: 0 });
  };
}

// Archetype 0: Classic 3-Tower Citadel (Day 1 flagship kept intact for strategy-probe parity)
const citadel: Builder = variant => {
  const loft = variant ? 3 : 2, keep = variant ? 2 : 3, vault = 2;
  const foot: Kind = variant ? 'glass' : 'wood', vaultFoot: Kind = variant ? 'wood' : 'glass', crownFoot: Kind = 'stone';
  const pieces: Piece[] = [], add = makeAdd(pieces, 'citadel');
  for (let floor = 0; floor < loft; floor++) {
    const y = 480 - floor * 100;
    add(floor === 0 ? foot : 'wood', 484, y, 20, 80); add(floor === 0 ? foot : 'wood', 576, y, 20, 80);
    add('wood', 530, y - 50, 128, 20);
  }
  add('guard', 515, 400, 32, 40);
  if (loft > 1) add('guard', 530, 500 - loft * 100, 32, 40);
  add('oil', 510, 500, 26, 40);
  for (let floor = 0; floor < keep; floor++) {
    const y = 480 - floor * 100;
    add(floor === 0 ? crownFoot : 'stone', 717, y, 22, 80); add(floor === 0 ? crownFoot : 'stone', 803, y, 22, 80);
    add(floor === keep - 1 ? 'steel' : 'stone', 760, y - 50, 130, 20);
  }
  add('armored', 760, 400, 32, 40); add('guard', 760, 500 - keep * 100, 32, 40);
  const roof = 530 - keep * 100;
  add('steel', 717, roof - 50, 18, 80); add('steel', 803, roof - 50, 18, 80);
  add('steel', 760, roof - 100, 130, 20, 'crown-roof'); add('stone', 760, roof - 135, 100, 50, 'crown-counterweight');
  for (let floor = 0; floor < vault; floor++) {
    const y = 480 - floor * 100;
    add(floor === 0 ? vaultFoot : 'stone', 930, y, 20, 80); add(floor === 0 ? vaultFoot : 'stone', 1010, y, 20, 80);
    add(floor === 0 ? 'stone' : 'wood', 970, y - 50, 124, 20);
    add(floor === vault - 1 ? 'armored' : 'guard', 970, y - 80, 32, 40);
  }
  add('tnt', 970, 500, 26, 40);
  if (loft > 1) add('glass', 645, 312, 120, 16);
  if (vault > 1) add('glass', 866, 312, 96, 16);
  return {
    id: 'powderworks-v2', title: 'The Powderworks Citadel',
    subtitle: 'Burn the loft. Crack the crown. Breach the powder vault.',
    pieces, budget: 100, wind: 0, gravity: 1, mutator: 'Three districts · one siege', background: 'golden-sunset',
    districts: [{ x: 530, title: 'OIL LOFT' }, { x: 760, title: 'HEAVY CROWN' }, { x: 970, title: 'POWDER VAULT' }],
  };
};

// Archetype 1: Stepped 4-Tier Pyramid Pagoda
const pagoda: Builder = variant => {
  const baseCol: Kind = variant ? 'ice' : 'glass', midCol: Kind = variant ? 'stone' : 'wood';
  const pieces: Piece[] = [], add = makeAdd(pieces, 'pagoda');
  // Ground tier: 3 wide veranda bays
  for (const x of [515, 665, 815, 965]) add(variant && (x === 515 || x === 965) ? 'stone' : baseCol, x, 480, 20, 80);
  add('wood', 590, 430, 146, 20); add('stone', 740, 430, 146, 20); add('wood', 890, 430, 146, 20);
  add('oil', 590, 500, 26, 40); add('armored', 740, 500, 32, 40); add('tnt', 890, 500, 26, 40);
  // Outer veranda eaves guards + corner lantern posts
  add('wood', 498, 390, 18, 60); add('wood', 982, 390, 18, 60);
  add('guard', 540, 400, 32, 40); add('guard', 940, 400, 32, 40);
  // Tier 2: 2 stepped-in timber/stone halls
  for (const x of [585, 740, 895]) add(midCol, x, 380, 20, 80);
  add('wood', 662, 330, 152, 20); add('wood', 818, 330, 152, 20);
  add('guard', 662, 400, 32, 40); add('armored', 818, 400, 32, 40);
  // Tier 3: Central spire hall
  add('stone', 678, 280, 22, 80); add('stone', 802, 280, 22, 80);
  add('steel', 740, 230, 148, 20);
  add('guard', 740, 300, 32, 40);
  // Tier 4: Pagoda crown shrine + roof capstone
  add('steel', 696, 190, 18, 60); add('steel', 784, 190, 18, 60);
  add('wood', 740, 150, 128, 20);
  add('stone', 740, 122, 84, 36);
  add('guard', 740, 200, 32, 40);
  // Decorative flank rafters for stepped silhouette
  add('glass', 610, 290, 18, 60); add('glass', 870, 290, 18, 60);
  add('wood', 610, 252, 54, 16); add('wood', 870, 252, 54, 16);
  return {
    id: 'pagoda', title: 'The Glass Pagoda',
    subtitle: 'Shatter the lower veranda colonnade to fold the pyramid inward.',
    pieces, budget: 100, wind: 0, gravity: 1, mutator: 'Alpine crosswind', background: 'sunny-valley',
    districts: [{ x: 565, title: 'WEST VERANDA' }, { x: 740, title: 'PAGODA SPIRE' }, { x: 915, title: 'EAST SHRINE' }],
  };
};

// Archetype 2: The Great Viaduct Bridge over an Open Canyon
const viaduct: Builder = variant => {
  const spanKind: Kind = variant ? 'glass' : 'wood';
  const pieces: Piece[] = [], add = makeAdd(pieces, 'viaduct');
  // West stone bridge pier (2 stories + turret)
  add('stone', 504, 480, 22, 80); add('stone', 596, 480, 22, 80); add('stone', 550, 430, 122, 20);
  add('stone', 504, 380, 22, 80); add('stone', 596, 380, 22, 80); add('steel', 550, 330, 124, 20);
  add('wood', 510, 280, 18, 80); add('wood', 590, 280, 18, 80); add('wood', 550, 230, 118, 20);
  add('guard', 550, 400, 32, 40); add('guard', 550, 300, 32, 40);
  // East stone abutment (2 stories + armored watch)
  add('stone', 894, 480, 22, 80); add('stone', 986, 480, 22, 80); add('stone', 940, 430, 122, 20);
  add('stone', 894, 380, 22, 80); add('stone', 986, 380, 22, 80); add('steel', 940, 330, 124, 20);
  add('steel', 900, 280, 18, 80); add('steel', 980, 280, 18, 80); add('steel', 940, 230, 118, 20);
  add('guard', 940, 400, 32, 40); add('armored', 940, 300, 32, 40);
  // Sunken canyon depot + central slender viaduct pier
  add('wood', 692, 490, 20, 60); add('wood', 798, 490, 20, 60); add('stone', 745, 450, 136, 20);
  add('oil', 722, 500, 26, 40); add('tnt', 768, 500, 26, 40);
  add('stone', 745, 390, 24, 100);
  // Elevated viaduct bridge span + upper deck
  add(spanKind, 672, 330, 140, 20); add(spanKind, 818, 330, 140, 20);
  add(variant ? 'stone' : 'wood', 672, 280, 18, 80); add(variant ? 'stone' : 'wood', 818, 280, 18, 80);
  add('wood', 745, 230, 160, 20);
  add('guard', 688, 300, 32, 40); add('armored', 745, 200, 32, 40);
  return {
    id: 'viaduct', title: 'Powder & Promises',
    subtitle: 'Drop the suspended viaduct span straight onto the canyon depot below.',
    pieces, budget: 100, wind: 0, gravity: 1, mutator: 'Volatile powder', background: 'golden-sunset',
    districts: [{ x: 550, title: 'WEST PIER' }, { x: 745, title: 'VIADUCT SPAN' }, { x: 940, title: 'EAST ABUTMENT' }],
  };
};

// Archetype 3: Ascending Fortress Rampart & 4-Story Rear Donjon
const rampart: Builder = variant => {
  const pieces: Piece[] = [], add = makeAdd(pieces, 'rampart');
  // Low Gatehouse (Left, 1.5 stories)
  add(variant ? 'wood' : 'stone', 494, 480, 20, 80); add(variant ? 'wood' : 'stone', 576, 480, 20, 80);
  add('wood', 535, 430, 120, 20);
  add('oil', 535, 500, 26, 40); add('guard', 535, 400, 32, 40);
  add('wood', 498, 390, 18, 60); add('wood', 572, 390, 18, 60); add('wood', 535, 350, 110, 20);
  // Mid Barracks (Center, 2 stories)
  add('stone', 674, 480, 22, 80); add('stone', 766, 480, 22, 80); add('stone', 720, 430, 126, 20);
  add('wood', 676, 380, 20, 80); add('wood', 764, 380, 20, 80); add('steel', 720, 330, 126, 20);
  add('tnt', 720, 500, 26, 40); add('guard', 720, 400, 32, 40); add('armored', 720, 300, 32, 40);
  // Soaring 4-Story Rear Donjon (Far Right!)
  const donjonFoot: Kind = variant ? 'ice' : 'glass';
  add(donjonFoot, 892, 480, 22, 80); add(donjonFoot, 978, 480, 22, 80); add('stone', 935, 430, 124, 20);
  add('stone', 892, 380, 22, 80); add('stone', 978, 380, 22, 80); add('stone', 935, 330, 124, 20);
  add('stone', 892, 280, 22, 80); add('stone', 978, 280, 22, 80); add('steel', 935, 230, 124, 20);
  add('steel', 896, 180, 18, 80); add('steel', 974, 180, 18, 80); add('steel', 935, 130, 120, 20);
  add('stone', 935, 102, 92, 36);
  add('guard', 935, 400, 32, 40); add('armored', 935, 300, 32, 40); add('guard', 935, 200, 32, 40);
  // Connecting rampart catwalks
  add('glass', 628, 420, 78, 16); add('glass', 828, 320, 90, 16);
  return {
    id: 'rampart', title: 'The Leaning Keep',
    subtitle: 'Breach the forward gatehouse or arc over the barracks to topple the rear donjon.',
    pieces, budget: 100, wind: 0, gravity: 1, mutator: 'Frostbite air', background: 'sunny-valley',
    districts: [{ x: 535, title: 'GATEHOUSE' }, { x: 720, title: 'BARRACKS' }, { x: 935, title: 'REAR DONJON' }],
  };
};

// Archetype 4: Low Steel-Roofed Glacial Bunker Complex
const bunker: Builder = variant => {
  const foot: Kind = variant ? 'stone' : 'ice';
  const pieces: Piece[] = [], add = makeAdd(pieces, 'bunker');
  // Frost Bunker (Left, wide double-bay under thick steel shield)
  for (const x of [490, 560, 630]) add(foot, x, 480, 20, 80);
  add('steel', 560, 430, 160, 20);
  add('stone', 506, 390, 20, 60); add('stone', 614, 390, 20, 60); add('steel', 560, 350, 140, 20);
  add('oil', 524, 500, 26, 40); add('guard', 596, 500, 32, 40); add('armored', 560, 400, 32, 40);
  // Central Steel Watchtower
  add(variant ? 'glass' : 'ice', 715, 480, 22, 80); add(variant ? 'glass' : 'ice', 805, 480, 22, 80);
  add('steel', 760, 430, 128, 20);
  add('stone', 718, 380, 22, 80); add('stone', 802, 380, 22, 80); add('steel', 760, 330, 128, 20);
  add('stone', 760, 295, 96, 50);
  add('guard', 760, 500, 32, 40); add('armored', 760, 400, 32, 40);
  // East Glacier Vault (wide double-bay + glass skylight roof)
  for (const x of [875, 940, 1005]) add('ice', x, 480, 20, 80);
  add('steel', 940, 430, 156, 20);
  add('glass', 895, 390, 18, 60); add('glass', 985, 390, 18, 60); add('steel', 940, 350, 124, 20);
  add('tnt', 908, 500, 26, 40); add('guard', 972, 500, 32, 40); add('armored', 940, 400, 32, 40);
  // Reinforced bunker roof decks + ice bridges
  add('glass', 672, 420, 64, 16); add('glass', 844, 420, 54, 16);
  add('stone', 560, 324, 72, 32); add('stone', 940, 324, 72, 32);
  return {
    id: 'bunker', title: 'A Cold Reception',
    subtitle: 'Steel blast roofs deflect high arcs — crack the frozen pilings underneath.',
    pieces, budget: 100, wind: 0, gravity: 1, mutator: 'Cold foundations', background: 'golden-sunset',
    districts: [{ x: 560, title: 'FROST BUNKER' }, { x: 760, title: 'STEEL WATCH' }, { x: 940, title: 'GLACIER VAULT' }],
  };
};

// Archetype 5: M-Shaped Twin Bell Towers + Sunken Courtyard
const belfries: Builder = variant => {
  const pieces: Piece[] = [], add = makeAdd(pieces, 'belfries');
  // West Belfry (3 stories + steel bellcage)
  for (let floor = 0; floor < 3; floor++) {
    const y = 480 - floor * 100;
    const col: Kind = floor === 0 ? (variant ? 'ice' : 'wood') : 'stone';
    add(col, 504, y, 20, 80); add(col, 586, y, 20, 80);
    add(floor === 2 ? 'steel' : 'stone', 545, y - 50, 118, 20);
  }
  add('steel', 512, 190, 18, 60); add('steel', 578, 190, 18, 60); add('steel', 545, 150, 106, 20);
  add('oil', 545, 500, 26, 40); add('guard', 545, 400, 32, 40); add('guard', 545, 200, 32, 40);
  // Low Sunken Central Courtyard Pavilion (creates dramatic M-valley!)
  add('wood', 682, 480, 20, 80); add('wood', 808, 480, 20, 80); add('glass', 745, 430, 154, 20);
  add('armored', 745, 500, 32, 40); add('guard', 745, 400, 32, 40);
  // East Belfry (3 stories + steel bellcage)
  for (let floor = 0; floor < 3; floor++) {
    const y = 480 - floor * 100;
    const col: Kind = floor === 0 ? (variant ? 'glass' : 'stone') : 'stone';
    add(col, 904, y, 20, 80); add(col, 986, y, 20, 80);
    add(floor === 2 ? 'steel' : 'stone', 945, y - 50, 118, 20);
  }
  add('steel', 912, 190, 18, 60); add('steel', 978, 190, 18, 60); add('steel', 945, 150, 106, 20);
  add('tnt', 945, 500, 26, 40); add('guard', 945, 400, 32, 40); add('armored', 945, 200, 32, 40);
  // Courtyard low arches connecting towers
  add('wood', 636, 420, 68, 16); add('wood', 854, 420, 68, 16);
  return {
    id: 'belfries', title: 'The Copper Crown',
    subtitle: 'Two soaring bell towers guard a sunken courtyard — topple one inward to crush the center.',
    pieces, budget: 100, wind: 0, gravity: 1, mutator: 'Low gravity', background: 'sunny-valley',
    districts: [{ x: 545, title: 'WEST BELFRY' }, { x: 745, title: 'COURTYARD' }, { x: 945, title: 'EAST BELFRY' }],
  };
};

// Archetype 6: Timber Oil Dockyards + Steel Gantry Crane + Stone Treasury
const dockyards: Builder = variant => {
  const pieces: Piece[] = [], add = makeAdd(pieces, 'dock');
  // Timber Oil Docks (wide double-bay warehouse with twin oil drums)
  for (const x of [490, 555, 620]) add('wood', x, 480, 20, 80);
  add('wood', 555, 430, 156, 20);
  add('wood', 506, 380, 20, 80); add('wood', 604, 380, 20, 80); add('wood', 555, 330, 134, 20);
  add('oil', 522, 500, 26, 40); add('oil', 588, 500, 26, 40);
  add('guard', 555, 400, 32, 40); add('guard', 555, 300, 32, 40);
  // Tall Slender Steel Gantry Crane carrying heavy stone cargo
  for (let floor = 0; floor < 3; floor++) {
    const y = 480 - floor * 100;
    add(floor === 0 && variant ? 'glass' : 'steel', 720, y, 18, 80);
    add(floor === 0 && variant ? 'glass' : 'steel', 790, y, 18, 80);
    add('steel', 755, y - 50, 114, 20);
  }
  add('stone', 755, 195, 100, 50);
  add('guard', 755, 400, 32, 40); add('armored', 755, 300, 32, 40);
  // Rear Stone Treasury Vault
  add(variant ? 'ice' : 'glass', 900, 480, 22, 80); add(variant ? 'ice' : 'glass', 990, 480, 22, 80);
  add('stone', 945, 430, 126, 20);
  add('stone', 900, 380, 22, 80); add('stone', 990, 380, 22, 80); add('steel', 945, 330, 126, 20);
  add('tnt', 945, 500, 26, 40); add('guard', 945, 400, 32, 40); add('armored', 945, 300, 32, 40);
  // Dockyard loading catwalks
  add('wood', 672, 420, 74, 16); add('glass', 846, 320, 82, 16);
  return {
    id: 'dockyards', title: 'The Oil Merchant',
    subtitle: 'Ignite the timber oil docks and bring the steel gantry crashing into the treasury.',
    pieces, budget: 100, wind: 0, gravity: 1, mutator: 'Three districts · one siege', background: 'golden-sunset',
    districts: [{ x: 555, title: 'OIL DOCKS' }, { x: 755, title: 'GANTRY CRANE' }, { x: 945, title: 'TREASURY' }],
  };
};

export const ARCHETYPE_NAMES = [
  'Citadel',
  'Stepped Pagoda',
  'Viaduct Bridge',
  'Fortress Rampart',
  'Glacial Bunker',
  'Twin Belfries',
  'Oil Dockyards',
] as const;

const builders: Builder[] = [citadel, pagoda, viaduct, rampart, bunker, belfries, dockyards];

export function showcaseCastle(index = 0): Castle {
  const normalized = ((index % 14) + 14) % 14;
  return builders[normalized % 7]!(normalized >= 7);
}
