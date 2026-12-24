// Google's file picker: Google's own "choose a file from your Drive" dialog, shown on top of our page.
// Picking a file through it is what gives the app access to that one file (the drive.file scope);
// the app can't see any other file in the user's Drive.

export type PickerConfig = { accessToken: string; apiKey: string; appId: string }
export type PickedFile = { id: string; name: string }

// Just the parts of Google's picker library this file uses (it ships without TypeScript types).
type PickerData = { action: string; docs?: { id: string; name: string }[] }
type PickerNamespace = {
  Action: { PICKED: string; CANCEL: string }
  ViewId: { SPREADSHEETS: string }
  DocsView: new (viewId: string) => { setMode(mode: string): unknown }
  DocsViewMode: { LIST: string }
  PickerBuilder: new () => PickerBuilder
}
type PickerBuilder = {
  addView(view: unknown): PickerBuilder
  setOAuthToken(token: string): PickerBuilder
  setDeveloperKey(key: string): PickerBuilder
  setAppId(appId: string): PickerBuilder
  setTitle(title: string): PickerBuilder
  setCallback(callback: (data: PickerData) => void): PickerBuilder
  build(): { setVisible(visible: boolean): void }
}
type GoogleWindow = Window & {
  gapi?: { load(name: string, options: { callback: () => void; onerror: () => void }): void }
  google?: { picker?: PickerNamespace }
}

const SCRIPT_URL = 'https://apis.google.com/js/api.js'
let loading: Promise<PickerNamespace> | null = null

// Loads Google's script once, the first time it's needed (not on every app start).
function loadPicker(): Promise<PickerNamespace> {
  loading ??= new Promise<PickerNamespace>((resolve, reject) => {
    const win = window as GoogleWindow
    const fail = () => {
      loading = null // allow a retry, e.g. after coming back online
      reject(new Error("Couldn't load Google's file picker. Check your connection."))
    }
    const loadModule = () =>
      win.gapi!.load('picker', {
        callback: () => (win.google?.picker ? resolve(win.google.picker) : fail()),
        onerror: fail,
      })
    if (win.gapi) return loadModule()

    const script = document.createElement('script')
    script.src = SCRIPT_URL
    script.async = true
    script.onload = loadModule
    script.onerror = () => {
      script.remove()
      fail()
    }
    document.head.append(script)
  })
  return loading
}

// Opens the picker, showing only spreadsheets. Resolves with the chosen file, or null if cancelled; rejects
// if the picker reports its own failure. (Some failures, like an iPhone's "The API developer key is
// invalid", only show inside Google's frame: closing it is a cancel.)
export async function pickSpreadsheet(config: PickerConfig): Promise<PickedFile | null> {
  const picker = await loadPicker()
  return new Promise((resolve, reject) => {
    const view = new picker.DocsView(picker.ViewId.SPREADSHEETS)
    view.setMode(picker.DocsViewMode.LIST) // names in a list: easier to scan than thumbnails
    new picker.PickerBuilder()
      .addView(view)
      .setOAuthToken(config.accessToken)
      .setDeveloperKey(config.apiKey)
      .setAppId(config.appId) // the picked file is shared with THIS app, so the server can read it
      .setTitle('Choose your program spreadsheet')
      .setCallback((data) => {
        if (data.action === picker.Action.PICKED && data.docs?.[0]) {
          resolve({ id: data.docs[0].id, name: data.docs[0].name })
        } else if (data.action === picker.Action.CANCEL) {
          resolve(null)
        } else if (data.action === 'error') {
          // The picker's own failure, in words instead of Google's (#71)
          reject(new Error("Google's file picker didn't work on this device. Choose the spreadsheet once from a computer; after that it opens here."))
        } // other actions ("loaded") are just progress: keep waiting
      })
      .build()
      .setVisible(true)
  })
}
