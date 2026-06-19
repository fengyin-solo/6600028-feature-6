import { defineStore } from 'pinia'
import { SPHEngine, DEFAULT_PARAMS, PRESETS } from '../utils/sph-engine'
import type { SimParams, Preset, Particle, Milestone, MilestoneType } from '../types'

const MILESTONE_META: Record<MilestoneType, { label: string; color: string }> = {
  impact: { label: '冲击事件', color: '#ef4444' },
  peak_velocity: { label: '速度峰值', color: '#f97316' },
  settling: { label: '趋于稳定', color: '#22c55e' },
  splash: { label: '水花飞溅', color: '#3b82f6' },
  wave_peak: { label: '波浪峰值', color: '#a855f7' },
}

export { MILESTONE_META }

export const useFluidStore = defineStore('fluid', {
  state: () => ({
    engine: null as SPHEngine | null,
    isRunning: false,
    particleCount: 800,
    currentPreset: PRESETS[0],
    params: { ...DEFAULT_PARAMS } as SimParams,
    fps: 0,
    frameCount: 0,
    _animId: null as number | null,
    _lastTime: 0,
    _fpsAccum: 0,
    _fpsFrames: 0,
    milestones: [] as Milestone[],
    autoPause: true,
    pauseDuration: 2000,
    _milestoneIdCounter: 0,
    _lastMilestoneFrame: 0,
    _prevAvgVelocity: 0,
    _peakVelocity: 0,
    _peakVelocityFrame: 0,
    _settlingFrames: 0,
    _activeMilestone: null as Milestone | null,
    _pauseTimeoutId: null as number | null,
    _velocityHistory: [] as number[],
    _isReplaying: false,
  }),
  getters: {
    particleArray: (state) => state.engine?.particles ?? [],
    avgDensity: (state) => {
      if (!state.engine || state.engine.particles.length === 0) return 0
      const sum = state.engine.particles.reduce((s, p) => s + p.density, 0)
      return sum / state.engine.particles.length
    },
    maxVelocity: (state) => {
      if (!state.engine || state.engine.particles.length === 0) return 0
      return Math.max(...state.engine.particles.map(p => Math.sqrt(p.vx * p.vx + p.vy * p.vy)))
    },
    avgVelocity: (state) => {
      if (!state.engine || state.engine.particles.length === 0) return 0
      const sum = state.engine.particles.reduce((s, p) => s + Math.sqrt(p.vx * p.vx + p.vy * p.vy), 0)
      return sum / state.engine.particles.length
    },
    milestoneMeta: () => MILESTONE_META,
  },
  actions: {
    _resetEngineState(keepMilestones = false) {
      const canvas = { width: 800, height: 500 }
      this.engine = new SPHEngine(this.particleCount, canvas.width, canvas.height, this.params)
      this.engine.initParticles(this.currentPreset.initialConfig, this.particleCount)
      this.frameCount = 0
      this.fps = 0
      this._prevAvgVelocity = 0
      this._peakVelocity = 0
      this._peakVelocityFrame = 0
      this._settlingFrames = 0
      this._activeMilestone = null
      this._velocityHistory = []
      if (this._pauseTimeoutId !== null) {
        clearTimeout(this._pauseTimeoutId)
        this._pauseTimeoutId = null
      }
      if (!keepMilestones) {
        this.milestones = []
        this._milestoneIdCounter = 0
        this._lastMilestoneFrame = 0
      }
    },
    initSimulation(preset?: Preset) {
      if (preset) {
        this.currentPreset = preset
        this.params = { ...DEFAULT_PARAMS, ...preset.params }
        this.particleCount = preset.particleCount
      }
      this._isReplaying = false
      this._resetEngineState(false)
    },
    _addMilestone(type: MilestoneType, description: string, value: number) {
      const minFrameGap = 30
      if (this.frameCount - this._lastMilestoneFrame < minFrameGap) return
      this._lastMilestoneFrame = this.frameCount
      const milestone: Milestone = {
        id: ++this._milestoneIdCounter,
        frame: this.frameCount,
        type,
        label: MILESTONE_META[type].label,
        description,
        value,
        timestamp: Date.now(),
      }
      this.milestones.push(milestone)
      this._activeMilestone = milestone
      if (this.autoPause && this.isRunning) {
        this.stop()
        if (this._pauseTimeoutId !== null) {
          clearTimeout(this._pauseTimeoutId)
        }
        this._pauseTimeoutId = window.setTimeout(() => {
          this._activeMilestone = null
          this._pauseTimeoutId = null
          if (this.engine) this.start()
        }, this.pauseDuration)
      }
    },
    _detectMilestones() {
      if (this._isReplaying) return
      if (!this.engine || this.engine.particles.length === 0) return
      const particles = this.engine.particles
      const avgV = this.avgVelocity as number
      const maxV = this.maxVelocity as number
      this._velocityHistory.push(avgV)
      if (this._velocityHistory.length > 60) this._velocityHistory.shift()
      if (maxV > this._peakVelocity) {
        this._peakVelocity = maxV
        this._peakVelocityFrame = this.frameCount
      }
      const velocityDelta = avgV - this._prevAvgVelocity
      if (this._prevAvgVelocity > 0 && velocityDelta > this._prevAvgVelocity * 0.25 && maxV > 80) {
        this._addMilestone('impact', `粒子群速度急剧上升，最大速度 ${maxV.toFixed(1)}`, maxV)
      }
      if (this.frameCount >= 60 && this._velocityHistory.length >= 30) {
        const recent = this._velocityHistory.slice(-20)
        const earlier = this._velocityHistory.slice(-40, -20)
        if (earlier.length > 0 && recent.length > 0) {
          const recentAvg = recent.reduce((a, b) => a + b, 0) / recent.length
          const earlierAvg = earlier.reduce((a, b) => a + b, 0) / earlier.length
          if (recentAvg < earlierAvg * 0.5 && avgV < 20 && maxV < 50) {
            this._settlingFrames++
            if (this._settlingFrames >= 10) {
              this._addMilestone('settling', `流体趋于稳定，平均速度 ${avgV.toFixed(1)}`, avgV)
              this._settlingFrames = 0
            }
          } else {
            this._settlingFrames = 0
          }
        }
      }
      if (this.frameCount > 0 && this.frameCount === this._peakVelocityFrame + 5 && this._peakVelocity > 100) {
        this._addMilestone('peak_velocity', `达到速度峰值 ${this._peakVelocity.toFixed(1)}`, this._peakVelocity)
      }
      let highParticles = 0
      let bottomHighV = 0
      for (const p of particles) {
        if (p.y < 100 && Math.sqrt(p.vx * p.vx + p.vy * p.vy) > 50) {
          highParticles++
        }
        if (p.y > 400 && Math.abs(p.vy) > 60) {
          bottomHighV++
        }
      }
      if (highParticles > 20 && this.currentPreset.name !== 'wave') {
        this._addMilestone('splash', `${highParticles} 个粒子向上飞溅，可能产生水花`, highParticles)
      }
      if (this.currentPreset.name === 'wave') {
        let minY = Infinity
        let maxY = -Infinity
        const cols: Record<number, number[]> = {}
        for (const p of particles) {
          const cx = Math.floor(p.x / 20)
          if (!cols[cx]) cols[cx] = []
          cols[cx].push(p.y)
        }
        const surfaceYs = Object.values(cols).map(ys => Math.min(...ys))
        if (surfaceYs.length >= 5) {
          const avgSurface = surfaceYs.reduce((a, b) => a + b, 0) / surfaceYs.length
          const variance = surfaceYs.reduce((s, y) => s + (y - avgSurface) ** 2, 0) / surfaceYs.length
          const amp = Math.sqrt(variance)
          if (amp > 25 && maxV > 40) {
            this._addMilestone('wave_peak', `波浪振幅达到 ${amp.toFixed(1)}`, amp)
          }
        }
      }
      this._prevAvgVelocity = avgV
    },
    start() {
      if (this.isRunning || !this.engine) return
      this._isReplaying = false
      this.isRunning = true
      this._lastTime = performance.now()
      this._fpsAccum = 0
      this._fpsFrames = 0
      const loop = (now: number) => {
        if (!this.isRunning || !this.engine) return
        const elapsed = now - this._lastTime
        this._lastTime = now
        this._fpsAccum += elapsed
        this._fpsFrames++
        if (this._fpsAccum >= 500) {
          this.fps = Math.round(this._fpsFrames / (this._fpsAccum / 1000))
          this._fpsAccum = 0
          this._fpsFrames = 0
        }
        const subSteps = 3
        for (let s = 0; s < subSteps; s++) {
          this.engine.step()
        }
        this.frameCount++
        this._detectMilestones()
        this._animId = requestAnimationFrame(loop)
      }
      this._animId = requestAnimationFrame(loop)
    },
    stop() {
      this.isRunning = false
      if (this._animId !== null) {
        cancelAnimationFrame(this._animId)
        this._animId = null
      }
    },
    reset() {
      this.stop()
      this.initSimulation(this.currentPreset)
    },
    stepOnce() {
      if (!this.engine || this.isRunning) return
      const subSteps = 3
      for (let s = 0; s < subSteps; s++) {
        this.engine.step()
      }
      this.frameCount++
      this._detectMilestones()
    },
    updateParam(key: keyof SimParams, value: number) {
      this.params[key] = value
      if (this.engine) {
        this.engine.params[key] = value
        if (key === 'smoothingRadius') {
          this.engine['cellSize'] = value
        }
      }
    },
    toggleAutoPause() {
      this.autoPause = !this.autoPause
    },
    setPauseDuration(ms: number) {
      this.pauseDuration = ms
    },
    jumpToMilestone(milestone: Milestone) {
      if (!this.engine) return
      this.stop()
      this._isReplaying = true
      this._resetEngineState(true)
      while (this.frameCount < milestone.frame) {
        const subSteps = 3
        for (let s = 0; s < subSteps; s++) {
          this.engine.step()
        }
        this.frameCount++
      }
      this._activeMilestone = milestone
    },
    clearMilestones() {
      this.milestones = []
      this._milestoneIdCounter = 0
      this._lastMilestoneFrame = 0
      this._peakVelocity = 0
      this._peakVelocityFrame = 0
      this._settlingFrames = 0
    },
  },
})
