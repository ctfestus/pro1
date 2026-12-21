'use client';

/**
 * Questions this pricing model actually raises: a list beside the chosen answer on a wide screen,
 * an accordion on a phone. The accordion keeps every answer in the page for search engines.
 */
import { useState } from 'react';
import { ArrowRight, ArrowsClockwise, Certificate, CreditCard, MonitorPlay, Swap, Tag, type Icon } from '@phosphor-icons/react';
import { FOCUS, H2, INK, SECTION, SHADOW_SMALL, TEXT } from '@/components/pricing/style';

export interface PricingFaqProps {
  hFont?: string;
  supportEmail?: string;
  /** The paid tier's name when there is one, so an answer can use it. */
  paidPlanName?: string;
  /** Whether a longer length costs less a month than a shorter one the switch offers. */
  longerSaves: boolean;
  paystackEnabled: boolean;
  hasFreeCourses: boolean;
}

export function PricingFaq({ hFont, supportEmail, paidPlanName, longerSaves, paystackEnabled, hasFreeCourses }: PricingFaqProps) {
  const [open, setOpen] = useState(1);
  const byHand = 'For a bank transfer or mobile money, you send us the transaction details and we open your access once we have checked it.';
  const faqs: { q: string; a: string; icon: Icon }[] = [
    { icon: MonitorPlay, q: 'Do I need to pay to start?', a: `No. Creating an account is free${hasFreeCourses ? ' and gives you the free courses straight away' : ''}, with no card and no trial period counting down.` },
    { icon: ArrowsClockwise, q: 'Does my access renew automatically?', a: 'No. You buy a fixed length of access and it ends on the date shown. Nothing charges you again. We email you before it ends, and you renew when you choose to.' },
    { icon: Certificate, q: 'What happens when my access ends?', a: `Your account stays, along with any certificates you have earned. The content included in ${paidPlanName ?? 'your plan'} closes until you renew, and you then continue where you left off.` },
    ...(longerSaves ? [{ icon: Tag, q: 'Can I pay for a longer period and save?', a: 'Yes. The longer option costs less per month than the shorter one. Use the switch at the top of the page to compare the two.' }] : []),
    {
      icon: CreditCard, q: 'How can I pay?', a: paystackEnabled
        ? `Card, bank transfer or mobile money. A card payment confirms your access immediately. ${byHand}`
        : `Bank transfer or mobile money. ${byHand.replace('For a bank transfer or mobile money, you', 'You')}`,
    },
    { icon: Swap, q: 'Can I switch to a different plan?', a: 'You hold one plan at a time. You can renew or extend your current plan yourself. To move to a different plan, contact the learning team.' },
  ];
  const answer = faqs[Math.min(Math.max(open, 0), faqs.length - 1)];
  const contact = supportEmail && (
    <>
      Need more detail?{' '}
      <a href={`mailto:${supportEmail}`} className={`group inline-flex items-center gap-1.5 font-bold whitespace-nowrap ${FOCUS}`} style={{ color: INK }}>
        Contact the learning team
        <ArrowRight size={16} weight="bold" aria-hidden="true" className="transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none" />
      </a>
    </>
  );

  return (
    <section id="faq" className={SECTION} style={{ color: INK }}>
      <h2 className={H2} style={{ color: INK, fontFamily: hFont }}>Frequently asked questions</h2>

      <div className="mt-7 hidden grid-cols-2 gap-10 min-[900px]:grid">
        <div role="group" aria-label="Questions" className="flex flex-col">
          {faqs.map((faq, index) => (
            <button key={faq.q} type="button" onClick={() => setOpen(index)} aria-pressed={faq === answer}
              className={`flex min-h-[68px] flex-1 items-center justify-between gap-4 px-1 text-left text-[19px] ${index < faqs.length - 1 ? 'border-b' : ''} ${FOCUS}`}
              style={{ borderColor: '#E6EAEF', fontWeight: faq === answer ? 700 : 400, color: faq === answer ? INK : TEXT }}>
              <span>{faq.q}</span>
              <ArrowRight size={18} weight="bold" aria-hidden="true" className="shrink-0" />
            </button>
          ))}
        </div>
        <div aria-live="polite" className="flex flex-col rounded-xl p-10" style={{ background: '#DCEBFF' }}>
          <span className="grid h-16 w-16 place-items-center rounded-full bg-white"><answer.icon size={32} weight="duotone" aria-hidden="true" /></span>
          <p className="mt-6 text-[22px] leading-[34px] tracking-[-0.01em] text-pretty">{answer.a}</p>
          {contact && <p className="mt-auto pt-7 text-base">{contact}</p>}
        </div>
      </div>

      <div className="mt-5 grid gap-2 min-[900px]:hidden">
        {faqs.map((faq, index) => (
          <div key={faq.q} className="rounded-[10px]" style={index === open ? { background: '#DCEBFF' } : { background: '#FFFFFF', boxShadow: SHADOW_SMALL }}>
            <h3 style={{ fontFamily: hFont, textWrap: 'wrap' }}>
              <button type="button" onClick={() => setOpen(index === open ? -1 : index)} aria-expanded={index === open}
                className={`min-h-[60px] w-full rounded-[10px] px-[18px] py-3.5 text-left text-[17px] leading-6 font-bold ${FOCUS}`} style={{ color: INK }}>{faq.q}</button>
            </h3>
            <p hidden={index !== open} className="px-[18px] pb-5 text-base leading-[25px]">{faq.a}</p>
          </div>
        ))}
        {contact && <p className="mt-3">{contact}</p>}
      </div>
    </section>
  );
}
