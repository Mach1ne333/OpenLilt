export type Theme = 'paper' | 'pine' | 'night' | 'auto'
export type Preferences = {
  theme: Theme
  font: 'sans' | 'serif' | 'mono'
  size: number
  width: number
  lineHeight: number
  paragraphs: boolean
  richPaste: boolean
  autoSave: boolean
  restore: boolean
  sidebar: 'outline' | 'files' | 'closed'
  sideWidth: number
  spell: boolean
  wrap: boolean
}
export const defaults: Preferences = {
  theme: 'pine',
  font: 'sans',
  size: 17,
  width: 820,
  lineHeight: 1.84,
  paragraphs: true,
  richPaste: true,
  autoSave: false,
  restore: true,
  sidebar: 'outline',
  sideWidth: 232,
  spell: false,
  wrap: true,
}
export type DocInfo = {
  id: string
  path: string | null
  name: string
  eol: 'LF' | 'CRLF' | 'CR'
  bom: boolean
}
export type OpenDoc = DocInfo & { text: string; recovered?: boolean }
export type FileEntry = { name: string; path: string; dir: boolean }
export type Startup = {
  docs: OpenDoc[]
  prefs: Preferences
  recent: string[]
  folder: string | null
  active: string | null
  version: string
  warnings: string[]
}
export type HostEvent =
  | { kind: 'open'; docs: OpenDoc[] }
  | { kind: 'folder'; folder: string }
  | { kind: 'error'; message: string }
  | { kind: 'closing' }
  | { kind: 'recent'; paths: string[] }
  | { kind: 'maximize'; maximized: boolean }
export type SaveResult = DocInfo | 'conflict' | null
export interface Bridge {
  start(): Promise<Startup>
  create(): Promise<OpenDoc>
  open(path?: string): Promise<OpenDoc[]>
  example(): Promise<OpenDoc>
  folder(): Promise<string | null>
  files(path: string): Promise<FileEntry[]>
  clearRecent(): Promise<void>
  save(id: string, text: string, mode: 'normal' | 'as' | 'overwrite' | 'auto'): Promise<SaveResult>
  reload(id: string): Promise<OpenDoc>
  changed(id: string): Promise<boolean>
  forget(id: string): Promise<void>
  backup(id: string, text: string | null): Promise<void>
  session(
    paths: string[],
    current: string | null,
    settings: Preferences,
    folder: string | null,
  ): Promise<void>
  image(id: string, data?: Uint8Array, type?: string): Promise<string | null>
  exportFile(id: string, format: 'pdf' | 'html', html?: string): Promise<string | null>
  edit(
    action: 'undo' | 'redo' | 'copy' | 'cut' | 'paste' | 'pasteAndMatchStyle' | 'selectAll',
  ): Promise<void>
  reveal(id: string): Promise<void>
  link(url: string, id: string): Promise<OpenDoc | null>
  drop(files: File[]): Promise<OpenDoc[]>
  win(action: 'min' | 'max' | 'close' | 'exit' | 'fullscreen'): Promise<void>
  onEvent(handler: (message: HostEvent) => void): () => void
}
declare global {
  interface Window {
    openlilt: Bridge
  }
}
