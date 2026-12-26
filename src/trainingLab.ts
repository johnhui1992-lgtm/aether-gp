export type DrillId = 'reaction' | 'peripheral' | 'visualization';

export interface DrillRecord {
  bestScoreMs: number; // lower is better (avg reaction ms or avg error ms)
  bestAccuracy: number; // 0..100
  bestRank: 'S' | 'A' | 'B' | 'C';
  sessions: number;
}

interface TrainingSaveV1 {
  version: 1;
  drills: Partial<Record<DrillId, DrillRecord>>;
}

const SAVE_KEY = 'aether_gp_training_v1';
const BACKUP_KEY = 'aether_gp_training_v1_bak';

type Dir4 = 'up' | 'down' | 'left' | 'right';

export class TrainingLab {
  private activeDrill: DrillId = 'reaction';
  private isOpen = false;
  private save: TrainingSaveV1;

  // Shared timers to clear cleanly on drill switch or exit
  private timeoutIds: number[] = [];
  private rafId: number | null = null;

  // Drill 1: Reaction + Go/No-Go
  private rxPhase: 'IDLE' | 'RED' | 'GO' | 'FAKE' | 'RESULT' | 'DONE' = 'IDLE';
  private rxRound = 0;
  private readonly rxTotalRounds = 5;
  private rxGoTimestamp = 0;
  private rxTimes: number[] = [];
  private rxSuccessCount = 0;
  private rxFalseAlarms = 0;

  // Drill 2: Peripheral Vision (Batak 4-way)
  private pvRunning = false;
  private pvEndTime = 0;
  private pvCurrentDir: Dir4 | null = null;
  private pvIsNoGo = false;
  private pvStimStart = 0;
  private pvHits = 0;
  private pvInhibits = 0;
  private pvErrors = 0;
  private pvStreak = 0;
  private pvTimes: number[] = [];

  // Drill 3: Mental Visualization (5-Round Blind Stopwatch)
  private vzPhase: 'IDLE' | 'RUNNING' | 'ROUND_RESULT' | 'DONE' = 'IDLE';
  private vzTargets = [3.0, 5.0, 7.0, 10.0, 12.0];
  private vzRound = 0;
  private vzStartTime = 0;
  private vzErrorsMs: number[] = [];

  private readonly onExit: () => void;
  private readonly sfx?: {
    onBeep: (isGo: boolean) => void;
    onHit: (good: boolean) => void;
  };

  constructor(
    onExit: () => void,
    sfx?: { onBeep: (isGo: boolean) => void; onHit: (good: boolean) => void }
  ) {
    this.onExit = onExit;
    this.sfx = sfx;
    this.save = this.loadSave();
    this.bindDom();
  }

  public open(): void {
    this.isOpen = true;
    this.clearTimers();
    this.selectDrill(this.activeDrill);
  }

  public close(): void {
    this.isOpen = false;
    this.clearTimers();
    this.pvRunning = false;
  }

  /**
   * Maps the player's best ranks across the 3 Driver Neuro-Training drills
   * directly to their 22-car F1 Starting Grid slot (untrained = P20 -> 3x S = Pole P1).
   */
  public getQualifyingSummary(): {
    gridPosition: number;
    totalPoints: number;
    maxPoints: number;
    grade: string;
    breakdown: string;
  } {
    const rankPts: Record<'S' | 'A' | 'B' | 'C', number> = { S: 100, A: 78, B: 52, C: 26 };
    const drills: [DrillId, string][] = [
      ['reaction', '起跑'],
      ['peripheral', '餘光'],
      ['visualization', '盲計'],
    ];
    let totalPoints = 0;
    const parts: string[] = [];
    for (const [id, label] of drills) {
      const rec = this.save.drills[id];
      if (rec) {
        totalPoints += rankPts[rec.bestRank];
        parts.push(`${label} ${rec.bestRank}`);
      } else {
        parts.push(`${label} —`);
      }
    }
    const maxPoints = 300;
    const gridPosition = Math.max(1, Math.min(20, Math.round(20 - (totalPoints / maxPoints) * 19)));
    const grade =
      totalPoints >= 280
        ? 'S+'
        : totalPoints >= 220
          ? 'A'
          : totalPoints >= 140
            ? 'B'
            : totalPoints >= 60
              ? 'C'
              : '新秀';
    return {
      gridPosition,
      totalPoints,
      maxPoints,
      grade,
      breakdown: parts.join(' · '),
    };
  }

