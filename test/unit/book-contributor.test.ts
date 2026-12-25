import { describe, expect, it } from 'vitest'

import { getBookContributors, groupBookContributorsByRole } from '~~/shared/utils/book-contributor'

describe('getBookContributors', () => {
  it('lists each credited person with a role', () => {
    expect(getBookContributors({
      author: { name: '陳大文、黃欣儀', description: '合併簡介' },
      contributors: [
        { name: ' 陳大文 ', role: 'author', description: '香港作家' },
        { name: '黃欣儀', role: 'author' },
        { name: '李小明', role: 'translator', description: '譯者' },
      ],
    })).toEqual([
      { name: '陳大文', role: 'author', description: '香港作家' },
      { name: '黃欣儀', role: 'author', description: '' },
      { name: '李小明', role: 'translator', description: '譯者' },
    ])
  })

  it('drops nameless entries and files unknown roles under other', () => {
    expect(getBookContributors({
      contributors: [{ name: '', role: 'editor' }, null, 'x', { name: '阿明', role: 'ghost' }],
    })).toEqual([{ name: '阿明', role: 'other', description: '' }])
  })

  it('keeps a lone author whole, comma included', () => {
    expect(getBookContributors({ author: 'Smith, John' }))
      .toEqual([{ name: 'Smith, John', role: 'author', description: '' }])
    expect(getBookContributors({ author: { name: '魯迅', description: '作家' }, contributors: [] }))
      .toEqual([{ name: '魯迅', role: 'author', description: '作家' }])
  })

  it('is empty without an author', () => {
    expect(getBookContributors(undefined)).toEqual([])
    expect(getBookContributors({ author: { name: '' } })).toEqual([])
  })
})

describe('groupBookContributorsByRole', () => {
  it('groups by role with authors first and names deduplicated', () => {
    expect(groupBookContributorsByRole([
      { name: '李小明', role: 'translator', description: '' },
      { name: '陳大文', role: 'author', description: '' },
      { name: '黃欣儀', role: 'author', description: '' },
      { name: '陳大文', role: 'author', description: '' },
    ])).toEqual([
      { role: 'author', names: ['陳大文', '黃欣儀'] },
      { role: 'translator', names: ['李小明'] },
    ])
  })
})
