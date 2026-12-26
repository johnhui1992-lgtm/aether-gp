import { InputState } from './types';

export type ActionId =
  | 'steerLeft'
  | 'steerRight'
  | 'throttle'
  | 'brake'
  | 'precisionPedal'
  | 'drs'
  | 'cruise'
  | 'ers'
  | 'pit'
  | 'camera'
  | 'restart';

export type InputDevice = 'KEYBOARD' | 'GAMEPAD';
export type PedalStyle = 'SMOOTH' | 'FAST';
export type CameraComfort = 'DYNAMIC' | 'COMFORT' | 'NO_SHAKE';

export interface ControlSettings {
  bindings: Record<ActionId, string[]>;
  steerSensitivity: number; // 0.8, 1.0, 1.25
  pedalStyle: PedalStyle;   // SMOOTH (gentle ramp) | FAST
  cameraComfort: CameraComfort;
  smartSteer: boolean;      // Smart Corner Soft-Lock (default ON)
}

export const ACTION_LABELS: Record<ActionId, string> = {
  steerLeft: '左轉',
  steerRight: '右轉',
  throttle: '加速',
  brake: '煞車 / 倒波',
  precisionPedal: '55% 精細踏板（按住）',
  drs: 'DRS 尾翼開關',
  cruise: '定速巡航 (HOLD)',
  ers: '切換 ERS 模式',
  pit: '進站換胎策略',
  camera: '切換視角',
  restart: '重新起跑',
};

export const REBINDABLE_ACTIONS: ActionId[] = [
  'steerLeft',
  'steerRight',
  'throttle',
  'brake',
  'precisionPedal',
  'drs',
  'cruise',
  'ers',
];

const STORAGE_KEY = 'aether_gp_controls_v1';

export function createDefaultSettings(): ControlSettings {
  return {
    bindings: {
      steerLeft: ['KeyA', 'ArrowLeft', 'KeyJ'],
      steerRight: ['KeyD', 'ArrowRight', 'KeyL'],
      throttle: ['ArrowUp', 'KeyW', 'KeyI'],
      brake: ['ArrowDown', 'KeyS', 'KeyK'],
      precisionPedal: ['ShiftLeft', 'ShiftRight'],
      drs: ['Space'],
      cruise: ['KeyH'],
      ers: ['KeyE'],
      pit: ['KeyB'],
      camera: ['KeyC'],
      restart: ['KeyR'],
    },
    steerSensitivity: 1.0,
    pedalStyle: 'SMOOTH',
    cameraComfort: 'DYNAMIC',
    smartSteer: true,
  };
}

export function formatKeyCode(code: string): string {
  if (!code) return '—';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const map: Record<string, string> = {
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    Space: 'Space',
    ShiftLeft: 'L-Shift',
    ShiftRight: 'R-Shift',
    ControlLeft: 'L-Ctrl',
    ControlRight: 'R-Ctrl',
    AltLeft: 'L-Alt',
    AltRight: 'R-Alt',
    Tab: 'Tab',
  };
  return map[code] ?? code;
}

/**
 * InputManager (per input-systems skill):
 * - Named actions over raw keys (physical KeyboardEvent.code)
 * - Radial deadzone + response curve for PC Gamepad sticks/triggers
 * - Automatic Keyboard <-> Gamepad device detection
 * - Rebinding with conflict swap, Escape reservation, and localStorage persistence
 */
export class InputManager {
  public settings: ControlSettings;
  public activeDevice: InputDevice = 'KEYBOARD';
  public waitingForRebind: ActionId | null = null;
  public readonly state: InputState;

  private readonly heldCodes = new Set<string>();
  private readonly prevGpButtons = [false, false, false, false, false, false];
  private onDiscreteAction: ((action: ActionId) => void) | null = null;
  private onDeviceChange: ((device: InputDevice) => void) | null = null;
  private onRebindComplete: ((action: ActionId, code: string) => void) | null = null;

  constructor() {
    this.settings = this.loadSettings();
    this.state = {
      throttle: false,
      brake: false,
      left: false,
      right: false,
      drsToggle: false,
      precisionPedal: false,
      analogThrottle: 0,
      analogBrake: 0,
      analogSteer: 0,
      steerSensitivity: this.settings.steerSensitivity,
      pedalRampRate: this.getPedalRampRate(),
      smartSteer: this.settings.smartSteer,
    };
  }

