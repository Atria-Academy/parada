# Calculadora Rápida de Emergência Pediátrica — protótipo

Protótipo de interface (Design Component) com **dados clínicos fictícios**, feito
para demonstração e teste de usabilidade. Não use para decisão clínica.

## Testar

Abra **`dist/calculadora-pediatrica.html`** direto no navegador (duplo clique).
É um arquivo único, sem servidor e sem instalação — React, o runtime dos Design
Components e os ícones estão todos embutidos.

A única coisa que ele busca na rede é a fonte IBM Plex do Google Fonts; sem
internet a página cai para a fonte do sistema e continua funcionando.

## O que dá para testar

| Tela | Como chegar |
| --- | --- |
| Aviso de segurança | tela inicial |
| Dados do paciente | "Li e desejo continuar" — teclado numérico, peso, alerta de peso incomum |
| Início / busca | após "Calcular" (ou "Usar paciente de exemplo") |
| Lista de fármacos | qualquer categoria |
| Resultado da dose | um fármaco da lista, ou o atalho "Epinefrina" |
| Bolus de volume | categoria "Volume e neurologia" → "Soro fisiológico 0,9%" |
| Energia elétrica | atalho "Desfibrilação" |
| Via aérea | categoria "Via aérea e materiais" |
| Modo treino | aba "Treino" na barra inferior |
| Configurações e design system | aba "Ajustes" |

A barra lateral esquerda é só do protótipo: pula direto para qualquer tela e
troca entre tema claro e escuro.

## Estrutura

```
src/Calculadora_Pediatrica.dc.html   componente principal (template + lógica)
src/Icon.dc.html                     componente de ícones (SVG inline)
src/support.js                       runtime dos Design Components
vendor/                              React 18.3.1 e ReactDOM UMD
build.mjs                            gera o arquivo único
dist/calculadora-pediatrica.html     saída — é este que se abre no navegador
clinical/                            base de regras clínicas extraída das fontes
```

## Base clínica (`clinical/`)

Extraída do pacote de fontes PALS (AHA 2025, ANZCOR 2026, CREDD 3rd Edition), com
página e trecho literal registrados para cada valor. **Os números do protótipo em
`src/` ainda são fictícios e não foram substituídos** — a comparação entre os dois
está na seção 11 do relatório de conflitos.

```
clinical-source-inventory.json        os 10 documentos, escopo e o que cada um gerou
clinical-rule-conflicts.md            11 divergências, nenhuma resolvida por média
clinical-rules.aha-2025.json          8 regras (draft)
clinical-rules.anzcor-2026.json       11 regras (draft)
clinical-rules.institutional-draft.json  14 regras (pending_review)
clinical-rule-review-checklist.md     caminho até approved, com assinaturas
schema.ts                             o modelo de dados
engine.mjs                            cálculo de dose/volume/energia e seleção por perfil
engine.test.mjs                       40 testes
```

Duas garantias que o motor sustenta e os testes cobrem:

- **Perfis não se substituem.** Pedir uma regra do `AHA_2025` que só existe no
  `ANZCOR_2026` lança erro nomeando onde ela está — nunca devolve a do outro perfil.
- **Conversão só dentro da mesma dimensão.** mg ↔ microgramas é aritmética;
  mg ↔ mmol exigiria massa molar e é recusado.

Os vetores de massa, concentração e volume são valores já publicados pelo CREDD nas
páginas por peso, então o motor é conferido contra números impressos numa fonte e não
contra a própria conta.

```sh
node --test clinical/engine.test.mjs
```

Nenhuma regra está `approved`. Nada aqui é liberado para uso clínico.

## Rebuild

```sh
node build.mjs
```

O build parte do `src/Calculadora_Pediatrica.dc.html` intacto e só troca a tag
`<script src="./support.js">` por React, ReactDOM, o runtime e o `Icon.dc.html`
embutidos. Editar os arquivos em `src/` e rodar o build de novo é o fluxo normal.

Dois detalhes que o build resolve, e que quebram se forem feitos "na mão":

- O runtime resolve `<dc-import name="Icon">` buscando o arquivo irmão
  `./Icon.dc.html` por `fetch`, o que não funciona em `file://`. O build embute
  o arquivo em base64 e registra em `window.__resourceBlobs`, que é o caminho
  que o próprio runtime consulta antes de tentar a rede.
- O bundle minificado do React contém `$&`. Numa string de replacement do
  `String.replace` isso é expandido para o trecho encontrado e corrompe o
  bundle — por isso o build usa uma função como replacement.
