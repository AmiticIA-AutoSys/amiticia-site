/**
 * Typed shape of the copy of one market. Each page has its own file per market
 * (copy/<market>/<page>.ts) so page work never collides; this file is the contract.
 */
export type PageId = "home" | "wahub" | "processos" | "privacidade" | "unavailable";

export interface MetaCopy {
  title: string;
  description: string;
}

export interface NavLink {
  label: string;
  /** Path inside the site, optionally with a #hash; or a full URL when `external` is set. */
  to: string;
  /** A site of its own: opens in a new tab, and says so to a screen reader. */
  external?: boolean;
}

export interface NavGroup {
  label: string;
  items: NavLink[];
}

export interface CommonCopy {
  skipToContent: string;
  logoAlt: string;
  homeLinkLabel: string;
  nav: {
    label: string;
    products: NavGroup;
    links: NavLink[];
  };
  headerCta: string;
  whatsappIconLabel: string;
  menu: {
    open: string;
    title: string;
  };
  languageSwitcherLabel: string;
  footer: {
    brand: string;
    tagline: string;
    links: NavLink[];
    loginLabel: string;
    copyright: string;
  };
  /** Appended to the label of links that open in a new tab, for screen readers. */
  opensInNewTab: string;
  /** "(indicação de {ref})": appended to the WhatsApp message when the page is opened with ?ref=. null: no suffix. */
  referral: string | null;
}

export interface Step {
  title: string;
  body: string;
}

/** A short title and one line under it: the places to look for a process, the signs of a costly one. */
export interface TitledItem {
  title: string;
  text: string;
}

export interface ClosingCopy {
  title: string;
  body: string;
  cta: string;
}

export interface HomeHeroCopy {
  title: string;
  leadHighlight: string;
  leadRest: string;
  tagline: string;
  primaryCta: string;
  secondaryCta: string;
  /** Where the secondary button goes: an in-page anchor, or a path of the site. Not set: the products section (#produtos). */
  secondaryHref?: string;
}

/** Kind of tool a step of the "Depois" column is done with: picks the icon beside its tag. */
export type ProcessMapToolKind = "read" | "integration" | "person" | "dashboard";

/**
 * The example drawn in the Brazilian hero: the one-page map delivered after the free conversation,
 * drawn as a value stream map (Lean): "Hoje" is the flow as it runs, with the queues where work waits,
 * the step that stalls and the rework loop; "Depois" is the redesigned flow, each step with the tool
 * that does it; and under each flow the timeline ladder (waiting against working). An illustration,
 * labelled as an example: no client, no money, no hours, no result, and no number on the ladder.
 */
export interface ProcessMapCopy {
  /** "Mapa do processo · exemplo". */
  label: string;
  /** The example process. */
  title: string;
  before: {
    label: string;
    steps: Array<{
      text: string;
      /** Set: where the process stalls; the kaizen burst on this step says it. */
      stall?: string;
      /** Set: this step sends work back. Its tag says `label`, and a loop arrow runs back to the step at index `to`. */
      rework?: { label: string; to: number };
      /** Set: work waits after this step (an inventory triangle between it and the next). */
      queue?: boolean;
    }>;
  };
  after: {
    label: string;
    steps: Array<{ text: string; tool: string; kind: ProcessMapToolKind; queue?: boolean }>;
  };
  /** Label of the inventory triangle ("fila"). */
  queue: string;
  /** The two kinds of segment of the timeline ladder under each flow ("espera", "trabalho"). */
  ladder: { wait: string; work: string };
}

export interface HomeProductsCopy {
  title: string;
  /** Set: one paragraph under the title. */
  lead?: string;
  cards: Array<{
    productId: "wahub" | "saiunodou";
    name: string;
    title: string;
    body: string;
    cta: string;
    /** Set: the product lives on its own site, and the card opens it in a new tab. */
    href?: string;
  }>;
}

/** The product-first home (Italy): products, benefits, custom projects, about, audience. */
export interface HomeCopy {
  /** Not set: this layout. The consulting layout sets "consulting" (ConsultingHomeCopy). */
  layout?: "products";
  meta: MetaCopy;
  whatsappMessage: string;
  /** Label of the mobile sticky WhatsApp bar on this page. */
  stickyCta: string;
  hero: HomeHeroCopy;
  products: HomeProductsCopy;
  benefits: {
    title: string;
    items: string[];
  };
  custom: {
    eyebrow: string;
    title: string;
    lead: string;
    stack: {
      title: string;
      categories: string[];
      description: string;
    };
    process: {
      title: string;
      steps: Array<{ number: string; title: string; description: string }>;
    };
  };
  about: {
    eyebrow: string;
    title: string;
    lead: string;
    body: string;
    highlights: Array<{ value: string; label: string }>;
  };
  audience: {
    title: string;
    items: string[];
  };
  closing: ClosingCopy;
}

