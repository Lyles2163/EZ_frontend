import { describe, expect, it } from 'vitest'
import {
  AI_IMPORT_MAX_BYTES,
  decodeDraftAnswer,
  encodeDraftAnswer,
  readImportJobEventStream,
  validateAiImportFile,
  type ImportJobChunkDoneEvent,
  type ImportJobChunkFailedEvent,
  type ImportJobDoneEvent,
  type ImportJobStartedEvent,
} from '../aiQuestionImport'

describe('aiQuestionImport helpers', () => {
  it('validates supported formats and file size bounds', () => {
    expect(validateAiImportFile({ name: 'notes.pdf', size: 1024 })).toBeNull()
    expect(validateAiImportFile({ name: 'exam.docx', size: 2048 })).toBeNull()
    expect(validateAiImportFile({ name: 'guide.md', size: 512 })).toBeNull()
    expect(validateAiImportFile({ name: 'empty.txt', size: 0 })).toContain('空')
    expect(validateAiImportFile({ name: 'huge.pdf', size: AI_IMPORT_MAX_BYTES + 1 })).toContain('15MB')
    expect(validateAiImportFile({ name: 'virus.exe', size: 128 })).toContain('不支持')
  })

  it('round-trips draft answers cleanly into canonical PracticeModule JSON', () => {
    expect(decodeDraftAnswer(1, '"B"')).toBe('B')
    expect(encodeDraftAnswer(1, ' b ')).toBe('"B"')

    expect(decodeDraftAnswer(2, '["A","C"]')).toBe('A,C')
    expect(encodeDraftAnswer(2, 'c, a, a')).toBe('["A","C"]')

    expect(decodeDraftAnswer(3, 'true')).toBe('true')
    expect(encodeDraftAnswer(3, '正确')).toBe('true')
    expect(encodeDraftAnswer(3, '错误')).toBe('false')

    expect(decodeDraftAnswer(4, '["TCP","UDP"]')).toBe('TCP | UDP')
    expect(encodeDraftAnswer(4, 'TCP | UDP')).toBe('["TCP","UDP"]')

    expect(decodeDraftAnswer(5, '"核心要点"')).toBe('核心要点')
    expect(encodeDraftAnswer(5, '核心要点')).toBe('"核心要点"')
  })

  it('parses chunked import SSE stream events and ignores ping frames', async () => {
    const encoder = new TextEncoder()
    const payload = [
      'event:started\ndata:{"jobId":"j1","fileName":"700.docx","totalChunks":20,"maxQuestions":0,"autoCommit":true,"modelUsed":"gpt-4o"}\n\n',
      'event:ping\ndata:{"ts":123456}\n\n',
      'event:chunk_done\ndata:{"jobId":"j1","chunkIndex":1,"totalChunks":20,"completedChunks":1,"failedChunks":0,"extractedCount":25,"dedupedCount":1,"savedCount":25,"subjectId":12,"subjectName":"四六级词汇","batchId":88,"via":"mcp","mcpToolName":"importPersonalQuestions","suggestedSubjectName":"四六级词汇","newQuestions":[{"type":3,"title":"abandon 表示放弃","options":[],"answerJson":"true","analysis":"ok","difficulty":1,"tags":["词汇"]}]}\n\n',
      'event:chunk_failed\ndata:{"jobId":"j1","chunkIndex":2,"totalChunks":20,"completedChunks":2,"failedChunks":1,"extractedCount":25,"dedupedCount":1,"savedCount":25,"error":"upstream 502"}\n\n',
      'event:done\ndata:{"jobId":"j1","status":"PARTIAL","fileName":"700.docx","fileType":"docx","extractedChars":32000,"truncated":false,"modelUsed":"gpt-4o","suggestedSubjectName":"四六级词汇","totalChunks":20,"completedChunks":20,"failedChunks":1,"totalExtracted":480,"dedupedCount":9,"totalSaved":480,"subjectId":12,"subjectName":"四六级词汇","batchId":88,"via":"mcp","mcpToolName":"importPersonalQuestions","warnings":["分片 2 失败"]}\n\n',
    ].join('')

    // 按 17 字节撕裂读取，验证跨帧拼接不丢事件
    const bytes = encoder.encode(payload)
    let offset = 0
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (offset >= bytes.length) {
          controller.close()
          return
        }
        controller.enqueue(bytes.subarray(offset, offset + 17))
        offset += 17
      },
    })

    const started: ImportJobStartedEvent[] = []
    const chunks: ImportJobChunkDoneEvent[] = []
    const failed: ImportJobChunkFailedEvent[] = []
    const done: ImportJobDoneEvent[] = []
    let errMsg: string | null = null

    await readImportJobEventStream(
      {
        headers: { get: () => 'text/event-stream;charset=UTF-8' },
        body,
        json: async () => ({}),
        text: async () => '',
      },
      {
        onStarted: e => { started.push(e) },
        onChunkDone: e => { chunks.push(e) },
        onChunkFailed: e => { failed.push(e) },
        onDone: e => { done.push(e) },
        onError: msg => { errMsg = msg },
      },
    )

    expect(errMsg).toBeNull()
    expect(started).toHaveLength(1)
    expect(started[0].totalChunks).toBe(20)
    expect(chunks).toHaveLength(1)
    expect(chunks[0].savedCount).toBe(25)
    expect(chunks[0].newQuestions).toHaveLength(1)
    expect(failed).toHaveLength(1)
    expect(failed[0].error).toBe('upstream 502')
    expect(done).toHaveLength(1)
    expect(done[0].status).toBe('PARTIAL')
    expect(done[0].totalSaved).toBe(480)
  })

  it('routes JSON business reject responses on SSE endpoint to onError', async () => {
    let errMsg = ''
    await readImportJobEventStream(
      {
        headers: { get: () => 'application/json' },
        body: null,
        json: async () => ({ code: 0, msg: '无权访问该导入任务' }),
        text: async () => '',
      },
      {
        onError: msg => { errMsg = msg },
      },
    )
    expect(errMsg).toBe('无权访问该导入任务')
  })
})
