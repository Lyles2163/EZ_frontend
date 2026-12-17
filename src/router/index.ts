import {
  createRouter,
  createWebHistory,
  isNavigationFailure,
  NavigationFailureType,
} from 'vue-router'
import { setUnauthorizedHandler } from '../api/request'
import {
  classifyNavigation,
  resolveTopLevelGroup,
  type TopLevelGroup,
} from '../composables/routeTransitionMeta'
import { homeReadiness } from '../composables/useHomeReadiness'
import { routeTransition } from '../composables/useRouteTransition'
import { resolveRedirect, useAuthStore } from '../stores/auth'

const loadHome = () => import('../views/Home.vue')
const loadLogin = () => import('../views/Login.vue')
const loadUser = () => import('../views/User/Index.vue')
const loadPracticeLayout = () => import('../views/Practice/Layout.vue')
const loadPracticeSubject = () => import('../views/Practice/Subject.vue')
const loadAiLayout = () => import('../views/AI/Layout.vue')
const loadAiChat = () => import('../views/AI/Chat.vue')
const loadCommunity = () => import('../views/Community/Index.vue')
const loadMessageWall = () => import('../views/MessageWall/Index.vue')

const TOP_MODULE_LOADERS: Record<TopLevelGroup, Array<() => Promise<unknown>>> = {
  home: [loadHome],
  login: [loadLogin],
  user: [loadUser],
  practice: [loadPracticeLayout, loadPracticeSubject],
  ai: [loadAiLayout, loadAiChat],
  community: [loadCommunity],
  'message-wall': [loadMessageWall],
}

const prefetchedGroups = new Set<TopLevelGroup>()

/** 导航悬停/聚焦时的静默意图预加载：每个顶层模块仅触发一次，吞掉瞬时网络错误 */
export function prefetchTopModule(path: string): void {
  const group = resolveTopLevelGroup(path)
  if (prefetchedGroups.has(group)) return
  prefetchedGroups.add(group)

  const loaders = TOP_MODULE_LOADERS[group]
  for (const load of loaders) {
    void load().catch(() => {
      prefetchedGroups.delete(group)
    })
  }
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'home',
      component: loadHome,
      meta: { title: '首页' }
    },
    {
      path: '/login',
      name: 'login',
      component: loadLogin,
      meta: { title: '登录' }
    },
    {
      path: '/oauth/callback/:provider',
      name: 'oauth-callback',
      component: () => import('../views/OAuthCallback.vue'),
      meta: { title: '第三方登录' }
    },
    {
      path: '/user',
      name: 'user',
      component: loadUser,
      meta: { title: '用户模块', requiresAuth: true }
    },
    {
      path: '/practice',
      component: loadPracticeLayout,
      // 练习侧 9 个接口全部要身份（无令牌直连回 40100，经网关回 HTTP 401），
      // 未登录进来只会是一屏错误条，不如挡在登录页
      meta: { title: '刷题模块', requiresAuth: true },
      children: [
        { path: '', redirect: { name: 'practice-subject' } },
        {
          path: 'subject',
          name: 'practice-subject',
          component: loadPracticeSubject,
        },
        {
          path: 'drill',
          name: 'practice-drill',
          component: () => import('../views/Practice/Drill.vue'),
        },
        {
          path: 'graph',
          name: 'practice-graph',
          component: () => import('../views/Practice/KnowledgeGraph.vue'),
        },
        {
          path: 'wrong',
          name: 'practice-wrong',
          component: () => import('../views/Practice/Wrong.vue'),
        },
        {
          path: 'favorite',
          name: 'practice-favorite',
          component: () => import('../views/Practice/Favorite.vue'),
        },
        {
          path: 'manage',
          name: 'practice-manage',
          component: () => import('../views/Practice/Manage.vue'),
        },
        {
          path: 'delete',
          name: 'practice-delete',
          component: () => import('../views/Practice/SubjectDelete.vue'),
        },
        {
          path: 'oj',
          name: 'practice-oj',
          component: () => import('../views/Practice/OjList.vue'),
        },
        {
          // 详情页把题号放进路径：刷新/分享都还能回到同一题。
          // 组件内自己读 route.params.id，所以不传 props
          path: 'oj/:id',
          name: 'practice-oj-problem',
          component: () => import('../views/Practice/OjProblem.vue'),
        },
        {
          path: 'review',
          name: 'practice-review',
          component: () => import('../views/Practice/ShareReview.vue'),
        },
      ],
    },
    {
      path: '/ai',
      component: loadAiLayout,
      meta: { title: 'AI模块', requiresAuth: true },
      children: [
        { path: '', name: 'ai-chat', component: loadAiChat },
        { path: 'images', name: 'ai-images', component: () => import('../views/AI/Images.vue') },
        { path: 'plugins', name: 'ai-plugins', component: () => import('../views/AI/Plugins.vue') },
        { path: 'rag', name: 'ai-rag', component: () => import('../views/AI/Rag.vue') },
        { path: 'question-import', name: 'ai-question-import', component: () => import('../views/AI/QuestionImport.vue') },
        { path: 'settings', name: 'ai-settings', component: () => import('../views/AI/Settings.vue') }
      ]
    },
    {
      path: '/community',
      name: 'community',
      component: loadCommunity,
      meta: { title: '圈子模块', requiresAuth: true }
    },
    {
      path: '/message-wall',
      name: 'message-wall',
      component: loadMessageWall,
      meta: { title: '留言墙', requiresAuth: true }
    }
  ]
})

