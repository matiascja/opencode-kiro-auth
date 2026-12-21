import { describe, expect, test } from 'bun:test'
import { INTERRUPTED_TOOL_RESULT_TEXT } from '../infrastructure/transformers/message-transformer.js'
import { transformToSdkRequest } from '../plugin/request.js'

const MODEL = 'claude-sonnet-4-5'

const auth: any = {
  access: 'access-token',
  refresh: 'refresh-token',
  expires: Date.now() + 60_000,
  authMethod: 'idc',
  region: 'us-east-1'
}

const tools = [
  {
    type: 'function',
    function: {
      name: 'read',
      description: 'Read a file',
      parameters: { type: 'object', properties: { path: { type: 'string' } } }
    }
  }
]

const calls = (ids: string[]) =>
  ids.map((id) => ({
    id,
    type: 'function',
    function: { name: 'read', arguments: '{"path":"a.txt"}' }
  }))

function build(messages: any[]) {
  const prepared: any = transformToSdkRequest({ messages, tools }, MODEL, auth)
  const state = prepared.conversationState
  return [...(state.history || []), state.currentMessage]
}

/** Every assistant tool call must be answered by the entry that follows it. */
function unansweredToolUses(entries: any[]): string[] {
  const missing: string[] = []
  entries.forEach((entry, i) => {
    const toolUses = entry.assistantResponseMessage?.toolUses || []
    const results = entries[i + 1]?.userInputMessage?.userInputMessageContext?.toolResults || []
    const answered = new Set(results.map((r: any) => r.toolUseId))
    for (const toolUse of toolUses)
      if (!answered.has(toolUse.toolUseId)) missing.push(toolUse.toolUseId)
  })
  return missing
}

function resultFor(entries: any[], id: string) {
  for (const entry of entries) {
    const results = entry.userInputMessage?.userInputMessageContext?.toolResults || []
    const match = results.find((r: any) => r.toolUseId === id)
    if (match) return match
  }
  return undefined
}

const interrupted = {
  toolUseId: expect.any(String),
  status: 'error',
  content: [{ text: INTERRUPTED_TOOL_RESULT_TEXT }]
}

describe('tool_use / tool_result pairing', () => {
  test('answers an interrupted tool batch followed by a new user message', () => {
    const entries = build([
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'hi' },
      { role: 'assistant', content: '', tool_calls: calls(['call-1', 'call-2']) },
      { role: 'user', content: 'next' }
    ])

    expect(unansweredToolUses(entries)).toEqual([])
    expect(resultFor(entries, 'call-1')).toEqual({ ...interrupted, toolUseId: 'call-1' })
    expect(resultFor(entries, 'call-2')).toEqual({ ...interrupted, toolUseId: 'call-2' })
    expect(entries.at(-1).userInputMessage.content).toBe('next')
  })

  test('answers an interrupted tool batch deeper in the history', () => {
    const entries = build([
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'hi' },
      { role: 'assistant', content: '', tool_calls: calls(['call-1']) },
      { role: 'user', content: 'next' },
      { role: 'assistant', content: 'ok' },
      { role: 'user', content: 'again' }
    ])

    expect(unansweredToolUses(entries)).toEqual([])
    expect(resultFor(entries, 'call-1')).toEqual({ ...interrupted, toolUseId: 'call-1' })
    expect(entries.at(-1).userInputMessage.content).toBe('again')
  })

  test('answers tool calls when the last message is an assistant tool batch', () => {
    const entries = build([
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'hi' },
      { role: 'assistant', content: '', tool_calls: calls(['call-1']) }
    ])

    expect(unansweredToolUses(entries)).toEqual([])
    expect(resultFor(entries, 'call-1')).toEqual({ ...interrupted, toolUseId: 'call-1' })
  })

  test('answers only the missing calls of a partially answered batch', () => {
    const entries = build([
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'hi' },
      { role: 'assistant', content: '', tool_calls: calls(['call-1', 'call-2']) },
      { role: 'tool', tool_call_id: 'call-1', content: 'file contents' },
      { role: 'user', content: 'next' }
    ])

    expect(unansweredToolUses(entries)).toEqual([])
    expect(resultFor(entries, 'call-1')).toEqual({
      toolUseId: 'call-1',
      status: 'success',
      content: [{ text: 'file contents' }]
    })
    expect(resultFor(entries, 'call-2')).toEqual({ ...interrupted, toolUseId: 'call-2' })
  })

  test('keeps a fully answered conversation unchanged', () => {
    const entries = build([
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'hi' },
      { role: 'assistant', content: '', tool_calls: calls(['call-1']) },
      { role: 'tool', tool_call_id: 'call-1', content: 'file contents' },
      { role: 'assistant', content: 'done' },
      { role: 'user', content: 'next' }
    ])

    expect(unansweredToolUses(entries)).toEqual([])
    expect(JSON.stringify(entries)).not.toContain(INTERRUPTED_TOOL_RESULT_TEXT)
    expect(resultFor(entries, 'call-1')).toEqual({
      toolUseId: 'call-1',
      status: 'success',
      content: [{ text: 'file contents' }]
    })
  })

  test('keeps answering a tool result sent as the current message', () => {
    const entries = build([
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'hi' },
      { role: 'assistant', content: '', tool_calls: calls(['call-1']) },
      { role: 'tool', tool_call_id: 'call-1', content: 'file contents' }
    ])

    expect(unansweredToolUses(entries)).toEqual([])
    expect(JSON.stringify(entries)).not.toContain(INTERRUPTED_TOOL_RESULT_TEXT)
    expect(entries.at(-1).userInputMessage.userInputMessageContext.toolResults).toEqual([
      { toolUseId: 'call-1', status: 'success', content: [{ text: 'file contents' }] }
    ])
  })
})
