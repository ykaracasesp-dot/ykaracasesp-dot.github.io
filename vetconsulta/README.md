# Vetconsulta

Consultório veterinário no celular: agenda, ficha de cada animal, vacinas, retornos, exames, caixa, quadros, cálculo de volume e documentos em Word.

- **Sem internet:** depois do primeiro acesso, abre e funciona offline. O WhatsApp é a única função que precisa de conexão.
- **Sem conta e sem servidor:** os dados ficam no IndexedDB do navegador, só naquele aparelho. Nada das fichas vai para este repositório.
- **Cópia de segurança:** em Ajustes, baixe o arquivo `.json` e guarde em lugar seguro. O mesmo arquivo leva os dados para outro aparelho. Se um registro existir nos dois, fica o mais recente.

**Nunca envie o arquivo de cópia para este repositório:** ele é público, e a cópia contém dados dos tutores.

## Instalar

Android: abra no Chrome, menu ⋮, "Adicionar à tela inicial". iPhone: abra no Safari, Compartilhar, "Adicionar à Tela de Início".

## Alterar

Todo o aplicativo está em `index.html`, sem etapa de compilação. Ao publicar uma mudança, aumente o número de `VERSAO` em `sw.js`.

`lib/` traz a fonte Nunito e a biblioteca docx, com as licenças em `lib/LICENCAS.txt`. Os modelos de documento são de apoio e devem ser revisados conforme as normas do CFMV.