// 必须在回调体内取 store：main.ts 先 import 本文件、后才 app.use(createPinia())
router.beforeEach((to) => {
  const auth = useAuthStore()
  const needsAuth = to.matched.some(record => record.meta.requiresAuth)

  if (needsAuth && !auth.isLoggedIn) {
    return { path: '/login', query: { redirect: to.fullPath } }
  }
  if (to.path === '/login' && auth.isLoggedIn) {
    return { path: resolveRedirect(to.query.redirect) }
  }
})

// 路由切换加载状态机：紧跟在鉴权守卫之后，重定向后才会命中目标模块，避免错误模块闪烁
let currentNavToken: number | null = null

router.beforeEach((to, from) => {
  const kind = classifyNavigation(
    { path: from.path, fullPath: from.fullPath, matchedCount: from.matched.length },
    { path: to.path, fullPath: to.fullPath, matchedCount: to.matched.length },
  )

  if ((kind === 'initial' || kind === 'top-level') && to.name === 'home') {
    homeReadiness.expectNextMount()
  } else if (kind !== 'same') {
    homeReadiness.cancelExpected()
  }

  if (kind === 'top-level') {
    currentNavToken = routeTransition.beginTopLevel(to.path)
  } else if (kind === 'subpage') {
    currentNavToken = routeTransition.beginSubpage(to.path)
  }
})

router.afterEach((to, _from, failure) => {
  if (failure && !isNavigationFailure(failure, NavigationFailureType.cancelled)) {
    homeReadiness.cancelExpected()
  }

  const token = currentNavToken
  if (token === null) return

  // 被后续更新的导航取消时，新导航已经接管状态机，不可提前释放
  if (isNavigationFailure(failure, NavigationFailureType.cancelled)) return

  currentNavToken = null
  if (failure) {
    routeTransition.failNavigation(token)
  } else if (to.name === 'home') {
    void homeReadiness.waitForReady().finally(() => {
      routeTransition.completeNavigation(token)
    })
  } else {
    routeTransition.completeNavigation(token)
  }
})

router.onError(() => {
  homeReadiness.cancelExpected()
  if (currentNavToken !== null) {
    const token = currentNavToken
    currentNavToken = null
    routeTransition.failNavigation(token)
  }
})

// 401/403 统一收口。放在这里而不是 store：store import router 会和 router import store 成环。
setUnauthorizedHandler(() => {
  const auth = useAuthStore()
  if (!auth.token) return
  const from = router.currentRoute.value.fullPath
  auth.clear()
  if (router.currentRoute.value.path !== '/login') {
    void router.replace({ path: '/login', query: { redirect: from } })
  }
})

export default router
