import { Download } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import type { TemplateKind } from '@/lib/import/columns'
import { downloadTemplate } from '@/server/import'

const fileNames: Record<TemplateKind, string> = {
  institutions: 'HEC institutions template.xlsx',
  programs: 'HEC programs template.xlsx',
}

async function download(kind: TemplateKind) {
  try {
    const base64 = await downloadTemplate({ data: { kind } })
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
    const url = URL.createObjectURL(
      new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    )
    const link = document.createElement('a')
    link.href = url
    link.download = fileNames[kind]
    link.click()
    URL.revokeObjectURL(url)
  } catch (error) {
    toast.error(error instanceof Error ? error.message : 'The template could not be downloaded.')
  }
}

export function TemplateButtons() {
  return (
    <>
      <Button variant="outline" onClick={() => void download('institutions')}>
        <Download aria-hidden="true" />
        Institutions template
      </Button>
      <Button variant="outline" onClick={() => void download('programs')}>
        <Download aria-hidden="true" />
        Programs template
      </Button>
    </>
  )
}
