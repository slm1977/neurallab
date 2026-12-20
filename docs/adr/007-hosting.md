# ADR 007 — Distribuzione statica

**Stato:** approvato in M0.

## Contesto

Il progetto è indipendente da SteganoLab ed è destinato a funzionare anche da un sottopercorso di hosting statico.

## Decisione

Nome NeuralLab, repository esistente `slm1977/neurallab`, licenza MIT, GitHub Pages come destinazione prevista. Vite genera la build root con base `/` e la build del repository con base `/neurallab/`. Il routing e i riferimenti agli asset devono rispettare la base configurata e le capacità dell'hosting statico.

Il browser esegue tutte le funzionalità di laboratorio. Autorizzazione alla pubblicazione separata al gate M10.

## Conseguenze

I test E2E costruiscono e avviano entrambe le configurazioni. Le risorse devono essere servite dalla medesima origine. A M10 si verificheranno build completa, hosting e CSP compatibile con la distribuzione.