  public setCallbacks(cbs: {
    onDiscreteAction: (action: ActionId) => void;
    onDeviceChange: (device: InputDevice) => void;
    onRebindComplete: (action: ActionId, code: string) => void;
  }): void {
    this.onDiscreteAction = cbs.onDiscreteAction;
    this.onDeviceChange = cbs.onDeviceChange;
    this.onRebindComplete = cbs.onRebindComplete;
  }

  public getPedalRampRate(): number {
    return this.settings.pedalStyle === 'SMOOTH' ? 1.42 : 2.55;
  }

  public getPrimaryKeyLabel(action: ActionId): string {
    return formatKeyCode(this.settings.bindings[action][0] ?? '');
  }

  public handleKeyDown(e: KeyboardEvent, isRacing: boolean): boolean {
    // Capture physical key during rebind mode (Escape cancels without binding)
    if (this.waitingForRebind) {
      e.preventDefault();
      if (e.repeat) return true;
      const target = this.waitingForRebind;
      this.waitingForRebind = null;
      if (e.code === 'Escape') {
        this.onRebindComplete?.(target, this.settings.bindings[target][0] ?? '');
        return true;
      }
      this.rebindPrimary(target, e.code);
      this.onRebindComplete?.(target, e.code);
      return true;
    }

    if (!isRacing) return false;
    this.setActiveDevice('KEYBOARD');

    if (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow')) {
      e.preventDefault();
    }

    const wasHeld = this.heldCodes.has(e.code);
    this.heldCodes.add(e.code);
    this.syncContinuousFromKeyboard();

    if (!wasHeld && !e.repeat) {
      // Discrete actions fire once on keydown edge
      const discreteActions: ActionId[] = ['cruise', 'ers', 'pit', 'camera', 'restart'];
      for (const act of discreteActions) {
        if (this.settings.bindings[act].includes(e.code)) {
          this.onDiscreteAction?.(act);
        }
      }
      if (this.settings.bindings.drs.includes(e.code)) {
        this.state.drsToggle = true;
      }
    }
    return true;
  }

  public handleKeyUp(e: KeyboardEvent): void {
    this.heldCodes.delete(e.code);
    this.syncContinuousFromKeyboard();
    if (this.settings.bindings.drs.includes(e.code)) {
      this.state.drsToggle = false;
    }
  }

  public clearAll(): void {
    this.heldCodes.clear();
    this.state.throttle = false;
    this.state.brake = false;
    this.state.left = false;
    this.state.right = false;
    this.state.drsToggle = false;
    this.state.precisionPedal = false;
    this.state.analogThrottle = 0;
    this.state.analogBrake = 0;
    this.state.analogSteer = 0;
  }

  public pollGamepad(): void {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp: Gamepad | null = null;
    for (const p of pads) {
      if (p && p.connected) {
        gp = p;
        break;
      }
    }
    if (!gp) {
      this.state.analogThrottle = 0;
      this.state.analogBrake = 0;
      this.state.analogSteer = 0;
      return;
    }

    // Radial deadzone on Left Stick (X, Y) + smooth response curve (1.35 for finer center control)
    const rawX = gp.axes[0] ?? 0;
    const rawY = gp.axes[1] ?? 0;
    const mag = Math.hypot(rawX, rawY);
    const deadzone = 0.12;
    let analogSteer = 0;
    if (mag > deadzone) {
      const scaled = Math.min(1, (mag - deadzone) / (1 - deadzone));
      const curved = Math.pow(scaled, 1.35);
      // Left on stick = negative X -> positive steer (+1 = left in physics)
      analogSteer = -(rawX / mag) * curved;
    }
    this.state.analogSteer = analogSteer;

    const rt = gp.buttons[7]?.value ?? 0;
    const lt = gp.buttons[6]?.value ?? 0;
    this.state.analogThrottle = rt > 0.04 ? (rt - 0.04) / 0.96 : 0;
    this.state.analogBrake = lt > 0.04 ? (lt - 0.04) / 0.96 : 0;

    // Edge-triggered actions: A(0)=DRS, B(1)=Pit, X(2)=ERS, Y(3)=Hold Speed, RB(5)=Camera
    const b0 = !!gp.buttons[0]?.pressed;
    const b1 = !!gp.buttons[1]?.pressed;
    const b2 = !!gp.buttons[2]?.pressed;
    const b3 = !!gp.buttons[3]?.pressed;
    const b5 = !!gp.buttons[5]?.pressed;

    if (Math.abs(analogSteer) > 0.05 || rt > 0.08 || lt > 0.08 || b0 || b1 || b2 || b3 || b5) {
      this.setActiveDevice('GAMEPAD');
    }

    if (b0 !== this.prevGpButtons[0]) this.state.drsToggle = b0;
    if (b1 && !this.prevGpButtons[1]) this.onDiscreteAction?.('pit');
    if (b2 && !this.prevGpButtons[2]) this.onDiscreteAction?.('ers');
    if (b3 && !this.prevGpButtons[3]) this.onDiscreteAction?.('cruise');
    if (b5 && !this.prevGpButtons[5]) this.onDiscreteAction?.('camera');

    this.prevGpButtons[0] = b0;
    this.prevGpButtons[1] = b1;
    this.prevGpButtons[2] = b2;
    this.prevGpButtons[3] = b3;
    this.prevGpButtons[5] = b5;
  }

