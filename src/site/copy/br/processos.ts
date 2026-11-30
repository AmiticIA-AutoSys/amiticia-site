import type { ProcessosCopy, TitledItem } from "../types";

// The page the visitor reaches from "Onde a sua operação perde tempo e dinheiro?" on the home, and the
// one we send by WhatsApp after the free conversation is booked. It says what to do (two steps),
// gives a short guide to read (the guide's text is the pre-meeting form's, word for word, 28/11) and
// ends in one form with one send button. The four places are also what the home shows, so they are
// written once, here.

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
const noFit = "Não serve: o que acontece menos de uma vez por semana, ou toma poucas horas de uma pessoa só.";

export const processos: ProcessosCopy = {
  meta: {
    title: "AmiticIA - Escolha dois processos para a conversa",
    description:
      "Escolha os dois processos que mais custam na sua empresa e anote os números. A conversa é grátis, por vídeo, e o mapa do processo chega no mesmo dia.",
  },
  whatsappMessage: "Olá! Vim pelo site da AmiticIA e quero marcar a conversa de 30 minutos.",
  // The visitor has usually booked already: a green "Marcar a conversa" bar would be a second, conflicting action.
  // The header's WhatsApp button stays.
  stickyCta: null,
  hero: {
    eyebrow: "AmiticIA · IA funcionando no seu negócio",
    title: "Antes da conversa: escolha dois processos",
    lead: "A conversa é grátis, por vídeo. Traga dois candidatos: começamos pelo que mais pesa, e o mapa chega no mesmo dia.",
  },
  steps: {
    items: [
      { title: "Escolha dois processos", hint: "o guia abaixo ajuda" },
      { title: "Preencha e toque em Enviar", hint: "uns 10 minutos" },
    ],
    jump: "Ir para o formulário",
  },
  guide: {
    label: "Guia",
    title: "Como escolher os dois processos",
    note: "Só para ler: nada para preencher aqui. O formulário vem logo depois.",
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
  numbers: {
    title: "Quatro números, mesmo que de cabeça",
    items: [
      "Quantas vezes por mês, e no mês de pico.",
      "Quantas pessoas mexem nele, e quantos minutos cada vez toma.",
      "Quantos voltam ou dão retrabalho.",
      "Quanto custou o último erro.",
    ],
    hint: "No dia, deixe aberto na tela o último exemplo real desse processo: o pedido, a planilha, a conversa ou a nota. E, se der, chame o responsável por ele.",
  },
  form: {
    title: "Seus dois processos",
    lead: "Os campos com * são obrigatórios. Os números podem ser de cabeça; o que não souber, deixe em branco.",
    personLegend: "Você",
    people: [
      { key: "nome", label: "Seu nome", placeholder: "Ex.: Maria Souza", messageLabel: "Nome", autoComplete: "name" },
      {
        key: "empresa",
        label: "Empresa",
        placeholder: "Ex.: Construtora Alfa",
        messageLabel: "Empresa",
        autoComplete: "organization",
      },
      {
        key: "contato",
        label: "WhatsApp ou e-mail",
        placeholder: "Onde podemos responder",
        messageLabel: "Contato",
        autoComplete: "on",
      },
    ],
    legend: "Processo {n}",
    optional: "(opcional)",
    fields: [
      { key: "nome", label: "Nome curto", placeholders: ["Ex.: orçamento de obra", "Ex.: programação de entregas"] },
      {
        key: "casos",
        label: "Vezes por mês",
        placeholders: ["Ex.: 120", "Ex.: 300"],
        messageLabel: "Vezes por mês",
        inputMode: "numeric",
      },
      {
        key: "pessoas",
        label: "Pessoas e minutos por vez",
        placeholders: ["Ex.: 3 pessoas, 40 min", "Ex.: 2 pessoas, 15 min"],
        messageLabel: "Pessoas e minutos",
      },
      {
        key: "volta",
        label: "Quantos voltam",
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
    after: "Chega para a nossa equipe; respondemos pelo WhatsApp.",
    errors: {
      nome: "Diga o seu nome.",
      empresa: "Diga o nome da empresa.",
      contato: "Informe um e-mail ou um WhatsApp com DDD, para respondermos.",
      process: "Dê um nome ao processo.",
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
      body: "O que você escreveu já está com a nossa equipe. Na conversa começamos pelo processo que mais pesa, e o mapa chega no mesmo dia.",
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
