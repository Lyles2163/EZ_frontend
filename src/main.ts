import './assets/main.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import { homeReadiness } from './composables/useHomeReadiness'
import { dismissDomBootSplash } from './composables/useRouteTransition'
import router from './router'

const app = createApp(App)

app.use(createPinia())
app.use(router)

app.mount('#app')

// 等待首屏路由就绪；若当前为首页，须等首屏及五幕全部组件加载并完成首帧绘制后再平滑消散开屏
void router.isReady().finally(() => {
  if (router.currentRoute.value.name === 'home') {
    void homeReadiness.waitForReady().finally(() => {
      dismissDomBootSplash()
    })
    return
  }
  dismissDomBootSplash()
})
