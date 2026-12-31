// What is said on the certificates of the builds where the job does not say it by itself, as whoever did the work would put it. All of it
// is borne out by the builds. What is only so of one of them is said where that one is certified.

import { str } from '../../certs/schema'

type Data = Record<string, unknown>

/** One instrument did all of the testing: it is on every certificate by its number, and in the boxes for the others there is nothing to say. */
export const ONE_TESTER: Record<string, string> = Object.fromEntries(['Continuity', 'Insulation', 'Loop', 'Rcd', 'Electrode'].map((x) => [`inst${x}`, 'N/A']))

/** What a box says where neither the job nor its form has anything for it. None of these places has an electrode, a second supply or a second designer. */
export const SAYS: Record<string, string | ((d: Data) => string)> = {
  designShared: 'N/A',
  otherSources: 'No',
  bondOther: 'N/A',
  // the most that the fuse at the supply can be relied on to break
  supplyKa: (d) => (/88-2/.test(str(d.supplyBs)) ? '80' : '33'),
  // asked only where the whole of it is turned off by a breaker, as on a panel board
  mainType: 'Thermal-magnetic',
  mainKa: '25',
  ...ONE_TESTER,
}

/** What a list asks after that none of these places has, and that its form does not take for granted, by the form and the list. A tick there would say that it had been looked at. */
export const NOT_HERE: Record<string, readonly string[]> = {
  // nothing here is at extra-low voltage, or relies on being double insulated or kept apart
  'eic insp': ['5.0'],
  // no isolator between the meter and the board, no singles in conduit, no walls with metal in them, no shaver socket, and no socket-outlet in a bathroom
  'eicr insp': ['1.6', '1.2~', '5.4', '5.4~', '5.15', '6.3', '6.5'],
  // the same, and nothing that is stopped in an emergency. What is out of doors is in ducts, so what holds the cables is there to be looked at
  'eicr inspFull': ['1.2~', '5.4', '5.15', '6.3', '6.5', 'F6.4', '6.14.3', '6.14.4', '8.3.1', '8.3.2', '8.3.3', '8.3.4'],
  // no part of the building is newer than the alarm, and nothing else is worked by the panel
  'fire-service inspected': ['1.14'],
  'fire-service tested': ['2.4'],
  // nobody laid down any tests of their own
  'fire-accept accepted': ['6'],
  // the signs are lit from inside. There is no first aid post, no refuge and no door that is let go of, and nobody stays when the lights fail
  'el-completion design': ['D4c', 'D4d', 'D4f', 'D4h', 'D4j', 'D4k', 'D4l', 'D10'],
  // each has a battery of its own, so there is no wiring that is only for them
  'el-completion verify': ['V11'],
}

/** What is the same of every charger that has been put in: what it is, what keeps it safe, and what was said to the network. */
export const CHARGER = {
  evRating: '7.4 kW (32 A)',
  evPen: 'Device built into the charge point (722.411.4.1 (iv))',
  evRcd: 'Type B 30 mA',
  evSmart: 'Yes',
  evSmartRegs: 'Yes',
  evLooped: 'No',
  evLoad: 'Yes',
  evDno: 'Yes',
}

/** What is the same of the emergency lighting wherever there is some: the lights come on when the power fails, and the signs are lit all the time. */
export const EMERGENCY = { elType: 'Self-contained', elMode: 'Non-maintained luminaires, maintained signs', elDuration: '3' }

/** The instrument that the alarms are listened to with. It is on every certificate by the one number, as the tester is. */
export const SOUND_METER = 'Oakfield sound level meter, no. SL 5061'
