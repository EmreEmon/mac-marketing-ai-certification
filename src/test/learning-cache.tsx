import type { ReactNode } from 'react'
import { createLearningCache, learningCacheKey, LearningCacheContext } from '../auth/LearningCacheProvider'
export const TEST_USER_ID = 'test-user'
export const testCache = createLearningCache(TEST_USER_ID)
export const TEST_PROGRESS_KEY = learningCacheKey(TEST_USER_ID, 'progress')
export const TEST_ORIENTATION_KEY = learningCacheKey(TEST_USER_ID, 'orientation')
export const TEST_UNIT_INTRODUCTIONS_KEY = learningCacheKey(TEST_USER_ID, 'unit-introductions')
export const TEST_GOD_MODE_KEY = learningCacheKey(TEST_USER_ID, 'god-mode')
export function LearningTestProvider({ children }: { children: ReactNode }) {
  return <LearningCacheContext.Provider value={testCache}>{children}</LearningCacheContext.Provider>
}
