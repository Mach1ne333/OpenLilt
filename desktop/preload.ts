import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { Bridge, HostEvent } from '../src/types'
const call = (name: keyof Bridge, ...args: unknown[]) => ipcRenderer.invoke('openlilt:' + name, ...args)
const api: Bridge = {
  start: () => call('start'),
  create: () => call('create'),
  open: (path) => call('open', path),
  example: () => call('example'),
  folder: () => call('folder'),
  files: (path) => call('files', path),
  clearRecent: () => call('clearRecent'),
  save: (id, text, mode) => call('save', id, text, mode),
  reload: (id) => call('reload', id),
  changed: (id) => call('changed', id),
  forget: (id) => call('forget', id),
  backup: (id, text) => call('backup', id, text),
  session: (paths, active, prefs, folder) => call('session', paths, active, prefs, folder),
  image: (id, data, type) => call('image', id, data, type),
  exportFile: (id, mode, html) => call('exportFile', id, mode, html),
  reveal: (id) => call('reveal', id),
  edit: (action) => call('edit', action),
  link: (url, id) => call('link', url, id),
  drop: (files) => call('drop', files.map((file) => webUtils.getPathForFile(file)).filter(Boolean)),
  win: (action) => call('win', action),
  onEvent: (handler) => {
    const listener = (_event: Electron.IpcRendererEvent, message: HostEvent) => handler(message)
    ipcRenderer.on('openlilt:host', listener)
    return () => ipcRenderer.removeListener('openlilt:host', listener)
  },
}
contextBridge.exposeInMainWorld('openlilt', api)
