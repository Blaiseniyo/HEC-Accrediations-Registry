import { describe, expect, it } from 'vitest'
import { commentBody, firstCommentSchema } from './comments'

describe('comments', () => {
  it('needs 1 to 2000 characters after trimming, and keeps line breaks', () => {
    expect(commentBody.safeParse('   ').success).toBe(false)
    expect(commentBody.safeParse('x'.repeat(2001)).success).toBe(false)
    expect(commentBody.parse('  line one\nline two  ')).toBe('line one\nline two')
  })

  it('treats an empty "Any comment?" as no comment', () => {
    expect(firstCommentSchema.parse('  ')).toBeNull()
    expect(firstCommentSchema.parse(' Still ongoing ')).toBe('Still ongoing')
  })
})
