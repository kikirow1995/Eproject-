// Controls a hosting viewer can draw inside the page (share, comment, who is
// here). In an ordinary browser tab these tags are unknown and render nothing.
import 'react'

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'claude-share': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement>
      'claude-comment': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement>
      'claude-people': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement>
    }
  }
}
