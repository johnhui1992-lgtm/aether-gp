import { CarSetup, WeatherMode } from './types';
import { CircuitId } from './track';

export interface FlagshipCarSpec {
  code: string;
  name: string;
  primaryHex: number;
  secondaryHex: number;
  goldHex: number;
}

export const FLAGSHIP_CAR: FlagshipCarSpec = {
  code: 'AETHER-01',
  name: '蒼空號',
  primaryHex: 0xf6f1e7,
  secondaryHex: 0x1d3b6b,
  goldHex: 0xdfb86c,
};

export interface SetupPreset {
  slotIndex: number;
  name: string;
  tag: string;
  setup: CarSetup;
}

export interface IslandWorldInfo {
  id: CircuitId;
  name: string;
  landmarkName: string;
  x: number;
  y: number;
  z: number;
  recommendedSlot: number;
  recommendedHint: string;
  defaultWeather: WeatherMode;
}

export const SKY_ISLANDS: IslandWorldInfo[] = [
  {
    id: 'vegas-strip',
    name: '拉斯維加斯賭城浮空島',
    landmarkName: '魔導巨球 Aether Sphere',
    x: 0,
    y: 0,
    z: -280,
    recommendedSlot: 0,
    recommendedHint: '長直路極速戰 · 建議使用【配置 1 · 極速】',
    defaultWeather: 'DRY',
  },
  {
    id: 'sky-coast',
    name: '碧藍高架高速島',
    landmarkName: '白金高架巨塔',
    x: 340,
    y: 12,
    z: 150,
    recommendedSlot: 1,
    recommendedHint: '高速綜合彎 · 建議使用【配置 2 · 均衡】',
    defaultWeather: 'DYNAMIC',
  },
  {
    id: 'aether-canyon',
    name: '浮空峽谷技術島',
    landmarkName: '雙子石門遺跡',
    x: -320,
    y: 16,
    z: 175,
    recommendedSlot: 2,
    recommendedHint: '連續髮夾與 S 彎 · 建議使用【配置 3 · 彎道】',
    defaultWeather: 'RAIN',
  },
];

const DEFAULT_PRESETS: SetupPreset[] = [
  {
    slotIndex: 0,
    name: '配置 1',
    tag: '極速',
    setup: { aeroWing: 'low-drag', etherCore: 'overdrive', suspension: 'stiff', compound: 'SOFT' },
  },
  {
    slotIndex: 1,
    name: '配置 2',
    tag: '均衡',
    setup: { aeroWing: 'balanced', etherCore: 'hybrid', suspension: 'track', compound: 'MEDIUM' },
  },
  {
    slotIndex: 2,
    name: '配置 3',
    tag: '彎道',
    setup: { aeroWing: 'high-df', etherCore: 'sprint', suspension: 'soft', compound: 'MEDIUM' },
  },
];

interface HangarSaveV2 {
  version: 2;
  activeSlot: number;
  presets: Array<{ name: string; tag: string; setup: CarSetup }>;
  discoveredIslands: CircuitId[];
}

const SAVE_KEY_V2 = 'aether_gp_hangar_v2';
const SAVE_KEY_V1 = 'aether_gp_hangar_v1';

function deriveTagFromSetup(setup: CarSetup): string {
  if (setup.compound === 'INTER') return '雨戰';
  if (setup.aeroWing === 'low-drag') return '極速';
  if (setup.aeroWing === 'high-df') return '彎道';
  if (setup.etherCore === 'sprint') return '爆發';
  if (setup.etherCore === 'overdrive') return '尾速';
  return '均衡';
}

export function setupsEqual(a: CarSetup, b: CarSetup): boolean {
  return (
    a.aeroWing === b.aeroWing &&
    a.etherCore === b.etherCore &&
    a.suspension === b.suspension &&
    a.compound === b.compound
  );
}

export class AirshipHangarState {
  public readonly car: FlagshipCarSpec = FLAGSHIP_CAR;
  public readonly presets: SetupPreset[];
  public activeSlot = 1; // Default to Preset 2 (Balanced)
  public discoveredIslands = new Set<CircuitId>(['vegas-strip']);
  public islandWeather = new Map<CircuitId, WeatherMode>();

