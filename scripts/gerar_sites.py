# -*- coding: utf-8 -*-
"""
Gera data/sites.js a partir da planilha em data/fonte/*.xlsx

Uso (a partir da raiz do projeto):
    py -X utf8 scripts/gerar_sites.py

Requer: openpyxl  ->  py -m pip install openpyxl
"""
import os, glob, json, io, sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTE_DIR = os.path.join(RAIZ, "data", "fonte")
SAIDA = os.path.join(RAIZ, "data", "sites.js")

try:
    import openpyxl
except ImportError:
    sys.exit("Falta a lib openpyxl. Rode: py -m pip install openpyxl")

xlsx = sorted(glob.glob(os.path.join(FONTE_DIR, "*.xlsx")))
if not xlsx:
    sys.exit("Nenhum .xlsx encontrado em data/fonte/")
caminho = xlsx[-1]
print("Lendo:", os.path.basename(caminho))

wb = openpyxl.load_workbook(caminho, data_only=True)
ws = wb[wb.sheetnames[0]]
linhas = list(ws.iter_rows(values_only=True))[1:]  # pula cabeçalho

def s(v):
    return "" if v is None else str(v).strip()

# Preserva as fotos já associadas: lê o sites.js anterior (se existir) e monta
# mapas codigo->foto e nome->foto, para não zerar o campo ao regerar.
fotos_por_codigo, fotos_por_nome = {}, {}
if os.path.exists(SAIDA):
    try:
        txt = io.open(SAIDA, encoding="utf-8").read()
        arr = json.loads(txt[txt.index("["): txt.rindex("]") + 1])
        for it in arr:
            if it.get("foto"):
                if it.get("codigo"):
                    fotos_por_codigo[it["codigo"]] = it["foto"]
                if it.get("nome"):
                    fotos_por_nome[it["nome"]] = it["foto"]
    except Exception as e:
        print("Aviso: não consegui ler fotos do sites.js anterior:", e)

out = []
for r in linhas:
    if not any(c is not None for c in r):
        continue
    nome, cod, status, tipo, cultura, zona, ue, un, lat, lon = r[:10]
    codigo = "" if s(cod) in ("", "—", "-") else s(cod)
    foto = fotos_por_codigo.get(codigo) or fotos_por_nome.get(s(nome)) or ""
    out.append({
        "nome": s(nome),
        "codigo": codigo,
        "status": s(status),
        "tipo": s(tipo),
        "cultura": s(cultura),
        "zona": s(zona),
        "utm_e": ue, "utm_n": un,
        "lat": lat, "lon": lon,
        "foto": foto,
    })

with io.open(SAIDA, "w", encoding="utf-8") as f:
    f.write("// Gerado por scripts/gerar_sites.py a partir de data/fonte/\n")
    f.write("window.SITES = ")
    json.dump(out, f, ensure_ascii=False, indent=1)
    f.write(";\n")

com = sum(1 for r in out if r["lat"] not in (None, "") and r["lon"] not in (None, ""))
print("Gravado:", SAIDA)
print("Total:", len(out), "| com coordenadas:", com, "| sem coordenadas:", len(out) - com)
