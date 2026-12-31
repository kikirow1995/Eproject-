// What is seen of a lesson beside its words: the building in 3D, and what is drawn flat. Each is fetched for a lesson that has it. It may not have come
// before the signal went, and there are devices that it does not come out on. What is round it is there all the same, and it has another go when it is
// asked for, or by itself once there is a signal.

import { Component, type ComponentProps, type ReactNode } from 'react'
import { soon } from '../ui/lazy'
import type FlatView from './Flat'
import type StageView from './Stage'

/** `wait` is what is there until it is. */
type Until = { wait?: ReactNode }
const Wait = ({ wait }: Until) => wait ?? null
/** They are fetched ahead for nobody: whoever opens a lesson has all of what is in that one straight away. */
const ahead = () => false
export const Stage = soon<ComponentProps<typeof StageView> & Until>(() => import('./Stage').then((m) => m.default), Wait, ahead)
export const Flat = soon<ComponentProps<typeof FlatView> & Until>(() => import('./Flat').then((m) => m.default), Wait, ahead)

/** `none`: what is there in the place of something that could not be drawn. Left out, that is said, with a way to try again. */
export class Quiet extends Component<{ children: ReactNode; none?: ReactNode }, { bad: boolean }> {
  state = { bad: false }
  static getDerivedStateFromError = () => ({ bad: true })
  again = () => this.state.bad && this.setState({ bad: false })
  componentDidMount() {
    window.addEventListener('online', this.again)
  }
  componentWillUnmount() {
    window.removeEventListener('online', this.again)
  }
  componentDidCatch(e: unknown) {
    console.warn('A slide could not be drawn', e)
  }
  render() {
    if (!this.state.bad) return this.props.children
    return (
      this.props.none ?? (
        <div className="lesson-none">
          <p>This could not be drawn here just now.</p>
          <button type="button" className="btn" onClick={this.again}>
            Try again
          </button>
        </div>
      )
    )
  }
}
