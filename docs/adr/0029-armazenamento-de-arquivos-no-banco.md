# ADR 0029 — Armazenamento de arquivos: no PostgreSQL, atrás de uma porta (foto de perfil primeiro)

- **Status:** aceita
- **Data:** 2026-11-16

## Contexto

Durante a homologação de "Minha conta" (ADR 0028) pediu-se a **foto de perfil** de cada usuário. É o primeiro arquivo que o
sistema guarda. A mesma necessidade estava parada no **UC-08** (documentos e foto do membro), na foto de produto da Cantina e
no comprovante anexo (ADR 0027): todos esperavam a decisão de **onde guardar arquivos**.

O ADR 0007 já fixou a regra de portabilidade: "storage por interface S3-compatível". O código precisa falar com um
**contrato**, nunca com um provedor; a decisão aqui é qual implementação vem primeiro.

## Decisão

1. **Porta `FileStorage`** em `apps/api/src/shared/application/file-storage.ts`: `put`, `get` e `delete`, sempre com a igreja
   (`organizationId`) junto. Arquivo de outra igreja é tratado como inexistente (ADR 0003). É o mesmo padrão do `AuditLog`:
   os módulos usam a porta sem saber onde os bytes ficam.
2. **Primeira implementação: `bytea` no PostgreSQL**, na tabela `stored_file`, cujo dono é o módulo novo `files`
   (`apps/api/src/modules/files`, ADR 0001). Quem guarda arquivo guarda só o id dele na própria tabela (a foto: coluna
   `user_account.photo_file_id`, com chave estrangeira composta com a igreja).
3. **Validação no servidor, pela assinatura dos bytes** (não pela extensão nem pelo `Content-Type` que o navegador diz):
   só JPEG, PNG e WebP, até **2 MB**. O limite é checado duas vezes: no recebimento (multer, antes de ler tudo na memória)
   e no domínio (`ProfilePhoto`).
4. **Recorte e redução no navegador** (canvas): centro quadrado em 512×512, salvo em WebP (ou JPEG). O arquivo fica com
   dezenas de KB, a foto HEIC do iPhone funciona (o navegador decodifica) e os metadados EXIF, inclusive a localização GPS,
   somem na recodificação. No celular, `<input type="file" accept="image/*">` sem `capture` oferece galeria ou câmera.
5. **Leitura só para quem está logado na mesma igreja:** `GET /users/:id/photo`. Como o token de acesso fica só na memória
   (ADR 0011), um `<img src>` não consegue enviá-lo; a tela busca a foto com `fetch` autenticado e mostra um *object URL*,
   guardado em memória por `photoId` (que muda a cada troca, então não há foto velha em cache).
6. **Trilha:** `user.photo_changed` e `user.photo_removed`, sem nada da imagem (ADR 0013). Ver a foto não é auditado: não é
   ficha de membro.

## Alternativas consideradas

- **Disco local do servidor** (pasta + caminho no banco). Mais simples de entender, mas some num deploy por container
  (contraria o ADR 0007), o backup fica separado do banco e o isolamento por igreja passa a depender de nomes de pasta.
- **S3/MinIO já.** É o formato de produção e escala para arquivos grandes, mas exige mais um container em desenvolvimento,
  CI, e2e e homologação, mais o SDK da AWS (dependência grande, ADR 0008). Hoje não há volume que justifique.
- **Redimensionar no servidor com `sharp`.** Garante o tamanho e remove EXIF mesmo de cliente malicioso, mas é dependência
  com binário nativo (exige liberar `allowBuilds`, ADR 0008).

## Consequências

- (+) Nenhuma dependência nem serviço novo; backup, restauração pontual e apagamento (LGPD, ADR 0006) valem para os arquivos
  junto com o resto dos dados.
- (+) O UC-08 reaproveita a porta e a tabela: só falta a regra dele (quem vê, auditoria da leitura).
- (−) O banco cresce com os arquivos. Fotos de ~50 KB não pesam; **quando** houver documentos grandes em volume (centenas de
  MB) ou a hospedagem for decidida, escreve-se o adaptador S3 da mesma porta e migra-se o conteúdo.
- (−) Um cliente que pule a tela pode enviar imagem com EXIF ou maior que 512 px (até 2 MB). Aceitável para foto de perfil;
  reavaliar com `sharp` se aparecer necessidade.
- (−) Trocar a foto grava o arquivo novo, aponta o usuário e só então apaga o antigo: se a última etapa falhar, sobra um
  arquivo órfão (nunca uma foto perdida). Ainda não há faxina de órfãos; entra junto com o UC-08, se aparecerem.
- (−) `user_account.photo_file_id` tem chave estrangeira para `stored_file` (como a do membro, ADR 0026): garante a mesma
  igreja, mas amarra a tabela de usuários à de arquivos. **Ao trocar para S3, essa chave sai** e a garantia passa ao código.
- O envio aceita **só o arquivo** (`fields: 0, parts: 1` no multer): sem isso, alguém logado poderia mandar milhares de
  campos de texto que ficam na memória da API.
