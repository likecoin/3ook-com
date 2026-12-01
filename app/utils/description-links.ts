// The host is ASCII-only and the path stops at CJK punctuation and curly quotes,
// so a URL typed straight into Chinese prose doesn't swallow the words after it.
const EXCLUDED_CHARS = '\\s()<>"`\\u2018-\\u201D\\u3000-\\u303F\\uFF00-\\uFFEF'
const PAREN_GROUP = `\\([^${EXCLUDED_CHARS}]*\\)`
const PATH_UNIT = `(?:[^${EXCLUDED_CHARS}]|${PAREN_GROUP})`
const PATH_END = `(?:[^${EXCLUDED_CHARS}.,:;!?']|${PAREN_GROUP})`
const ORIGIN = 'https?://[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::\\d+)?'
const BARE_URL = `${ORIGIN}(?:[/?#](?:${PATH_UNIT}*${PATH_END})?)?`
// The closing paren delimits the URL, so trailing punctuation belongs to it.
const LABELLED_LINK = `\\[([^[\\]\\n]+)\\]\\((${ORIGIN}(?:[/?#]${PATH_UNIT}*)?)\\)`
const BARE_URL_REGEX = new RegExp(BARE_URL, 'gi')
const LINK_REGEX = new RegExp(`${LABELLED_LINK}|${BARE_URL}`, 'gi')

export interface DescriptionSegment {
  text: string
  href?: string
}

// Splits into segments rather than HTML, so user-written text never needs `v-html`.
export function parseDescriptionLinks(text: string): DescriptionSegment[] {
  const segments: DescriptionSegment[] = []
  let lastIndex = 0
  for (const match of text.matchAll(LINK_REGEX)) {
    const [matched, label, labelledURL] = match
    if (match.index > lastIndex) segments.push({ text: text.slice(lastIndex, match.index) })
    segments.push({ text: label || matched, href: labelledURL || matched })
    lastIndex = match.index + matched.length
  }
  if (lastIndex < text.length) segments.push({ text: text.slice(lastIndex) })
  return segments
}

// Drops URLs, including any inside a link's label, and keeps the rest of the label.
export function stripDescriptionLinks(text: string): string {
  return parseDescriptionLinks(text)
    .map(({ text, href }) => (href ? text.replace(BARE_URL_REGEX, '') : text))
    .join('')
    .trim()
}
