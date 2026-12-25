import { Component, Suspense, type ErrorInfo, type ReactNode } from 'react'
import { noticeTrouble } from '../features/feedback'
import { notBackHere, useStore } from '../model/store'

interface Props {
  children: ReactNode
  /** Extra way out, e.g. back to the project list. */
  onLeave?: () => void
  leaveLabel?: string
  /** A way to say so, with what went wrong put with it. */
  onTell?: (trouble: string) => void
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
    noticeTrouble(error)
    // one that only did not download is come back to, and comes the next time
    if (!isLoadFailure(error)) notBackHere()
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
                : 'Your jobs are still on this device. Try again, or go back and open the job once more. If it keeps happening, say so: what is below is sent with it, so that it can be put right.'}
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
              {!load && this.props.onTell && (
                <button className="btn" onClick={() => this.props.onTell?.(`${error.name}: ${error.message}`)}>
                  Tell us about it
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    )
  }
}

/**
 * Something that comes up over the page, and is only fetched when it is wanted. If it cannot be fetched, or
 * goes wrong, it is put away and that is said: the page under it carries on.
 */
export class PopUp extends Component<{ children: ReactNode; onGone: () => void }, { off: boolean }> {
  state = { off: false }

  static getDerivedStateFromError() {
    return { off: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Could not be shown', error, info.componentStack)
    noticeTrouble(error)
    useStore.getState().toastWith(isLoadFailure(error) ? 'That part of the app did not download. Check your signal, then load the app again.' : 'That could not be shown. Nothing has been lost: load the app again and have another go.', { label: 'Load again', run: () => window.location.reload() })
    this.props.onGone()
  }

  render() {
    return this.state.off ? null : <Suspense>{this.props.children}</Suspense>
  }
}
