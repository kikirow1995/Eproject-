// If something breaks, the page it was on says so, and everything round it carries on.

import { House, RotateCw, TriangleAlert } from 'lucide-react'
import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Btn, Card } from './kit'
import { go, notFetched, oops, OLD } from './nav'

interface Props {
  children: ReactNode
  /** For something open over the page: it is put away instead, and that is said. */
  gone?: () => void
}
export class Guard extends Component<Props, { error?: Error }> {
  state: { error?: Error } = {}

  static getDerivedStateFromError(e: unknown) {
    return { error: e instanceof Error ? e : new Error(String(e)) }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Could not be shown', error, info.componentStack)
    if (!this.props.gone) return
    this.props.gone()
    oops(notFetched(error) ? error : new Error('That could not be displayed. No data has been lost. Please try again.'))
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    if (this.props.gone) return null
    const old = notFetched(error)
    return (
      <div className="cp-page">
        <Card className="cp-broke">
          <TriangleAlert size={30} />
          <h2 className="cp-h">{old ? 'Part of the app did not load' : 'This page could not be displayed'}</h2>
          <p className="cp-2">{old ? OLD : 'No data has been lost. Try again, and if the problem continues, pass on the details below:'}</p>
          {!old && <code>{error.name}: {error.message}</code>}
          <div className="cp-btns">
            <Btn as="lead" onClick={() => (old ? location.reload() : this.setState({ error: undefined }))}><RotateCw size={18} />{old ? 'Reload' : 'Try again'}</Btn>
            <Btn onClick={() => { go('home'); this.setState({ error: undefined }) }}><House size={18} />Dashboard</Btn>
          </div>
        </Card>
      </div>
    )
  }
}
