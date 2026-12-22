import { z } from 'zod'

export const COMMENT_MAX_LENGTH = 2000

/** Comment text keeps its line breaks; only the ends are trimmed. */
export const commentBody = z
  .string()
  .trim()
  .min(1, 'Write a comment first')
  .max(COMMENT_MAX_LENGTH, `Use at most ${COMMENT_MAX_LENGTH} characters`)

export const newCommentSchema = z.object({ programId: z.uuid(), body: commentBody })

/** "Any comment?" on Add program: optional, saved as the program's first comment. */
export const firstCommentSchema = z
  .string()
  .trim()
  .max(COMMENT_MAX_LENGTH, `Use at most ${COMMENT_MAX_LENGTH} characters`)
  .transform((value) => value || null)
