import type { PatSays } from '../elec/pat'
import type { PatRecord } from '../model/types'
import { confirmDialog } from '../ui/kit'

/** Whether it is to pass with something against it: whoever is holding it has the last word, and is asked for it once. */
export const sure = async (says: PatSays, result: PatRecord['result']): Promise<boolean> =>
  result === 'fail' || !says.why.length || confirmDialog('Pass it all the same?', `${says.why.join('. ')}. What was read and seen goes on its record with the pass.`, 'Pass it', false)
