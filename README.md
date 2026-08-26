# Calculadora Rápida de Emergência Pediátrica — protótipo

Protótipo de interface (Design Component) com **dados clínicos fictícios**, feito
para demonstração e teste de usabilidade. Não use para decisão clínica.

## Testar

```sh
npm run dev      # gera dist/ e sobe http://localhost:3000
```

O comando também imprime o IP da rede local — abra esse endereço no celular para
testar no aparelho de verdade.

Sem servidor nenhum, abra **`dist/calculadora-pediatrica.html`** direto no navegador
(duplo clique). É um arquivo único: React, o runtime dos Design Components e os
ícones estão todos embutidos.

A única coisa que o app busca na rede é a fonte IBM Plex do Google Fonts; sem
internet a página cai para a fonte do sistema e continua funcionando.

## Publicar na Vercel

O repositório já vem configurado (`vercel.json` + `package.json`). Não há
dependências: o build é um `node build.mjs`.

**Pelo site** — em [vercel.com/new](https://vercel.com/new), importe
`Atria-Academy/parada`. A Vercel lê o `vercel.json` sozinha; não mexa em Framework
Preset, Build Command nem Output Directory. Clique em Deploy.

**Pelo terminal** — `npx vercel` (preview) e `npx vercel --prod` (produção).

O branch de produção é `claude/html-testing-6nkkak`, hoje o único do repositório e
portanto o padrão. Se depois criar uma `main`, mude o Production Branch em
Settings → Git, senão a Vercel passa a publicar a `main` vazia.

O site sobe com `noindex` (meta e cabeçalho `X-Robots-Tag`) — é um protótipo com
dados fictícios e não deve aparecer em busca. Para indexar depois, tire as duas
marcas do `build.mjs` e do `vercel.json`.

## Mobile

Abaixo de 900px a maquete de desktop (trilho lateral + moldura de celular com notch
falso) desaparece e o app ocupa a tela inteira — senão vira celular dentro de
celular. O que está resolvido:

- **Áreas seguras.** `viewport-fit=cover` mais `env(safe-area-inset-*)`: o conteúdo
  não fica sob o notch nem sob o indicador de home.
- **Sem zoom ao focar campo.** Os inputs vão a 16px no mobile, abaixo disso o iOS dá
  zoom sozinho e desalinha a tela. O pinça-zoom continua liberado de propósito.
- **Toque.** Sem realce azul, sem atraso de 300 ms, sem seleção de texto ao segurar
  uma tecla do teclado numérico; alvos de no mínimo 44px.
- **Instalável.** Manifest, ícones e `display: standalone` — dá para adicionar à tela
  de início e abrir sem barra de navegador.
- **Offline.** Um service worker guarda o app. A navegação é rede-primeiro (um
  `index.html` velho preso em cache é o que não se pode ter numa calculadora de
  dose), com o cache só como rede de segurança quando não há sinal.
- **Barra de status.** A cor acompanha o tema claro/escuro escolhido dentro do app.

No desktop nada mudou: a maquete de celular e o trilho de navegação continuam lá.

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
src/sw.js                            service worker (versionado pelo build)
public/                              manifest e ícones, copiados para dist/
vendor/                              React 18.3.1 e ReactDOM UMD
tools/serve.mjs                      servidor estático local, sem dependências
build.mjs                            gera as duas saídas
vercel.json                          configuração do deploy
clinical/                            base de regras clínicas extraída das fontes

dist/index.html                      o site publicado (PWA)
dist/calculadora-pediatrica.html     arquivo único offline, abre do disco
```

## Base clínica (`clinical/`)

Extraída das fontes clínicas (AHA 2025, ANZCOR 2026, CREDD 3rd Edition, UpToDate), com
página e trecho literal registrados para cada valor. **Os números do protótipo em
`src/` ainda são fictícios e não foram substituídos** — a comparação entre os dois
está na seção 14 do relatório de conflitos.

```
clinical-source-inventory.json        os 10 documentos, escopo e o que cada um gerou
clinical-rule-conflicts.md            14 divergências, nenhuma resolvida por média
clinical-rules.aha-2025.json          9 regras (draft)
clinical-rules.anzcor-2026.json       12 regras (draft)
clinical-rules.institutional-draft.json  14 regras (pending_review)
clinical-rules.uptodate-2026.json      2 regras (pending_review) — naloxona e flumazenil
clinical-rule-review-checklist.md     caminho até approved, com assinaturas
schema.ts                             o modelo de dados
engine.mjs                            cálculo de dose/volume/energia e seleção por perfil
engine.test.mjs                       54 testes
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
npm run build
```

O build parte do `src/Calculadora_Pediatrica.dc.html` intacto e só troca duas tags:
a do viewport (para incluir `viewport-fit=cover`) e a do `support.js`, que vira
React, ReactDOM, o runtime, o `Icon.dc.html` embutido e os metadados do PWA. Editar
os arquivos em `src/` e rodar o build de novo é o fluxo normal.

`dist/` não é versionado — é saída de build, e uma cópia velha no git só confunde.
A Vercel gera na hora do deploy; localmente, `npm run build`. O arquivo único
offline também fica disponível no site publicado, em `/calculadora-pediatrica.html`.

Dois detalhes que o build resolve, e que quebram se forem feitos "na mão":

- O runtime resolve `<dc-import name="Icon">` buscando o arquivo irmão
  `./Icon.dc.html` por `fetch`, o que não funciona em `file://`. O build embute
  o arquivo em base64 e registra em `window.__resourceBlobs`, que é o caminho
  que o próprio runtime consulta antes de tentar a rede.
- O bundle minificado do React contém `$&`. Numa string de replacement do
  `String.replace` isso é expandido para o trecho encontrado e corrompe o
  bundle — por isso o build usa uma função como replacement.
