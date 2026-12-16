import { computed, readonly, ref } from 'vue'

export type PetSizePreset = 'sm' | 'md' | 'lg'

export interface PetSizeOption {
  readonly key: PetSizePreset
  readonly label: string
  readonly scale: number
}

export const PET_SIZE_STORAGE_KEY = 'ez-pet-size-preset'
export const PET_HIDDEN_STORAGE_KEY = 'ez-pet-hidden'
export const DEFAULT_PET_SIZE_PRESET: PetSizePreset = 'md'

export const PET_SIZE_OPTIONS: readonly PetSizeOption[] = [
  { key: 'sm', label: '小', scale: 0.56 },
  { key: 'md', label: '中', scale: 0.74 },
  { key: 'lg', label: '大', scale: 0.96 },
] as const

const SCALE_MAP: Readonly<Record<PetSizePreset, number>> = {
  sm: 0.56,
  md: 0.74,
  lg: 0.96,
}

export function normalizePetSizePreset(raw: unknown): PetSizePreset {
  if (raw === 'sm' || raw === 'md' || raw === 'lg') return raw
  return DEFAULT_PET_SIZE_PRESET
}

export function normalizePetHidden(raw: unknown): boolean {
  return raw === true || raw === '1' || raw === 'true'
}

export function resolvePetSizeScale(preset: PetSizePreset): number {
  return SCALE_MAP[preset] ?? SCALE_MAP[DEFAULT_PET_SIZE_PRESET]
}

function readStoredPreset(): PetSizePreset {
  if (typeof window === 'undefined') return DEFAULT_PET_SIZE_PRESET
  try {
    return normalizePetSizePreset(window.localStorage.getItem(PET_SIZE_STORAGE_KEY))
  } catch {
    return DEFAULT_PET_SIZE_PRESET
  }
}

function writeStoredPreset(preset: PetSizePreset): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(PET_SIZE_STORAGE_KEY, preset)
  } catch {
    /* 隐私模式或存储不可用时静默降级为会话内生效 */
  }
}

function readStoredHidden(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return normalizePetHidden(window.localStorage.getItem(PET_HIDDEN_STORAGE_KEY))
  } catch {
    return false
  }
}

function writeStoredHidden(hidden: boolean): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(PET_HIDDEN_STORAGE_KEY, hidden ? '1' : '0')
  } catch {
    /* 隐私模式或存储不可用时静默降级为会话内生效 */
  }
}

const currentPreset = ref<PetSizePreset>(readStoredPreset())
const currentHidden = ref<boolean>(readStoredHidden())

export function usePetSize() {
  const petSize = readonly(currentPreset)
  const petSizeScale = computed(() => resolvePetSizeScale(currentPreset.value))
  const petHidden = readonly(currentHidden)

  function setPetHidden(hidden: boolean): void {
    const next = Boolean(hidden)
    currentHidden.value = next
    writeStoredHidden(next)
  }

  function togglePetHidden(): void {
    setPetHidden(!currentHidden.value)
  }

  function setPetSize(next: PetSizePreset): void {
    const normalized = normalizePetSizePreset(next)
    currentPreset.value = normalized
    writeStoredPreset(normalized)
  }

  function syncPetSizeFromWidget(next: unknown): void {
    const normalized = normalizePetSizePreset(next)
    if (currentPreset.value !== normalized) {
      currentPreset.value = normalized
    }
    writeStoredPreset(normalized)
  }

  function syncPetHiddenFromWidget(hidden: unknown): void {
    const next = normalizePetHidden(hidden)
    if (currentHidden.value !== next) {
      currentHidden.value = next
    }
    writeStoredHidden(next)
  }

  return {
    petSize,
    petSizeScale,
    petHidden,
    options: PET_SIZE_OPTIONS,
    setPetSize,
    setPetHidden,
    togglePetHidden,
    syncPetSizeFromWidget,
    syncPetHiddenFromWidget,
  }
}
