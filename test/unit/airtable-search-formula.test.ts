import { describe, expect, it } from 'vitest'
import { getFormulaForSearchTerm } from '~~/server/utils/airtable'

describe('getFormulaForSearchTerm', () => {
  it('escapes backslashes and double quotes in the search term', () => {
    expect(getFormulaForSearchTerm('"\\')).toContain('SEARCH("\\"\\\\", LOWER({Name}))')
  })
})