/** One step of the consulting offer: how long it takes and what the client receives. */
export interface ConsultingStep {
  /** Duration or moment: "30 minutos, por vídeo", "Semana 1". */
  when: string;
  /** Set: a small tag beside the duration ("Grátis"). */
  badge?: string;
  title: string;
  body: string;
  receives: string;
}

/**
 * The consulting-first home (Brazil, 14/11): examples, method, then what is already installed, the
 * proof, who it is for and who it is not for. The products only move down.
 */
export interface ConsultingHomeCopy {
  layout: "consulting";
  meta: MetaCopy;
  whatsappMessage: string;
  stickyCta: string;
  /** The picture under the hero is the process map (`processMap`), not the WaHub chat the product home keeps. */
  hero: HomeHeroCopy & { processMap: ProcessMapCopy };
  /**
   * The places where a company loses time and money, before the method: each with a title and the
   * examples a reader may recognise. `note` says the work starts with the heaviest; `cta` opens the
   * form that picks two processes.
   */
  examples: {
    eyebrow: string;
    title: string;
    lead: string;
    items: TitledItem[];
    note: string;
    cta: NavLink;
  };
  howItWorks: {
    eyebrow: string;
    title: string;
    lead: string;
    /** Label of the "what you receive" box in each step. */
    receivesLabel: string;
    steps: ConsultingStep[];
    /** Set: what happens when the job does not fit one stage, as a card right after the steps. Brazil does not say it. */
    larger?: { when: string; title: string; body: string };
    /** What stays running after the delivery: the monthly follow-up. */
    followUp: { when: string; title: string; body: string };
    /**
     * ⏸ The price is the product owner's call (16/11, not decided). While `claim.value` is null the
     * fallback line renders, with no number; once set, the filled template replaces it.
     */
    price: { claim: PendingClaim; fallback: string };
  };
  products: HomeProductsCopy;
  about: HomeCopy["about"];
  fit: {
    title: string;
    forTitle: string;
    forItems: string[];
    notForTitle: string;
    notForItems: string[];
  };
  closing: ClosingCopy;
}

/** A claim that only renders once its value is confirmed. `{value}` in the template is replaced. */
export interface PendingClaim {
  value: string | null;
  template: string;
}

export interface WahubCopy {
  meta: MetaCopy;
  whatsappMessage: string;
  stickyCta: string;
  hero: {
    eyebrow: string;
    title: string;
    lead: string;
    primaryCta: string;
    loginCta: string;
  };
  /** ⏸ "desde <mês/ano>" proof line under the hero. */
  liveSince: PendingClaim;
  howItWorks: {
    title: string;
    steps: Step[];
  };
  features: {
    title: string;
    items: Step[];
  };
  pricing: {
    title: string;
  };
  /** ⏸ "menos de 1/10 de um funcionário". No pricing section while null. */
  costComparison: PendingClaim;
  screenshots: {
    inbox: string;
    pipeline: string;
    leads: string;
  };
  closing: ClosingCopy;
  /** Demo video section right after the hero. null: the section does not render. */
  video: {
    title: string;
    caption: string;
    /** Accessible name of the video. */
    label: string;
    /** End card shown over the video once it finishes: the question above the WhatsApp button. */
    endTitle: string;
    /** End card button that plays the video again. */
    replay: string;
  } | null;
}

/**
 * The page a market shows at a product's path when the product is not sold there
 * (no route needs it today). `{product}` in any string is replaced by the product's name.
 */
export interface UnavailableCopy {
  meta: MetaCopy;
  whatsappMessage: string;
  stickyCta: string;
  eyebrow: string;
  title: string;
  body: string;
  /** Link back to the market's home. */
  homeCta: string;
}

/** One field of a process: the same five for each of the two processes. */
export type ProcessFieldKey = "nome" | "casos" | "pessoas" | "volta" | "erro";

