import type { ProcessosCopy, TitledItem } from "../types";

// The page the visitor reaches from "Onde a sua operação perde tempo e dinheiro?" on the home: the
// pre-meeting form (business/material/escolha-dos-processos.html, 28/11) moved onto the site, so the
// site and the form tell one story. The text is the form's, word for word; what changed is only what
// the move forced: a second way to send (e-mail), and a last line for a visitor who has not talked to
// us yet. The four places are also what the home shows, so they are written once, here.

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
  stickyCta: "Marcar a conversa",
  hero: {
    eyebrow: "AmiticIA · IA funcionando no seu negócio",
    title: "Antes da conversa: escolha dois processos",
    lead: "A conversa é de 30 minutos, por vídeo, sobre um processo. Traga dois candidatos. Nos primeiros cinco minutos escolhemos o mais pesado e mapeamos só ele; o outro fica para uma segunda conversa.",
  },
  signs: {
    eyebrow: "Um bom candidato",
    title: "Sinais de um processo que custa caro",
    items: signs,
    rule: noFit,
  },
  places: {
    eyebrow: "Onde costuma estar",
    title: "Quatro lugares para procurar",
    items: places,
    hint: "Não sabe qual escolher? Pense no que mais toma tempo da equipe toda semana, ou no que mais dá retrabalho.",
  },
  numbers: {
    eyebrow: "Para cada processo",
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
    eyebrow: "Se quiser adiantar",
    title: "Anote aqui e envie para nós",
    lead: "Ao tocar em Enviar, o WhatsApp ou o seu e-mail abre com o texto pronto para a AmiticIA. Assim chegamos à conversa já com os seus números.",
    legend: "Processo {n}",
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
    sendWhatsapp: "Enviar pelo WhatsApp",
    sendEmail: "Enviar por e-mail",
    copy: "Copiar o texto",
    fallbackLabel: "Texto para copiar",
    status: {
      needName: "Preencha pelo menos o nome de um processo.",
      openingWhatsapp: "Abrindo o WhatsApp. Se não abrir, use Copiar o texto.",
      openingEmail: "Abrindo o seu e-mail. Se não abrir, use Copiar o texto.",
      copied: "Copiado. Cole na conversa do WhatsApp.",
      selectAndCopy: "Selecione o texto abaixo e copie.",
    },
    message: {
      greeting: "Olá! Os processos para a nossa conversa:",
      process: "Processo {n}",
      noName: "(sem nome)",
      emailSubject: "Processos para a conversa",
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
