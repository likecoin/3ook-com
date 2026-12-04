import { describe, expect, it } from 'vitest'
import { getFormulaForSearchTerm, normalizeSearchTerm } from '~~/server/utils/airtable'

describe('normalizeSearchTerm', () => {
  it('trims and drops whitespace, including full-width spaces', () => {
    expect(normalizeSearchTerm('  all in　法定貨幣  ')).toBe('allin法定貨幣')
  })

  it('drops CJK and ASCII punctuation', () => {
    expect(normalizeSearchTerm('《所謂「我不投資」，就是 all in 在法定貨幣》')).toBe('所謂我不投資就是allin在法定貨幣')
    expect(normalizeSearchTerm('集誌 — 我們在地記錄・Vol.1')).toBe('集誌我們在地記錄vol1')
    expect(normalizeSearchTerm('Dickens\' Stories: "Every" Child!')).toBe('dickensstorieseverychild')
  })

  it('drops box-drawing dashes and other symbols', () => {
    expect(normalizeSearchTerm('城市散步學──以香港作為起點')).toBe('城市散步學以香港作為起點')
    expect(normalizeSearchTerm('★星之卡比♪')).toBe('星之卡比')
  })

  it('drops full-width and half-width tildes used as subtitle separators', () => {
    expect(normalizeSearchTerm('黃昏未晚～散文集')).toBe('黃昏未晚散文集')
    expect(normalizeSearchTerm('黃昏未晚~散文集')).toBe('黃昏未晚散文集')
  })

  it('keeps math and currency symbols', () => {
    expect(normalizeSearchTerm('C++ $100')).toBe('c++$100')
  })

  it('folds full-width letters and digits to lowercase half-width', () => {
    expect(normalizeSearchTerm('ＡＢＣ１２３')).toBe('abc123')
  })
})

describe('getFormulaForSearchTerm', () => {
  it('matches the normalized term against each field with punctuation stripped', () => {
    const formula = getFormulaForSearchTerm(' 《黃昏未晚》 ')
    expect(formula).toContain('IF(SEARCH("黃昏未晚", REGEX_REPLACE(LOWER({Name}), "[\\\\p{P}\\\\p{Z}\\\\p{So}\\\\s~～]+", "")), 1)')
    expect(formula).toContain('{Author}')
  })

  it('also matches the unfolded term for full-width and compatibility characters stored as-is', () => {
    const formula = getFormulaForSearchTerm('ＡＢＣ 第①冊')
    expect(formula).toContain('SEARCH("abc第1冊", REGEX_REPLACE(LOWER({Name})')
    expect(formula).toContain('SEARCH("ａｂｃ第①冊", REGEX_REPLACE(LOWER({Name})')
  })

  it('searches once per field when folding leaves the term unchanged', () => {
    expect(getFormulaForSearchTerm('abc').match(/\{Name\}/g)).toHaveLength(1)
  })

  it('falls back to a raw match for a punctuation-only term', () => {
    expect(getFormulaForSearchTerm('《》')).toContain('SEARCH("《》", LOWER({Name}))')
  })

  it('escapes backslashes and double quotes in the search term', () => {
    expect(getFormulaForSearchTerm('"\\')).toContain('SEARCH("\\"\\\\", LOWER({Name}))')
  })
})
