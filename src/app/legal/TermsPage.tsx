import { Link } from 'react-router'
import { SUPPORT_LABEL, supportWhatsappUrl } from '../../lib/support'
import { LegalLayout, LegalList, LegalSection } from './LegalLayout'

const linkClass =
  'font-semibold text-link hover:text-link-hover focus-visible:outline-2 focus-visible:outline-mint-dark'

/** Termos de uso do tera (rota pública /termos). */
export default function TermsPage() {
  return (
    <LegalLayout title="Termos de uso">
      <LegalSection title="1. Quem somos e o que é o tera">
        <p>
          O tera é um sistema na internet para precificação, orçamentos, pedidos e controle
          financeiro de quem trabalha com impressão 3D. Ele é oferecido pela equipe tera e fica
          disponível em <strong>pricing.terahubs.com.br</strong>. O atendimento é feito pelo
          WhatsApp{' '}
          <a
            href={supportWhatsappUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className={linkClass}
          >
            {SUPPORT_LABEL}
          </a>
          .
        </p>
        <p>
          Ao criar uma conta e usar o sistema, você concorda com estes termos. Se não concordar, não
          use o tera.
        </p>
      </LegalSection>

      <LegalSection title="2. Conta de acesso">
        <LegalList
          items={[
            'A conta é criada com e-mail e senha e é pessoal: você é responsável por tudo que acontece com ela.',
            'Quem cria a empresa no sistema é o proprietário dela, e pode convidar outras pessoas, definindo o papel de cada uma (admin ou operador).',
            'Guarde sua senha. Se achar que alguém teve acesso indevido, troque a senha pelo próprio sistema e avise a gente.',
            'Você precisa ter pelo menos 18 anos e informar dados verdadeiros.',
          ]}
        />
      </LegalSection>

      <LegalSection title="3. Assinatura, teste grátis e pagamento">
        <LegalList
          items={[
            'O teste grátis dura 7 dias e pede um cartão de crédito no momento da assinatura. Nada é cobrado durante o teste.',
            'Se você não cancelar antes do fim do teste, a cobrança do plano escolhido (mensal ou anual) começa automaticamente e se repete a cada período.',
            'O pagamento é processado pela Stripe. O tera não armazena o número do seu cartão.',
            'Cancelar é feito pelo próprio sistema, a qualquer momento, e vale até o fim do período já pago — sem multa.',
            'Se o pagamento falhar, o acesso de escrita é suspenso depois de alguns dias; a consulta e a exportação dos seus dados continuam disponíveis.',
            'Os preços podem mudar. Avisamos antes, e o novo valor só vale para as cobranças seguintes.',
          ]}
        />
      </LegalSection>

      <LegalSection title="4. Seus dados e seu conteúdo">
        <p>
          Os dados que você cadastra — produtos, clientes, vendedores, orçamentos, pedidos e
          lançamentos financeiros — continuam sendo seus. Nós os guardamos para que o sistema
          funcione e não os vendemos nem usamos para outra finalidade.
        </p>
        <p>
          Você pode exportar seus dados em CSV pelo próprio sistema, a qualquer momento, inclusive
          com a assinatura suspensa. Como tratamos dados pessoais está na{' '}
          <Link to="/privacidade" className={linkClass}>
            Política de Privacidade
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection title="5. Uso correto">
        <p>Ao usar o tera, você se compromete a não:</p>
        <LegalList
          items={[
            'usar o sistema para qualquer atividade ilegal;',
            'tentar invadir, sobrecarregar ou burlar os limites técnicos do serviço;',
            'cadastrar dados de terceiros sem ter o direito de fazê-lo;',
            'compartilhar sua conta com quem não deveria ter acesso aos dados da empresa.',
          ]}
        />
        <p>
          Se houver uso que coloque o serviço ou outras pessoas em risco, podemos suspender a conta
          e avisamos o motivo.
        </p>
      </LegalSection>

      <LegalSection title="6. Disponibilidade e limites">
        <p>
          Trabalhamos para manter o tera no ar, mas ele pode ficar indisponível por manutenção, por
          falha de fornecedores ou por motivos fora do nosso controle. O sistema é oferecido no
          estado em que se encontra.
        </p>
        <p>
          Os cálculos de custo, preço e prazo são ferramentas de apoio: as decisões comerciais e a
          conferência dos números são suas. Não respondemos por prejuízos decorrentes de dados
          cadastrados de forma incorreta.
        </p>
      </LegalSection>

      <LegalSection title="7. Encerramento">
        <p>
          Você pode parar de usar o tera quando quiser, cancelando a assinatura e deixando de
          acessar a conta. Antes disso, exporte o que precisar guardar. Podemos encerrar uma conta
          em caso de descumprimento destes termos ou de falta de pagamento prolongada.
        </p>
      </LegalSection>

      <LegalSection title="8. Mudanças nestes termos">
        <p>
          Estes termos podem ser atualizados para acompanhar mudanças no sistema ou na legislação.
          Quando a mudança for relevante, avisamos dentro do sistema. A data da última atualização
          fica no topo desta página.
        </p>
      </LegalSection>

      <LegalSection title="9. Lei aplicável">
        <p>
          Aplica-se a lei brasileira, incluindo o Código de Defesa do Consumidor, o Marco Civil da
          Internet e a Lei Geral de Proteção de Dados (Lei 13.709/2018). Questões que não forem
          resolvidas pelo atendimento serão tratadas no foro do domicílio do usuário.
        </p>
      </LegalSection>
    </LegalLayout>
  )
}
