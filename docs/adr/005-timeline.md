# ADR 005 — Time Machine

**Stato:** approvato in M0.

## Contesto

Consultazione storica, seek a granularità fine e ripresa richiedono riproduzione esatta delle operazioni e un consumo di memoria limitato.

## Decisione

Checkpoint completi a confine batch ogni 20 aggiornamenti, con intervallo adattabile e budget iniziale di 64 MiB. Conservare parametri, stati RNG, ordine e indici, contatori, metriche e riferimenti a configurazione e dataset versionati.

Registrare eventi logici e comandi deterministici. Per un seek, selezionare il checkpoint precedente più vicino e rieseguire con lo stesso core fino all'indice richiesto, ricostruendo anche cache, accumulatori e fase per il micro-step. Verificare i checkpoint tramite equivalenza numerica o hash.

Il micro-step rappresenta una singola operazione didattica come previsto dal capitolo 6. Il commit applica atomicamente tutti i nuovi parametri del batch. Consultare lo storico mantiene separato lo stato live. Riprendere dal passato richiede conferma, offrendo eventualmente l'export del futuro prima di sostituirlo.

## Conseguenze

La storia viene gestita in segmenti completi con il proprio checkpoint di base. La UI espone intervallo disponibile, perdita di dettaglio e stato LIVE/STORICO. M5 valida replay e budget in memoria, M8 regola l'export opzionale della storia e gli stati di ripresa.
