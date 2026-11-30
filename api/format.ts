// The e-mail AmiticIA receives. Plain text only: nothing the visitor typed is ever rendered as HTML.

import { isEmail } from "./validate.ts";
import type { Submission } from "./validate.ts";

const SUBJECT_MAX = 120;
const EMPTY = "(em branco)";

export function mailSubject(s: Submission): string {
  const subject = `Processos: ${s.empresa}`;
  const chars = [...subject];
  return chars.length > SUBJECT_MAX ? `${chars.slice(0, SUBJECT_MAX - 1).join("")}…` : subject;
}

/** A wa.me link when the contact is a phone number, so the reply is one tap on the phone. */
export function whatsappLink(contato: string): string | null {
  if (isEmail(contato)) return null;
  const digits = contato.replace(/\D/g, "");
  if (contato.startsWith("+")) return `https://wa.me/${digits}`;
  if (digits.length === 10 || digits.length === 11) return `https://wa.me/55${digits}`;
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith("55")) return `https://wa.me/${digits}`;
  return null;
}

export function replyTo(s: Submission): string | undefined {
  return isEmail(s.contato) ? s.contato : undefined;
}

export function mailText(s: Submission, meta: { id: string; at: Date }): string {
  const line = (label: string, value: string) => `${label}: ${value || EMPTY}`;
  const out: string[] = [
    "Novo envio da página /processos (amiticia.com.br)",
    "",
    line("Nome", s.nome),
    line("Empresa", s.empresa),
    line("Contato", s.contato),
  ];
  const wa = whatsappLink(s.contato);
  if (wa) out.push(`Abrir no WhatsApp: ${wa}`);
  if (s.ref) out.push(line("Origem", s.ref));

  s.processos.forEach((p, i) => {
    out.push(
      "",
      `Processo ${i + 1}: ${p.nome}`,
      `  ${line("Vezes por mês", p.vezes)}`,
      `  ${line("Pessoas e minutos por vez", p.pessoas)}`,
      `  ${line("Quantos voltam (retrabalho)", p.retrabalho)}`,
      `  ${line("Custo do último erro", p.erro)}`,
    );
  });

  if (s.observacao) out.push("", "Observação:", s.observacao);

  const when = meta.at.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
  out.push("", `Recebido em ${when} (Brasília). Código ${meta.id}.`);
  return out.join("\n");
}
