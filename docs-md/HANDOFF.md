# Handoff — Chez Marthe

Aggiornato il **23 dicembre 2026** (§0; §0-bis del 2 dicembre; il resto è del 25 novembre). È il punto di partenza di ogni nuova sessione: dice dove siamo,
cosa è stato deciso e perché, e cosa resta da fare. Ordine di lettura: questo file → `docs-md/Guide.md`
(regole di lavoro) → `docs-md/TODO.md` (backlog, in francese) → `deploy/README.md` (server).
`docs-md/CONTESTO_SESSIONE.md` è la versione precedente (16/11): utile per la storia, superata per lo stato.

> Il repo è **pubblico**. Qui non vanno mai password, chiavi, token, `deploy/.env` o `deploy/secrets/`.

## 0. In produzione dal 23/12/2026: Documents, cappella 3D, editor del sito, invio di devis e fatture

Branch `documents` unito in `main` (fast-forward, `863cda2`) e VM aggiornata il 23/12/2026, su richiesta dell'utente.
**Lezione del giorno**: la prima ricostruzione (con LibreOffice) ha esaurito i 2 GB di RAM della VM (swap assente): sito e SSH
bloccati ~15 minuti, ricostruzione fermata con `pkill`, il vecchio container è ripartito da solo. Rimedi: **LibreOffice tolto
dall'immagine** (riga commentata in `deploy/Dockerfile.prod`) e **file di swap da 2 GB** sulla VM (`/swapfile`, in `/etc/fstab`,
gratis: usa il disco). Dopo, la ricostruzione è durata ~4 minuti con il sito sempre online. Lanciarla staccata dalla sessione
SSH: `nohup sh -c "docker compose up -d --build app > ~/build.log 2>&1; echo EXIT \$? >> ~/build.log" &`.
**Per tornare indietro**: codice = tag `main-prima-documents-2026-12-23` (`294cfc6`); immagine =
`deploy-app:prima-documents-2026-12-23-1232` (anche `deploy-app:precedente`); database = `~/backup-2026-12-23-1232.sql.gz`;
configurazione = `~/config-2026-12-23-1232.tgz` (`.env`, `secrets/`, `Caddyfile`, `docker-compose.yml`); copia dei due file sul
PC in `~/backups-chezmarthe/`. **Immagini sulla VM**: quella in uso più le **2 di backup più recenti** (oggi
`prima-documents-2026-12-23-1232` e `prima-password-2026-12-02-1505`); le più vecchie si cancellano (regola dell'utente, 23/12).
Le immagini non contengono dati: database nel volume `pgdata`, file segreti in `deploy/secrets/`. Nessuna migrazione del database: le novità salvano documenti JSON nello store.

- **Documents** (`features/documents/`, front e back; voce « Documents » dello spazio équipe):
  - **PDF**: aprire, compilare, firmare, aggiungere testo/immagini/caselle, ruotare, togliere pagine (anche l'ultima, chiude
    il documento). **« Modifier le texte »**: ogni riga del PDF diventa cliccabile e si riscrive con lo stesso carattere,
    dimensione e colore (`pdf/file/text.js`, `save.js`). **Limite noto**: il testo vecchio è coperto, non tolto dal file
    (copia/ricerca lo trovano ancora); toglierlo davvero dal content stream è un passo possibile.
  - **Écrire**: un documento scritto nel browser e salvato in PDF.
  - **Convertir**: dal PDF → Word, Excel (tabelle), immagini, testo, un PDF per pagina, unire, alleggerire, password
    (aggiungere/togliere); foto → PDF/JPEG/PNG/WebP. Word/Excel/PowerPoint ↔ PDF con **LibreOffice**: il codice c'è,
    ma LibreOffice **non è nell'immagine** (~+400 MB, vedi sopra); la pagina lo chiede al server (`GET /api/documents/convertir`)
    e per quei file spiega come salvarli in PDF. Per rimetterlo: togliere il commento in `deploy/Dockerfile.prod`. Il browser fa quello che può (pdf.js,
    pdf-lib); il server `POST /api/documents/convertir` (`convert.py`, `pdf_tools.py` con pdfplumber MIT, niente AGPL).
    LibreOffice non è provato con il vero programma: i test usano un finto `soffice`.
  - **Signatures** (tipo DocuSign): si manda un PDF a firmatari esterni con un link personale (`/signer/<token>`, token
    salvati solo come hash), firma col dito o il mouse, consenso, copia firmata con pagina-certificato a tutti
    (`records.py`, `stamp.py`, `mail.py`, `public.py`). Servono il servizio e-mail (c'è: SMTP IONOS) e `CANONICAL_DOMAIN`.
- **Cappella 3D**: pallina blu « Visite 3D · La chapelle en 3D » in basso a destra della home (`sections/hero/Hero.jsx`,
  stile in `landing/pages.css`), pagina **`/chapelle`** (`features/public/chapel/`: `Chapel.jsx`, `scene.js` = il viewer
  three.js, `chapel.css`). Modello e anteprima in `frontend/public/chapelle/` (`cappella.glb` 1,96 MB, `poster.jpg`).
  **Sorgente del modello**: repo privato GitHub `Emanuelee00/cappella` (Blender, script, `out/` = versione statica
  originale, `docs/HANDOFF.md` con difetti noti). Per aggiornarlo: rigenerare lì (`./make.sh`) e ricopiare `out/cappella.glb`
  e `out/poster.jpg` in `frontend/public/chapelle/`. three.js 0.170 (MIT) è nel bundle, in un pezzo separato: la home non lo
  scarica; chi apre la cappella scarica ~160 KB di codice + 2 MB di modello. Sui dispositivi deboli niente bagliore né
  riflesso del pavimento. Peso per il server: trascurabile (file statici, il 3D lo disegna il telefono del visitatore).
- **Editor « Site »** più intuitivo: clic su un testo dell'anteprima → si apre il suo campo (anche dentro le liste);
  barra in alto sempre visibile con lo stato e « Enregistrer et publier »; per ogni testo **« Aa Style »**: police (quelle del
  sito + Georgia, Arial, Courier), **taille in punti come in Word** (−/+ o scritta), gras, italique, colori del sito o
  qualsiasi. Salvati in `styles` di ogni sezione (`landing/textStyle.js`; il server accetta solo font noti, 6–150 pt e
  `#rrggbb`). I titoli grandi si riducono da soli sul telefono.
- **Factures et devis**: « Envoyer par e-mail » accanto a Word/PDF: PDF allegato, oggetto e testo modificabili (partono da
  « Messages »). **Il mittente resta `contact@chezmarthe.org`** (IONOS invia solo da quella casella o dai suoi alias); si
  cambia l'indirizzo delle risposte. Per altri mittenti: creare alias in IONOS e aggiungere una scelta.
- **Financeurs potentiels**: colonna « Envoyer » (casella) subito dopo il nome, salvata, con filtro « À envoyer ».
- **Da fare dopo** (richiesto dall'utente): rendere **l'editor PDF** più intuitivo come quello del sito (opzioni accanto
  all'elemento selezionato, colore/dimensione anche per caselle, date, riquadri).

## 0-bis. In produzione dal 02/12/2026: Mesures d'impact, storico fatture e devis, schede clienti

**Aggiornamento del 02/12/2026 (fatto, su richiesta dell'utente)**: `impact` e `factures` uniti in `main` (fast-forward,
`97b2b4f`), VM aggiornata e verificata (app avviata, migrazione `0004` applicata, sito e spazi 200, Trascrivi intatta).
Storico importato in produzione da `deploy/secrets/Facturation.xlsx`: 21 fatture, 10 devis, 17 schede clienti; prossimi
numeri `FA-2026-021` e `DE-2026-011`.
**Per tornare indietro**: codice = tag `main-prima-impact-2026-12-02` (`779fd49`); immagine: cancellata il 23/12/2026
(non conteneva dati, solo il programma; per quella versione: tag di codice + ricostruzione); database = `~/backup-2026-12-02-1314.sql.gz`; configurazione = `~/config-2026-12-02-1314.tgz`
(`.env`, `secrets/`, `Caddyfile`, `docker-compose.yml`). Copia dei due file sul PC: `~/backups-chezmarthe/`.
I branch `impact` e `factures` sono ora uguali a `main` (si possono cancellare).
**Secondo aggiornamento, 02/12/2026 13:42** (`86735dc`, solo colori dei temi scuri: storico, clienti, tarifs, assistente):
backup `~/backup-2026-12-02-1342.sql.gz` e `~/config-2026-12-02-1342.tgz` (anche in `~/backups-chezmarthe/` sul PC), immagine
`deploy-app:prima-temi-2026-12-02-1342` cancellata il 23/12/2026. Su richiesta dell'utente **si tengono entrambi i backup** del 02/12 (13:14 e 13:42).
**Password (02/12/2026)**: ogni account la cambia da solo in « Mot de passe » (accanto a « Se déconnecter », tutti gli
spazi; le altre sessioni dell'account si chiudono). Le password non sono leggibili da nessuno (solo hash, scelta voluta):
se un'associazione la dimentica, il webmaster ne dà una nuova con `reset_password` (`deploy/README.md` §2, in locale
`make password EMAIL=...`). Gli account delle 5 associazioni sono stati creati dall'utente con una password comune, da
cambiare al primo accesso. « Mot de passe oublié ? » con link per e-mail: §2 punto 5 e `TODO.md`.

- **`impact`**: occhio per mostrare la password al login; **« Mesures d'impact »** (`features/equipe/impact/`, front e back):
  ogni associazione vede e compila il proprio foglio del file dell'équipe « Mesures d'impact_Tableau à renseigner.xlsx »
  (valori di partenza in `seed.json`), come i tavoli dei Financements (import/export Excel, colonne e righe da
  aggiungere, spostare, eliminare); i numeri degli indicatori sono **per mese** (`row["2026-11"]`, un mese alla volta
  sulla pagina, una colonna per mese in Excel; i Février–Mai delle Sistas messi nel 2026, da confermare). Pagina équipe:
  tutti i fogli, « Totaux du lieu » (totali scelti dall'équipe: per ogni struttura la riga che conta, o per HAS/JUST le
  donne presenti nel mese dalle date), Excel con un foglio per struttura. **Strutture**: `features/structures/` (le 6 fisse
  + quelle create dall'équipe, un documento ciascuna); approvando un'associazione l'équipe sceglie o crea la sua struttura
  (`users.structure`, migrazione `0004`); i vecchi account restano trovati per nome. Code review del branch fatta, 10 punti corretti.
- **`factures`**: **« Historique des factures »** (`features/equipe/quotes/history/`): import del foglio « Factures » del file
  dell'équipe `Facturation.xlsx`, filtri, « à encaisser », PDF di nuovo, export Excel; al download di una fattura la pagina
  chiede se aggiungerla. Un documento per fattura (`invoices/<numero>`): i dati dei clienti stanno **solo nel database**;
  `Facturation*.xlsx` è in `.gitignore` (repo pubblico). Numeri come nel file (`FA-2026-021`, `DE-…`, `AV-…`): **importare il
  file prima di fare nuove fatture**, se no il sito riparte da 001. Clienti già fatturati suggeriti mentre si scrive il nome
  (indirizzo compilato) o l'e-mail. Tariffe del foglio « listes » aggiunte (prezzi in conflitto: scelti quelli fatturati, da
  confermare). `invoicing/routes.py` (483 righe) diviso in `docx`, `pdf`, `numbers`, `mail`, `models`, `routes`.
- **`factures`, dopo**: remise in € o in % (righe sotto zero, documento mai sotto zero); la fattura indica il suo devis
  («Devis associé», scritto nel PDF/Word). Branch pushati su GitHub (non `main`). **Fiche client** fatta: scheda « Clients »
  (`quotes/clients/`, un documento per cliente `clients/<id>`): dati modificabili, i suoi devis e fatture, « Nouveau devis /
  Nouvelle facture » precompilati. Lo storico (`/api/historique/{devis|facture}`) tiene anche i devis (foglio « Devis ») e collega
  ogni documento alla scheda del cliente (per nome, accenti e maiuscole a parte; creata se nuova). Clienti scritti in modo diverso
  (« BATIGERE » / « BATIGERE HABITATS SOLIDAIRES ») restano due schede: unione non ancora prevista. I numeri restano modificabili.
  **Import automatico**: con `FACTURATION_FILE` (in locale `make dev`/`make run` puntano al `Facturation.xlsx` della root; sul
  server `deploy/secrets/Facturation.xlsx`, vedi `deploy/README.md`) lo storico vuoto si riempie da solo, una volta.
  « Télécharger (Excel) » dà una nuova copia nello stesso formato del file dell'équipe (onglets Factures e Devis), reimportabile.
- **`Facturation.xlsx` è sulla VM** (`~/marthe/deploy/secrets/`) ed è stato importato il 02/12/2026 (una volta sola).
  **Ad ogni aggiornamento della VM: prima il backup** (database + `tar` di `deploy/.env` e `deploy/secrets/` + tag
  dell'immagine), procedura in `deploy/README.md` § « Historique des factures et devis ».
- **In attesa dell'utente**: conferma dei prezzi e dell'anno delle Sistas; tenere o no « Notre bilan du mois »; totali
  d'impatto nel file Excel; proposte fatture non fatte (avoir dallo storico, duplicare una fattura per il mese dopo).
- **Pulizia locale in sospeso**: tag `archivio/design-locale` (non pushato), stash di `CONTESTO_SESSIONE.md`, cartelle non
  tracciate `web/`, `page/`, `design/`, `.vercel/`, e gli xlsx nella root (non vanno mai committati).

## 1. Stato al 25/11/2026

| Cosa | Stato |
| --- | --- |
| `main` su GitHub | contiene tutto il lavoro, compresi Mesures d'impact, storico fatture/devis e schede clienti (§0, in produzione dal 02/12/2026). |
| VM di produzione (Google Cloud, IP `34.155.50.2`) | **aggiornata il 25/11/2026** al nuovo `main` (refactor incluso), 2 worker avviati, dati intatti. Backup del giorno in `~/backup-2026-11-25.sql.gz` e `~/config-2026-11-25.tgz` (solo sulla VM); immagine di ritorno `deploy-app:precedente`; codice di ritorno: tag `main-prima-refactor-2026-11`. Accesso da questo PC: `ssh marthe`. Nessun dominio punta ancora alla VM. |
| `chezmarthe.org` (DNS su IONOS) | **online sulla VM dal 25/11/2026**: `@` `A` → `34.155.50.2`, `www` e i 4 spazi `CNAME` → `chezmarthe.org` (un solo IP da cambiare al cambio di server), HTTPS Caddy, `www.` e `*.34-155-50-2.sslip.io` (indirizzi provvisori di prima) rimandano a `chezmarthe.org`. `bilan.` non esiste: diventerà `/bilan`. Email intatte. Record prima/dopo e ritorno a Odoo: `docs-md/DNS-chezmarthe-org.md`. |
| Trascrivi (`trascrivi.chezmarthe.org`, **altra app**, aggiunta il 01/12/2026) | l'app di trascrizione del proprietario (repo `app_trascrivi`) gira sulla stessa VM ma **separata** da marthe: cartella `~/trascrivi`, progetto compose `trascrivi`, immagine e dati suoi, nessuna porta pubblicata. Entra nella rete `deploy_default` e il nostro Caddy le manda solo `trascrivi.chezmarthe.org` (l'ultimo blocco di `deploy/Caddyfile`, commit `80cb54f`). Il Caddyfile è montato nel container: per cambiarlo a mano sulla VM si aggiunge (mai `sed -i`, che crea un file nuovo che Caddy non vede) e poi `docker compose exec caddy caddy reload --config /etc/caddy/Caddyfile`. DNS IONOS: `trascrivi` `CNAME` → `chezmarthe.org`. Prima della modifica: backup `~/marthe-2026-12-01-2048.sql.gz`, `deploy-app:precedente`, copia del Caddyfile in `~/Caddyfile.backup-*`. Fermare o cancellare Trascrivi non tocca marthe; togliere il blocco dal Caddyfile lo stacca da internet. |
| `chezmarthe.site` (DNS su Cloudflare, non è dell'associazione) | passa ancora da Cloudflare (tunnel del portatile). Deciso di usarlo come **dominio di demo** (§3). |
| IA | spenta in produzione (`MARTHE_AI=0`, `VITE_AI=off` in `deploy/Dockerfile.prod`); i 5 chatbot non compaiono. |
| Email in uscita | **collegate il 25/11/2026**: SMTP IONOS con `contact@chezmarthe.org` (login verificato). La casella inoltra a `contact.chezmarthe@gmail.com`. La password va cambiata (è stata scritta in chat): vedi TODO. |
| Account Google Cloud | in prova: passare a «compte complet» **prima di fine gennaio 2027**, oppure cambiare server (previsto tra ~2 mesi). |

## 2. Prossimi passi, in ordine

1. ~~Aggiornare la VM~~: **fatto il 25/11/2026**. Procedura usata (da ripetere per i prossimi aggiornamenti): backup con
   `docker compose -f deploy/docker-compose.yml exec -T db pg_dump -U marthe marthe | gzip > ~/backup-$(date +%F).sql.gz`
   (il `-T` è necessario), `docker tag deploy-app:latest deploy-app:precedente`, `git pull`, `cd deploy && docker compose up -d --build`.
2. ~~DNS di `chezmarthe.org`~~: **fatto il 25/11/2026** (vedi §1). In `deploy/.env` sulla VM: `SITE_HOSTS` con i nomi `.org` e `sslip.io`, `CANONICAL_DOMAIN=chezmarthe.org`, `OLD_DOMAINS=34-155-50-2.sslip.io`.
3. ~~Bilan come pagina~~: **fatto e online** (`chezmarthe.org/bilan`; i vecchi link `bilan.<dominio>` ci rimandano).
4. Email SMTP IONOS: **collegate**. Restano: cambiare la password della casella (scritta in chat), 2FA della casella, togliere `www.chezmarthe.org` dalle impostazioni di Odoo.

**Come si mette una password sulla VM senza mostrarla** (usato per `SMTP_PASSWORD`), in `~/marthe/deploy`:
```sh
sed -i '/^SMTP_PASSWORD=/d' .env
read -rs -p "Password: " P; echo; printf 'SMTP_PASSWORD=%s\n' "$P" >> .env; unset P
docker compose up -d
```
Per verificare il login SMTP senza mandare email: `docker compose exec -T app python -c "import os,smtplib; s=smtplib.SMTP('smtp.ionos.fr',587,timeout=20); s.starttls(); s.login(os.environ['SMTP_USER'],os.environ['SMTP_PASSWORD']); print('LOGIN OK')"`.

**Pulsante « Répondre par e-mail »** (domande ricevute): è un link `mailto:`, apre il programma di posta del computer. Sul PC della scuola apriva Emacs (le risposte inviate così non sono partite davvero): impostare Gmail come gestore `mailto` nel browser (Firefox: `about:preferences` → Applications → mailto → Use Gmail).
5. **« Mot de passe oublié ? »** con link per e-mail (richiesto dall'utente il 02/12/2026): dettagli in `TODO.md` §
   « Comptes et mots de passe ». L'invio di email c'è già (SMTP IONOS). Proporre prima di costruire, poi backup e VM come sempre.
6. Tra ~2 mesi **cambio di server**: procedura «Cambiare server» in `deploy/README.md` (database + `deploy/.env` + `deploy/secrets/`, poi i record `A`).

## 3. Decisioni prese, e perché

- **Tutto sulla VM, niente Vercel.** Il refactor `main2` divideva il sito pubblico (statico su Vercel) dall'app (VM, sottodominio `api`).
  Tolto (commit `cf2604f`): un solo deploy, nessun cambio DNS per il sito pubblico, niente CORS / `VITE_API_BASE_URL` /
  `PUBLIC_SITE_ORIGINS` da tenere allineati. Il vantaggio di Vercel (home visibile se la VM si ferma) non vale la complessità: senza VM
  moduli, eventi e login non funzionano comunque. **Non reintrodurre** Vercel, CORS o il sottodominio `api`.
- **Caddy resta** come reverse proxy (HTTPS automatico, 4 righe in `deploy/Caddyfile`). nginx funzionerebbe uguale ma richiede certbot,
  rinnovi da sorvegliare e più configurazione; a questa scala non dà niente in più.
- **`chezmarthe.org` = produzione, `chezmarthe.site` = demo dal portatile** (`make dev` + `make tunnel`, configurazione in `cloudflare/`).
  Per questo `.site` **non** va usato come redirect verso la VM (i due usi si contenderebbero lo stesso dominio).
- **Struttura: il backend rispecchia `frontend/src/`.** `backend/features/` ha gli stessi nomi di `frontend/src/features/`;
  `backend/core/` è il «`shared/`» del backend. L'utente voleva cartelle che corrispondono alla struttura del sito (come nel vecchio
  prototipo): `frontend/src/features/equipe/funding` ↔ `backend/features/equipe/funding`.
- **Regola sulle cartelle = spia, non limite** (Guide §0, scelta esplicita dell'utente): ~5 voci l'obiettivo, oltre 7 si riguarda;
  decidono le due domande «si capisce subito dove sta una cosa?» e «la struttura riflette qualcosa di vero o è inventata per la regola?».
  Una cartella che rispecchia il sito 1:1 (es. `landing/sections/`, `features/equipe/` = le pagine del menu) può restare sopra 7.
- **`main.py` in `backend/`**, avviato con `uvicorn main:app --app-dir backend` (Makefile, `Dockerfile`, `deploy/Dockerfile.prod`).
  Il vecchio trucco `import backend` che aggiungeva la cartella a `sys.path` aveva rotto l'avvio (ruff lo aveva riordinato): tolto.
- **`deploy/` senza sottocartelle**: `docker-compose.yml`, `Dockerfile.prod` (+ il suo `.dockerignore`), `Caddyfile`, `.env.example`, README.
  Spostare il compose avrebbe obbligato a spostare a mano `deploy/.env` e `deploy/secrets/` sulla VM.
- **Prototipo `chezmarthe-demo/` tolto** (nessun file del sito lo leggeva). Il suo `CLAUDE.md` (dati reali: spazi, tariffe, identità
  visiva) è archiviato in `docs-md/CLAUDE-PROTOTIPO.md`; `comptes.txt` tolto (doppione di `backend/features/accounts/seed_demo.py`).
  Recupero: `git checkout 183c017 -- chezmarthe-demo`.
- **Makefile**: `make` da solo mostra l'aiuto (prima avviava Ollama e scaricava 2,3 GB); comando uvicorn in una variabile (`SERVER`);
  tolto `browser-test` (nessun test Playwright esisteva) e la dipendenza `@playwright/test`. Tenuti `demo`, `qr`, `tunnel` per le demo.
- **Branch**: su GitHub solo `main`. Tag di ritorno tenuti (`pre-*`), più `main-prima-refactor-2026-11` (il `main` prima del refactor, `161989b`)
  e `archivio/design`, `archivio/page` (gli unici due vecchi branch con commit non in `main`).

## 4. Cosa è stato fatto (20 e 25 novembre)

- **20/11, sessione GLM** (diario in `docs-md/glm.md`): repo diviso in `backend/` e `frontend/`, documenti in `docs-md/`, frontend per
  pubblico, landing una cartella per sezione, `home.css` in fogli tematici, registri `PAGES`/`MODALS` in `App.jsx`, Guide estesa,
  passaggio parziale a Nemotron per l'IA.
- **25/11, questa sessione** (commit in ordine):
  - `74e19ea` l'app non partiva (`ModuleNotFoundError`) dal primo commit del refactor: corretto + test di avvio.
  - `cf2604f` tolti Vercel, Jamstack, CORS, cron Vercel, controlli sulla variabile `VERCEL`.
  - `a4de41e` procedura DNS `.org` e «Cambiare server» in `deploy/README.md`.
  - merge di `main2` in `main`, pulizia branch, tag di ritorno.
  - `183c017` backend per spazi; `73cef99` tolto `chezmarthe-demo/`; `2e6c221` `main.py` in `backend/`, `Dockerfile.prod` in `deploy/`.
  - `0d143be` `backend/features/` + `backend/core/`; `b49d14a` conferme e QR in `features/public/`, regola cartelle come spia.
  - `bcd0f4a` chatbot in `agents/spaces/`, `quotes/editor|invoicing|templates`, test che rispecchiano il codice (`tests/conftest.py`).
  - `775ffb8` frontend raggruppato per sotto-funzioni (`quotes/`, `funding/table/`, `requests/<pannello>/`, `landing/shell/`, hook).
  - Makefile con aiuto, senza Playwright; questo handoff e il `CLAUDE.md` alla radice.
  - Migrazioni con SQLite: lock su file come il lock di Postgres, così l'immagine parte anche senza Postgres con 2 worker
    (prima: `table alembic_version already exists`); test `tests/core/test_db.py`.

## 5. Struttura attuale

```text
backend/
  main.py            entry point (router, redirect di dominio, frontend compilato)
  features/          accounts/ agenda/ agents/ (spaces/ = un chatbot per spazio) equipe/ public/ residents/ sharing/
  core/              ai.py db.py store.py demo/ mailer/ migrations/ ranking/
  tests/             conftest.py, test_main, test_startup, core/, features/<come il codice>/
frontend/src/        app/ features/ (equipe/ residents/ benevoles/ partenaires/ public/ auth/ chatbot/ traces/) shared/ styles/
deploy/              produzione: docker-compose.yml, Dockerfile.prod, Caddyfile, .env.example, README.md
cloudflare/          tunnel per le demo dal portatile su chezmarthe.site
docs-md/             Guide, TODO, HANDOFF, TECH_DEBT, business plan, QR, PDF degli spazi, glm.md
```

## 6. Cose aperte e debito tecnico

- **IA a metà tra Ollama e Nemotron** (commit `ce6c2d8`): `core/ai.py` punta a Nemotron (chat), ma `features/equipe/opportunities.py`
  e `features/residents/employment/cv_lines.py` mandano ancora richieste in formato Ollama a quell'indirizzo e falliscono in silenzio
  (ripiegano sui testi guidati); `employment/planning.py` usa ancora Ollama locale. Irrilevante in produzione (IA spenta); da decidere
  prima di riattivarla.
- **Dati demo nel bundle di produzione** (profili fittizi, etichetta «Données de démonstration»): basta `ENV VITE_DEMO=off` in
  `deploy/Dockerfile.prod` (voce in `TODO.md`).
- **Menu équipe**: 18 voci piatte. Idea proposta, non fatta: sezioni visibili (Demandes, Résidentes et parcours, Lieu, Bilans,
  Financements, Gestion) e poi cartelle `features/equipe/<sezione>/` con gli stessi nomi, frontend e backend. È una modifica di interfaccia:
  solo se l'utente la vuole.
- **Ciclo tra package** `equipe` ↔ `public`/`sharing` (in `TECH_DEBT.md`): rimedio, spostare `french_date` in `core/`.
- **Copie Excel automatiche dei finanziatori** (`excel-sauvegarde/`) dentro il container: si perdono a ogni ricostruzione; la fonte resta il sito.
- **Backup automatico del database** fuori dalla VM: non esiste ancora (prima voce di `TODO.md`).
- **`make_pdf`** (`quotes/invoicing/pdf.py`): una sola funzione di ~160 righe (la Guide chiede ~25): da dividere per blocchi
  della pagina (intestazione, cliente, tabella, totali, condizioni).
- `/api/bilans` leggibile da ogni account connesso: voluto, ognuno vede solo i bilans che lo riguardano; l'export Excel è solo équipe.

## 7. Come verificare un cambiamento (cosa ha funzionato)

- `make check` (lock, ruff, 188 test backend, 144 test frontend, build) prima di ogni commit.
- **Avvio reale**, non solo i test: `make dev` oppure l'immagine di produzione:
  `docker build -f deploy/Dockerfile.prod -t marthe-test . && docker run --rm -p 127.0.0.1:8899:8000 marthe-test`
  (database vuoto → verifica anche tutte le migrazioni). I test da soli non avevano visto il bug dell'avvio né le route `/api/api/...`.
- **Elenco delle route** prima/dopo uno spostamento: `app.openapi()['paths']` (49 route oggi).
- **Spostamenti di file del frontend**: la build deve dare gli **stessi hash** dei file in `frontend/dist/assets/` (sito identico).
  Script usato: risolvere ogni import relativo prima di spostare, poi riscriverlo dalla nuova posizione.
- Python 3.14 non c'è su questo PC: `uv` lo installa in una cartella temporanea (`UV_PYTHON_INSTALL_DIR=...`).

## 8. Come lavora l'utente

- Scrive in **italiano**; il repo resta in inglese (codice, commenti, commit), il francese per i contenuti del sito e i documenti dell'équipe.
- Prima delle modifiche grandi vuole **la proposta prima del lavoro** («rispondimi prima di fare»), e chiede spesso «è da senior?»:
  rispondere con il ragionamento (chiarezza, struttura che riflette qualcosa di vero), anche quando la risposta è «no».
- Vuole provare **in locale** prima di `main`, e niente in produzione senza il suo ok. Sulla VM i comandi li lancia lui.
- La Guide si modifica solo su sua richiesta esplicita.
