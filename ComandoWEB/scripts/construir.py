"""Constrói o ComandoWEB a partir das pastas do projeto.

O que faz:
  1. manuais  Converte cada PDF de manuais/ em assets/manuais/<nome>.js,
              o formato que o app consegue abrir mesmo sem servidor (dois cliques no index.html).
  2. pacote   Junta index.html, CSS, JS e manuais em um arquivo único: dist/ComandoWEB.html,
              o arquivo para enviar, publicar ou abrir em outro computador.

Uso (na pasta do projeto, ou com dois cliques neste arquivo):
  py scripts/construir.py            faz as duas etapas
  py scripts/construir.py manuais    só a etapa 1
  py scripts/construir.py pacote     só a etapa 2
"""
import base64
import pathlib
import re
import sys

RAIZ = pathlib.Path(__file__).resolve().parent.parent

# id usado pelo app  ->  (PDF original, arquivo gerado)
MANUAIS = {
    "cs-doc-ssw06": ("manuais/Manual-SSW06.pdf", "assets/manuais/ssw06.js"),
    "cs-doc-cfw500": ("manuais/Manual-CFW500.pdf", "assets/manuais/cfw500.js"),
}

CABECALHO = "/* Gerado por scripts/construir.py a partir de {pdf}. Não edite: troque o PDF e rode o script. */\n"
MODELO_JS = (
    "(function () {{\n"
    "  var s = document.createElement('script');\n"
    "  s.type = 'application/pdf;base64';\n"
    "  s.id = '{id}';\n"
    "  s.textContent = '{b64}';\n"
    "  document.body.appendChild(s);\n"
    "}})();\n"
)


def ler(rel):
    return (RAIZ / rel).read_text(encoding="utf-8")


def b64_do_pdf(pdf_rel):
    return base64.b64encode((RAIZ / pdf_rel).read_bytes()).decode("ascii")


def manuais():
    for id_, (pdf, js) in MANUAIS.items():
        if not (RAIZ / pdf).exists():
            print(f"  aviso: {pdf} não encontrado; o app mostra 'Manual não incluído'.")
            continue
        destino = RAIZ / js
        destino.parent.mkdir(parents=True, exist_ok=True)
        destino.write_text(CABECALHO.format(pdf=pdf) + MODELO_JS.format(id=id_, b64=b64_do_pdf(pdf)), encoding="utf-8")
        print(f"  {pdf} -> {js}")


def pacote():
    html = ler("index.html")

    def css(m):
        return "<style>" + ler(m.group(1)) + "</style>"

    def js(m):
        return "<script>" + ler(m.group(1)) + "</script>"

    def manual(m):
        rel = m.group(1)
        for id_, (pdf, js_rel) in MANUAIS.items():
            if js_rel == rel:
                if not (RAIZ / pdf).exists():
                    return ""
                return f'<script type="application/pdf;base64" id="{id_}">{b64_do_pdf(pdf)}</script>'
        raise SystemExit(f"Manual desconhecido no index.html: {rel}")

    # "?v=..." no fim do endereço é só para o navegador não usar versão velha em cache: é ignorado aqui
    html = re.sub(r'<link rel="stylesheet" href="(assets/css/[^"?]+)(?:\?[^"]*)?">', css, html)
    html = re.sub(r'<script src="(assets/manuais/[^"?]+)(?:\?[^"]*)?"></script>', manual, html)
    html = re.sub(r'<script src="(assets/js/[^"?]+)(?:\?[^"]*)?"></script>', js, html)
    saida = RAIZ / "dist" / "ComandoWEB.html"
    saida.parent.mkdir(exist_ok=True)
    saida.write_text(html, encoding="utf-8", newline="\n")
    print(f"  dist/ComandoWEB.html ({saida.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    etapas = sys.argv[1:] or ["manuais", "pacote"]
    for etapa in etapas:
        if etapa not in ("manuais", "pacote"):
            raise SystemExit(__doc__)
        print(f"{etapa}:")
        {"manuais": manuais, "pacote": pacote}[etapa]()
