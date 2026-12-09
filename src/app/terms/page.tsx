import type { Metadata } from 'next'
import { LegalPage, Section, List, GOVERNING_LAW } from '@/components/LegalPage'

export const metadata: Metadata = { title: 'Terms of Service · RAW Booking Platform', description: 'The terms for using the RAW Booking Platform.', robots: { index: true, follow: true } }

export default function Terms() {
  return (
    <LegalPage title="Terms of Service" current="/terms">
      <p>These terms apply to anyone who uses the RAW Booking Platform (&ldquo;the Platform&rdquo;). By signing in you agree to them. If you do not agree, do not use the Platform.</p>

      <Section h="1. What the Platform is">
        <p>The Platform is a private, internal system owned by RAW Travel for managing travel bookings. It is not a public service. Access is limited to authorised staff and people RAW Travel has expressly invited.</p>
      </Section>

      <Section h="2. Your account">
        <List items={[
          'Sign in only with the Google account that RAW Travel has authorised for you. Do not share your account or let anyone else use it.',
          'Your administrator sets your role. You may only use the access that role gives you.',
          'Tell an administrator straight away if you think your account has been used by someone else or you can see data you should not.',
          'RAW Travel may change, suspend or remove access at any time, for example when your role changes or you leave.',
        ]} />
      </Section>

      <Section h="3. Acceptable use">
        <p>You agree to:</p>
        <List items={[
          'Use the Platform only for RAW Travel business.',
          'Keep accurate records and do not enter information you know is false.',
          'Treat client and traveller information as confidential, including dietary, medical and pricing details, and not copy, export or disclose it except as your work requires and company policy allows.',
        ]} />
        <p>You agree not to:</p>
        <List items={[
          'Try to get around sign-in, roles, session limits or any other security control, or look for weaknesses without written permission.',
          'Access records or accounts you are not authorised to use.',
          'Upload malicious files, overload the system, or interfere with other users.',
          'Use the Platform for anything unlawful.',
        ]} />
      </Section>

      <Section h="4. Monitoring and records">
        <p>To keep the Platform secure and accurate, RAW Travel records who signs in and what each person changes, including sign-ins, edits, exports and deletions. These records may be reviewed by administrators and used in investigations. See the <a className="underline" href="/privacy">Privacy Policy</a> for details.</p>
      </Section>

      <Section h="5. Data and ownership">
        <p>The Platform, its content and the information in it belong to RAW Travel or its licensors. You get no ownership rights. Booking data you enter is RAW Travel&rsquo;s business record, not your personal property, and it stays with RAW Travel if your access ends.</p>
      </Section>

      <Section h="6. Availability">
        <p>We aim to keep the Platform available but do not promise it will always be uninterrupted or error-free. We may change it, pause it for maintenance or retire features. Check important details against the source records, such as the supplier or the Vuetrip itinerary, before relying on them for travel arrangements.</p>
      </Section>

      <Section h="7. Liability">
        <p>The Platform is provided &ldquo;as is&rdquo;. To the extent the law allows, RAW Travel is not liable for loss caused by outages, errors in the data, or misuse of an account by someone other than RAW Travel. Nothing in these terms limits rights you have under law that cannot be excluded.</p>
      </Section>

      <Section h="8. Breaches">
        <p>Breaking these terms may lead to loss of access, disciplinary action under your employment or engagement terms, and, where the law requires, a report to authorities.</p>
      </Section>

      <Section h="9. Changes and law">
        <p>We may update these terms and change the date at the top. Continuing to use the Platform after a change means you accept it. These terms are governed by the laws of {GOVERNING_LAW}.</p>
      </Section>

      <Section h="10. Contact">
        <p>Staff with questions about these terms can ask their manager or an administrator. Anyone else can contact RAW Travel through its usual channels.</p>
      </Section>
    </LegalPage>
  )
}