export interface ProcessField {
  key: ProcessFieldKey;
  label: string;
  /** Placeholder of the first and of the second process. */
  placeholders: [string, string];
  /** Label of the field's line in the WhatsApp fallback. The name has none: it opens the process's block. */
  messageLabel?: string;
}

/** The visitor's own text fields, in the "Você" block under the two processes. */
export type PersonFieldKey = "nome" | "empresa";

export interface PersonField {
  key: PersonFieldKey;
  label: string;
  placeholder: string;
  autoComplete: string;
}

/** How to answer: a two-option choice and, for each option, the label and example of the one contact input. */
export interface ContactCopy {
  /** Name of the choice for assistive technology (not shown). */
  groupLabel: string;
  whatsapp: { option: string; label: string; placeholder: string };
  email: { option: string; label: string; placeholder: string };
}

/**
 * The "choose two processes" page (Brazil): a two-step strip, a short guide to read (the signs of a
 * costly process and where to look) and one form card that posts to /api/processos.
 * The only other way out is a WhatsApp button that shows up when the post fails. A market without
 * this page leaves `MarketCopy.processos` unset.
 */
export interface ProcessosCopy {
  meta: MetaCopy;
  whatsappMessage: string;
  /** null: no mobile sticky bar on this page (the header's WhatsApp button stays). */
  stickyCta: string | null;
  hero: { eyebrow: string; title: string; lead: string };
  /** The two steps under the lead; the second one's `hint` is how long the form takes. */
  steps: { items: { title: string; hint: string }[]; jump: string };
  /** The reading material between the steps and the form. */
  guide: { label: string; title: string };
  signs: { title: string; items: TitledItem[]; rule: string };
  places: { title: string; items: TitledItem[]; hint: string };
  form: {
    title: string;
    lead: string;
    /** Legend of the visitor's own block (last in the form), and of each process card (`{n}` is 1 or 2). */
    personLegend: string;
    people: PersonField[];
    contact: ContactCopy;
    legend: string;
    /** Added to the legend of the second process. */
    optional: string;
    fields: ProcessField[];
    more: { label: string; placeholder: string };
    send: string;
    sending: string;
    /** The line under the send button: what happens to what was sent. */
    after: string;
    /** Inline message under a field the visitor (or the server) found wrong. */
    errors: {
      nome: string;
      empresa: string;
      whatsapp: string;
      email: string;
      process: string;
      observacao: string;
      field: string;
      generic: string;
      summary: string;
    };
    /** The calm notice after a failed send, and the single fallback button. */
    failure: { unavailable: string; tooMany: string; sendWhatsapp: string };
    /** The confirmation that replaces the card; `{nome}` is the visitor's first name. */
    done: { title: string; body: string; sent: string; change: string; changeLink: string };
    /** The text of the WhatsApp fallback. `process` is "Processo {n}"; `noName` stands in for an empty name. */
    message: { greeting: string; process: string; noName: string; name: string; company: string; contact: string; more: string };
  };
  receives: { eyebrow: string; title: string; body: string };
  /** Last line. `{whatsapp}` and `{email}` become links labelled `whatsappLabel` and the address. */
  questions: { text: string; whatsappLabel: string };
}

/**
 * The privacy page (Brazil): what we keep about the people we contact, why, for how long, and how to leave.
 * In paragraphs and list items, `{email}` becomes a mailto link to contato@ and `{processos}` a link to the form page and `{anpd}` a link to the ANPD's site.
 * `pending` marks a fact not settled yet (the controller's legal identification): it renders as a visible
 * FALTA notice, so the page cannot go out looking finished while it is there.
 */
export interface PrivacidadeCopy {
  meta: MetaCopy;
  whatsappMessage: string;
  /** null: no mobile sticky bar on this page. */
  stickyCta: string | null;
  eyebrow: string;
  title: string;
  lead: string;
  updated: string;
  sections: Array<{
    id: string;
    title: string;
    paragraphs: string[];
    items?: string[];
    /** Set while a fact this section must state is still undecided. */
    pending?: string;
  }>;
}

export interface MarketCopy {
  common: CommonCopy;
  home: HomeCopy | ConsultingHomeCopy;
  wahub: WahubCopy;
  unavailable: UnavailableCopy;
  /** Set only in a market with the page (see `Market.pages`). */
  processos?: ProcessosCopy;
  /** Set only in a market with the page (see `Market.pages`). */
  privacidade?: PrivacidadeCopy;
}
