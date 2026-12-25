# MedAI

MedAI reads intensive care notes written in Spanish and finds 23 kinds of clinical data in them:
ventilator settings, blood gases, vital signs, patient data and diagnoses. The result is shown on a
bedside monitor whose heart and lungs move with the values of the note.

CRF and BiLSTM run inside the browser. There is no server to pay for, and the note never leaves the
computer that opens it. MedAI is part of an undergraduate thesis at Universidad del Valle. It is a
demonstration, not a medical device.

## Modelos

| Model      | Where it runs           | Original model, strict F1 | In the browser, strict F1 |
| ---------- | ----------------------- | ------------------------- | ------------------------- |
| CRF        | Browser                 | 0.8311                    | 0.8307                    |
| BiLSTM     | Browser                 | 0.7928                    | 0.7840                    |
| BiLSTM-CRF | [Backend][backend] only |                           |                           |
| RoBERTa    | [Backend][backend] only |                           |                           |
| LLM        | [Backend][backend] only |                           |                           |

Both columns were measured on the 35 test notes of the thesis. The browser versions know fewer words on purpose,
as explained below.

The last three models show up in grey unless `NEXT_PUBLIC_MODELS_URL` points to a running backend.
With one of them selected, the note is sent to that backend.

[backend]: https://github.com/Herreran903/medai-api

## How it works

1. `lib/models/worker.ts` downloads the model the first time it is needed (4.2 MB for CRF and
   4.9 MB for BiLSTM) and runs it in a Web Worker.
2. `lib/models/crf.ts` and `lib/models/bilstm.ts` are the two models, written in TypeScript without
   libraries. CRF also needs the part of speech of each word, which `lib/models/grammar.ts` gets
   from the tagger of spaCy's `es_core_news_sm`.
3. `lib/models/text.ts` turns the tags into entities with a position and a clean value.
4. There are three ways to see them. `components/monitor.tsx` is the bedside monitor, whose
   electrocardiogram and breathing curve are schematic. `components/data-table.tsx` explains each
   reading in plain words. `components/many-notes.tsx` puts several notes side by side.

Each note has an episode number and a date with its time. The notes are kept in the `localStorage` of
the browser, grouped by episode, until they are removed from the list. `lib/notes.ts` does that. On a
shared computer, anyone who opens the page in the same browser can see them.

A note can be written, pasted, dropped or uploaded, one or several at a time. TXT, DOCX, DOC and PDF
files are read in the browser by the code in `lib/files`, and the Excel file is written there too. A
PDF that is only a picture has no text to read.

## Exporting the models

`scripts/exportar_modelos.py` turns the trained models into the files of `public/modelos`.

The models were trained with real notes, so their vocabularies hold names, ID numbers and phone
numbers. The script only lets a word out if it appears in the anonymized notes and it is also a
dictionary word, a clinical term or a frequent word that is in no list of names. Numbers with more
than four digits never get out. Do not publish a vocabulary that has not gone through it.

## Scripts

- `npm run dev`: local server.
- `npm run build` and `npm run start`: production build.
- `npm test`: unit tests, with the real models and invented notes.
- `npm run lint` and `npm run format`.
- `npm run docs:api`: Markdown docs for the [docs site](https://herreran903.github.io/docs-medai/).

## Environment variables

Both are optional.

- `NEXT_PUBLIC_MODELS_URL`: address of a MedAI backend, to use the other three models.
- `NEXT_PUBLIC_APP_URL`: public address of this app, used in its metadata.

## Licenses

`public/modelos/gramatica.bin` comes from spaCy's `es_core_news_sm`, which is under the GNU GPL 3.0.
The typeface is Archivo, under the SIL Open Font License.
