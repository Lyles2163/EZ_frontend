<!-- src/components/community/MomentsFeedPanel.vue -->
<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  formatRelativeTimeZh,
  uploadCommunityMedia,
  type ClassCardVO,
  type CreatePostReq,
  type PostCommentVO,
  type PostFeedScope,
  type PostVO,
  type PostVisibility,
} from '../../api/community'
import BorderGlow from '../vuebits/BorderGlow.vue'
import SpecularButton from '../button/SpecularButton.vue'
import EmptyState from '../practice/EmptyState.vue'
import AuthAvatar from './AuthAvatar.vue'
import AuthImage from './AuthImage.vue'
import { useMinimalMode } from '../../composables/useMinimalMode'
import { useTheme } from '../../composables/useTheme'

const props = defineProps<{
  posts: PostVO[]
  scope: PostFeedScope
  hasMore: boolean
  loading: boolean
  loadingMore: boolean
  activeClass: ClassCardVO | null
}>()

const emit = defineEmits<{
  changeScope: [scope: PostFeedScope]
  loadMore: []
  publish: [req: CreatePostReq]
  deletePost: [postId: number]
  toggleLike: [postId: number]
  addComment: [postId: number, content: string, replyToCommentId: number | null]
  deleteComment: [postId: number, commentId: number]
}>()

const theme = useTheme()
const { isMinimalActive } = useMinimalMode()

const composerGlow = computed(() =>
  theme.value === 'dark'
    ? { bg: '#11111c', glowColor: '38 90 58', colors: ['#f59e0b', '#fb923c', '#818cf8'] }
    : { bg: '#ffffff', glowColor: '36 86 52', colors: ['#d97706', '#ea580c', '#6366f1'] },
)

const ctaColors = computed(() =>
  theme.value === 'dark'
    ? { tint: '#f59e0b', line: '#fcd34d', base: '#2b1d07', bg: '#14100a', text: '#fef3c7' }
    : { tint: '#d97706', line: '#f59e0b', base: '#fef3c7', bg: '#fffbeb', text: '#78350f' },
)

// 发布器状态
const draftContent = ref('')
const draftVisibility = ref<PostVisibility>('PUBLIC')
const draftImages = ref<string[]>([])
const draftTags = ref<string[]>([])
const customTagInput = ref('')
const uploadingImages = ref(false)
const publishing = ref(false)
const composerError = ref<string | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)

const PRESET_TAGS = ['刷题打卡', '错题复盘', '学习笔记', '每日一题', '求解答', '经验分享']

// 评论输入与回复目标（按 postId 记录）
const commentDrafts = ref<Record<number, string>>({})
const replyTarget = ref<Record<number, { commentId: number; authorName: string } | null>>({})
const openCommentBox = ref<Record<number, boolean>>({})

// 灯箱预览
const lightboxUrl = ref<string | null>(null)

function togglePresetTag(tag: string) {
  if (draftTags.value.includes(tag)) {
    draftTags.value = draftTags.value.filter(t => t !== tag)
  } else if (draftTags.value.length < 5) {
    draftTags.value = [...draftTags.value, tag]
  }
}

