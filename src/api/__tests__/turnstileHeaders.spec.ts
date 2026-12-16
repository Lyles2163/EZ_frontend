import { afterEach, describe, expect, it, vi } from 'vitest'
import { login, register } from '../auth'
import { streamChat } from '../chat'
import { generateImage } from '../image'
import { createQuestionImportJob, extractOjProblemsFromFile } from '../aiQuestionImport'
import { uploadDocument } from '../ragKb'
import { TURNSTILE_HEADER } from '../../services/turnstile'

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('X-Turnstile-Token API header propagation', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('attaches X-Turnstile-Token on login and register without polluting JSON body', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          code: 1,
          msg: 'success',
          data: { token: 'jwt-1', userName: 'alice', exp: Date.now() + 60_000 },
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ code: 1, msg: 'success', data: '注册成功' }))
    vi.stubGlobal('fetch', fetchMock)

    await login({ username: 'alice', password: 'secret', captchaCode: '123456', captchaKey: 'k1' }, 'tok-login')
    await register(
      { username: 'bob123', password: 'password123', email: 'bob@163.com', emailCode: '123456' },
      'tok-register',
    )

    const [, loginInit] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect((loginInit.headers as Record<string, string>)[TURNSTILE_HEADER]).toBe('tok-login')
    expect(JSON.parse(String(loginInit.body))).not.toHaveProperty('turnstileToken')

    const [, registerInit] = fetchMock.mock.calls[1] as [string, RequestInit]
    expect((registerInit.headers as Record<string, string>)[TURNSTILE_HEADER]).toBe('tok-register')
    expect(JSON.parse(String(registerInit.body))).not.toHaveProperty('turnstileToken')
  })

  it('attaches X-Turnstile-Token on streamChat SSE request and omits it when absent', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response('event: done\ndata: {"finishReason":"stop"}\n\n', {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream' },
        }),
      )
      .mockResolvedValueOnce(
        new Response('event: done\ndata: {"finishReason":"stop"}\n\n', {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream' },
        }),
      )
    vi.stubGlobal('fetch', fetchMock)

    await streamChat({ conversationId: 1, content: 'hi' }, {}, 'jwt-tok', undefined, 'tok-chat')
    await streamChat({ conversationId: 1, content: 'hi2' }, {}, 'jwt-tok')

    const [, withTokenInit] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect((withTokenInit.headers as Record<string, string>)[TURNSTILE_HEADER]).toBe('tok-chat')
    expect((withTokenInit.headers as Record<string, string>).Authorization).toBe('Bearer jwt-tok')

    const [, withoutTokenInit] = fetchMock.mock.calls[1] as [string, RequestInit]
    expect((withoutTokenInit.headers as Record<string, string>)[TURNSTILE_HEADER]).toBeUndefined()
  })

  it('attaches X-Turnstile-Token on generateImage without polluting request body', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse({
        code: 1,
        msg: 'success',
        data: { modelKey: 'u:1:2', latencyMs: 1200, images: [] },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    await generateImage({
      modelKey: 'u:1:2',
      prompt: 'a cat',
      size: '512x512',
      n: 1,
      turnstileToken: 'tok-img',
    })

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect((init.headers as Record<string, string>)[TURNSTILE_HEADER]).toBe('tok-img')
    expect(JSON.parse(String(init.body))).toEqual({
      modelKey: 'u:1:2',
      prompt: 'a cat',
      size: '512x512',
      n: 1,
    })
  })

  it('attaches X-Turnstile-Token on multipart AI import and RAG upload requests without setting Content-Type', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          code: 1,
          msg: 'success',
          data: {
            jobId: 'job-1',
            fileName: 'notes.md',
            fileType: 'md',
            originalChars: 100,
            truncated: false,
            totalChunks: 1,
            maxQuestions: 10,
            autoCommit: false,
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          code: 1,
          msg: 'success',
          data: {
            fileName: 'algo.md',
            fileType: 'md',
            extractedChars: 100,
            truncated: false,
            modelUsed: 'm1',
            problems: [],
            warnings: [],
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          code: 1,
          msg: 'success',
          data: {
            id: 9,
            fileName: 'kb.md',
            title: 'kb',
            book: null,
            scope: 'personal',
            subjectId: null,
            fileSize: 10,
            charCount: 10,
            chunkCount: 1,
            status: 'ready',
            errorMsg: null,
            createTime: 1,
            updateTime: 1,
          },
        }),
      )
    vi.stubGlobal('fetch', fetchMock)

    const sampleFile = new File(['hello'], 'notes.md', { type: 'text/markdown' })

    await createQuestionImportJob({ file: sampleFile, turnstileToken: 'tok-qi' })
    await extractOjProblemsFromFile({ file: sampleFile, turnstileToken: 'tok-oj' })
    await uploadDocument({ file: sampleFile, scope: 'personal', turnstileToken: 'tok-rag' })

    const expected = ['tok-qi', 'tok-oj', 'tok-rag']
    expected.forEach((tok, idx) => {
      const [, init] = fetchMock.mock.calls[idx] as [string, RequestInit]
      const headers = init.headers as Record<string, string>
      expect(headers[TURNSTILE_HEADER]).toBe(tok)
      expect(headers['Content-Type']).toBeUndefined()
      expect(init.body).toBeInstanceOf(FormData)
    })
  })
})
