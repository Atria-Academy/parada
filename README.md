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
```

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
