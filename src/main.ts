import './assets/main.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import { dismissDomBootSplash } from './composables/useRouteTransition'
import router from './router'

const app = createApp(App)

app.use(createPinia())
app.use(router)

app.mount('#app')

// 等待首屏路由（含异步分包）就绪，由状态机补满至少 1 个完整开屏周期后平滑消散
void router.isReady().finally(() => {
  dismissDomBootSplash()
})