  constructor() {
    this.presets = DEFAULT_PRESETS.map((p) => ({ ...p, setup: { ...p.setup } }));
    for (const isl of SKY_ISLANDS) {
      this.islandWeather.set(isl.id, isl.defaultWeather);
    }
    this.load();
  }

  public getActivePreset(): SetupPreset {
    return this.presets[this.activeSlot] ?? this.presets[0];
  }

  public selectPreset(idx: number): SetupPreset {
    this.activeSlot = Math.max(0, Math.min(this.presets.length - 1, idx));
    this.persist();
    return this.getActivePreset();
  }

  public savePreset(idx: number, setup: CarSetup): SetupPreset {
    const slot = Math.max(0, Math.min(this.presets.length - 1, idx));
    this.activeSlot = slot;
    this.presets[slot].setup = { ...setup };
    this.presets[slot].tag = deriveTagFromSetup(setup);
    this.persist();
    return this.presets[slot];
  }

  public isDirty(currentSetup: CarSetup): boolean {
    return !setupsEqual(currentSetup, this.getActivePreset().setup);
  }

  public discoverIsland(id: CircuitId): boolean {
    if (this.discoveredIslands.has(id)) return false;
    this.discoveredIslands.add(id);
    this.persist();
    return true;
  }

  public getIslandWeather(id: CircuitId): WeatherMode {
    return this.islandWeather.get(id) ?? 'DRY';
  }

  public setIslandWeather(id: CircuitId, mode: WeatherMode): void {
    this.islandWeather.set(id, mode);
  }

  private load(): void {
    try {
      const rawV2 = localStorage.getItem(SAVE_KEY_V2);
      if (rawV2) {
        const parsed = JSON.parse(rawV2) as Partial<HangarSaveV2>;
        if (parsed && parsed.version === 2) {
          if (typeof parsed.activeSlot === 'number' && parsed.activeSlot >= 0 && parsed.activeSlot < 3) {
            this.activeSlot = parsed.activeSlot;
          }
          if (Array.isArray(parsed.presets) && parsed.presets.length === 3) {
            for (let i = 0; i < 3; i++) {
              const p = parsed.presets[i];
              if (p?.setup?.aeroWing) {
                this.presets[i].setup = { ...p.setup };
                this.presets[i].tag = p.tag || deriveTagFromSetup(p.setup);
              }
            }
          }
          if (Array.isArray(parsed.discoveredIslands)) {
            for (const id of parsed.discoveredIslands) this.discoveredIslands.add(id);
          }
          return;
        }
      }
      // Graceful migration from v1
      const rawV1 = localStorage.getItem(SAVE_KEY_V1);
      if (rawV1) {
        const parsed = JSON.parse(rawV1) as { activeSlot?: number; slots?: CarSetup[]; discoveredIslands?: CircuitId[] };
        if (typeof parsed.activeSlot === 'number' && parsed.activeSlot >= 0 && parsed.activeSlot < 3) {
          this.activeSlot = parsed.activeSlot;
        }
        if (Array.isArray(parsed.slots) && parsed.slots.length === 3) {
          for (let i = 0; i < 3; i++) {
            if (parsed.slots[i]?.aeroWing) {
              this.presets[i].setup = { ...parsed.slots[i] };
              this.presets[i].tag = deriveTagFromSetup(parsed.slots[i]);
            }
          }
        }
        if (Array.isArray(parsed.discoveredIslands)) {
          for (const id of parsed.discoveredIslands) this.discoveredIslands.add(id);
        }
      }
    } catch {
      // Ignore corrupt storage
    }
  }

  private persist(): void {
    try {
      const data: HangarSaveV2 = {
        version: 2,
        activeSlot: this.activeSlot,
        presets: this.presets.map((p) => ({ name: p.name, tag: p.tag, setup: { ...p.setup } })),
        discoveredIslands: Array.from(this.discoveredIslands),
      };
      localStorage.setItem(SAVE_KEY_V2, JSON.stringify(data));
    } catch {
      // Ignore quota / private browsing errors
    }
  }
}
