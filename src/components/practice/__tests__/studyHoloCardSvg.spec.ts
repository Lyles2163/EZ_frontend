import { describe, expect, it } from 'vitest'
import type { StudyQuestion } from '../../../api/practice/types'
import { buildStudyHoloCardSvg, escapeSvgText, wrapDisplayLines } from '../studyHoloCardSvg'

const SAMPLE_CARD: StudyQuestion = {
  index: 1,
  questionId: 101,
  subjectId: 18,
  type: 1,
  typeName: '单选题',
  title: '数据不一致的根本原因是？',
  options: [
    { optionKey: 'A', content: '数据冗余' },
    { optionKey: 'B', content: '数据缺乏完整性约束' },
    { optionKey: 'C', content: '并发操作' },
    { optionKey: 'D', content: '数据存储不当' },
  ],
  answerJson: '"A"',
  analysis: '同一数据多处重复存放会导致更新不同步，从而引发数据不一致。',
  difficulty: 1,
  tags: ['数据库', '基础概念'],
  answerStatus: 0,
  favorited: true,
}

describe('studyHoloCardSvg', () => {
  it('generates valid front and back SVG Data-URIs for both dark and light themes', () => {
    for (const theme of ['dark', 'light'] as const) {
      const res = buildStudyHoloCardSvg(SAMPLE_CARD, theme, {
        hideOptions: false,
        mastered: false,
        cardPosition: 1,
        totalCards: 52,
      })
      expect(res.frontUri.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true)
      expect(res.backUri.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true)

      const frontSvg = decodeURIComponent(res.frontUri.replace('data:image/svg+xml;charset=utf-8,', ''))
      const backSvg = decodeURIComponent(res.backUri.replace('data:image/svg+xml;charset=utf-8,', ''))

      expect(frontSvg).toContain('<svg ')
      expect(frontSvg).toContain('数据不一致的根本原因是？')
      expect(frontSvg).toContain('数据冗余')
      expect(frontSvg).toContain('1 / 52')

      expect(backSvg).toContain('<svg ')
      expect(backSvg).toContain('STANDARD ANSWER')
      expect(backSvg).toContain('A. 数据冗余')
      expect(backSvg).toContain('引发数据不一致')
    }
  })

  it('replaces option boxes with active-recall prompt when hideOptions is true', () => {
    const res = buildStudyHoloCardSvg(SAMPLE_CARD, 'light', {
      hideOptions: true,
      mastered: true,
      cardPosition: 3,
      totalCards: 10,
    })
    const frontSvg = decodeURIComponent(res.frontUri.replace('data:image/svg+xml;charset=utf-8,', ''))
    expect(frontSvg).toContain('主动回忆模式')
    expect(frontSvg).toContain('已记牢')
    expect(frontSvg).not.toContain('数据存储不当')
  })

  it('escapes XML special characters and flags truncation on ultra-long text', () => {
    expect(escapeSvgText('a < b & c > "d"')).toBe('a &lt; b &amp; c &gt; &quot;d&quot;')
    const wrapped = wrapDisplayLines('数据库事务的原子性一致性隔离性持久性'.repeat(10), 20, 2)
    expect(wrapped.lines.length).toBe(2)
    expect(wrapped.truncated).toBe(true)
    expect(wrapped.lines[1]?.endsWith('…')).toBe(true)
  })

  it('omits decorative dots, aura gradients, and dashed inner frame when plain is true', () => {
    const res = buildStudyHoloCardSvg(SAMPLE_CARD, 'light', {
      hideOptions: false,
      mastered: false,
      cardPosition: 2,
      totalCards: 10,
      plain: true,
    })
    const frontSvg = decodeURIComponent(res.frontUri.replace('data:image/svg+xml;charset=utf-8,', ''))
    const backSvg = decodeURIComponent(res.backUri.replace('data:image/svg+xml;charset=utf-8,', ''))

    expect(frontSvg).toContain('数据不一致的根本原因是？')
    expect(frontSvg).toContain('数据冗余')
    expect(frontSvg).not.toContain('dots-front')
    expect(frontSvg).not.toContain('aura-front')
    expect(frontSvg).not.toContain('stroke-dasharray="8 8"')
    expect(frontSvg).not.toContain('HOLO STUDY CARD')

    expect(backSvg).toContain('STANDARD ANSWER')
    expect(backSvg).not.toContain('dots-back')
    expect(backSvg).not.toContain('aura-back')
  })

  it('uses pure monochrome ink-and-paper palette when monochrome is true', () => {
    for (const theme of ['dark', 'light'] as const) {
      const res = buildStudyHoloCardSvg(SAMPLE_CARD, theme, {
        hideOptions: false,
        mastered: true,
        cardPosition: 1,
        totalCards: 8,
        monochrome: true,
      })
      const frontSvg = decodeURIComponent(res.frontUri.replace('data:image/svg+xml;charset=utf-8,', ''))
      const backSvg = decodeURIComponent(res.backUri.replace('data:image/svg+xml;charset=utf-8,', ''))

      expect(frontSvg).not.toContain('#34d399')
      expect(frontSvg).not.toContain('#059669')
      expect(frontSvg).not.toContain('#38bdf8')
      expect(frontSvg).not.toContain('#4ade80')
      expect(frontSvg).not.toContain('dots-front')

      expect(backSvg).not.toContain('#34d399')
      expect(backSvg).not.toContain('#059669')
      expect(backSvg).toContain('STANDARD ANSWER')
    }
  })

  it('keeps short questions at standard 1200x700 height without truncation', () => {
    const res = buildStudyHoloCardSvg(SAMPLE_CARD, 'dark', {
      hideOptions: false,
      mastered: false,
      cardPosition: 1,
      totalCards: 10,
    })
    const frontSvg = decodeURIComponent(res.frontUri.replace('data:image/svg+xml;charset=utf-8,', ''))
    const backSvg = decodeURIComponent(res.backUri.replace('data:image/svg+xml;charset=utf-8,', ''))

    expect(res.svgHeight).toBe(700)
    expect(res.truncated).toBe(false)
    expect(frontSvg).toContain('viewBox="0 0 1200 700"')
    expect(backSvg).toContain('viewBox="0 0 1200 700"')
  })

  it('expands SVG height dynamically without truncating long choice questions, >6 options, or long analysis', () => {
    const longCard: StudyQuestion = {
      ...SAMPLE_CARD,
      type: 2,
      typeName: '多选题',
      title:
        '在大型分布式数据库与微服务架构中，关于两阶段提交（2PC）、Saga 补偿事务、TCC 模式以及基于本地消息表的最终一致性方案在网络分区、节点宕机、时钟偏移与幂等重试等复杂异常场景下的表现与权衡，以下哪些描述是准确且符合工程实践规范的？'.repeat(
          2,
        ) + '【题干结尾完整保留】',
      options: [
        { optionKey: 'A', content: '2PC 协调者单点阻塞问题会导致参与者长期持有行锁或表锁，影响系统整体吞吐量。' },
        { optionKey: 'B', content: 'TCC 将业务拆分为 Try、Confirm、Cancel 三个阶段，需要业务层显式处理空回滚与悬挂问题。' },
        { optionKey: 'C', content: '本地消息表利用本地数据库事务保证业务写入与消息落库的原子性，再由定时任务异步投递。' },
        { optionKey: 'D', content: 'Saga 长事务通过拆分为一系列子事务与对应补偿操作降低锁竞争，但不提供默认隔离性。' },
        { optionKey: 'E', content: '所有跨服务调用均应具备幂等性设计，例如借助唯一业务请求号或状态机乐观锁避免重复扣款。' },
        { optionKey: 'F', content: '最终一致性架构下需要配套对账与告警机制，及时发现并修复极低概率的数据不一致问题。' },
        {
          optionKey: 'G',
          content:
            '在超高并发核心链路中，应结合业务容忍度对强一致性与可用性进行分层取舍，而非对全部非核心子流程盲目套用全局分布式锁。【选项G结尾完整保留】',
        },
      ],
      answerJson: '["A","B","C","D","E","F","G"]',
      analysis:
        '分布式事务方案选型的核心在于结合 CAP 与 BASE 理论权衡一致性、可用性与实现复杂度：强一致方案（如 2PC/XA）同步阻塞成本高；柔性事务（TCC、Saga、本地消息表/事务消息）更适合高并发微服务场景，但要求业务具备幂等、防悬挂、允许空回滚与异步对账兜底能力。'.repeat(
          2,
        ) + '【解析结尾完整保留】',
      tags: ['分布式事务', '微服务', '2PC', 'TCC', 'Saga', '幂等性', '最终一致性', '高并发架构'],
    }

    const res = buildStudyHoloCardSvg(longCard, 'dark', {
      hideOptions: false,
      mastered: false,
      cardPosition: 5,
      totalCards: 20,
    })
    const frontSvg = decodeURIComponent(res.frontUri.replace('data:image/svg+xml;charset=utf-8,', ''))
    const backSvg = decodeURIComponent(res.backUri.replace('data:image/svg+xml;charset=utf-8,', ''))

    expect(res.truncated).toBe(false)
    expect(res.svgHeight).toBeGreaterThan(700)
    expect(frontSvg).toContain(`viewBox="0 0 1200 ${res.svgHeight}"`)
    expect(backSvg).toContain(`viewBox="0 0 1200 ${res.svgHeight}"`)
    expect(frontSvg).toContain('【题干结尾完整保留】')
    expect(frontSvg).toContain('【选项G结尾完整保留】')
    expect(backSvg).toContain('【解析结尾完整保留】')
    expect(frontSvg).not.toContain('题干或解析超长')
    expect(backSvg).not.toContain('题干或解析超长')
  })

  it('places active-recall prompt box strictly below long non-choice stems without overlapping', () => {
    const longEssay: StudyQuestion = {
      ...SAMPLE_CARD,
      type: 5,
      typeName: '简答题',
      title:
        '请结合操作系统虚拟内存管理机制，详细阐述多级页表、TLB 快表、缺页中断处理流程以及页面置换算法（LRU、Clock、工作集模型）在多核高并发服务器场景下的协同工作方式，并分析为何大页（HugePage）能够显著降低 TLB Miss 率。【简答题干尾部】'.repeat(
          2,
        ),
      options: [],
      answerJson: '"多级页表按需分配降低内存占用，TLB 缓存热点虚拟页到物理页帧映射，大页减少页表层级与条目数从而提升 TLB 命中率。"',
      analysis: '结合硬件 MMU、页表遍历开销与局部性原理分点作答即可。',
    }

    const res = buildStudyHoloCardSvg(longEssay, 'light', {
      hideOptions: false,
      mastered: false,
      cardPosition: 1,
      totalCards: 5,
    })
    const frontSvg = decodeURIComponent(res.frontUri.replace('data:image/svg+xml;charset=utf-8,', ''))

    expect(res.truncated).toBe(false)
    expect(frontSvg).toContain('【简答题干尾部】')

    const stemYMatches = [...frontSvg.matchAll(/<text x="68" y="(\d+)"[^>]*font-weight="700"/g)].map((m) => Number(m[1]))
    const promptBoxMatch = frontSvg.match(/<g transform="translate\(68 (\d+)\)">\s*<rect width="1064" height="82"/)
    expect(stemYMatches.length).toBeGreaterThan(4)
    expect(promptBoxMatch).not.toBeNull()

    const lastStemY = Math.max(...stemYMatches)
    const promptBoxY = Number(promptBoxMatch![1])
    expect(promptBoxY).toBeGreaterThan(lastStemY)
  })
})
