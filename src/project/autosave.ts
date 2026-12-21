const DB = 'neurallab-projects-v1'
async function access<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB, 1)
    request.onupgradeneeded = () => request.result.createObjectStore('projects')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Archivio locale occupato da un’altra scheda.'))
  })
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction('projects', mode)
      const request = action(transaction.objectStore('projects'))
      transaction.oncomplete = () => resolve(request.result)
      transaction.onerror = () => reject(transaction.error)
      transaction.onabort = () => reject(transaction.error ?? new Error('Operazione locale interrotta.'))
    })
  } finally { database.close() }
}
// Serialize access so an explicit delete cannot be overtaken by a prior autosave.
let queue: Promise<unknown> = Promise.resolve()
function enqueue<T>(operation: () => Promise<T>): Promise<T> {
  const next = queue.then(operation, operation)
  queue = next
  return next
}
export const saveLocal = (text: string) => enqueue(() => access('readwrite', store => store.put(text, 'latest')))
export const readLocal = () => enqueue(() => access<unknown>('readonly', store => store.get('latest')))
export const clearLocal = () => enqueue(() => access('readwrite', store => store.delete('latest')))