  public rebindPrimary(action: ActionId, newCode: string): void {
    const oldPrimary = this.settings.bindings[action][0];
    // Conflict swap: if another action uses newCode as primary, swap cleanly
    for (const other of Object.keys(this.settings.bindings) as ActionId[]) {
      if (other === action) continue;
      const list = this.settings.bindings[other];
      const idx = list.indexOf(newCode);
      if (idx === 0 && oldPrimary) {
        list[0] = oldPrimary;
      } else if (idx > 0) {
        list.splice(idx, 1);
      }
    }
    const existing = this.settings.bindings[action].filter((c) => c !== newCode);
    this.settings.bindings[action] = [newCode, ...existing.slice(0, 2)];
    this.saveSettings();
  }

  public setSteerSensitivity(val: number): void {
    this.settings.steerSensitivity = val;
    this.state.steerSensitivity = val;
    this.saveSettings();
  }

  public setPedalStyle(style: PedalStyle): void {
    this.settings.pedalStyle = style;
    this.state.pedalRampRate = this.getPedalRampRate();
    this.saveSettings();
  }

  public setCameraComfort(comfort: CameraComfort): void {
    this.settings.cameraComfort = comfort;
    this.saveSettings();
  }

  public setSmartSteer(enabled: boolean): void {
    this.settings.smartSteer = enabled;
    this.state.smartSteer = enabled;
    this.saveSettings();
  }

  public resetDefaults(): void {
    this.settings = createDefaultSettings();
    this.state.steerSensitivity = this.settings.steerSensitivity;
    this.state.pedalRampRate = this.getPedalRampRate();
    this.state.smartSteer = this.settings.smartSteer;
    this.saveSettings();
  }

  private syncContinuousFromKeyboard(): void {
    const isPressed = (act: ActionId) => this.settings.bindings[act].some((c) => this.heldCodes.has(c));
    this.state.left = isPressed('steerLeft');
    this.state.right = isPressed('steerRight');
    this.state.throttle = isPressed('throttle');
    this.state.brake = isPressed('brake');
    this.state.precisionPedal = isPressed('precisionPedal');
  }

  private setActiveDevice(dev: InputDevice): void {
    if (this.activeDevice !== dev) {
      this.activeDevice = dev;
      this.onDeviceChange?.(dev);
    }
  }

  private loadSettings(): ControlSettings {
    const def = createDefaultSettings();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return def;
      const parsed = JSON.parse(raw) as Partial<ControlSettings>;
      return {
        bindings: { ...def.bindings, ...(parsed.bindings ?? {}) },
        steerSensitivity: typeof parsed.steerSensitivity === 'number' ? parsed.steerSensitivity : def.steerSensitivity,
        pedalStyle: parsed.pedalStyle === 'FAST' || parsed.pedalStyle === 'SMOOTH' ? parsed.pedalStyle : def.pedalStyle,
        cameraComfort:
          parsed.cameraComfort === 'DYNAMIC' || parsed.cameraComfort === 'COMFORT' || parsed.cameraComfort === 'NO_SHAKE'
            ? parsed.cameraComfort
            : def.cameraComfort,
        smartSteer: typeof parsed.smartSteer === 'boolean' ? parsed.smartSteer : def.smartSteer,
      };
    } catch {
      return def;
    }
  }

  private saveSettings(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // Ignore storage quota / private mode errors
    }
  }
}
