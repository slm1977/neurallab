# Preparazione della distribuzione statica v1

NeuralLab 1.0.0 · Software realizzato da Stefano Leone Monni esclusivamente per scopi didattici ed educativi · Licenza [MIT](../LICENSE).

Repository previsto: `slm1977/neurallab`. Il sito è statico e può essere servito da un hosting che esponga HTML, CSS, JS e Web Worker con MIME type corretti. Node 22.24.0 e npm 10.9.9 sono le versioni di riferimento.

## Verifica riproducibile

```bash
npm ci
npm run lint
npm run typecheck
npm run test:unit
npm run test:integration
npx playwright install chromium firefox
npm run test:e2e
npm audit
npm run build:subpath
```

La pipeline CI esistente esegue lint, typecheck, unit, integration, audit e le prove E2E su entrambe le build (root e sottopercorso). La build per GitHub Pages è `dist-subpath/` con base `/neurallab/`. Verifica locale con `npm run preview -- --base=/neurallab/ --outDir=dist-subpath`.

Dopo il via libera alla pubblicazione, usare il repository indicato e configurare Pages per distribuire il contenuto della build su `/neurallab/`. Le risorse, inclusi i Worker e il chunk del laboratorio avanzato, devono essere pubblicate insieme a `index.html`. La documentazione versionata può rimanere nel repository. Verificare sulla URL risultante la navigazione, il Worker, l'inferenza, il download JSON e il recupero locale. La configurazione locale contiene la CSP per le build di produzione con script/worker dalla stessa origine, oggetti disabilitati, stili compatibili con le visualizzazioni e risorse locali. Un host che permette header personalizzati può aggiungere `frame-ancestors` tramite header CSP.

La pubblicazione, eventuali modifiche alla configurazione remota e l'attivazione del tutor Teams richiedono l'autorizzazione separata prevista dalla specifica. Le build locali e i report costituiscono la consegna tecnica di M10.
