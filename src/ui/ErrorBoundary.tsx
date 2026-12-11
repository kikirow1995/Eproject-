import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
  /** Extra way out, e.g. back to the project list. */
  onLeave?: () => void
  leaveLabel?: string
}

interface State {
  error: Error | null
}

const isLoadFailure = (e: Error) => /dynamically imported module|module script failed|Failed to fetch|Load failed|ChunkLoadError/i.test(`${e.name} ${e.message}`)

/**
 * Stops one broken screen from blanking the whole app, and says what went
 * wrong so it can be reported.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: unknown): State {
    return { error: error instanceof Error ? error : new Error(String(error)) }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Screen failed to draw', error, info.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    const load = isLoadFailure(error)
    return (
      <div className="page">
        <div className="page-inner col gap16" style={{ maxWidth: 560 }}>
          <div className="card col" style={{ gap: 12 }} role="alert">
            <div className="bold" style={{ fontSize: 18 }}>
              {load ? 'Part of the app did not download' : 'This screen hit a problem'}
            </div>
            <p className="muted small">
              {load
                ? 'The connection may have dropped, or a newer version has been published since this page was opened. Reloading fetches the current version.'
                : 'Your projects are still on this device. Try again, or go back and open the project once more. If it keeps happening, send the line below so it can be fixed.'}
            </p>
            <pre className="small" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', userSelect: 'text', margin: 0, padding: 10, borderRadius: 8, background: 'var(--bg)', border: '1px solid var(--line)' }}>
              {error.name}: {error.message}
            </pre>
            <div className="row wrap" style={{ gap: 8 }}>
              <button className="btn primary" onClick={() => (load ? window.location.reload() : this.setState({ error: null }))}>
                {load ? 'Reload' : 'Try again'}
              </button>
              {this.props.onLeave && (
                <button
                  className="btn"
                  onClick={() => {
                    this.props.onLeave?.()
                    this.setState({ error: null })
                  }}
                >
                  {this.props.leaveLabel ?? 'Back'}
                </button>
              )}
              {!load && (
                <button className="btn" onClick={() => window.location.reload()}>
                  Reload
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    )
  }
}
