import type { CodeWhispererMessage } from '../../plugin/types'

export function sanitizeHistory(history: CodeWhispererMessage[]): CodeWhispererMessage[] {
  const result: CodeWhispererMessage[] = []
  for (let i = 0; i < history.length; i++) {
    const m = history[i]
    if (!m) continue
    if (m.assistantResponseMessage?.toolUses) {
      const next = history[i + 1]
      if (next?.userInputMessage?.userInputMessageContext?.toolResults) {
        result.push(m)
      }
    } else if (m.userInputMessage?.userInputMessageContext?.toolResults) {
      const prev = result[result.length - 1]
      if (prev?.assistantResponseMessage?.toolUses) {
        result.push(m)
      }
    } else {
      result.push(m)
    }
  }

  while (result.length > 0) {
    const first = result[0]
    if (first?.userInputMessage && !first.userInputMessage.userInputMessageContext?.toolResults)
      break
    result.shift()
  }
  if (result.length === 0) return []

  while (result.length > 0 && result[result.length - 1]?.assistantResponseMessage) {
    result.pop()
  }

  return result
}

export const INTERRUPTED_TOOL_RESULT_TEXT = 'Tool call was interrupted before it returned a result.'

/**
 * The API rejects an assistant turn whose tool calls are not all answered by the
 * user turn right after it ("`tool_use` ids were found without `tool_result` blocks
 * immediately after"). That happens when opencode replays a tool batch the user
 * aborted or that never finished. Answer every unanswered call with an error result
 * so the conversation stays valid and the model still sees what it attempted.
 *
 * Mutates `entries` in place; it must be the full sequence, history then current message.
 */
export function answerUnansweredToolUses(entries: CodeWhispererMessage[]): void {
  for (let i = 0; i < entries.length - 1; i++) {
    const toolUses = entries[i]?.assistantResponseMessage?.toolUses
    const next = entries[i + 1]?.userInputMessage
    if (!toolUses?.length || !next) continue

    const ctx = (next.userInputMessageContext ??= {})
    const results = (ctx.toolResults ??= [])
    const answered = new Set(results.map((r) => r.toolUseId))
    for (const toolUse of toolUses) {
      if (answered.has(toolUse.toolUseId)) continue
      answered.add(toolUse.toolUseId)
      results.push({
        content: [{ text: INTERRUPTED_TOOL_RESULT_TEXT }],
        status: 'error',
        toolUseId: toolUse.toolUseId
      })
    }
  }
}

export function findOriginalToolCall(msgs: any[], toolUseId: string): any | null {
  for (const m of msgs) {
    if (m.role === 'assistant') {
      if (m.tool_calls) {
        for (const tc of m.tool_calls) if (tc.id === toolUseId) return tc
      }
      if (Array.isArray(m.content)) {
        for (const p of m.content) if (p.type === 'tool_use' && p.id === toolUseId) return p
      }
    }
  }
  return null
}

export function mergeAdjacentMessages(msgs: any[]): any[] {
  const merged: any[] = []
  for (const m of msgs) {
    if (!merged.length) merged.push({ ...m })
    else {
      const last = merged[merged.length - 1]
      if (last && m.role === last.role) {
        if (Array.isArray(last.content) && Array.isArray(m.content)) last.content.push(...m.content)
        else if (typeof last.content === 'string' && typeof m.content === 'string')
          last.content += '\n' + m.content
        else if (Array.isArray(last.content) && typeof m.content === 'string')
          last.content.push({ type: 'text', text: m.content })
        else if (typeof last.content === 'string' && Array.isArray(m.content))
          last.content = [{ type: 'text', text: last.content }, ...m.content]
        if (m.tool_calls) {
          if (!last.tool_calls) last.tool_calls = []
          last.tool_calls.push(...m.tool_calls)
        }
        if (m.role === 'tool') {
          if (!last.tool_results)
            last.tool_results = [{ content: last.content, tool_call_id: last.tool_call_id }]
          last.tool_results.push({ content: m.content, tool_call_id: m.tool_call_id })
        }
      } else merged.push({ ...m })
    }
  }
  return merged
}

export function getContentText(m: any): string {
  if (!m) return ''
  if (typeof m === 'string') return m
  if (typeof m.content === 'string') return m.content
  if (Array.isArray(m.content))
    return m.content
      .filter((p: any) => p.type === 'text')
      .map((p: any) => p.text || '')
      .join('')
  return m.text || ''
}
