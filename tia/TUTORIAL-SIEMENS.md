# Bancada NívelWEB com CLP Siemens (TIA Portal) — passo a passo

A bancada virtual conversa com o CLP por **Modbus TCP** (porta 502). No CLP Siemens, o próprio programa abre o servidor Modbus (bloco `MB_SERVER`). Funciona com CLP S7-1200/1500 real ou com o CLP virtual (PLCSIM Advanced).

## 1. O que você precisa

- TIA Portal (V17 ou mais novo) e um S7-1500 (ou S7-1200 com `MB_SERVER`).
- PC com a **Comunicação com o CLP** da bancada instalada (arquivo `Comunicacao-CLP.cmd`, aba CLP da bancada → "Baixar").
- PC e CLP na mesma rede, com IPs na mesma faixa (ex.: PC 192.168.0.10, CLP 192.168.0.20). **Não mude o IP do PC se ele já fala com outra bancada**: use um IP do CLP na faixa que o PC já usa.

## 2. Mapa de comunicação

| Bancada | No CLP | Direção |
|---|---|---|
| Entradas %I0.0 a %I1.7 (Emergência, LIGA, DESLIGA, AUTO, LSL, LSH, TSH, Falha inversor, Seletora) | palavra `"Bancada".HR[0]` → copiada para `%IW0` | bancada → CLP |
| Saídas %Q0.0 (Bomba), %Q0.1 (VY-01), %Q0.2 (Resistência), %Q0.3 (Sinaleiro), %Q0.4 (Alarme) | bobinas Modbus = `%Q0.x` | CLP → bancada |
| Nível (0 a 2000) | `HR[1]` | bancada → CLP |
| Temperatura (10 = 1 °C) | `HR[2]` | bancada → CLP |
| Setpoint do nível / da temperatura | `HR[3]` / `HR[4]` | bancada → CLP |
| Referência de velocidade (0 a 4000) | `HR[5]` | CLP → bancada |

Por que `HR[0]` e não `%I` direto: pelo Modbus o CLP não deixa gravar nas entradas (`%I`), pois a imagem do processo sobrescreve. Então a bancada grava a palavra `HR[0]` e o programa copia para `%IW0`.

## 3. Criar o projeto no TIA Portal

1. Novo projeto → adicionar o CLP (ex.: CPU 1511-1 PN) → defina o **IP** da interface PROFINET.
2. **Bloco de dados** `Bancada` (DB1): desmarque **"Acesso otimizado ao bloco"** e declare
   - `HR : Array[0..9] of Word`
   - `Conexao : TCON_IP_v4` (InterfaceId = ID de hardware da interface PROFINET; ID = 1; ConnectionType = 11; ActiveEstablished = FALSE; LocalPort = 502).
   O arquivo pronto está em `tia/fontes/1-Bancada.db`.
3. **Programa**: importe `tia/fontes/2-Programa.scl` (Fontes externas → Adicionar → Gerar blocos). Ele cria:
   - `Comunicacao` (chama `MB_SERVER` com `MB_HOLD_REG := "Bancada".HR` e faz `%IW0 := "Bancada".HR[0]`);
   - `Controle` (partida com selo, bomba, válvula, alarme e controle de temperatura por histerese);
   - OB `Main` chamando os dois.
4. **PID do nível**: crie um bloco **Cyclic interrupt** (OB30, 100 ms) com o nome `PID_Ciclico`, insira o objeto tecnológico `PID_Compact` com o nome `PID_Nivel` e cole o código de `tia/fontes/3-PID.scl`. O PID **precisa** rodar numa interrupção cíclica (não no OB1). O código usa `Config.InputPerOn := FALSE` para ler o parâmetro `Input` (e não a entrada analógica), lê o nível (`HR[1]`) e o setpoint (`HR[3]`), escreve a referência da bomba em `HR[5]` e deixa o diagnóstico em `HR[6]` (estado; 3 = automático), `HR[7]` (erros) e `HR[8]` (saída em %). O parâmetro `Mode` do PID não aceita constante: use uma variável temporária. O código **não define ganhos**: o PID começa com os valores de fábrica do PID_Compact (Gain 1, Ti 20 s), que dão uma resposta lenta. Os ganhos você ajusta no próximo passo.
5. Propriedades do CLP → **Proteção e segurança** → "Permitir acesso com PUT/GET" **não** é necessário; o `MB_SERVER` usa a porta 502.
6. Compile (sem erros) e **carregue** no CLP.

## 3b. Ajustar os ganhos do PID (Kp, Ti, Td)

A bancada calcula uma sugestão, como o pré-ajuste do TIA, e você digita no PID_Compact:

