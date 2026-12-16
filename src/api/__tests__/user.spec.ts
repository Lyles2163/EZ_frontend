import { describe, expect, it } from 'vitest'
import {
  buildFallbackUserActivity,
  decodeJwtClaims,
  parseUserActivity,
  parseUserProfile,
} from '../user'

describe('user api parsers & fallback', () => {
  it('parses valid GET /user/profile payload including editable extension fields', () => {
    const profile = parseUserProfile({
      userId: 10,
      username: 'test918',
      roleId: 'USER',
      status: 1,
      phone: '13631155285',
      email: 'test918@163.com',
      createdAt: 1700000000000,
      lastLoginAt: 1730000000000,
      lastLoginIp: '127.0.0.1',
      nickname: '小莱',
      bio: '每天进步一点点',
      school: '广东东软学院',
      major: '软件工程',
      avatarUrl: '/user/avatar/10_abcdef0123456789.png',
    })

    expect(profile.userId).toBe(10)
    expect(profile.username).toBe('test918')
    expect(profile.email).toBe('test918@163.com')
    expect(profile.nickname).toBe('小莱')
    expect(profile.bio).toBe('每天进步一点点')
    expect(profile.school).toBe('广东东软学院')
    expect(profile.major).toBe('软件工程')
    expect(profile.avatarUrl).toBe('/user/avatar/10_abcdef0123456789.png')
  })

  it('parses valid GET /practice/stats/activity payload including 1-10 level and D-SSR badge tier', () => {
    const act = parseUserActivity({
      year: null,
      rangeStart: '2025-12-10',
      rangeEnd: '2026-12-09',
      availableYears: [2026, 2025],
      summary: {
        totalAnswered: 34,
        totalCorrect: 28,
        accuracyRate: 0.82,
        totalDurationSeconds: 1995,
        rangeAnswered: 30,
        rangeDurationSeconds: 1815,
        weekAnswered: 11,
        weekDurationSeconds: 855,
        currentStreak: 3,
        longestStreak: 5,
        activeDays: 6,
        totalActiveDays: 7,
        wrongUnmasteredCount: 5,
        wrongMasteredCount: 9,
        favoriteCount: 4,
        examSubmittedCount: 3,
        ojSolvedCount: 1,
        ojSubmitCount: 2,
        growthScore: 152,
        level: 3,
        levelTitle: '勤学行者',
        levelProgress: 90,
        badgeTier: 'C',
        badgeGroup: 'C',
        nextBadgeTier: 'C+',
        badgeProgress: 10,
      },
      daily: [
        {
          date: '2026-12-09',
          count: 6,
          questionCount: 4,
          correctCount: 5,
          ojCount: 2,
          durationSeconds: 600,
        },
      ],
    })

    expect(act.summary.level).toBe(3)
    expect(act.summary.badgeTier).toBe('C')
    expect(act.summary.badgeGroup).toBe('C')
    expect(act.summary.nextBadgeTier).toBe('C+')
  })

  it('decodes base64url JWT claims safely and tolerates malformed tokens', () => {
    const payload = Buffer.from(JSON.stringify({ userId: 42, username: 'alice', userRole: 'ADMIN' })).toString('base64url')
    const claims = decodeJwtClaims(`header.${payload}.sig`)
    expect(claims.userId).toBe(42)
    expect(claims.username).toBe('alice')
    expect(claims.roleId).toBe('ADMIN')

    expect(decodeJwtClaims('not-a-jwt')).toEqual({ userId: null, username: null, roleId: null })
    expect(decodeJwtClaims(null)).toEqual({ userId: null, username: null, roleId: null })
  })

  it('builds graceful fallback activity with computed 1-10 level and D-SSR tier', () => {
    const fallback = buildFallbackUserActivity(
      [
        {
          id: 1,
          name: 'Java',
          subjectKey: 'java',
          icon: '',
          description: '',
          questionCount: 50,
          myTotal: 20,
          myCorrect: 16,
          myAccuracy: 0.8,
          lastAnswerAt: Date.parse('2026-12-08T10:00:00Z'),
        },
      ],
      null,
      new Date('2026-12-09T04:00:00Z'),
    )

    expect(fallback.summary.totalAnswered).toBe(20)
    expect(fallback.summary.level).toBeGreaterThanOrEqual(1)
    expect(fallback.summary.level).toBeLessThanOrEqual(10)
    expect(fallback.summary.badgeTier).toBeTruthy()
  })
})
