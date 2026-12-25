"""Exporta el CRF, el BiLSTM y el etiquetador gramatical a archivos que lee el navegador.

Uso:
  python scripts/exportar_modelos.py comunes                          <comunes.txt>
  python scripts/exportar_modelos.py crf    <services/ner-crf>        <data> <comunes.txt> public/modelos
  python scripts/exportar_modelos.py bilstm <ner-bilstm/models/model> <data> <comunes.txt> public/modelos
  python scripts/exportar_modelos.py gramatica                        <data> <comunes.txt> public/modelos

`comunes`, `crf` y `gramatica` necesitan spacy, es_core_news_sm y sklearn-crfsuite. `bilstm` necesita h5py.
Los modelos se entrenaron con notas reales, y sus vocabularios guardan nombres, cédulas y
teléfonos. Aquí solo sale una palabra si está en las notas anonimizadas y es del diccionario, un
término clínico o un texto repetido que no figura en las listas de nombres. Lo demás se borra y el
modelo lo trata como palabra desconocida. Las listas salen en orden alfabético, porque el orden
original es el de las notas y deja leer trozos de ellas.
"""

import collections
import io
import json
import re
import struct
import sys
import unicodedata
import zipfile
from pathlib import Path

import numpy as np

# Nombres que pasan los demás filtros y la sigla del hospital.
PALABRAS_FUERA = {"huv", "antonio", "margarita", "rosales", "santiago"}


def plano(s):
    s = unicodedata.normalize("NFD", s.lower())
    return "".join(c for c in s if unicodedata.category(c) != "Mn")


class Filtro:
    def __init__(self, data, comunes=None):
        res = Path(data) / "resources"
        lineas = lambda p: {
            plano(x.strip())
            for x in (res / p).read_text(encoding="utf-8").splitlines()
            if x.strip() and not x.startswith("#")
        }
        partir = lambda xs: {w for x in xs for w in re.findall(r"\w+", x)}
        self.nombres = partir(
            lineas("nombres_colombianos_first.txt") | lineas("nombres_colombianos_last.txt")
        )
        t = "terminos_clinicos/"
        self.clinicas = partir(
            lineas(t + "clinspen_ct/clinspen_single_terms_normalizados.txt")
            | lineas(t + "bloqueo_person_clinico.txt")
            | lineas(t + "bloqueo_adjetivos_clinicos.txt")
            | lineas("secciones/headers_secciones.txt")
            | lineas("farmacos/allowlist_principios_activos.txt")
        )
        # Sustantivos, adjetivos y verbos del español, una palabra por línea.
        texto = Path(comunes).read_text(encoding="utf-8") if comunes else ""
        self.comunes = {plano(w) for w in texto.split()}
        self.notas = collections.Counter()
        for parte in ("train", "validation", "test"):
            for nota in leer_conll(Path(data) / "anonimizadas" / f"{parte}.conll"):
                self.notas.update({w.lower() for w in nota[0]})

    def __call__(self, w):
        w = w.lower()
        if not re.search(r"\w", w):
            return True
        if w in PALABRAS_FUERA or sum(c.isdigit() for c in w) > 4:
            return False
        if re.fullmatch(r"\d{1,4}", w):
            return True
        if any(c.isdigit() for c in w):
            return self.notas[w] >= 5
        p = plano(w)
        if len(p) <= 2:
            return self.notas[w] >= 3
        if self.es_comun(p):
            return self.notas[w] >= (3 if p in self.nombres else 1)
        if p in self.clinicas:
            return self.notas[w] >= 1
        if p in self.nombres:
            return self.notas[w] >= 60
        return self.notas[w] >= 5

    def es_comun(self, p):
        """La palabra o su forma en singular o masculino está en el diccionario."""
        raices = {p, p.removesuffix("s"), p.removesuffix("es")}
        raices |= {r[:-1] + "o" for r in raices if r.endswith("a")}
        return bool(raices & self.comunes)


def leer_conll(ruta):
    notas, palabras, marcas = [], [], []
    for linea in open(ruta, encoding="utf-8"):
        if not linea.strip():
            if palabras:
                notas.append((palabras, marcas))
            palabras, marcas = [], []
            continue
        campos = linea.rstrip("\n").split(" ")
        palabras.append(campos[0])
        marcas.append(campos[-1])
    if palabras:
        notas.append((palabras, marcas))
    return notas


def guardar(ruta, cabecera, matrices):
    """Cuatro bytes con el largo de la cabecera JSON, la cabecera y los pesos en float16."""
    formas, trozos = {}, []
    inicio = 0
    for nombre, m in matrices.items():
        m = np.asarray(m, dtype=np.float32)
        formas[nombre] = [inicio, *m.shape]
        inicio += m.size
        trozos.append(m.astype("<f2").tobytes())
    texto = json.dumps({**cabecera, "matrices": formas}, ensure_ascii=False, separators=(",", ":"))
    crudo = texto.encode("utf-8")
    crudo += b" " * ((4 - (len(crudo) + 4) % 4) % 4)
    Path(ruta).write_bytes(struct.pack("<I", len(crudo)) + crudo + b"".join(trozos))
    print(Path(ruta).name, round(Path(ruta).stat().st_size / 1e6, 2), "MB")


PALABRA = re.compile(r"^([+-]\d:)?word\.lower\(\):(.*)$", re.S)


