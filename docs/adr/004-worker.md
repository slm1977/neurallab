# ADR 004 — Worker e sessione

**Stato:** approvato in M0.

## Contesto

La sessione deve mantenere coerenza durante addestramento, pausa, singolo passo e cambio progetto, lasciando reattiva l'interfaccia.

## Decisione

Il Web Worker possiede lo stato autorevole della sessione attiva. Usare il protocollo tipizzato del capitolo 2 (`init`, `start`, `pause`, `step`, `seek`, `reset`, `edit`, `snapshot`, `error`), richieste con `sessionId` e `requestId`, risposte con revisione monotona e identificatori correlati.

L'orchestratore ammette un solo comando mutante in volo. Una richiesta di pausa/stop può interrompere l'esecuzione automatica fra operazioni atomiche, conservando fase, cache e accumulatori. Il commit del batch è atomico e avviene solo dopo il completamento dei gradienti calcolati sui parametri pre-update.

Trasmettere snapshot indipendenti e copie trasferibili. Applicare risposte solo per la sessione e revisione correnti. Limitare gli aggiornamenti rapidi a circa 10–20 Hz e preservare ogni operazione in micro-step.

## Conseguenze

Il motore è invocato dal worker sia per esecuzione rapida sia per quella didattica. Il protocollo, l'isolamento degli snapshot, le transizioni e le latenze saranno verificati in M4–M5, incluso T09, T10 e T21.
