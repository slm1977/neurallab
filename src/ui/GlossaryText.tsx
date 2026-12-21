import { Children } from 'react'
import type { ReactNode } from 'react'
import { glossaryMatches } from './glossary'
import { InfoTip } from './InfoTip'

export function GlossaryText({ children, embedded = false }: { children: ReactNode; embedded?: boolean }) {
  return <>{Children.map(children, child => {
    if (typeof child !== 'string') return child
    const parts: ReactNode[] = []
    let position = 0
    for (const { word, index, entry } of glossaryMatches(child)) {
      parts.push(child.slice(position, index))
      parts.push(<InfoTip key={index} label={entry[0]} description={entry[1]} inlineText={word} embedded={embedded} />)
      position = index + word.length
    }
    return parts.length ? [...parts, child.slice(position)] : child
  })}</>
}
