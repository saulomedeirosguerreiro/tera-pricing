# 10 — Tour guiado

Apresenta o Tera a quem acabou de entrar e ensina onde fica cada coisa. É feito com o
[React Joyride](https://react-joyride.com) 3.

## Como funciona

1. **Boas-vindas** (`src/components/tour/TourWelcome.tsx`): abre sozinha na primeira visita ao app.
   Mostra a proposta do Tera e três saídas:
   - **Começar tour**: inicia os passos.
   - **Agora não**: adia por 24 h.
   - **Pular**: não volta mais a abrir sozinha.
2. **Passos** (`src/lib/tour/steps.ts`): cada passo destaca um elemento real da tela e mostra um balão
   com título, texto, progresso ("Passo 3 de 9") e os botões Voltar, Próximo e Concluir
   (`src/components/tour/TourTooltip.tsx`). O X e o Esc encerram o tour.
3. **Troca de página**: cada passo diz a sua rota. O gancho `before` do Joyride abre a rota, espera o
   alvo da página nova aparecer (até 3 s) e só então mostra o balão. Se o alvo não aparecer, o passo
   é pulado.
4. **Refazer**: "Refazer tour guiado" em **Meu perfil › Ajuda e documentos** e no menu da conta.

A boas-vindas não abre sozinha enquanto o app estiver bloqueado pela assinatura. Nesse caso o
painel de bloqueio tem a vez. Durante o tour, a bolha de atendimento fica escondida.

## Onde fica o status

No próprio usuário do Supabase Auth, em `user_metadata.tour`. Não precisa de tabela nem de
migration, e o status acompanha a pessoa em qualquer navegador:

```json
{ "status": "completed", "at": "2026-12-14T12:00:00.000Z", "version": 1 }
```

O `status` pode ser `pending`, `snoozed`, `skipped` ou `completed`. A regra de quando oferecer o tour
está em `shouldOfferTour` (`src/lib/tour/tourState.ts`). Se a gravação falhar (sem rede, por
exemplo), a escolha vale só para a sessão atual.

> O `user_metadata` pode ser alterado pelo próprio usuário. Por isso ele serve para preferências de
> interface como esta, nunca para regras de acesso.

## Desktop e celular

São dois roteiros. O do desktop aponta para o menu lateral e para a barra superior. O do celular
aponta para a barra de abas, o botão de novo orçamento e o botão de menu. O roteiro é escolhido
pela largura da tela na hora em que o tour começa (`lg`, 1024 px). Os passos das telas só de
gestor (Financeiro) ficam de fora para o operador, com a mesma regra do menu (`canSeeCosts`).

## Acrescentar um passo

1. Marque o elemento com `data-tour="nome"`. O `PageHeader` já tem `data-tour="page-header"`, então
   qualquer página pode ter um passo sem mudar nada nela.
2. Acrescente o passo em `DESKTOP_STEPS` e/ou `MOBILE_STEPS`, ou em `PAGE_STEPS` para os dois, em
   `src/lib/tour/steps.ts`, com `route`, `target`, `title`, `body` e `placement`.
3. Se a mudança for grande a ponto de valer mostrar de novo a quem já viu, aumente o
   `TOUR_VERSION` em `tourState.ts`.

## Alvos existentes

| `data-tour`        | Onde                                      |
| ------------------ | ----------------------------------------- |
| `sidebar`          | Menu lateral (desktop)                    |
| `account`          | Card da empresa no menu lateral           |
| `new-quote`        | Novo orçamento / Orçamento rápido (topo)  |
| `search`           | Busca da barra superior                   |
| `dashboard-kpis`   | Indicadores do Painel                     |
| `page-header`      | Título de qualquer página (`PageHeader`)  |
| `tabbar`           | Barra de abas (celular)                   |
| `new-quote-mobile` | Botão central de novo orçamento (celular) |
| `menu-button`      | Botão Menu da barra de abas (celular)     |
