import type { PrivacidadeCopy } from "../types";

/**
 * The privacy page, linked from the footer of our cold e-mails and WhatsApp messages.
 * Legal basis and rights follow LGPD (Lei 13.709/2018) arts. 7, 9, 10, 18 and 19, and the ANPD guide
 * "Legítimo Interesse" (Feb 2024); the missing encarregado follows Res. CD/ANPD 2/2022, art. 11.
 * `pending`: the controller's legal identification waits on the product owner. LGPD art. 9, III and IV
 * (Lei 13.709/2018, checked 2026-12-16) require the notice to identify the controller and give its contact;
 * the controller is the MEI that issues our invoices, and this site's text rule says no CNPJ, city or
 * person's name. Do not publish while the FALTA notice is on the page.
 */
export const privacidade: PrivacidadeCopy = {
  meta: {
    title: "AmiticIA - Privacidade",
    description:
      "Que dados a AmiticIA guarda sobre as pessoas que contata, de onde vêm, para que usamos, por quanto tempo e como pedir para sair.",
  },
  whatsappMessage: "Olá! Tenho uma pergunta sobre os meus dados.",
  stickyCta: null,
  eyebrow: "Privacidade",
  title: "Seus dados com a AmiticIA",
  lead:
    "Somos uma consultoria. Para oferecer o nosso trabalho, escrevemos a quem decide em outras empresas. Aqui está o que guardamos sobre você, por quê, por quanto tempo e como sair da lista.",
  updated: "Atualizada em 16 de dezembro de 2026.",
  sections: [
    {
      id: "sair",
      title: "Para não receber mais",
      paragraphs: [
        "Basta uma palavra, sem precisar explicar nada:",
      ],
      items: [
        "No e-mail: responda \"sair\".",
        "No WhatsApp: toque em \"Agora não\" ou escreva \"sair\".",
        "Ou escreva para {email}.",
      ],
    },
    {
      id: "dados",
      title: "O que guardamos e de onde vem",
      paragraphs: [
        "Seu nome, cargo, empresa, e-mail e telefone de trabalho. Também guardamos as mensagens que trocamos e as nossas anotações sobre a conversa.",
        "Esses dados vêm de busca pública na internet (o site da sua empresa, por exemplo) e de serviços que reúnem contatos profissionais e cadastros públicos de empresas: Apollo, Snov.io, Hunter, Prospeo e Empresaqui. Cada e-mail nosso diz de onde veio o seu contato; se a mensagem chegou pelo WhatsApp, é só perguntar.",
      ],
    },
    {
      id: "uso",
      title: "Para que usamos",
      paragraphs: [
        "Só para oferecer o nosso trabalho a você e, se você responder, para conversar sobre ele. Não vendemos nem passamos seus dados a outras empresas para que elas ofereçam algo.",
        "A base legal é o legítimo interesse (LGPD, art. 7º, IX, e art. 10): apresentar os nossos serviços a quem decide em outra empresa, usando só dados de contato profissional e com um jeito simples de sair em cada mensagem. Não tratamos dados sensíveis, como saúde ou religião.",
      ],
    },
    {
      id: "links",
      title: "Links e visitas ao site",
      paragraphs: [
        "Os links das nossas mensagens levam um código só seu. Quando você abre um deles, registramos que abriu, quando e em que tipo de aparelho e navegador. Usamos isso para saber se vale a pena um novo contato. Não rastreamos se você abriu o e-mail.",
        "O servidor do site guarda o registro de cada acesso (página, data e endereço IP), como qualquer servidor. O que você escreve no {processos} chega ao nosso e-mail e fica guardado para prepararmos a conversa. O site não usa cookies de anúncio nem pixel de rede social.",
      ],
    },
    {
      id: "compartilhamento",
      title: "Quem mais tem acesso",
      paragraphs: [
        "Os fornecedores que usamos para enviar e guardar: o serviço de e-mail, o WhatsApp (da Meta), o verificador que confere se um e-mail existe antes do envio e os servidores onde os dados ficam. Alguns deles, como a Meta e o serviço de e-mail, ficam fora do Brasil, nos Estados Unidos. Ninguém mais.",
      ],
    },
    {
      id: "prazo",
      title: "Por quanto tempo",
      paragraphs: [],
      items: [
        "Seus dados de contato e as anotações: até 12 meses depois do nosso último contato, se não houver conversa em andamento. Depois, apagamos.",
        "Registros de links abertos: 12 meses.",
        "Registro de acesso do servidor do site: 13 meses.",
        "Se você pedir para sair, apagamos seus dados e guardamos só o seu e-mail ou telefone numa lista de bloqueio, para não escrever de novo se o seu contato aparecer em outra fonte. Essa lista dura enquanto fizermos prospecção.",
      ],
    },
    {
      id: "direitos",
      title: "Seus direitos",
      paragraphs: [
        "Pela LGPD (art. 18), você pode pedir, a qualquer momento:",
      ],
      items: [
        "saber se temos dados seus e ver quais são;",
        "corrigir o que estiver errado;",
        "apagar, bloquear ou anonimizar seus dados;",
        "receber seus dados para levar a outro lugar;",
        "saber com quem compartilhamos;",
        "se opor ao uso dos seus dados.",
      ],
    },
    {
      id: "contato",
      title: "Quem responde e como falar conosco",
      paragraphs: [
        "Quem responde pelos seus dados (o controlador, na LGPD) é a AmiticIA. Escreva para {email}: respondemos em até 15 dias. Como empresa de pequeno porte, não temos encarregado (DPO) nomeado (Resolução ANPD nº 2/2022); este e-mail é o canal para qualquer assunto sobre seus dados.",
        "Se não ficar satisfeito com a nossa resposta, você pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD), em {anpd}.",
      ],
      pending: "identificação legal do controlador (razão social e CNPJ), a decidir antes de publicar",
    },
  ],
};
