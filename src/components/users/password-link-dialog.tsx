import { Check, Copy } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'

export type PasswordLink = { name: string; email: string; link: string; isInvite: boolean }

/** Shows a one-time set-password link for the administrator to send (no email server is configured). */
export function PasswordLinkDialog({ value, onClose }: { value: PasswordLink | null; onClose: () => void }) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    if (!value) return
    await navigator.clipboard.writeText(value.link)
    setCopied(true)
  }

  return (
    <Dialog
      open={value !== null}
      onOpenChange={(open) => {
        if (!open) {
          setCopied(false)
          onClose()
        }
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {value?.isInvite ? `Invite link for ${value.name}` : `Password reset link for ${value?.name}`}
          </DialogTitle>
          <DialogDescription>
            Send this link to {value?.email}. It works once and expires in 72 hours. It is only shown now.
          </DialogDescription>
        </DialogHeader>
        <div className="flex gap-2">
          <Input readOnly value={value?.link ?? ''} aria-label="Set-password link" onFocus={(e) => e.target.select()} />
          <Button type="button" variant="outline" onClick={() => void copy()}>
            {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            {copied ? 'Copied' : 'Copy'}
          </Button>
        </div>
        <DialogFooter>
          <Button type="button" onClick={onClose}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