1. Ligue a bancada ao CLP (seção 5) e abra, na aba **CLP**, o cartão **Auto ajuste do PID**. O topo do cartão diz o tipo de controle detectado (liga/desliga ou analógico).
2. Escolha o nível de operação (ex.: 50 %), a abertura do dreno e o degrau; clique em **Executar auto ajuste**. A bancada assume a bomba por cerca de 2 minutos (o CLP fica sem comando), leva o nível ao ponto, aplica o degrau na velocidade e mede o atraso e a rapidez de subida. É preciso ter um **inversor selecionado**.
3. Clique no método desejado na tabela (Ziegler-Nichols PID, ZN PI ou Moderado) e veja a curva prevista.
4. No TIA: objeto tecnológico `PID_Nivel` → **Configuração → Parâmetros do PID** (ou o bloco de dados do objeto, em `Retain.CtrlParams`): digite **Ganho (Gain) = Kp**, **Ti** e **Td** em segundos e carregue. O PID_Compact usa os valores diretamente, sem conversão.
5. Coloque o setpoint num valor distante (ex.: de 30 para 70 %) e compare a curva com a prevista. Espere um pouco de overshoot: a planta tem atraso, inércia e variação de vazão, como uma bancada real. Ajuste fino é com você.

Se o seu CLP não for Siemens, a seção "Converter para o seu CLP" do cartão mostra os mesmos valores em outras unidades (ganho em %, tempos em ms, repetições por minuto).

## 4. Testar com CLP virtual (PLCSIM Advanced)

1. PLCSIM Advanced → modo de rede **TCP/IP (single adapter)** e use o adaptador "Siemens PLCSIM Virtual Ethernet Adapter" (faixa 169.254.x.x, não mexe na rede do PC).
2. Crie a instância com o IP igual ao do projeto (ex.: 169.254.124.10 / 255.255.0.0). O script `tia/plcsim-ligar.ps1` faz isso.
3. No TIA, em Carregar, escolha a interface **PLCSIM Virtual Ethernet Adapter** e coloque o CLP em RUN.

## 5. Ligar a bancada

O mapa de E/S da página começa em branco, de propósito: o aluno monta. Para este programa use: emergência %I0.0, LIGA %I0.1, DESLIGA %I0.2, chave AUTO %I0.3, boia baixa %I0.4, boia alta %I0.5, termostato %I0.6, falha do inversor %I0.7, seletora da resistência %I1.0; saídas bomba %Q0.0, VY-01 %Q0.1, resistência %Q0.2, sinaleiro %Q0.3, alarme %Q0.4; registradores: nível HR1, temperatura HR2, setpoint do nível HR3, setpoint da temperatura HR4, referência de velocidade HR5.

1. Abra **Comunicação com o CLP** no PC (deixe a janela aberta).
2. Na bancada → aba **CLP** → escolha **Siemens (TIA Portal)**, informe o **IP do CLP** (porta 502) e clique em **Conectar**.
3. A luz fica verde. Aperte LIGA na bancada: %I0.1 muda, o CLP aciona a bomba (%Q0.0) e o nível passa a ser controlado pelo PID.

## 6. Problemas comuns

- **O servidor Modbus aceita uma conexão por vez**: feche outros clientes Modbus antes de conectar; se a primeira tentativa falhar, clique em Conectar de novo.
- **"CLP não respondeu" ou "ECONNRESET" com o CLP em RUN**: uma conexão antiga ficou presa (página recarregada sem desconectar). Na aba CLP clique em **Desconectar**, espere uns segundos e **Conectar** de novo. Se persistir, feche e abra a Comunicação com o CLP, ou ponha o CLP em STOP e RUN.
- **A bomba demora a chegar ao setpoint**: com os ganhos de fábrica (Gain 1, Ti 20 s) o PID é lento. Use o auto ajuste (seção 3b). Com o dreno 100 % aberto a bomba nunca alcança 80 % de nível: é da planta, igual para qualquer CLP.
- **A bomba vai a 100% e não segue o setpoint**: o PID está lendo a entrada analógica em vez de `Input` (falta `Config.InputPerOn := FALSE`) ou está no OB1 em vez de interrupção cíclica.

- **Não conecta**: CLP em STOP; IP errado; firewall bloqueando a porta 502; `MB_SERVER` sem execução (confira `Comunicacao_DB` ativo no OB Main).
- **Entradas não mudam**: DB com "Acesso otimizado" ligado, ou falta `%IW0 := "Bancada".HR[0]`.
- **PID não sai do zero**: bomba parada (PID fica em Reset até dar a partida) ou setpoint `HR[3]` em 0.

## 7. Guia no site

O mesmo caminho está na aba **Passo a passo** do NívelWEB (seletor **Siemens (TIA Portal)**), com o código para copiar. Os blocos testados do guia ficam em `tia/guia/` (`Main.scl` e `PID.scl`); os arquivos de `tia/fontes/` são o exemplo completo (com partida com selo, alarme e temperatura).
