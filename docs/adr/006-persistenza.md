# ADR 006 — Persistenza

**Stato:** approvato in M0.

## Contesto

Uno studente deve poter esportare e recuperare un progetto localmente, con formato evolvibile e import sicuro.

## Decisione

Usare un ProjectFile JSON con `schemaVersion`, `appVersion`, topologia, dataset, configurazione, parametri e metadati. Validare dimensioni, limiti, ID, valori finiti e combinazioni compatibili prima di creare strutture in memoria. Mostrare anteprima e richiesta esplicita di sostituzione. Le migrazioni saranno versionate.

Un progetto dichiarato resumable comprende tutti i dati richiesti per la ripresa. La storia temporale è opzionale. L'autosave IndexedDB, opzionale, deve gestire quota e corruzione mantenendo la sessione valida. Condivisione tramite file e trattamento locale dei dati.

## Conseguenze

I test di roundtrip, ripresa, import malformato, quota e recupero appartengono a M8, con validazione di CSV e dataset in M6. L'interfaccia espone chiaramente le informazioni realmente esportate.
