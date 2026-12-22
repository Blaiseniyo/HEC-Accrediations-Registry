import { Download } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { saveBase64File, XLSX_TYPE } from '@/lib/download'
import type { TemplateKind } from '@/lib/import/columns'
import { downloadTemplate } from '@/server/import'

const fileNames: Record<TemplateKind, string> = {
  institutions: 'HEC institutions template.xlsx',
  programs: 'HEC programs template.xlsx',
}

async function download(kind: TemplateKind) {
  try {
    saveBase64File(await downloadTemplate({ data: { kind } }), fileNames[kind], XLSX_TYPE)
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
