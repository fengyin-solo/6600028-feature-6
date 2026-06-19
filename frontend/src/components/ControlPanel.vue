<script setup lang="ts">
import { useFluidStore } from '../store/fluid'
import { PRESETS } from '../utils/sph-engine'
import type { Preset, Milestone } from '../types'

const store = useFluidStore()

function selectPreset(preset: Preset) {
  store.initSimulation(preset)
}

function toggleRun() {
  if (store.isRunning) {
    store.stop()
  } else {
    store.start()
  }
}

function reset() {
  store.reset()
}

function stepOnce() {
  store.stepOnce()
}

function onGravity(e: Event) {
  store.updateParam('gravity', parseFloat((e.target as HTMLInputElement).value))
}
function onViscosity(e: Event) {
  store.updateParam('viscosity', parseFloat((e.target as HTMLInputElement).value))
}
function onSmoothingRadius(e: Event) {
  store.updateParam('smoothingRadius', parseFloat((e.target as HTMLInputElement).value))
}
function onParticleCount(e: Event) {
  store.particleCount = parseInt((e.target as HTMLInputElement).value)
}
function onDt(e: Event) {
  store.updateParam('dt', parseFloat((e.target as HTMLInputElement).value))
}
function onPauseDuration(e: Event) {
  store.setPauseDuration(parseInt((e.target as HTMLInputElement).value))
}
function jumpTo(m: Milestone) {
  store.jumpToMilestone(m)
}
</script>

