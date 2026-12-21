import { describe, expect, it } from 'vitest'
import { evidenceFileProblem, evidenceObjectKey, looksLikePdf, MAX_EVIDENCE_BYTES } from './evidence'

const bytes = (text: string) => new TextEncoder().encode(text)

describe('evidence files', () => {
  it('accepts only PDFs from 1 byte to 20 MB', () => {
    expect(evidenceFileProblem({ name: 'Approval.PDF', size: 1000 })).toBeNull()
    expect(evidenceFileProblem({ name: 'approval.docx', size: 1000 })).toBe('Choose a PDF file.')
    expect(evidenceFileProblem({ name: 'empty.pdf', size: 0 })).toBe('This file is empty.')
    expect(evidenceFileProblem({ name: 'big.pdf', size: MAX_EVIDENCE_BYTES })).toBeNull()
    expect(evidenceFileProblem({ name: 'big.pdf', size: MAX_EVIDENCE_BYTES + 1 })).toBe(
      'This file is larger than 20 MB.',
    )
  })

  it('recognises a PDF by its first bytes, not its name', () => {
    expect(looksLikePdf(bytes('%PDF-1.7\n...'))).toBe(true)
    expect(looksLikePdf(bytes('PK\u0003\u0004 renamed docx'))).toBe(false)
    expect(looksLikePdf(bytes('%PD'))).toBe(false)
  })

  it('builds storage keys from ids only', () => {
    expect(evidenceObjectKey('program_evidence_2', 'p1', 'f1')).toBe('programs/p1/evidence_2/f1.pdf')
  })
})
