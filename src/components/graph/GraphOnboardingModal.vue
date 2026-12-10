<!-- src/components/graph/GraphOnboardingModal.vue -->
<script setup lang="ts">
import { ref } from 'vue'

defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()

const step = ref(0)

const STEPS = [
  {
    icon: '🗺️',
    title: '欢迎来到知识图谱',
    desc: '这是你的知识点全景地图，所有知识点之间的前置依赖与延伸关联一目了然！节点圆越大代表考点越核心。',
  },
  {
    icon: '🔓',
    title: '5 状态闯关式解锁',
    desc: '从金色「可学习」起点出发：点击节点阅读精讲公式 → 标记「学习中」 → 通过内置小测验点亮绿色「已掌握」，即可自动解锁后续进阶知识点！',
  },
  {
    icon: '🧭',
    title: '树状图 · 力引导 · 列表自由切换',
    desc: '在左侧卡片可随时切换章节、在「树状图 / 力引导 / 列表」间切换视角，还能点击底部状态标签筛选节点或自定义扩展你的专属考点。',
  },
]

function next() {
  if (step.value < STEPS.length - 1) {
    step.value += 1
  } else {
    step.value = 0
    emit('close')
  }
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="ob-mask" @click.self="emit('close')">
      <div class="ob-card" role="dialog" aria-modal="true">
        <div class="ob-icon">{{ STEPS[step]!.icon }}</div>
        <h3 class="ob-title">{{ STEPS[step]!.title }}</h3>
        <p class="ob-desc">{{ STEPS[step]!.desc }}</p>

        <div class="ob-dots">
          <span
            v-for="(_, i) in STEPS"
            :key="i"
            class="ob-dot"
            :class="{ active: step === i }"
            @click="step = i"
          />
        </div>

        <footer class="ob-foot">
          <button type="button" class="ob-skip" @click="emit('close')">跳过</button>
          <button type="button" class="ob-next" @click="next">
            {{ step < STEPS.length - 1 ? '下一步' : '开始探索图谱' }}
          </button>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.ob-mask {
  position: fixed;
  inset: 0;
  z-index: 1350;
  background: rgba(6, 7, 14, 0.62);
  backdrop-filter: blur(6px);
  display: grid;
  place-items: center;
  padding: 20px;
}

.ob-card {
  width: min(420px, 100%);
  padding: 28px 26px 22px;
  border-radius: 22px;
  background: var(--bg-elevated, #161722);
  border: 1px solid var(--glass-border-strong, rgba(255, 255, 255, 0.14));
  color: var(--text-primary);
  text-align: center;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.42);
}

.ob-icon {
  font-size: 38px;
  margin-bottom: 10px;
}

.ob-title {
  margin: 0 0 10px;
  font-size: 20px;
  font-weight: 800;
}

.ob-desc {
  margin: 0 0 18px;
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--text-secondary);
}

.ob-dots {
  display: flex;
  justify-content: center;
  gap: 7px;
  margin-bottom: 18px;
}

.ob-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--glass-border-strong, rgba(255, 255, 255, 0.2));
  cursor: pointer;
  transition: width 0.2s ease, background 0.2s ease;
}

.ob-dot.active {
  width: 22px;
  background: #22c55e;
}

.ob-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.ob-skip {
  border: 0;
  background: transparent;
  color: var(--text-muted);
  font-size: 13px;
  cursor: pointer;
}

.ob-next {
  padding: 9px 20px;
  border-radius: 12px;
  border: 0;
  background: linear-gradient(135deg, #22c55e, #059669);
  color: #041f12;
  font-size: 13.5px;
  font-weight: 700;
  cursor: pointer;
}
</style>
