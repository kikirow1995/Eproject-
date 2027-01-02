// The iPhone shortcut that puts the documents into the Files app: it opens the ZIP file that the app has shared with it, and saves each thing in it
// to the folder that the front of its name says, in the folder called certiphase. A folder that is not there is made. It is the same as the one that
// the app says how to put together by hand (STEPS in src/certiphase/data/filing.ts), and there is nothing of anybody's in it.
//
//   node shortcut/make.mjs <where to put it>
//
// An iPhone only takes one that Apple has signed. On a Mac that is signed in to iCloud:
//   shortcuts sign --mode anyone --input "Save to certiphase.unsigned.shortcut" --output "Save to certiphase.shortcut"
// Opened once on an iPhone, it can be shared from there as an iCloud link, which is what SHORTCUT_LINK in filing.ts is for.

import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

const NAME = 'Save to certiphase'
/** What is between the folder and the name in the ZIP file: MARK in filing.ts. */
const MARK = '~'
const ID = { files: 'A0D2F6B1-6C5E-4E57-9C1B-3B1E6F0A7C01', path: 'A0D2F6B1-6C5E-4E57-9C1B-3B1E6F0A7C02', saved: 'A0D2F6B1-6C5E-4E57-9C1B-3B1E6F0A7C03', each: 'A0D2F6B1-6C5E-4E57-9C1B-3B1E6F0A7C04', name: 'A0D2F6B1-6C5E-4E57-9C1B-3B1E6F0A7C05' }

const attached = (Value) => ({ Value, WFSerializationType: 'WFTextTokenAttachment' })
const made = (OutputUUID, OutputName) => ({ OutputUUID, OutputName, Type: 'ActionOutput' })
const item = { Type: 'Variable', VariableName: 'Repeat Item' }
const its = (PropertyName) => ({ ...item, Aggrandizements: [{ Type: 'WFPropertyVariableAggrandizement', PropertyName }] })
/** Words with something else put in among them. */
const words = (...parts) => {
  let string = ''
  const attachmentsByRange = {}
  for (const p of parts) {
    if (typeof p !== 'string') attachmentsByRange[`{${string.length}, 1}`] = p
    string += typeof p === 'string' ? p : '\ufffc'
  }
  return { Value: { string, attachmentsByRange }, WFSerializationType: 'WFTextTokenString' }
}
const action = (id, WFWorkflowActionParameters) => ({ WFWorkflowActionIdentifier: `is.workflow.actions.${id}`, WFWorkflowActionParameters })

const actions = [
  action('unzip', { UUID: ID.files, WFArchive: attached({ Type: 'ExtensionInput' }) }),
  action('repeat.each', { GroupingIdentifier: ID.each, WFControlFlowMode: 0, WFInput: attached(made(ID.files, 'Files')) }),
  // asked for by an action of its own: where the thing itself is put in among words, a phone puts in what is written in the PDF
  action('properties.files', { UUID: ID.name, WFInput: attached(item), WFContentItemPropertyName: 'Name' }),
  action('text.replace', { UUID: ID.path, WFInput: words(made(ID.name, 'Name')), WFReplaceTextFind: MARK, WFReplaceTextReplace: '/' }),
  action('documentpicker.save', { UUID: ID.saved, WFInput: attached(item), WFAskWhereToSave: false, WFSaveFileOverwrite: true, WFFileDestinationPath: words(made(ID.path, 'Updated Text'), '.', its('File Extension')) }),
  action('repeat.each', { GroupingIdentifier: ID.each, WFControlFlowMode: 2 }),
  action('notification', { WFNotificationActionTitle: NAME, WFNotificationActionBody: 'Your documents are in the Files app.', WFNotificationActionSound: false }),
]
const shortcut = {
  WFWorkflowName: NAME,
  WFWorkflowClientVersion: '1305.1.2',
  WFWorkflowMinimumClientVersion: 900,
  WFWorkflowMinimumClientVersionString: '900',
  WFWorkflowIcon: { WFWorkflowIconStartColor: 4274264319, WFWorkflowIconGlyphNumber: 59693 },
  WFWorkflowTypes: ['ActionExtension'],
  WFWorkflowInputContentItemClasses: ['WFGenericFileContentItem', 'WFPDFContentItem'],
  WFWorkflowOutputContentItemClasses: [],
  WFWorkflowHasOutputFallback: false,
  WFWorkflowHasShortcutInputVariables: true,
  WFQuickActionSurfaces: [],
  // asked once, as it is added: nobody else's folder is in it
  WFWorkflowImportQuestions: [{ ActionIndex: actions.findIndex((a) => a.WFWorkflowActionIdentifier.endsWith('documentpicker.save')), Category: 'Parameter', ParameterKey: 'WFFolder', Text: 'Choose your certiphase folder in the Files app.' }],
  WFWorkflowActions: actions,
}

const safe = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const xml = (x, pad = '') => {
  const more = `${pad}\t`
  if (typeof x === 'string') return `${pad}<string>${safe(x)}</string>`
  if (typeof x === 'number') return `${pad}<integer>${x}</integer>`
  if (typeof x === 'boolean') return `${pad}<${x}/>`
  if (Array.isArray(x)) return x.length ? `${pad}<array>\n${x.map((y) => xml(y, more)).join('\n')}\n${pad}</array>` : `${pad}<array/>`
  return `${pad}<dict>\n${Object.entries(x).map(([k, v]) => `${more}<key>${safe(k)}</key>\n${xml(v, more)}`).join('\n')}\n${pad}</dict>`
}
const to = join(process.argv[2] ?? '.', `${NAME}.unsigned.shortcut`)
writeFileSync(to, `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n${xml(shortcut)}\n</plist>\n`)
console.log(to)
