import type { ProcessosCopy, TitledItem } from "../types";

// The page the visitor reaches from "Onde a sua operação perde tempo e dinheiro?" on the home, and the
// one we send by WhatsApp after the free conversation is booked. It says what to do (two steps),
// gives a short guide to read (signs and places) and ends in one form with one send button. The four
// places are also what the home shows, so they are written once, here.

/** The four places to look for a costly process: the home shows them under "Onde cortamos custo". */
export const places: TitledItem[] = [
  {
    title: "Repetir",
    text: "Copiar de um sistema para outro, conferir pedido ou nota, juntar planilhas, cobrar retorno.",
  },
  {
    title: "Ler e responder",
    text: "Responder cliente, montar orçamento ou proposta, ler contrato, edital ou laudo, escrever relatório.",
  },
  {
    title: "Decidir e planejar",
    text: "Triar o que chega, decidir quem atende, roteirizar visita ou entrega, programar a equipe, prever a demanda.",
  },
  {
    title: "Operar",
    text: "Máquina parada, sobra e refugo, contar o que há no pátio, carga ou entrega errada, medir o que foi feito na obra.",
  },
];

/** The four signs of a process that costs a lot. */
export const signs: TitledItem[] = [
  { title: "Repete toda semana", text: "Ou todo dia. Quanto mais vezes, mais pesa." },
  { title: "Ocupa várias pessoas", text: "Horas de mais de uma pessoa, ou de alguém caro." },
  { title: "Erro custa dinheiro", text: "Retrabalho, atraso, multa, cliente perdido." },
  { title: "Vive no improviso", text: "Papel, WhatsApp, e-mail, planilha, ou digitado duas vezes." },
];

/** What does not fit, under the signs. */
const noFit = "Deixe de fora o que acontece menos de uma vez por semana ou toma só algumas horas por mês de uma pessoa.";

