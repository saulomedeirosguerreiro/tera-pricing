import { Link } from 'react-router'
import { SUPPORT_LABEL, supportWhatsappUrl } from '../../lib/support'
import { LegalLayout, LegalList, LegalSection } from './LegalLayout'

const linkClass =
  'font-semibold text-link hover:text-link-hover focus-visible:outline-2 focus-visible:outline-mint-dark'

/** Política de privacidade do tera (rota pública /privacidade). */
export default function PrivacyPage() {
  return (
    <LegalLayout title="Política de privacidade">
      <LegalSection title="1. Resumo">
        <p>
          O tera é um sistema de precificação e gestão para impressão 3D, disponível em{' '}
          <strong>pricing.terahubs.com.br</strong>. Esta política explica quais dados pessoais o
          sistema trata, por quê, com quem eles são compartilhados e como você exerce seus direitos
          sob a Lei Geral de Proteção de Dados (Lei 13.709/2018).
        </p>
        <p>
          Em uma frase: tratamos o mínimo necessário para o sistema funcionar e cobrar a assinatura.
          Não vendemos dados e não usamos seus cadastros para publicidade.
        </p>
      </LegalSection>

      <LegalSection title="2. Quais dados tratamos">
        <LegalList
          items={[
            <>
              <strong>Da sua conta:</strong> e-mail e senha (guardada de forma cifrada pelo nosso
              provedor de autenticação), além da data de criação e do último acesso.
            </>,
            <>
              <strong>Da sua empresa:</strong> nome, CNPJ, telefone, e-mail, cidade e logo, quando
              você preenche esses campos.
            </>,
            <>
              <strong>Dos cadastros que você cria:</strong> clientes (nome, contato, telefone,
              e-mail, logo), vendedores (nome, contato, chave Pix), produtos, orçamentos, pedidos e
              lançamentos financeiros, incluindo arquivos que você anexar.
            </>,
            <>
              <strong>Da assinatura:</strong> situação do plano, período, valor, bandeira e os
              quatro últimos dígitos do cartão. O número completo do cartão fica só com a Stripe e
              nunca passa pelos nossos servidores.
            </>,
            <>
              <strong>Técnicos:</strong> registros de acesso e de erros, usados para segurança e
              para corrigir problemas.
            </>,
          ]}
        />
        <p>
          Quando você cadastra clientes e vendedores, está tratando dados de outras pessoas. Nesse
          caso, você é o responsável por ter uma base legal para isso, e nós atuamos como operador,
          seguindo as suas instruções.
        </p>
      </LegalSection>

      <LegalSection title="3. Por que tratamos esses dados">
        <LegalList
          items={[
            'Para executar o contrato: criar sua conta, manter seus dados disponíveis e entregar as funções do sistema.',
            'Para cobrar a assinatura e emitir os avisos de cobrança.',
            'Para segurança: identificar acessos indevidos e investigar incidentes.',
            'Para cumprir obrigações legais e fiscais.',
          ]}
        />
      </LegalSection>

      <LegalSection title="4. Com quem compartilhamos">
        <p>
          Só com os prestadores necessários para o sistema funcionar, cada um tratando o mínimo para
          a sua função:
        </p>
        <LegalList
          items={[
            'Supabase — banco de dados, autenticação e armazenamento de arquivos.',
            'Stripe — processamento dos pagamentos da assinatura.',
            'Vercel — hospedagem da aplicação.',
            'Resend — envio dos e-mails do sistema (convites, recuperação de senha e avisos de cobrança).',
            'Google — Google Analytics, para medir de forma agregada como o sistema é usado.',
          ]}
        />
        <p>
          Alguns desses serviços mantêm servidores fora do Brasil, o que implica transferência
          internacional de dados, feita com as salvaguardas previstas na LGPD. Fora isso, só
          compartilhamos dados por ordem judicial ou exigência legal.
        </p>
      </LegalSection>

      <LegalSection title="5. Por quanto tempo guardamos">
        <p>
          Enquanto sua conta existir. Se a assinatura for cancelada, os dados continuam guardados
          por um período para que você possa voltar ou exportar o que precisa; depois disso, podem
          ser excluídos. Registros exigidos por lei são mantidos pelo prazo legal.
        </p>
      </LegalSection>

      <LegalSection title="6. Seus direitos">
        <p>
          A LGPD garante a você confirmar a existência do tratamento, acessar, corrigir, anonimizar,
          bloquear, eliminar, portar seus dados e revogar o consentimento. No próprio sistema você
          já consegue:
        </p>
        <LegalList
          items={[
            'ver e corrigir os dados da empresa e dos cadastros, nas telas correspondentes;',
            'exportar seus dados em CSV, inclusive com a assinatura suspensa;',
            'trocar a senha e encerrar a sessão a qualquer momento.',
          ]}
        />
        <p>
          Para exclusão da conta ou qualquer outro pedido, fale com a gente no WhatsApp{' '}
          <a
            href={supportWhatsappUrl('Olá! Tenho um pedido sobre meus dados no Tera Pricing.')}
            target="_blank"
            rel="noopener noreferrer"
            className={linkClass}
          >
            {SUPPORT_LABEL}
          </a>
          . Respondemos no prazo da lei.
        </p>
      </LegalSection>

      <LegalSection title="7. Segurança">
        <p>
          O acesso aos dados é separado por empresa e por papel: cada pessoa vê apenas o que lhe
          cabe, com regras aplicadas no próprio banco de dados. O tráfego é cifrado e as senhas
          nunca são armazenadas em texto. Nenhum sistema é infalível, por isso avisamos você em caso
          de incidente relevante.
        </p>
      </LegalSection>

      <LegalSection title="8. Cookies">
        <p>
          Usamos apenas o armazenamento local do navegador necessário para manter você conectado e
          lembrar preferências de uso, como o menu lateral recolhido. Também usamos o Google
          Analytics, que grava cookies do Google para medir de forma agregada quais páginas são
          acessadas e como o sistema é usado, para que possamos melhorá-lo. Não enviamos a ele seu
          nome, e-mail nem os dados da sua empresa, e não usamos cookies de publicidade. Você pode
          bloquear esses cookies nas configurações do seu navegador sem prejuízo ao uso do sistema.
        </p>
      </LegalSection>

      <LegalSection title="9. Mudanças e contato">
        <p>
          Esta política pode ser atualizada; a data da última revisão fica no topo da página e
          avisamos dentro do sistema quando a mudança for relevante. As regras de uso do serviço
          estão nos{' '}
          <Link to="/termos" className={linkClass}>
            Termos de uso
          </Link>
          .
        </p>
      </LegalSection>
    </LegalLayout>
  )
}