  public handleKeyDown(e: KeyboardEvent): boolean {
    if (!this.isOpen) return false;

    if (e.code === 'Escape') {
      e.preventDefault();
      this.close();
      this.onExit();
      return true;
    }

    if (e.repeat) return true;

    if (this.activeDrill === 'reaction') {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        this.handleReactionTrigger();
        return true;
      }
    } else if (this.activeDrill === 'peripheral') {
      const dir = this.codeToDir4(e.code);
      if (dir && this.pvRunning) {
        e.preventDefault();
        this.handlePeripheralKey(dir);
        return true;
      }
      if (e.code === 'Space' && !this.pvRunning) {
        e.preventDefault();
        this.startPeripheralDrill();
        return true;
      }
    } else if (this.activeDrill === 'visualization') {
      if (e.code === 'Space') {
        e.preventDefault();
        this.handleStopwatchTrigger();
        return true;
      }
    }
    return false;
  }

  private bindDom(): void {
    document.getElementById('btn-training-back')?.addEventListener('click', () => {
      this.close();
      this.onExit();
    });

    document.querySelectorAll<HTMLButtonElement>('.drill-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const id = tab.dataset.drill as DrillId;
        this.selectDrill(id);
      });
    });

    document.getElementById('btn-rx-start')?.addEventListener('click', () => this.startReactionDrill());
    document.getElementById('btn-pv-start')?.addEventListener('click', () => this.startPeripheralDrill());
    document.getElementById('btn-vz-start')?.addEventListener('click', () => this.startStopwatchDrill());
  }

  private selectDrill(id: DrillId): void {
    this.clearTimers();
    this.pvRunning = false;
    this.activeDrill = id;

    document.querySelectorAll<HTMLButtonElement>('.drill-tab').forEach((t) => {
      const act = t.dataset.drill === id;
      t.classList.toggle('active', act);
      t.setAttribute('aria-selected', String(act));
    });

    document.getElementById('drill-reaction')?.classList.toggle('hidden', id !== 'reaction');
    document.getElementById('drill-peripheral')?.classList.toggle('hidden', id !== 'peripheral');
    document.getElementById('drill-visualization')?.classList.toggle('hidden', id !== 'visualization');

    this.renderRecordBanner(id);

    if (id === 'reaction') this.resetReactionView();
    if (id === 'peripheral') this.resetPeripheralView();
    if (id === 'visualization') this.resetStopwatchView();
  }

  private renderRecordBanner(id: DrillId): void {
    const el = document.getElementById('training-pb-bar');
    if (!el) return;
    const rec = this.save.drills[id];
    if (!rec) {
      el.textContent = '📊 個人紀錄：尚未完成特訓（完成 1 局自動記錄最佳成績）';
      return;
    }
    const metricLabel = id === 'visualization' ? `最佳平均誤差 ${rec.bestScoreMs} ms` : `最佳平均反應 ${rec.bestScoreMs} ms`;
    el.textContent = `🏆 個人最佳：${rec.bestRank} 級 ｜ ${metricLabel} ｜ 準確率 ${rec.bestAccuracy}% ｜ 已訓練 ${rec.sessions} 局`;
  }

  // =====================================================================
  // DRILL 1: 🚦 紅燈起跑 × 假訊號抑制 (Reaction + Inhibition Go/No-Go)
  // =====================================================================
  private resetReactionView(): void {
    this.rxPhase = 'IDLE';
    this.setRxLamps(0, 'off');
    this.setText('rx-status', '五盞紅燈全滅轉綠時，即刻按 Space 或 ↑ 彈射！若閃黃燈中止必須忍住唔按。');
    this.setText('rx-metric', '-- ms');
    this.setText('rx-round', '準備就緒 · 共 5 回合');
    document.getElementById('btn-rx-start')?.classList.remove('hidden');
  }

  private startReactionDrill(): void {
    this.clearTimers();
    this.rxRound = 0;
    this.rxTimes = [];
    this.rxSuccessCount = 0;
    this.rxFalseAlarms = 0;
    document.getElementById('btn-rx-start')?.classList.add('hidden');
    this.runNextReactionRound();
  }

  private runNextReactionRound(): void {
    this.rxRound++;
    if (this.rxRound > this.rxTotalRounds) {
      this.finishReactionDrill();
      return;
    }
    this.rxPhase = 'RED';
    this.setRxLamps(0, 'off');
    this.setText('rx-round', `第 ${this.rxRound} / ${this.rxTotalRounds} 回合`);
    this.setText('rx-status', '雙手放好喺 Space 或 ↑，等紅燈全滅...');
    this.setText('rx-metric', 'WAIT...');

    // Light 5 red lamps sequentially (420ms apart)
    for (let i = 1; i <= 5; i++) {
      this.schedule(() => {
        if (this.rxPhase === 'RED') {
          this.setRxLamps(i, 'red');
          this.sfx?.onBeep(false);
        }
      }, i * 420);
    }

    // Random hold 650ms..2050ms after 5th red light
    const isFake = this.rxRound >= 2 && Math.random() < 0.34;
    const holdDelay = 5 * 420 + 650 + Math.random() * 1400;

    this.schedule(() => {
      if (this.rxPhase !== 'RED') return;
      if (isFake) {
        this.rxPhase = 'FAKE';
        this.setRxLamps(5, 'yellow');
        this.sfx?.onHit(false);
        this.setText('rx-status', '⚠️ 紅旗中止 ABORT！忍住千祈唔好撳！');
        this.setText('rx-metric', 'NO-GO');
        this.schedule(() => {
          if (this.rxPhase !== 'FAKE') return;
          this.rxPhase = 'RESULT';
          this.rxSuccessCount++;
          this.sfx?.onHit(true);
          this.setRxLamps(0, 'off');
          this.setText('rx-status', '✓ 完美抑制！冇中假訊號陷阱');
          this.setText('rx-metric', 'HOLD OK');
          this.schedule(() => this.runNextReactionRound(), 1100);
        }, 1250);
      } else {
        this.rxPhase = 'GO';
        this.rxGoTimestamp = performance.now();
        this.setRxLamps(5, 'go');
        this.sfx?.onBeep(true);
        this.setText('rx-status', '🟢 LIGHTS OUT！即刻按 Space / ↑！');
        this.setText('rx-metric', 'GO!');
      }
    }, holdDelay);
  }

  private handleReactionTrigger(): void {
    if (this.rxPhase === 'IDLE' || this.rxPhase === 'DONE') {
      this.startReactionDrill();
      return;
    }
    if (this.rxPhase === 'RED') {
      this.clearTimers();
      this.rxPhase = 'RESULT';
      this.rxFalseAlarms++;
      this.sfx?.onHit(false);
      this.setRxLamps(5, 'yellow');
      this.setText('rx-status', '❌ 偷步 JUMP START！紅燈未滅唔准郁');
      this.setText('rx-metric', 'FALSE');
      this.schedule(() => this.runNextReactionRound(), 1250);
      return;
    }
    if (this.rxPhase === 'FAKE') {
      this.clearTimers();
      this.rxPhase = 'RESULT';
      this.rxFalseAlarms++;
      this.sfx?.onHit(false);
      this.setRxLamps(5, 'yellow');
      this.setText('rx-status', '❌ 抑制失敗！黃燈中止唔可以按掣');
      this.setText('rx-metric', 'TRAP!');
      this.schedule(() => this.runNextReactionRound(), 1250);
      return;
    }
    if (this.rxPhase === 'GO') {
      const ms = Math.round(performance.now() - this.rxGoTimestamp);
      this.rxPhase = 'RESULT';
      this.rxTimes.push(ms);
      this.rxSuccessCount++;
      this.sfx?.onHit(true);
      const tag = ms < 220 ? '⚡ F1 神級反應' : ms < 290 ? '✓ 優秀起跑' : '👌 穩定起跑';
      this.setText('rx-status', `${tag}（${ms} ms）`);
      this.setText('rx-metric', `${ms} ms`);
      this.schedule(() => this.runNextReactionRound(), 1150);
    }
  }

  private finishReactionDrill(): void {
    this.rxPhase = 'DONE';
    const avgMs = this.rxTimes.length
      ? Math.round(this.rxTimes.reduce((a, b) => a + b, 0) / this.rxTimes.length)
      : 999;
    const acc = Math.round((this.rxSuccessCount / this.rxTotalRounds) * 100);
    const rank: 'S' | 'A' | 'B' | 'C' =
      acc >= 100 && avgMs <= 235 ? 'S' : acc >= 80 && avgMs <= 300 ? 'A' : acc >= 60 ? 'B' : 'C';

    this.commitRecord('reaction', avgMs, acc, rank);
    this.setRxLamps(0, 'off');
    this.setText('rx-round', `特訓完成 · 評級 ${rank}`);
    this.setText('rx-metric', `${avgMs} ms`);
    this.setText('rx-status', `平均反應 ${avgMs} ms ｜ 準確率 ${acc}% ｜ 偷步/誤按 ${this.rxFalseAlarms} 次`);
    const btn = document.getElementById('btn-rx-start');
    if (btn) {
      btn.textContent = '🔄 再練一局（Space）';
      btn.classList.remove('hidden');
    }
  }

  private setRxLamps(litCount: number, mode: 'off' | 'red' | 'go' | 'yellow'): void {
    document.querySelectorAll<HTMLElement>('#rx-gantry .rx-lamp').forEach((lamp, i) => {
      lamp.className = 'rx-lamp';
      if (i < litCount && mode !== 'off') {
        lamp.classList.add(mode);
      }
    });
  }

  // =====================================================================
  // DRILL 2: 👁️ 餘光光牆 Batak 板 (Peripheral Vision + Inhibition, 30s)
  // =====================================================================
  private resetPeripheralView(): void {
    this.pvRunning = false;
    this.clearPeripheralPods();
    this.setText('pv-timer', '30.0s');
    this.setText('pv-stats', '雙眼死鎖正中準星！綠/金光點按對應方向鍵（A/D/↑/↓），紅點忍住唔按。');
    document.getElementById('btn-pv-start')?.classList.remove('hidden');
  }

  private startPeripheralDrill(): void {
    this.clearTimers();
    this.pvRunning = true;
    this.pvHits = 0;
    this.pvInhibits = 0;
    this.pvErrors = 0;
    this.pvStreak = 0;
    this.pvTimes = [];
    this.pvCurrentDir = null;
    this.pvEndTime = performance.now() + 30000;

    document.getElementById('btn-pv-start')?.classList.add('hidden');
    this.setText('pv-stats', '盯緊正中準星 · 準備！');
    this.schedule(() => this.spawnPeripheralFlash(), 450);

    const tick = () => {
      if (!this.pvRunning) return;
      const rem = Math.max(0, (this.pvEndTime - performance.now()) / 1000);
      this.setText('pv-timer', `${rem.toFixed(1)}s`);
      if (rem <= 0) {
        this.finishPeripheralDrill();
        return;
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private spawnPeripheralFlash(): void {
    if (!this.pvRunning) return;
    this.clearPeripheralPods();
    const dirs: Dir4[] = ['left', 'right', 'up', 'down'];
    const dir = dirs[Math.floor(Math.random() * dirs.length)];
    const isNoGo = Math.random() < 0.25;

    this.pvCurrentDir = dir;
    this.pvIsNoGo = isNoGo;
    this.pvStimStart = performance.now();

    const pod = document.getElementById(`pv-pod-${dir}`);
    if (pod) {
      pod.classList.add(isNoGo ? 'nogo' : Math.random() < 0.5 ? 'go-green' : 'go-gold');
    }

    // Timeout window: red NO-GO disappears after 950ms (counts as inhibition win); GO misses after 1500ms
    const timeoutMs = isNoGo ? 950 : 1500;
    this.schedule(() => {
      if (!this.pvRunning || this.pvCurrentDir !== dir) return;
      this.clearPeripheralPods();
      this.pvCurrentDir = null;
      if (isNoGo) {
        this.pvInhibits++;
        this.pvStreak++;
        this.sfx?.onHit(true);
        this.updatePeripheralHud('✓ 紅點成功抑制！');
      } else {
        this.pvErrors++;
        this.pvStreak = 0;
        this.sfx?.onHit(false);
        this.updatePeripheralHud('⏱ 漏咗一粒光點');
      }
      this.schedule(() => this.spawnPeripheralFlash(), 240 + Math.random() * 260);
    }, timeoutMs);
  }

  private handlePeripheralKey(dir: Dir4): void {
    if (!this.pvRunning || !this.pvCurrentDir) return;
    const targetDir = this.pvCurrentDir;
    const isNoGo = this.pvIsNoGo;
    const ms = Math.round(performance.now() - this.pvStimStart);

    // Clear pending stimulus timeout only (keep rAF countdown running)
    for (const id of this.timeoutIds) window.clearTimeout(id);
    this.timeoutIds = [];
    this.clearPeripheralPods();
    this.pvCurrentDir = null;

    if (isNoGo) {
      this.pvErrors++;
      this.pvStreak = 0;
      this.sfx?.onHit(false);
      this.updatePeripheralHud('❌ 紅點係 NO-GO，忍住唔好按！');
    } else if (dir === targetDir) {
      this.pvHits++;
      this.pvStreak++;
      this.pvTimes.push(ms);
      this.sfx?.onHit(true);
      this.updatePeripheralHud(`✓ ${ms} ms（連擊 ${this.pvStreak}）`);
    } else {
      this.pvErrors++;
      this.pvStreak = 0;
      this.sfx?.onHit(false);
      this.updatePeripheralHud('❌ 按錯方向！保持盯緊中心');
    }

    this.schedule(() => this.spawnPeripheralFlash(), 220 + Math.random() * 260);
  }

  private updatePeripheralHud(note: string): void {
    this.setText('pv-stats', `${note} ｜ 命中 ${this.pvHits} · 抑制 ${this.pvInhibits} · 失誤 ${this.pvErrors}`);
  }

  private finishPeripheralDrill(): void {
    this.pvRunning = false;
    this.clearTimers();
    this.clearPeripheralPods();
    this.pvCurrentDir = null;

    const total = Math.max(1, this.pvHits + this.pvInhibits + this.pvErrors);
    const acc = Math.round(((this.pvHits + this.pvInhibits) / total) * 100);
    const avgMs = this.pvTimes.length
      ? Math.round(this.pvTimes.reduce((a, b) => a + b, 0) / this.pvTimes.length)
      : 999;
    const rank: 'S' | 'A' | 'B' | 'C' =
      acc >= 90 && avgMs <= 360 && this.pvHits >= 12
        ? 'S'
        : acc >= 80 && avgMs <= 460
          ? 'A'
          : acc >= 65
            ? 'B'
            : 'C';

    this.commitRecord('peripheral', avgMs, acc, rank);
    this.setText('pv-timer', `評級 ${rank}`);
    this.setText(
      'pv-stats',
      `30 秒完成！平均餘光反應 ${avgMs} ms ｜ 準確率 ${acc}% ｜ 命中 ${this.pvHits} · 抑制 ${this.pvInhibits} · 失誤 ${this.pvErrors}`
    );
    const btn = document.getElementById('btn-pv-start');
    if (btn) {
      btn.textContent = '🔄 再練 30 秒（Space）';
      btn.classList.remove('hidden');
    }
  }

  private clearPeripheralPods(): void {
    for (const d of ['left', 'right', 'up', 'down'] as Dir4[]) {
      const pod = document.getElementById(`pv-pod-${d}`);
      if (pod) pod.className = `pv-pod pv-${d}`;
    }
  }

  private codeToDir4(code: string): Dir4 | null {
    if (code === 'KeyA' || code === 'ArrowLeft' || code === 'KeyJ') return 'left';
    if (code === 'KeyD' || code === 'ArrowRight' || code === 'KeyL') return 'right';
    if (code === 'KeyW' || code === 'ArrowUp' || code === 'KeyI') return 'up';
    if (code === 'KeyS' || code === 'ArrowDown' || code === 'KeyK') return 'down';
    return null;
  }

  // =====================================================================
  // DRILL 3: ⏱️ 盲計節奏 (5-Round Blind Stopwatch)
  // =====================================================================
  private resetStopwatchView(): void {
    this.clearTimers();
    this.vzPhase = 'IDLE';
    this.setText('vz-target', '目標：3.00s → 12.00s');
    this.setText('vz-clock', '0.00s');
    this.setText('vz-status', '頭 1.2 秒顯示計時，之後畫面變暗靠心算喺目標秒數按 Space！');
    document.getElementById('btn-vz-start')?.classList.remove('hidden');
  }

  private startStopwatchDrill(): void {
    this.clearTimers();
    this.vzRound = 0;
    this.vzErrorsMs = [];
    document.getElementById('btn-vz-start')?.classList.add('hidden');
    this.runNextStopwatchRound();
  }

  private runNextStopwatchRound(): void {
    if (this.vzRound >= this.vzTargets.length) {
      this.finishStopwatchDrill();
      return;
    }
    const targetSec = this.vzTargets[this.vzRound];
    this.vzPhase = 'RUNNING';
    this.vzStartTime = performance.now();

    this.setText('vz-target', `第 ${this.vzRound + 1}/${this.vzTargets.length} 回合 · 目標 ${targetSec.toFixed(1)} 秒`);
    this.setText('vz-status', '默數節奏，認為剛好到達目標時間即按 Space！');

    const clockEl = document.getElementById('vz-clock');
    const tick = () => {
      if (this.vzPhase !== 'RUNNING') return;
      const elapsed = (performance.now() - this.vzStartTime) / 1000;
      if (clockEl) {
        if (elapsed < 1.2) {
          clockEl.textContent = `${elapsed.toFixed(2)}s`;
          clockEl.style.opacity = '1';
        } else {
          clockEl.textContent = '● ● ●';
          clockEl.style.opacity = '0.35';
        }
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private handleStopwatchTrigger(): void {
    if (this.vzPhase === 'IDLE' || this.vzPhase === 'DONE') {
      this.startStopwatchDrill();
      return;
    }
    if (this.vzPhase !== 'RUNNING') return;

    this.clearTimers();
    const targetSec = this.vzTargets[this.vzRound];
    const actualSec = (performance.now() - this.vzStartTime) / 1000;
    const diffSec = actualSec - targetSec;
    const absErrMs = Math.round(Math.abs(diffSec) * 1000);
    this.vzErrorsMs.push(absErrMs);
    this.vzPhase = 'ROUND_RESULT';
    this.vzRound++;

    const clockEl = document.getElementById('vz-clock');
    if (clockEl) {
      clockEl.style.opacity = '1';
      clockEl.textContent = `${actualSec.toFixed(2)}s`;
    }
    const sign = diffSec >= 0 ? '+' : '';
    const verdict = absErrMs <= 160 ? '✦ 驚人節奏感！' : absErrMs <= 350 ? '✓ 好準！' : '👌 調整節奏再試';
    this.sfx?.onHit(absErrMs <= 350);
    this.setText('vz-status', `${verdict} 誤差 ${sign}${diffSec.toFixed(2)}s（${absErrMs} ms）`);

    this.schedule(() => this.runNextStopwatchRound(), 1450);
  }

  private finishStopwatchDrill(): void {
    this.vzPhase = 'DONE';
    const avgErrMs = Math.round(this.vzErrorsMs.reduce((a, b) => a + b, 0) / Math.max(1, this.vzErrorsMs.length));
    const acc = Math.max(0, Math.min(100, Math.round(100 - avgErrMs / 10)));
    const rank: 'S' | 'A' | 'B' | 'C' = avgErrMs <= 190 ? 'S' : avgErrMs <= 360 ? 'A' : avgErrMs <= 620 ? 'B' : 'C';

    this.commitRecord('visualization', avgErrMs, acc, rank);
    this.setText('vz-target', `5 回合完成 · 評級 ${rank}`);
    this.setText('vz-clock', `±${avgErrMs} ms`);
    this.setText('vz-status', `平均時間誤差 ${avgErrMs} ms ｜ 節奏準確度 ${acc}%`);
    const btn = document.getElementById('btn-vz-start');
    if (btn) {
      btn.textContent = '🔄 再練 5 回合（Space）';
      btn.classList.remove('hidden');
    }
  }

  // =====================================================================
  // PERSISTENCE (Versioned JSON + Backup per save-systems skill)
  // =====================================================================
  private commitRecord(id: DrillId, scoreMs: number, accuracy: number, rank: 'S' | 'A' | 'B' | 'C'): void {
    const prev = this.save.drills[id];
    const rankOrder = { S: 4, A: 3, B: 2, C: 1 };
    const next: DrillRecord = prev
      ? {
          bestScoreMs: Math.min(prev.bestScoreMs, scoreMs),
          bestAccuracy: Math.max(prev.bestAccuracy, accuracy),
          bestRank: rankOrder[rank] > rankOrder[prev.bestRank] ? rank : prev.bestRank,
          sessions: prev.sessions + 1,
        }
      : { bestScoreMs: scoreMs, bestAccuracy: accuracy, bestRank: rank, sessions: 1 };

    this.save.drills[id] = next;
    try {
      const old = localStorage.getItem(SAVE_KEY);
      if (old) localStorage.setItem(BACKUP_KEY, old);
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.save));
    } catch {
      // Ignore storage errors
    }
    this.renderRecordBanner(id);
  }

  private loadSave(): TrainingSaveV1 {
    const empty: TrainingSaveV1 = { version: 1, drills: {} };
    for (const key of [SAVE_KEY, BACKUP_KEY]) {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw) as Partial<TrainingSaveV1>;
        if (parsed && parsed.version === 1 && parsed.drills && typeof parsed.drills === 'object') {
          return { version: 1, drills: parsed.drills };
        }
      } catch {
        // Fallback to backup
      }
    }
    return empty;
  }

  private schedule(fn: () => void, ms: number): void {
    const id = window.setTimeout(fn, ms);
    this.timeoutIds.push(id);
  }

  private clearTimers(): void {
    for (const id of this.timeoutIds) window.clearTimeout(id);
    this.timeoutIds = [];
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private setText(id: string, text: string): void {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  }
}
