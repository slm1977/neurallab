import { useEffect, useRef, useState } from 'react'
import type { Network } from '../core/network'
import type { TrainingDataset } from '../datasets/trainingFixtures'
import type { TrainingConfig, TrainingSnapshot } from '../training/session'
import type { TimelineSummary } from '../training/timeline'
import type { CommandPayload, TrainingResponse } from '../worker/protocol'
import { isCurrentResponse } from '../worker/protocol'

export function useTraining(onCommitted: (network: Network) => void) {
  const [snapshot, setSnapshot] = useState<TrainingSnapshot | null>(null)
  const [history, setHistory] = useState<TimelineSummary | null>(null)
  const [pending, setPending] = useState(false)
  const [active, setActive] = useState(false)
  const [error, setError] = useState('')
  const worker = useRef<Worker | null>(null)
  const identity = useRef({ sessionId: 0, requestId: 0, revision: -1 })
  const inFlight = useRef(false)
  const committed = useRef({ branch: 1, updates: 0 })
  const callback = useRef(onCommitted)
  useEffect(() => { callback.current = onCommitted }, [onCommitted])
  useEffect(() => () => worker.current?.terminate(), [])

  function send(payload: CommandPayload) {
    if (!worker.current || inFlight.current) return
    const { sessionId } = identity.current
    const requestId = ++identity.current.requestId
    inFlight.current = true
    setPending(true)
    setError('')
    worker.current.postMessage({ ...payload, sessionId, requestId })
  }

  function close() {
    worker.current?.terminate()
    worker.current = null
    identity.current = { sessionId: identity.current.sessionId + 1, requestId: 0, revision: -1 }
    inFlight.current = false
    setPending(false)
    setActive(false)
    setSnapshot(null)
    setHistory(null)
    setError('')
  }

  function init(network: Network, dataset: TrainingDataset, config: TrainingConfig, historyBytes?: number) {
    close()
    try {
      const instance = new Worker(new URL('../worker/training.worker.ts', import.meta.url), { type: 'module' })
      worker.current = instance
      committed.current = { branch: 1, updates: 0 }
      setActive(true)
      instance.onmessage = ({ data }: MessageEvent<TrainingResponse>) => {
        const current = identity.current
        if (!isCurrentResponse(data, current.sessionId, current.requestId, current.revision)) return
        current.revision = data.revision
        if (data.ack) {
          inFlight.current = false
          setPending(false)
        }
        if (data.type === 'error') {
          setError(data.message)
          if (data.requestId === 1) {
            instance.terminate()
            worker.current = null
            setActive(false)
          }
          return
        }
        const next = data.snapshot
        const history = data.history
        if (history.mode === 'live' && (next.updates !== committed.current.updates || history.branch !== committed.current.branch)) {
          committed.current = { branch: history.branch, updates: next.updates }
          callback.current(next.network)
        }
        setSnapshot(next)
        setHistory(history)
      }
      instance.onerror = () => {
        if (worker.current !== instance) return
        close()
        setError('Il Worker si è interrotto. L’ultimo aggiornamento ricevuto è conservato nella rete.')
      }
      send({ type: 'init', network, dataset, config, historyBytes })
    } catch {
      close()
      setError('Impossibile avviare il Web Worker in questo browser.')
    }
  }

  return { snapshot, history, pending, active, error, init, send, close }
}
