import type { ConsultingHomeCopy } from "../types";
// With the .ts extension: `npm run og` loads this file straight under Node, which needs it.
import { places } from "./processos.ts";

// Consulting first (decision of 14/11): the method leads, the products move down. Reworded on 17/11
// so that no line counts clients, none promises a finished job in a fixed time, and a reader who
// does not know what can be automated finds examples before the method. The page stays clean:
// contract terms for edge cases belong in the written proposal, not here. Vocabulary: "serviço" is
// the client's own task, "trabalho" is ours; "passo" is one of the three steps, "etapa" is one
// slice of the construction. Three things are the product owner's and not decided: a price on the
// site (see howItWorks.price), which CNPJ appears, and whether the city appears (see about.lead).
// 28/11: the home and the pre-meeting form are one story. The four places the home lists, and the four
// signs of "Para quem é", are the form's (processos.ts), and the buttons lead to the form (/processos).
export const home: ConsultingHomeCopy = {
  layout: "consulting",
  meta: {
    title: "AmiticIA - IA funcionando no seu negócio",
    description:
      "Usamos IA para reduzir custos na sua empresa: mapeamos onde a operação perde tempo e dinheiro e redesenhamos o processo. A primeira conversa é grátis.",
  },
  whatsappMessage: "Olá! Vim pelo site da AmiticIA e quero marcar a conversa de 30 minutos.",
  stickyCta: "Marcar a conversa",
  hero: {
    title: "IA funcionando no seu negócio.",
    leadHighlight: "Usamos IA para reduzir custos na sua empresa.",
    leadRest: " Mapeamos onde a operação perde tempo e dinheiro e redesenhamos o processo com a ferramenta certa para cada passo.",
    tagline:
      "A primeira conversa é grátis: 30 minutos, por vídeo, sobre o processo que mais pesa, e você recebe o mapa dele no mesmo dia. Depois, a análise dos processos diz o que fazer e quanto custa.",
    primaryCta: "Marcar a conversa",
    secondaryCta: "Escolher os processos",
    secondaryHref: "/processos",
    // 28/11: the picture under the hero is the map we deliver after the free conversation, drawn as an
    // example (no client, no money, no hours, no result) in the vocabulary of a value stream map: the
    // process of today with its queues, the step that stalls and the rework loop, then the redesigned
    // flow, and under each the timeline ladder with no number. The WaHub chat lives on /wahub. The four
    // tools in "Depois" are four kinds of the same range, so the picture does not read as a chatbot.
    processMap: {
      label: "Mapa do processo · exemplo",
      title: "Pedido de cliente, do e-mail ao faturamento",
      before: {
        label: "Hoje",
        steps: [
          { text: "Pedido chega por e-mail ou WhatsApp", queue: true },
          { text: "Alguém digita no sistema", queue: true },
          { text: "Conferido à mão com a planilha", stall: "trava aqui", queue: true },
          { text: "Volta para o cliente com erro", rework: { label: "retrabalho", to: 1 } },
          { text: "Faturado" },
        ],
      },
      after: {
        label: "Depois",
        steps: [
          { text: "O pedido é lido e organizado", tool: "IA lê o pedido", kind: "read" },
          { text: "Entra no sistema sem digitar", tool: "Integração", kind: "integration", queue: true },
          { text: "Só o que foge da regra passa por gente", tool: "Pessoa aprova", kind: "person" },
          { text: "Faturado, com o andamento à vista", tool: "Painel", kind: "dashboard" },
        ],
      },
      queue: "fila",
      ladder: { wait: "espera", work: "trabalho" },
    },
  },
  examples: {
    eyebrow: "Onde cortamos custo",
    title: "Onde a sua operação perde tempo e dinheiro?",
    lead: "Não é só serviço de escritório. Olhamos o processo inteiro, do pedido à entrega, e usamos o que resolve: aplicativo, integração entre sistemas, painel, estatística, otimização ou modelos de linguagem.",
    items: places,
    note: "Começamos pelo que mais pesa. Os outros ficam para depois, um de cada vez, se você quiser.",
    cta: { label: "Escolher os dois processos", to: "/processos" },
  },
  howItWorks: {
    eyebrow: "Como funciona",
    title: "Você decide a cada passo",
    lead: "São três passos. Em cada um você sabe antes o que recebe e quanto custa, e decide se segue.",
    receivesLabel: "Você recebe",
    steps: [
      {
        when: "30 minutos, por vídeo",
        badge: "Grátis",
        title: "Diagnóstico",
        body: "Você escolhe o processo que mais pesa e conta como ele funciona hoje, a partir da última vez que ele aconteceu. Nós perguntamos quantas vezes por mês ele acontece, quanto tempo leva e quanto custa um erro.",
        receives: "No mesmo dia, o mapa desse processo em uma página: onde trava, quanto custa por mês e até três pontos onde dá para cortar custo.",
      },
      {
        when: "Escopo e preço fechados antes de começar",
        title: "Análise dos processos",
        body: "Conferimos o processo com quem faz o serviço e medimos a IA no que já aconteceu na sua empresa, como pedidos, documentos e conversas antigas, antes de você depender dela. Quando o processo pede, vamos até a empresa.",
        receives:
          "Por escrito: o processo de hoje conferido, o processo novo, os riscos, a conta do ganho e um parecer: implantar, testar, aprofundar ou não seguir. Com o prazo e o preço de cada etapa.",
      },
      {
        when: "Em etapas",
        title: "Construção",
        body: "Construímos e colocamos para funcionar dentro da sua empresa, junto com a sua equipe. O projeto vem dividido em etapas, cada uma com entrega, prazo e preço por escrito, e você decide a cada uma se segue.",
        receives: "No fim de cada etapa: o que foi combinado por escrito, funcionando na sua empresa.",
      },
    ],
    followUp: {
      when: "Depois da entrega",
      title: "Acompanhamento mensal",
      body: "Acompanhamos o que ficou funcionando, ajustamos o que for preciso e, quando você quiser, partimos para o próximo serviço.",
    },
    price: {
      // ⏸ null until the product owner decides to show the price on the site.
      claim: {
        value: null,
        template: "A análise dos processos custa {value}. O preço de cada etapa vem fechado na análise, antes de você contratar.",
      },
      fallback:
        "O preço da análise dos processos você fica sabendo na conversa, com o escopo fechado. O de cada etapa vem na análise, antes de você contratar.",
    },
  },
  products: {
    title: "O que já construímos",
    lead: "Duas ferramentas nossas, já no ar. Quando o WaHub resolve o seu caso, começamos por ele, sem construir do zero.",
    cards: [
      {
        productId: "wahub",
        name: "WaHub",
        title: "Seu time inteiro atendendo no mesmo número do WhatsApp",
        body: "Um assistente de IA atende cada contato na hora, descobre o que a pessoa quer e entrega o lead organizado para o seu time vender.",
        cta: "Conhecer o WaHub",
      },
      {
        productId: "saiunodou",
        name: "Saiu no DOU",
        title: "Busca pública e gratuita no Diário Oficial da União",
        body: "Portarias, editais, nomeações, aposentadorias e concursos: cada resultado leva à publicação oficial no DOU.",
        cta: "Conhecer o Saiu no DOU",
        href: "https://saiunodou.com.br",
      },
    ],
  },
  // Quem somos speaks as the company ("nós", "a equipe"): no person is named or shown, in any market.
  about: {
    eyebrow: "Quem somos",
    title: "Quem cuida do seu projeto",
    // The line that would carry the city, if the product owner decides to show it.
    lead: "A mesma equipe conversa com você, entende como a sua empresa funciona e constrói a solução. Do começo ao fim.",
    // The team's history is told in the company's voice and repeats no date from the tiles.
    body: "A nossa base é a computação científica, onde o programa precisa dar a resposta certa. É com esse cuidado que a solução é construída: para funcionar no dia a dia da sua empresa e não virar dor de cabeça lá na frente.",
    highlights: [
      // In use, with no count of who uses it.
      { value: "Em uso", label: "o WaHub, atendendo pelo WhatsApp no dia a dia" },
      { value: "IA desde 2006", label: "redes neurais na equipe, bem antes do ChatGPT" },
      { value: "+20 anos", label: "de experiência da equipe em desenvolvimento de software" },
    ],
  },
  fit: {
    title: "É para a sua empresa?",
    forTitle: "Para quem é",
    // The form's four signs, one line each (processos.ts has them in full).
    forItems: [
      "Repete toda semana, ou todo dia: quanto mais vezes, mais pesa.",
      "Ocupa várias pessoas: horas de mais de uma pessoa, ou de alguém caro.",
      "Erro custa dinheiro: retrabalho, atraso, multa, cliente perdido.",
      "Vive no improviso: papel, WhatsApp, e-mail, planilha, ou digitado duas vezes.",
    ],
    notForTitle: "Para quem não é",
    notForItems: [
      "Quem procura só um site ou uma loja virtual.",
      "Quem só tem processos que acontecem menos de uma vez por semana, ou que tomam poucas horas de uma pessoa só.",
      "Quem espera que a IA substitua a equipe inteira.",
    ],
  },
  closing: {
    title: "Vamos conversar?",
    body: "Você marca pelo WhatsApp e a conversa é por vídeo: 30 minutos, sem custo. No mesmo dia você recebe o mapa do processo em uma página. Se quiser adiantar, escolha antes os dois processos que mais pesam.",
    cta: "Marcar a conversa",
  },
};
