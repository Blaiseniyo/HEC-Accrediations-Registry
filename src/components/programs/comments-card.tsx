import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { FieldError } from '@/components/form/field-error'
import { describedBy } from '@/components/form/form-field'
import { initials } from '@/components/layout/app-sidebar'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { formatDate } from '@/lib/dates'
import { COMMENT_MAX_LENGTH, commentBody } from '@/lib/validation/comments'
import { addComment, type ProgramDetail } from '@/server/programs'

type Props = { programId: string; comments: ProgramDetail['comments'] }

/** Comments on a program, oldest first, with a box to add one. Not a <form>: it also sits inside the edit form. */
export function CommentsCard({ programId, comments }: Props) {
  const queryClient = useQueryClient()
  const [text, setText] = useState('')
  const [error, setError] = useState<string>()
  const [posting, setPosting] = useState(false)

  async function post() {
    const parsed = commentBody.safeParse(text)
    if (!parsed.success) return setError(parsed.error.issues[0]?.message)
    setError(undefined)
    setPosting(true)
    try {
      const result = await addComment({ data: { programId, body: text } })
      if (!result.ok) return setError(result.message)
      setText('')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['programs', programId] }),
        queryClient.invalidateQueries({ queryKey: ['institutions'] }),
      ])
      toast.success('Comment posted')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong. Try again.')
    } finally {
      setPosting(false)
    }
  }

  return (
    <section className="flex flex-col gap-3.5 rounded-xl border bg-card p-[22px]">
      <div className="flex items-center justify-between">
        <h2 className="m-0 font-semibold text-base">Comments</h2>
        <span className="text-muted-foreground text-small">
          {comments.length} {comments.length === 1 ? 'comment' : 'comments'}
        </span>
      </div>
      {comments.length === 0 && <p className="m-0 text-muted-foreground text-small">No comments yet.</p>}
      <ol className="m-0 flex list-none flex-col gap-3.5 p-0">
        {comments.map((c) => {
          const imported = c.source === 'import'
          const author = imported ? 'Imported from Excel' : (c.authorName ?? 'Former user')
          return (
            <li key={c.id} className="flex gap-2.5">
              <span
                aria-hidden="true"
                className="flex size-[30px] flex-none items-center justify-center rounded-full bg-neutral-soft font-semibold text-[11px] text-neutral"
              >
                {imported ? 'XL' : initials(author)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-small">
                  <b className="font-semibold">{author}</b>{' '}
                  <span className="text-muted-foreground">
                    · {imported && 'Any comment? · '}
                    {formatDate(c.createdAt)}
                  </span>
                </div>
                <p className="m-0 mt-1 whitespace-pre-line break-words rounded-lg bg-muted px-3 py-2.5 text-secondary-foreground text-sm leading-normal">
                  {c.body}
                </p>
              </div>
            </li>
          )
        })}
      </ol>
      <div className="flex flex-col gap-2.5 border-border-subtle border-t pt-3.5">
        <label htmlFor="new-comment" className="font-medium text-sm">
          Add a comment
        </label>
        <Textarea
          id="new-comment"
          rows={3}
          maxLength={COMMENT_MAX_LENGTH}
          placeholder="Write a note for HEC staff about this program"
          value={text}
          onChange={(e) => setText(e.target.value)}
          {...describedBy('new-comment', error ? [error] : [])}
        />
        <FieldError id="new-comment-error" errors={error ? [error] : []} />
        <div className="flex justify-end">
          <Button type="button" disabled={posting} onClick={() => void post()}>
            {posting ? 'Posting…' : 'Post comment'}
          </Button>
        </div>
      </div>
    </section>
  )
}