export const processos: ProcessosCopy = {
  meta: {
    title: "AmiticIA - Escolha dois processos para a conversa",
    description:
      "Escolha os dois processos que mais custam na sua empresa e anote os números. A conversa é grátis, por vídeo, e o mapa do processo chega no mesmo dia.",
  },
  whatsappMessage: "Olá! Estou na página dos dois processos e tenho uma dúvida.",
  // The visitor has usually booked already: a green "Marcar a conversa" bar would be a second, conflicting action.
  // The header's WhatsApp button stays.
  stickyCta: null,
  hero: {
    eyebrow: "AmiticIA · IA funcionando no seu negócio",
    title: "Antes da conversa: escolha dois processos",
    lead: "Escolha dois processos da sua empresa e nos mande alguns números antes da conversa. Assim chegamos preparados e, no mesmo dia da conversa, você recebe o mapa de um deles em uma página: onde trava, quanto custa e onde cortar.",
  },
  steps: {
    items: [
      { title: "Escolha dois processos", hint: "o guia abaixo ajuda" },
      { title: "Preencha e toque em Enviar", hint: "uns 5 minutos; números de cabeça servem" },
    ],
    jump: "Ir para o formulário",
  },
  guide: {
    label: "Guia",
    title: "Como escolher os dois processos",
  },
  signs: {
    title: "Sinais de um processo que custa caro",
    items: signs,
    rule: noFit,
  },
  places: {
    title: "Quatro lugares para procurar",
    items: places,
    hint: "Não sabe qual escolher? Pense no que mais toma tempo da equipe toda semana, ou no que mais dá retrabalho.",
  },
  form: {
    title: "Seus dois processos",
    lead: "Os campos com * são obrigatórios. Os números podem ser de cabeça; o que não souber, deixe em branco.",
    personLegend: "Você",
    people: [
      { key: "nome", label: "Seu nome", placeholder: "Ex.: Maria Souza", autoComplete: "name" },
      { key: "empresa", label: "Empresa", placeholder: "Ex.: Construtora Alfa", autoComplete: "organization" },
    ],
    contact: {
      groupLabel: "Como podemos responder",
      whatsapp: { option: "WhatsApp", label: "Seu WhatsApp, com DDD", placeholder: "Ex.: (31) 99999-9999" },
      email: { option: "E-mail", label: "Seu e-mail", placeholder: "Ex.: nome@empresa.com.br" },
    },
    legend: "Processo {n}",
    optional: "(opcional)",
    fields: [
      { key: "nome", label: "Nome do processo", placeholders: ["Ex.: orçamento de obra", "Ex.: programação de entregas"] },
      {
        key: "casos",
        label: "Vezes por mês",
        placeholders: ["Ex.: 120 (pico: 200)", "Ex.: 300 (pico: 450)"],
        messageLabel: "Vezes por mês",
      },
      {
        key: "pessoas",
        label: "Pessoas e minutos por vez",
        placeholders: ["Ex.: 3 pessoas, 40 min", "Ex.: 2 pessoas, 15 min"],
        messageLabel: "Pessoas e minutos",
      },
      {
        key: "volta",
        label: "Quantos dão retrabalho",
        placeholders: ["Ex.: 1 em cada 10", "Ex.: 5 por semana"],
        messageLabel: "Voltam",
      },
      {
        key: "erro",
        label: "Custo do último erro",
        placeholders: ["Ex.: R$ 4 mil", "Ex.: frete perdido"],
        messageLabel: "Último erro",
      },
    ],
    more: { label: "Algo mais?", placeholder: "Se quiser nos contar mais alguma coisa, escreva aqui." },
    send: "Enviar para a AmiticIA",
    sending: "Enviando…",
    after:
      "Seus dados são tratados conforme a LGPD (Lei 13.709/2018): usamos só para preparar a nossa conversa e responder pelo canal que você escolheu, e não compartilhamos com terceiros. Anotamos também quando o link que enviamos é aberto, para saber a hora de falar com você.",
    errors: {
      nome: "Falta o seu nome.",
      empresa: "Falta o nome da empresa.",
      whatsapp: "Confira o WhatsApp: DDD e número.",
      email: "Confira o e-mail.",
      process: "Falta o nome do processo.",
      observacao: "Este texto não foi aceito. Encurte e tente de novo.",
      field: "Confira este campo.",
      generic: "Não conseguimos aceitar o que foi escrito. Confira os campos e tente de novo.",
      summary: "Confira os campos marcados.",
    },
    failure: {
      unavailable:
        "Não conseguimos enviar agora. O que você escreveu continua aqui. Tente de novo em instantes ou envie pelo WhatsApp.",
      tooMany: "Muitos envios seguidos. Espere um minuto e tente de novo, ou envie pelo WhatsApp.",
      sendWhatsapp: "Enviar pelo WhatsApp",
    },
    done: {
      title: "Recebido, {nome}. Até a conversa.",
      body: "Para a conversa: deixe aberto na tela um exemplo real do primeiro processo (o pedido, a planilha ou a conversa) e, se possível, chame o responsável para a nossa conversa.",
      sent: "O que recebemos",
      change: "Quer mudar alguma coisa? Fale com a gente pelo {whatsapp}.",
      changeLink: "WhatsApp",
    },
    message: {
      greeting: "Olá! Os processos para a nossa conversa:",
      process: "Processo {n}",
      noName: "(sem nome)",
      name: "Nome",
      company: "Empresa",
      contact: "Contato",
      more: "Algo mais",
    },
  },
  receives: {
    eyebrow: "O que você recebe",
    title: "O mapa do processo em uma página, no mesmo dia",
    body: "Os passos de hoje, onde o trabalho trava, quanto custa por mês e até três pontos onde dá para cortar custo. Não custa nada.",
  },
  questions: {
    text: "Dúvidas? Fale com a gente pelo {whatsapp} ou escreva para {email}.",
    whatsappLabel: "WhatsApp",
  },
};