def exportar_crf(servicio, data, comunes, salida):
    sys.path.insert(0, str(servicio))
    from app.extractor import CRFExtractor

    modelo = CRFExtractor(str(Path(servicio) / "models" / "model")).model
    filtro = Filtro(data, comunes)
    clases = list(modelo.classes_)
    lugar = {c: i for i, c in enumerate(clases)}
    rasgos, fuera = collections.defaultdict(list), set()
    for (rasgo, clase), peso in modelo.state_features_.items():
        m = PALABRA.match(rasgo)
        if m and not filtro(m.group(2)):
            fuera.add(rasgo)
            continue
        rasgos[rasgo] += [lugar[clase], round(peso, 4)]
    pasos = [[0.0] * len(clases) for _ in clases]
    for (a, b), peso in modelo.transition_features_.items():
        pasos[lugar[a]][lugar[b]] = round(peso, 4)
    print("rasgos", len(rasgos), "palabras quitadas", len(fuera))
    texto = json.dumps(
        {"clases": clases, "pasos": pasos, "rasgos": dict(sorted(rasgos.items()))},
        ensure_ascii=False, separators=(",", ":")
    )
    (Path(salida) / "crf.json").write_text(texto, encoding="utf-8")
    print("crf.json", round(len(texto.encode()) / 1e6, 2), "MB")


def exportar_bilstm(carpeta, data, comunes, salida):
    import h5py

    carpeta = Path(carpeta)
    leer = lambda n: json.loads((carpeta / n).read_text(encoding="utf-8"))
    palabras, marcas, mayus = leer("word2idx.json"), leer("tag2idx.json"), leer("cap2idx.json")
    with zipfile.ZipFile(carpeta / "model.keras") as z:
        h5 = h5py.File(io.BytesIO(z.read("model.weights.h5")))
    capas = h5["layers"]
    peso = lambda r: np.array(capas[r])
    filtro = Filtro(data, comunes)
    quedan = ["<PAD>", "<UNK>"] + sorted(
        w for w in palabras if w not in ("<PAD>", "<UNK>") and filtro(w)
    )
    print("vocabulario", len(palabras), "queda", len(quedan))
    matrices = {
        "palabras": peso("embedding/vars/0")[[palabras[w] for w in quedan]],
        "mayus": peso("embedding_1/vars/0"),
    }
    for i, capa in enumerate(("bidirectional", "bidirectional_1")):
        for lado in ("forward", "backward"):
            for j, nombre in enumerate("wub"):
                matrices[f"{lado}{i}{nombre}"] = peso(f"{capa}/{lado}_layer/cell/vars/{j}")
    matrices["salidaW"], matrices["salidaB"] = peso("dense/vars/0"), peso("dense/vars/1")
    clases = [c for c, _ in sorted(marcas.items(), key=lambda x: x[1])]
    guardar(
        Path(salida) / "bilstm.bin",
        {"clases": clases, "mayus": mayus, "vocabulario": quedan, "largo": leer("config.json")["max_len"]},
        matrices,
    )


def exportar_comunes(salida):
    """Diccionario del lematizador de spaCy, sin nombres propios."""
    import spacy

    tablas = spacy.load("es_core_news_sm").get_pipe("lemmatizer").lookups
    palabras = {w for lista in tablas.get_table("lemma_index").values() for w in lista}
    for casos in tablas.get_table("lemma_exc").values():
        palabras |= set(casos)
    Path(salida).write_text("\n".join(sorted(palabras)), encoding="utf-8")
    print("palabras comunes", len(palabras))


def exportar_gramatica(data, comunes, salida):
    import spacy

    nlp = spacy.load("es_core_news_sm")
    base, morfo = nlp.get_pipe("tok2vec").model, nlp.get_pipe("morphologizer")
    matrices, n = {}, collections.Counter()
    for nodo in base.walk():
        if nodo.name == "hashembed":
            matrices[f"tabla{nodo.attrs['column']}"] = nodo.get_param("E")
        elif nodo.name == "maxout":
            matrices[f"maxW{n['m']}"], matrices[f"maxB{n['m']}"] = nodo.get_param("W"), nodo.get_param("b")
            n["m"] += 1
        elif nodo.name == "layernorm":
            matrices[f"normG{n['l']}"], matrices[f"normB{n['l']}"] = nodo.get_param("G"), nodo.get_param("b")
            n["l"] += 1
    final = next(x for x in morfo.model.walk() if x.name == "softmax")
    matrices["salidaW"], matrices["salidaB"] = final.get_param("W"), final.get_param("b")
    clases = []
    for etiqueta in morfo.labels:
        m = re.search(r"POS=(\w+)", etiqueta)
        clases.append(m.group(1) if m else "")
    # Formas normales que no son la minúscula, como las comillas y las monedas.
    filtro = Filtro(data, comunes)
    normas = {}
    for w in {x for nota in leer_conll(Path(data) / "anonimizadas" / "train.conll") for x in nota[0]} | {
        chr(c) for c in range(33, 0x2100) if not chr(c).isalnum()
    }:
        norma = nlp.vocab[w].norm_
        if norma != w.lower() and filtro(w):
            normas[w] = norma
    print("clases", len(clases), "normas", len(normas))
    guardar(Path(salida) / "gramatica.bin", {"clases": clases, "normas": dict(sorted(normas.items()))}, matrices)


if __name__ == "__main__":
    que, *resto = sys.argv[1:]
    {
        "comunes": exportar_comunes,
        "crf": exportar_crf,
        "bilstm": exportar_bilstm,
        "gramatica": exportar_gramatica,
    }[que](*resto)