function addCustomTag() {
  const clean = customTagInput.value.trim().replace(/^#/, '')
  if (!clean) return
  if (!draftTags.value.includes(clean) && draftTags.value.length < 5) {
    draftTags.value = [...draftTags.value, clean]
  }
  customTagInput.value = ''
}

function triggerImagePicker() {
  fileInputRef.value?.click()
}

async function onFilesSelected(ev: Event) {
  const input = ev.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  if (files.length === 0) return

  const remaining = 9 - draftImages.value.length
  if (remaining <= 0) {
    composerError.value = '一条动态最多配 9 张图片'
    return
  }

  composerError.value = null
  uploadingImages.value = true
  try {
    for (const file of files.slice(0, remaining)) {
      const url = await uploadCommunityMedia(file)
      draftImages.value = [...draftImages.value, url]
    }
  } catch (err) {
    composerError.value = err instanceof Error ? err.message : '图片上传失败'
  } finally {
    uploadingImages.value = false
  }
}

function removeDraftImage(idx: number) {
  draftImages.value = draftImages.value.filter((_, i) => i !== idx)
}

async function handlePublish() {
  composerError.value = null
  const text = draftContent.value.trim()
  if (!text && draftImages.value.length === 0) {
    composerError.value = '写点今天的学习心得，或者分享一张笔记截图吧！'
    return
  }
  if (draftVisibility.value === 'CLASS' && !props.activeClass) {
    composerError.value = '请先在左侧加入或选择一个班级，再发布仅本班可见动态'
    return
  }
  publishing.value = true
  try {
    emit('publish', {
      content: text,
      classId: props.activeClass?.id ?? null,
      visibility: draftVisibility.value,
      images: [...draftImages.value],
      tags: [...draftTags.value],
    })
    draftContent.value = ''
    draftImages.value = []
    draftTags.value = []
  } finally {
    setTimeout(() => {
      publishing.value = false
    }, 300)
  }
}

function openReply(postId: number, comment?: PostCommentVO) {
  openCommentBox.value[postId] = true
  if (comment) {
    replyTarget.value[postId] = { commentId: comment.id, authorName: comment.authorName }
  } else {
    replyTarget.value[postId] = null
  }
}

function sendComment(postId: number) {
  const txt = (commentDrafts.value[postId] ?? '').trim()
  if (!txt) return
  const target = replyTarget.value[postId]
  emit('addComment', postId, txt, target?.commentId ?? null)
  commentDrafts.value[postId] = ''
  replyTarget.value[postId] = null
}

function photoGridClass(count: number): string {
  if (count === 1) return 'grid-1'
  if (count === 2 || count === 4) return 'grid-2'
  return 'grid-3'
}
</script>

<template>
  <section class="moments-wrap" :class="{ 'is-minimal': isMinimalActive }">
    <!-- 朋友圈动态发布卡 -->
    <BorderGlow
      class="composer-glow"
      :background-color="composerGlow.bg"
      :glow-color="composerGlow.glowColor"
      :colors="composerGlow.colors"
      :border-radius="20"
    >
      <div class="composer">
        <div class="composer-top">
          <span v-if="!isMinimalActive" class="composer-eyebrow">MOMENTS COMPOSER</span>
          <span v-else class="composer-min-title">发布动态</span>
          <div class="vis-pills">
            <button
              type="button"
              class="vis-pill"
              :class="{ active: draftVisibility === 'PUBLIC' }"
              @click="draftVisibility = 'PUBLIC'"
            >
              {{ isMinimalActive ? '公开学友圈' : '🌐 公开学友圈' }}
            </button>
            <button
              type="button"
              class="vis-pill"
              :class="{ active: draftVisibility === 'CLASS' }"
              :disabled="!activeClass"
              :title="activeClass ? `仅 ${activeClass.name} 成员可见` : '加入班级后可用'"
              @click="draftVisibility = 'CLASS'"
            >
              {{ isMinimalActive ? '仅本班可见' : '🏫 仅本班可见' }}
            </button>
          </div>
        </div>

        <textarea
          v-model="draftContent"
          class="composer-textarea"
          rows="3"
          maxlength="2000"
          placeholder="记录今日刷题收获、晒出满分页成绩单，或抛出难题与同学们讨论..."
        />

        <!-- 已上传图片预览 -->
        <div v-if="draftImages.length > 0" class="draft-imgs">
          <div v-for="(url, idx) in draftImages" :key="url + idx" class="draft-thumb">
            <AuthImage :src="url" alt="待发配图" @preview="u => (lightboxUrl = u)" />
            <button
              type="button"
              class="draft-thumb__del"
              aria-label="移除图片"
              @click="removeDraftImage(idx)"
            >
              ×
            </button>
          </div>
        </div>

        <!-- 话题标签 -->
        <div class="tag-picker">
          <button
            v-for="tag in PRESET_TAGS"
            :key="tag"
            type="button"
            class="tag-chip"
            :class="{ active: draftTags.includes(tag) }"
            @click="togglePresetTag(tag)"
          >
            #{{ tag }}
          </button>
          <input
            v-model="customTagInput"
            class="tag-input"
            maxlength="16"
            placeholder="+ 自定义话题回车"
            @keyup.enter="addCustomTag"
          />
        </div>

        <p v-if="composerError" class="composer-err">{{ composerError }}</p>

        <footer class="composer-foot">
          <div class="composer-tools">
            <input
              ref="fileInputRef"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              multiple
              hidden
              @change="onFilesSelected"
            />
            <button
              type="button"
              class="tool-btn"
              :disabled="uploadingImages || draftImages.length >= 9"
              @click="triggerImagePicker"
            >
              {{ isMinimalActive ? (uploadingImages ? '上传中...' : `添加图片 (${draftImages.length}/9)`) : `🖼️ ${uploadingImages ? '上传中...' : `添加图片 (${draftImages.length}/9)`}` }}
            </button>
            <span v-if="activeClass && draftVisibility === 'CLASS'" class="class-bind-hint">
              将同步发布至「{{ activeClass.name }}」
            </span>
          </div>

          <div class="composer-cta-wrap">
            <button
              v-if="isMinimalActive"
              type="button"
              class="composer-min-submit"
              :disabled="publishing || uploadingImages"
              @click="handlePublish"
            >
              {{ publishing ? '发布中...' : '发布动态' }}
            </button>
            <SpecularButton
              v-else
              size="sm"
              :disabled="publishing || uploadingImages"
              :tint="ctaColors.tint"
              :line-color="ctaColors.line"
              :base-color="ctaColors.base"
              :background-color="ctaColors.bg"
              :text-color="ctaColors.text"
              @click="handlePublish"
            >
              {{ publishing ? '发布中...' : '发布动态' }}
            </SpecularButton>
          </div>
        </footer>
      </div>
    </BorderGlow>

    <!-- 信息流范围切换 -->
    <div class="feed-bar">
      <div class="scope-tabs">
        <button
          type="button"
          class="scope-btn"
          :class="{ active: scope === 'all' }"
          @click="emit('changeScope', 'all')"
        >
          全部圈子动态
        </button>
        <button
          v-if="activeClass"
          type="button"
          class="scope-btn"
          :class="{ active: scope === 'class' }"
          @click="emit('changeScope', 'class')"
        >
          仅看「{{ activeClass.name }}」
        </button>
      </div>
      <span class="feed-count">共 {{ posts.length }} 条动态</span>
    </div>

    <div v-if="loading && posts.length === 0" class="feed-loading">正在拉取学友圈动态...</div>

    <EmptyState
      v-else-if="posts.length === 0"
      title="圈子暂时还很安静"
      hint="发出第一条打卡动态，晒出你的刷题成果吧！"
    />

    <!-- 朋友圈动态列表 -->
    <div v-else class="post-list">
      <article v-for="post in posts" :key="post.id" class="post-card">
        <div class="post-left">
          <AuthAvatar :src="post.authorAvatarUrl" :name="post.authorName" :size="44" />
        </div>

        <div class="post-right">
          <header class="post-head">
            <div class="post-author-line">
              <strong class="post-author">{{ post.authorName }}</strong>
              <span
                v-if="post.authorRoleTag === '老师'"
                class="role-tag role-tag--teacher"
              >
                老师
              </span>
              <span v-if="post.className" class="class-tag">
                {{ post.visibility === 'CLASS' ? (isMinimalActive ? '仅本班 · ' : '🔒 ') : '' }}{{ post.className }}
              </span>
            </div>
            <div class="post-head-right">
              <span class="post-time">{{ formatRelativeTimeZh(post.createdAt) }}</span>
              <button
                v-if="post.canDelete"
                type="button"
                class="post-del"
                @click="emit('deletePost', post.id)"
              >
                删除
              </button>
            </div>
          </header>

          <p v-if="post.content" class="post-body">{{ post.content }}</p>

          <div v-if="post.tags.length > 0" class="post-tags">
            <span v-for="t in post.tags" :key="t" class="post-tag">#{{ t }}</span>
          </div>

          <!-- 九宫格配图 -->
          <div
            v-if="post.images.length > 0"
            class="post-photos"
            :class="photoGridClass(post.images.length)"
          >
            <div v-for="(img, idx) in post.images" :key="img + idx" class="photo-cell">
              <AuthImage :src="img" alt="动态配图" @preview="u => (lightboxUrl = u)" />
            </div>
          </div>

          <!-- 点赞与评论操作行 -->
          <div class="post-actions">
            <button
              type="button"
              class="react-btn"
              :class="{ liked: post.likedByMe }"
              @click="emit('toggleLike', post.id)"
            >
              <span>{{ post.likedByMe ? '♥' : '♡' }}</span>
              <span>{{ post.likeCount > 0 ? `赞 ${post.likeCount}` : '点赞' }}</span>
            </button>
            <button
              type="button"
              class="react-btn"
              @click="openReply(post.id)"
            >
              <span v-if="!isMinimalActive">💬</span>
              <span>{{ post.commentCount > 0 ? `评论 ${post.commentCount}` : '评论' }}</span>
            </button>
          </div>

          <!-- 微信朋友圈风格点赞栏 + 评论区 -->
          <div
            v-if="post.likers.length > 0 || post.comments.length > 0 || openCommentBox[post.id]"
            class="social-tray"
          >
            <div v-if="post.likers.length > 0" class="likers-bar">
              <span class="likers-heart">♥</span>
              <span class="likers-names">
                {{ post.likers.map(l => l.displayName).join('、') }}
              </span>
            </div>

            <div v-if="post.comments.length > 0" class="comments-list">
              <div
                v-for="c in post.comments"
                :key="c.id"
                class="comment-row"
              >
                <div class="comment-main" @click="openReply(post.id, c)">
                  <span class="c-author">{{ c.authorName }}</span>
                  <template v-if="c.replyToUserName">
                    <span class="c-reply-word"> 回复 </span>
                    <span class="c-author">{{ c.replyToUserName }}</span>
                  </template>
                  <span class="c-colon">：</span>
                  <span class="c-text">{{ c.content }}</span>
                  <span class="c-time">{{ formatRelativeTimeZh(c.createdAt) }}</span>
                </div>
                <button
                  v-if="c.canDelete"
                  type="button"
                  class="c-del"
                  title="删除评论"
                  @click.stop="emit('deleteComment', post.id, c.id)"
                >
                  ×
                </button>
              </div>
            </div>

            <form
              v-if="openCommentBox[post.id] || post.comments.length > 0"
              class="comment-form"
              @submit.prevent="sendComment(post.id)"
            >
              <input
                v-model="commentDrafts[post.id]"
                class="comment-input"
                maxlength="500"
                :placeholder="
                  replyTarget[post.id]
                    ? `回复 ${replyTarget[post.id]?.authorName}...`
                    : '写下评论，点击上方任意评论可回复...'
                "
              />
              <button
                v-if="replyTarget[post.id]"
                type="button"
                class="comment-cancel"
                @click="replyTarget[post.id] = null"
              >
                取消回复
              </button>
              <button
                type="submit"
                class="comment-send"
                :disabled="!(commentDrafts[post.id] ?? '').trim()"
              >
                发送
              </button>
            </form>
          </div>
        </div>
      </article>

      <div v-if="hasMore" class="load-more-wrap">
        <button
          type="button"
          class="load-more-btn"
          :disabled="loadingMore"
          @click="emit('loadMore')"
        >
          {{ loadingMore ? '加载中...' : '加载更多动态' }}
        </button>
      </div>
    </div>

    <!-- 全屏图片灯箱 -->
    <Teleport to="body">
      <div v-if="lightboxUrl" class="lightbox-mask" @click="lightboxUrl = null">
        <img :src="lightboxUrl" class="lightbox-img" alt="大图预览" @click.stop />
        <button type="button" class="lightbox-close" aria-label="关闭预览" @click="lightboxUrl = null">
          ×
        </button>
      </div>
    </Teleport>
  </section>
</template>

<style scoped>
.moments-wrap {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.composer-glow {
  width: 100%;
}

.composer-glow :deep(.border-glow-inner) {
  overflow: visible;
}

.composer {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.composer-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.composer-eyebrow {
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.14em;
  color: #f59e0b;
}

.vis-pills {
  display: flex;
  gap: 6px;
}

.vis-pill {
  padding: 4px 11px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  border: 1px solid var(--cm-border, rgba(255, 255, 255, 0.12));
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
}

.vis-pill.active {
  background: rgba(245, 158, 11, 0.16);
  border-color: rgba(245, 158, 11, 0.5);
  color: #f59e0b;
}

.vis-pill:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.composer-textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 12px 14px;
  border-radius: 14px;
  border: 1px solid var(--cm-border, rgba(255, 255, 255, 0.1));
  background: var(--cm-input-bg, rgba(255, 255, 255, 0.03));
  color: var(--text-primary);
  font-size: 14px;
  line-height: 1.6;
  resize: vertical;
  outline: none;
}

.composer-textarea:focus {
  border-color: rgba(245, 158, 11, 0.6);
}

.draft-imgs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.draft-thumb {
  position: relative;
  width: 78px;
  height: 78px;
  border-radius: 12px;
}

.draft-thumb__del {
  position: absolute;
  top: -6px;
  right: -6px;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 0;
  background: #f43f5e;
  color: #fff;
  font-size: 14px;
  line-height: 1;
  cursor: pointer;
}

.tag-picker {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
}

.tag-chip {
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  border: 1px solid var(--cm-border, rgba(255, 255, 255, 0.1));
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
}

.tag-chip.active {
  background: rgba(245, 158, 11, 0.16);
  border-color: rgba(245, 158, 11, 0.45);
  color: #f59e0b;
}

.tag-input {
  width: 130px;
  padding: 4px 9px;
  border-radius: 999px;
  border: 1px dashed var(--cm-border, rgba(255, 255, 255, 0.18));
  background: transparent;
  color: var(--text-primary);
  font-size: 12px;
  outline: none;
}

.composer-err {
  margin: 0;
  font-size: 12.5px;
  color: #f43f5e;
}

.composer-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.composer-tools {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.tool-btn {
  padding: 7px 12px;
  border-radius: 10px;
  border: 1px solid var(--cm-border, rgba(255, 255, 255, 0.12));
  background: var(--cm-surface, rgba(255, 255, 255, 0.04));
  color: var(--text-secondary);
  font-size: 13px;
  cursor: pointer;
}

.tool-btn:hover:not(:disabled) {
  color: var(--text-primary);
  border-color: rgba(245, 158, 11, 0.4);
}

.class-bind-hint {
  font-size: 12px;
  color: var(--text-muted);
}

.composer-cta-wrap {
  padding: 2px;
}

.feed-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 12px;
}

.scope-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.scope-btn {
  padding: 6px 14px;
  border-radius: 999px;
  border: 1px solid var(--cm-border, rgba(255, 255, 255, 0.1));
  background: transparent;
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.scope-btn.active {
  background: rgba(245, 158, 11, 0.16);
  border-color: rgba(245, 158, 11, 0.5);
  color: #f59e0b;
}

/* 极简模式：纯净单色发帖与动态流（无橙色高亮、无深蓝底） */
.composer-min-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
}

.composer-min-submit {
  appearance: none;
  height: 34px;
  padding: 0 16px;
  border-radius: 8px;
  border: 1px solid var(--min-accent);
  background: var(--min-accent);
  color: var(--min-accent-contrast);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.composer-min-submit:hover:not(:disabled) {
  opacity: 0.88;
}

.composer-min-submit:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.moments-wrap.is-minimal .composer {
  padding: 16px 18px;
}

.moments-wrap.is-minimal .vis-pill,
.moments-wrap.is-minimal .scope-btn,
.moments-wrap.is-minimal .tool-btn,
.moments-wrap.is-minimal .tag-chip,
.moments-wrap.is-minimal .tag-input {
  border-radius: 7px;
  border-color: var(--min-border);
  background: var(--min-surface);
  color: var(--text-secondary);
}

.moments-wrap.is-minimal .vis-pill.active,
.moments-wrap.is-minimal .scope-btn.active,
.moments-wrap.is-minimal .tag-chip.active {
  background: var(--min-accent);
  border-color: var(--min-accent);
  color: var(--min-accent-contrast);
}

.moments-wrap.is-minimal .composer-textarea {
  border-radius: 9px;
  border-color: var(--min-border);
  background: var(--min-bg);
}

.moments-wrap.is-minimal .composer-textarea:focus,
.moments-wrap.is-minimal .tool-btn:hover:not(:disabled) {
  border-color: var(--min-border-strong);
  color: var(--text-primary);
}

.feed-count,
.feed-loading {
  font-size: 12.5px;
  color: var(--text-muted);
}

.feed-loading {
  padding: 36px 16px;
  text-align: center;
}

.post-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.post-card {
  display: flex;
  gap: 14px;
  padding: 20px;
  border-radius: 20px;
  background: var(--cm-surface, rgba(255, 255, 255, 0.035));
  border: 1px solid var(--cm-border, rgba(255, 255, 255, 0.09));
}

.post-right {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.post-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.post-author-line {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.post-author {
  font-size: 15px;
  font-weight: 700;
  color: var(--text-primary);
}

.role-tag--teacher {
  padding: 2px 7px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 700;
  background: rgba(129, 140, 248, 0.2);
  color: #818cf8;
}

.class-tag {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  background: rgba(245, 158, 11, 0.14);
  color: #f59e0b;
}

.post-head-right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.post-time {
  font-size: 12px;
  color: var(--text-muted);
}

.post-del {
  border: 0;
  background: transparent;
  color: var(--text-muted);
  font-size: 12px;
  cursor: pointer;
}

.post-del:hover {
  color: #f43f5e;
}

.post-body {
  margin: 0;
  font-size: 14.5px;
  line-height: 1.65;
  color: var(--text-primary);
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: anywhere;
}

.post-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.post-tag {
  font-size: 12.5px;
  font-weight: 600;
  color: #f59e0b;
}

.post-photos {
  display: grid;
  gap: 7px;
  max-width: 520px;
}

.post-photos.grid-1 {
  grid-template-columns: minmax(0, 320px);
}

.post-photos.grid-1 .photo-cell {
  aspect-ratio: 4 / 3;
}

.post-photos.grid-2 {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  max-width: 380px;
}

.post-photos.grid-3 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.photo-cell {
  aspect-ratio: 1 / 1;
  border-radius: 12px;
  overflow: hidden;
}

.post-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  padding-top: 2px;
}

.react-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 12px;
  border-radius: 999px;
  border: 1px solid var(--cm-border, rgba(255, 255, 255, 0.1));
  background: transparent;
  color: var(--text-secondary);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.16s;
}

.react-btn:hover {
  border-color: rgba(245, 158, 11, 0.4);
  color: var(--text-primary);
}

.react-btn.liked {
  border-color: rgba(244, 63, 94, 0.45);
  background: rgba(244, 63, 94, 0.14);
  color: #f43f5e;
}

.social-tray {
  border-radius: 14px;
  background: var(--cm-tray-bg, rgba(255, 255, 255, 0.03));
  border: 1px solid var(--cm-border, rgba(255, 255, 255, 0.07));
  padding: 10px 13px;
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.likers-bar {
  display: flex;
  align-items: baseline;
  gap: 6px;
  font-size: 12.5px;
  color: var(--text-secondary);
  padding-bottom: 7px;
  border-bottom: 1px solid var(--cm-border, rgba(255, 255, 255, 0.07));
}

.likers-heart {
  color: #f43f5e;
  font-size: 13px;
}

.likers-names {
  font-weight: 600;
  color: var(--text-primary);
}

.comments-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.comment-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
  line-height: 1.5;
}

.comment-main {
  flex: 1;
  cursor: pointer;
}

.c-author {
  font-weight: 700;
  color: #f59e0b;
}

.c-reply-word,
.c-colon {
  color: var(--text-muted);
}

.c-text {
  color: var(--text-primary);
  word-break: break-word;
  overflow-wrap: anywhere;
}

.c-time {
  margin-left: 8px;
  font-size: 11px;
  color: var(--text-muted);
}

.c-del {
  border: 0;
  background: transparent;
  color: var(--text-muted);
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
}

.c-del:hover {
  color: #f43f5e;
}

.comment-form {
  display: flex;
  align-items: center;
  gap: 8px;
}

.comment-input {
  flex: 1;
  min-width: 0;
  padding: 7px 12px;
  border-radius: 10px;
  border: 1px solid var(--cm-border, rgba(255, 255, 255, 0.1));
  background: var(--cm-input-bg, rgba(0, 0, 0, 0.16));
  color: var(--text-primary);
  font-size: 13px;
  outline: none;
}

.comment-input:focus {
  border-color: rgba(245, 158, 11, 0.55);
}

.comment-cancel {
  flex: none;
  border: 0;
  background: transparent;
  color: var(--text-muted);
  font-size: 12px;
  cursor: pointer;
}

.comment-send {
  flex: none;
  padding: 7px 14px;
  border-radius: 10px;
  border: 0;
  background: #f59e0b;
  color: #0b0a0e;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.comment-send:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.load-more-wrap {
  display: flex;
  justify-content: center;
  padding-top: 4px;
}

.load-more-btn {
  padding: 8px 20px;
  border-radius: 999px;
  border: 1px solid var(--cm-border, rgba(255, 255, 255, 0.14));
  background: transparent;
  color: var(--text-secondary);
  font-size: 13px;
  cursor: pointer;
}

.load-more-btn:hover:not(:disabled) {
  border-color: #f59e0b;
  color: #f59e0b;
}

.lightbox-mask {
  position: fixed;
  inset: 0;
  z-index: 1400;
  background: rgba(5, 6, 12, 0.88);
  backdrop-filter: blur(8px);
  display: grid;
  place-items: center;
  padding: 24px;
}

.lightbox-img {
  max-width: 92vw;
  max-height: 88vh;
  border-radius: 14px;
  object-fit: contain;
  box-shadow: 0 24px 70px rgba(0, 0, 0, 0.65);
}

.lightbox-close {
  position: fixed;
  top: 22px;
  right: 26px;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.25);
  background: rgba(0, 0, 0, 0.55);
  color: #fff;
  font-size: 24px;
  cursor: pointer;
}

@media (max-width: 640px) {
  .composer,
  .moments-wrap.is-minimal .composer {
    padding: 14px;
  }
  .post-card {
    padding: 14px;
    gap: 10px;
    border-radius: 16px;
  }
  .post-head {
    flex-wrap: wrap;
  }
  .post-photos.grid-1 {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
