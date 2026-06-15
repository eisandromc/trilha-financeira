export const FINANCIAL_QUESTIONS = [
  {
    q: 'Qual decisão reduz melhor o risco de endividamento no cartão de crédito?',
    options: ['Pagar somente o mínimo sempre', 'Controlar limite usado e pagar a fatura integral', 'Usar o cartão como renda extra', 'Parcelar todas as compras pequenas'],
    answer: 1,
    explain: 'O cartão é meio de pagamento. Quando vira renda extra, os juros tornam a dívida mais cara.',
  },
  {
    q: 'O que é reserva de emergência?',
    options: ['Dinheiro separado para gastos imprevistos', 'Limite adicional do cartão', 'Empréstimo pré-aprovado', 'Compra parcelada sem entrada'],
    answer: 0,
    explain: 'Reserva de emergência reduz a necessidade de empréstimos em eventos inesperados.',
  },
  {
    q: 'Quando a inflação aumenta, o que tende a acontecer com o poder de compra?',
    options: ['Aumenta automaticamente', 'Fica igual', 'Diminui se a renda não acompanhar', 'Some apenas nos produtos importados'],
    answer: 2,
    explain: 'Inflação alta encarece bens e serviços. Se a renda não sobe junto, compra-se menos.',
  },
  {
    q: 'Qual alternativa representa melhor um gasto essencial?',
    options: ['Cinema', 'Conta de luz', 'Tênis de marca', 'Show'],
    answer: 1,
    explain: 'Gastos essenciais sustentam moradia, alimentação, saúde, transporte e rotina básica.',
  },
  {
    q: 'O que acontece quando uma dívida recebe juros compostos?',
    options: ['Os juros deixam de existir', 'A dívida cresce sobre o saldo acumulado', 'A dívida vira investimento', 'O banco paga o cliente'],
    answer: 1,
    explain: 'Juros compostos incidem sobre o saldo atualizado, aumentando o custo da dívida.',
  },
  {
    q: 'Qual prática melhora o controle financeiro mensal?',
    options: ['Anotar receitas e despesas', 'Ignorar pequenas compras', 'Usar todo o limite disponível', 'Pagar contas apenas quando sobrar dinheiro'],
    answer: 0,
    explain: 'Registro financeiro permite decisão baseada em dados, não em percepção.',
  },
  {
    q: 'Qual situação indica maior saúde financeira?',
    options: ['Patrimônio positivo e dívidas controladas', 'Salário alto com dívida crescente', 'Cartão sempre no limite', 'Empréstimos usados para lazer'],
    answer: 0,
    explain: 'Saúde financeira combina renda, controle de gastos, baixa dívida e patrimônio líquido positivo.',
  },
  {
    q: 'Qual é a melhor reação diante de uma demissão?',
    options: ['Aumentar gastos para manter padrão', 'Usar reserva e revisar orçamento', 'Ignorar contas fixas', 'Fazer empréstimo para consumir mais'],
    answer: 1,
    explain: 'A perda de renda exige revisão de orçamento e proteção de caixa.',
  },
];

export const ACHIEVEMENT_RULES = [
  { id: 'reserva',    icon: '🛡️', name: 'Reserva criada',        test: p => p.balance >= 1500 },
  { id: 'investidor', icon: '📈', name: 'Investidor',             test: p => p.investment >= 1000 },
  { id: 'sem-juros',  icon: '💳', name: 'Cartão sob controle',   test: p => p.cardHistory.length >= 2 && p.totalJuros === 0 },
  { id: 'patrimonio', icon: '🏆', name: 'Patrimônio forte',       test: p => p.netWorth() >= 3000 },
  { id: 'aprendiz',   icon: '🧠', name: 'Educação financeira',   test: p => (p.correctAnswers || 0) >= 3 },
  { id: 'carreira',   icon: '💼', name: 'Carreira em evolução',  test: p => (p.promotions || 0) >= 1 },
  { id: 'ferias',     icon: '🏖️', name: 'Férias planejadas',     test: p => (p.vacations || 0) >= 1 },
  { id: 'anti-divida',icon: '✅', name: 'Baixa dívida',          test: (p, state) => (p.cardBill + p.loan) === 0 && state.round > 8 },
];

export const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

export const CARD_LIMIT = 500;
export const STARTING_BALANCE = 700;