<template>
  <div class="w-72 bg-gray-800 rounded-lg border border-gray-700 p-4 flex flex-col gap-3 overflow-auto h-full">
    <!-- Presets -->
    <div>
      <h3 class="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">预设场景</h3>
      <div class="grid grid-cols-2 gap-2">
        <button
          v-for="preset in PRESETS"
          :key="preset.name"
          @click="selectPreset(preset)"
          class="text-xs px-2 py-2 rounded transition text-left"
          :class="store.currentPreset.name === preset.name
            ? 'bg-blue-600 text-white'
            : 'bg-gray-700 text-gray-300 hover:bg-gray-600'"
        >
          {{ preset.label }}
        </button>
      </div>
      <p class="text-xs text-gray-500 mt-1">{{ store.currentPreset.description }}</p>
    </div>

    <!-- Controls -->
    <div class="flex gap-2">
      <button
        @click="toggleRun"
        class="flex-1 py-2 rounded text-sm font-medium transition"
        :class="store.isRunning
          ? 'bg-red-600 hover:bg-red-700 text-white'
          : 'bg-green-600 hover:bg-green-700 text-white'"
      >
        {{ store.isRunning ? '暂停' : '开始' }}
      </button>
      <button
        @click="reset"
        class="flex-1 bg-gray-700 hover:bg-gray-600 text-gray-200 py-2 rounded text-sm transition"
      >
        重置
      </button>
      <button
        @click="stepOnce"
        :disabled="store.isRunning"
        class="flex-1 bg-gray-700 hover:bg-gray-600 disabled:opacity-40 text-gray-200 py-2 rounded text-sm transition"
      >
        单步
      </button>
    </div>

    <!-- Auto-pause settings -->
    <div class="bg-gray-900 rounded p-3 space-y-2">
      <div class="flex items-center justify-between">
        <h3 class="text-xs font-semibold text-gray-400 uppercase tracking-wider">关键时刻自动停顿</h3>
        <button
          @click="store.toggleAutoPause()"
          class="relative inline-flex h-5 w-9 items-center rounded-full transition"
          :class="store.autoPause ? 'bg-blue-600' : 'bg-gray-600'"
        >
          <span
            class="inline-block h-3.5 w-3.5 transform rounded-full bg-white transition"
            :class="store.autoPause ? 'translate-x-5' : 'translate-x-0.5'"
          />
        </button>
      </div>
      <div>
        <label class="flex justify-between text-xs text-gray-400 mb-1">
          <span>停顿时长</span>
          <span class="text-gray-300">{{ (store.pauseDuration / 1000).toFixed(1) }}s</span>
        </label>
        <input
          type="range" min="500" max="5000" step="500"
          :value="store.pauseDuration"
          @input="onPauseDuration"
          class="w-full accent-blue-500 h-1.5"
          :disabled="!store.autoPause"
        />
      </div>
    </div>

    <!-- Timeline -->
    <div class="space-y-2">
      <div class="flex items-center justify-between">
        <h3 class="text-xs font-semibold text-gray-400 uppercase tracking-wider">时间轴</h3>
        <button
          v-if="store.milestones.length > 0"
          @click="store.clearMilestones()"
          class="text-xs text-gray-500 hover:text-gray-300 transition"
        >
          清除
        </button>
      </div>
      <div class="relative h-6 bg-gray-900 rounded overflow-hidden">
        <div
          class="absolute top-0 left-0 h-full bg-blue-600/30 transition-all"
          :style="{ width: `${Math.min((store.frameCount / Math.max(store.frameCount, 300)) * 100, 100)}%` }"
        />
        <div
          v-for="m in store.milestones"
          :key="m.id"
          class="absolute top-0 w-0.5 h-full transition-opacity cursor-pointer hover:opacity-100"
          :style="{
            left: `${(m.frame / Math.max(store.frameCount, 300)) * 100}%`,
            backgroundColor: store.milestoneMeta[m.type].color,
            opacity: store._activeMilestone?.id === m.id ? 1 : 0.7,
          }"
          :title="`${m.label} - Frame ${m.frame}`"
          @click="jumpTo(m)"
        />
        <div
          class="absolute top-0 w-0.5 h-full bg-white"
          :style="{ left: `${Math.min((store.frameCount / Math.max(store.frameCount, 300)) * 100, 100)}%` }"
        />
      </div>
      <p class="text-[10px] text-gray-500 text-center">Frame {{ store.frameCount }} · 标记 {{ store.milestones.length }} 个关键时刻</p>
    </div>

    <!-- Milestone list -->
    <div v-if="store.milestones.length > 0" class="space-y-1.5 max-h-40 overflow-auto pr-1">
      <div
        v-for="m in store.milestones.slice().reverse()"
        :key="m.id"
        @click="jumpTo(m)"
        class="bg-gray-900 rounded px-2 py-1.5 cursor-pointer transition hover:bg-gray-700 border-l-2"
        :class="store._activeMilestone?.id === m.id ? 'bg-gray-700' : ''"
        :style="{ borderLeftColor: store.milestoneMeta[m.type].color }"
      >
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium" :style="{ color: store.milestoneMeta[m.type].color }">
            {{ m.label }}
          </span>
          <span class="text-[10px] text-gray-500 font-mono">#{{ m.frame }}</span>
        </div>
        <p class="text-[10px] text-gray-400 mt-0.5">{{ m.description }}</p>
      </div>
    </div>
    <div v-else class="bg-gray-900/50 rounded px-2 py-3 text-center">
      <p class="text-xs text-gray-500">开始模拟后将自动标记关键时刻</p>
    </div>

    <!-- Parameters -->
    <div class="space-y-3">
      <h3 class="text-xs font-semibold text-gray-400 uppercase tracking-wider">模拟参数</h3>

      <div>
        <label class="flex justify-between text-xs text-gray-400 mb-1">
          <span>重力</span>
          <span class="text-gray-300">{{ store.params.gravity.toFixed(1) }}</span>
        </label>
        <input
          type="range" min="0" max="20" step="0.1"
          :value="store.params.gravity"
          @input="onGravity"
          class="w-full accent-blue-500 h-1.5"
        />
      </div>

      <div>
        <label class="flex justify-between text-xs text-gray-400 mb-1">
          <span>粘性</span>
          <span class="text-gray-300">{{ store.params.viscosity.toFixed(1) }}</span>
        </label>
        <input
          type="range" min="0" max="5" step="0.1"
          :value="store.params.viscosity"
          @input="onViscosity"
          class="w-full accent-blue-500 h-1.5"
        />
      </div>

      <div>
        <label class="flex justify-between text-xs text-gray-400 mb-1">
          <span>光滑半径</span>
          <span class="text-gray-300">{{ store.params.smoothingRadius.toFixed(0) }}</span>
        </label>
        <input
          type="range" min="10" max="50" step="1"
          :value="store.params.smoothingRadius"
          @input="onSmoothingRadius"
          class="w-full accent-blue-500 h-1.5"
        />
      </div>

      <div>
        <label class="flex justify-between text-xs text-gray-400 mb-1">
          <span>粒子数量</span>
          <span class="text-gray-300">{{ store.particleCount }}</span>
        </label>
        <input
          type="range" min="200" max="2000" step="50"
          :value="store.particleCount"
          @input="onParticleCount"
          class="w-full accent-blue-500 h-1.5"
        />
        <p class="text-xs text-gray-600 mt-0.5">重置后生效</p>
      </div>

      <div>
        <label class="flex justify-between text-xs text-gray-400 mb-1">
          <span>时间步长</span>
          <span class="text-gray-300">{{ store.params.dt.toFixed(4) }}</span>
        </label>
        <input
          type="range" min="0.001" max="0.02" step="0.001"
          :value="store.params.dt"
          @input="onDt"
          class="w-full accent-blue-500 h-1.5"
        />
      </div>
    </div>

    <!-- Stats -->
    <div class="pt-3 border-t border-gray-700">
      <h3 class="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">运行状态</h3>
      <div class="grid grid-cols-2 gap-2 text-xs">
        <div class="bg-gray-900 rounded px-2 py-1.5">
          <span class="text-gray-500">FPS</span>
          <p class="text-green-400 font-mono text-sm">{{ store.fps }}</p>
        </div>
        <div class="bg-gray-900 rounded px-2 py-1.5">
          <span class="text-gray-500">粒子数</span>
          <p class="text-blue-400 font-mono text-sm">{{ store.particleArray.length }}</p>
        </div>
        <div class="bg-gray-900 rounded px-2 py-1.5">
          <span class="text-gray-500">平均密度</span>
          <p class="text-yellow-400 font-mono text-sm">{{ store.avgDensity.toFixed(0) }}</p>
        </div>
        <div class="bg-gray-900 rounded px-2 py-1.5">
          <span class="text-gray-500">最大速度</span>
          <p class="text-red-400 font-mono text-sm">{{ store.maxVelocity.toFixed(1) }}</p>
        </div>
      </div>
    </div>
  </div>
</template>
