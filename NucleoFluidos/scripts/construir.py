"""Constrói o FluidWEB a partir das pastas do projeto.

O que faz:
  1. manuais  Converte cada PDF de manuais/ em assets/manuais/<nome>.js, o formato que o app
              consegue abrir mesmo sem servidor (dois cliques no index.html ou no app.html). Ex.: a norma de simbologia
              que aparece em Ajuda > Normas e simbologia.
  2. pacote   Junta index.html, CSS, JS e manuais num arquivo único: dist/EducaWEB-Fluidos.html,
              para enviar, publicar ou abrir em outro computador. No arquivo único as edições abrem
              pelo endereço: FluidWEB.html#hidraulica e FluidWEB.html#pneumatica.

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

# chave usada pelo app (FW.documentos[chave])  ->  (PDF original, arquivo gerado)
MANUAIS = {
    "simbologia": ("manuais/Simbologia-ABNT-resumo.pdf", "assets/manuais/simbologia.js"),
}

MODELO_JS = (
    "/* Gerado por scripts/construir.py a partir de {pdf}. Não edite: troque o PDF e rode o script. */\n"
    "(function () {{\n"
    "  var FW = (window.FW = window.FW || {{}});\n"
    "  FW.documentos = FW.documentos || {{}};\n"
    "  FW.documentos['{chave}'] = {{ nome: '{nome}', base64: '{b64}' }};\n"
    "}})();\n"
)


def ler(rel):
    return (RAIZ / rel).read_text(encoding="utf-8")


def manuais():
    for chave, (pdf, js) in MANUAIS.items():
        origem = RAIZ / pdf
        if not origem.exists():
            print(f"  aviso: {pdf} não encontrado; o app mostra 'documento não incluído'.")
            continue
        b64 = base64.b64encode(origem.read_bytes()).decode("ascii")
        destino = RAIZ / js
        destino.parent.mkdir(parents=True, exist_ok=True)
        destino.write_text(MODELO_JS.format(pdf=pdf, chave=chave, nome=origem.name, b64=b64), encoding="utf-8", newline="\n")
        print(f"  {pdf} -> {js}")


def pacote():
    html = ler("app.html")

    def css(m):
        return "<style>" + ler(m.group(1)) + "</style>"

    def js(m):
        # "</script" dentro do código fecharia a tag antes da hora
        return "<script>" + ler(m.group(1)).replace("</script", "<\\/script") + "</script>"

    # "?v=..." no fim do endereço é só para o navegador não usar versão velha em cache: é ignorado aqui
    html = re.sub(r'<link rel="stylesheet" href="(assets/css/[^"?]+)(?:\?[^"]*)?">', css, html)
    html = re.sub(r'<script src="(assets/(?:js|manuais)/[^"?]+)(?:\?[^"]*)?"></script>', js, html)
    html = html.replace('<html lang="pt-BR">', '<html lang="pt-BR" data-pacote="1">', 1)
    if 'data-pacote="1"' not in html:
        raise SystemExit('app.html sem <html lang="pt-BR">: não consegui marcar o pacote.')
    saida = RAIZ / "dist" / "EducaWEB-Fluidos.html"
    saida.parent.mkdir(exist_ok=True)
    saida.write_text(html, encoding="utf-8", newline="\n")
    print(f"  dist/EducaWEB-Fluidos.html ({saida.stat().st_size / 1e3:.0f} kB)")


if __name__ == "__main__":
    etapas = sys.argv[1:] or ["manuais", "pacote"]
    for etapa in etapas:
        if etapa not in ("manuais", "pacote"):
            raise SystemExit(__doc__)
        print(f"{etapa}:")
        {"manuais": manuais, "pacote": pacote}[etapa]()
