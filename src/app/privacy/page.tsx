import type { Metadata } from 'next'
import { LegalPage, Section, List } from '@/components/LegalPage'

export const metadata: Metadata = { title: 'Privacy Policy · RAW Booking Platform', description: 'How the RAW Booking Platform collects, uses and protects personal information.', robots: { index: true, follow: true } }

export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy" current="/privacy">
      <p>The RAW Booking Platform (&ldquo;the Platform&rdquo;) is an internal tool used by RAW Travel staff to manage travel bookings. This policy explains what personal information the Platform holds, why, who can see it and how it is protected.</p>

      <Section h="1. Who this covers">
        <List items={[
          <><strong>Staff and authorised users</strong> who sign in to the Platform.</>,
          <><strong>Clients and travellers</strong> whose bookings are recorded in the Platform by RAW Travel staff. Clients do not use the Platform and cannot sign in to it.</>,
        ]} />
      </Section>

      <Section h="2. Information we collect">
        <p><strong>Staff accounts.</strong> When you sign in with Google we receive your name, email address and Google account identifier. We do not receive your Google password and we do not read your Gmail, Drive, Calendar or any other Google data. We also store the role you have been given, your initials if set, and your active or inactive status.</p>
        <p><strong>Booking records.</strong> For each booking staff may record traveller names, the lead traveller&rsquo;s details, trip code, route and dates, travel agent, room type, dietary and medical details given for the trip, bike height for cycling trips, special requests, prices, discounts and margins, checklist progress, notes, and logs of operations and customer-service contact. Bookings can also come from our CRM (Insightly).</p>
        <p><strong>Activity records.</strong> A history of changes (who changed what, and when) and security events such as sign-ins, refused sign-ins, sign-outs, role changes, exports and deletions.</p>
        <p><strong>Cookies and local storage.</strong> The Platform uses only the cookies it needs to work: a sign-in session, a last-activity marker for the automatic sign-out, and your chosen destination and sidebar state. Your light or dark choice is kept in your browser. We do not use advertising or analytics cookies and do not track you across other sites.</p>
      </Section>

      <Section h="3. Why we use it">
        <List items={[
          'To arrange, deliver and look after client trips, and to keep one accurate record of each booking.',
          'To let the right staff see what is outstanding on a booking and follow up on it.',
          'To control who can sign in and what each person can do.',
          'To keep the Platform secure, investigate problems, and keep a reliable history of changes.',
        ]} />
        <p>We do not sell personal information and we do not use it for advertising.</p>
      </Section>

      <Section h="4. Who can see it">
        <p>Access is limited to RAW Travel staff with a company account, and to a small number of named people the administrators have invited. Each person has a role that controls what they can view and change. Administrators can see account and activity records.</p>
        <p>We share information only with the service providers that run the Platform, and only so they can provide their service:</p>
        <List items={[
          <><strong>Supabase</strong> hosts the database. Booking data is stored in Sydney, Australia.</>,
          <><strong>Vercel</strong> hosts the website application.</>,
          <><strong>Google</strong> provides sign-in.</>,
          <><strong>Insightly</strong> is our CRM. The Platform reads opportunities from it to create bookings and does not write anything back.</>,
        ]} />
        <p>We may also disclose information where the law requires it.</p>
      </Section>

      <Section h="5. Overseas access">
        <p>Data is stored in Australia, but RAW Travel staff who use the Platform may be located in other countries, including the Philippines. Their access is under the same role-based controls and company obligations as access in Australia.</p>
      </Section>

      <Section h="6. Security">
        <List items={[
          'All traffic uses HTTPS, and the site sets strict security headers.',
          'Sign-in is through Google only and is limited to company accounts and named invited users. Sign-in errors are deliberately generic.',
          'Sessions end automatically after a period of inactivity and after a maximum length.',
          'The database enforces who can read and change each record, not only the website.',
          'Every change to a booking and every sensitive action is logged.',
          'A private backup copy of the data is taken every night and kept for 30 days.',
        ]} />
        <p>No system is perfectly secure. If we become aware of a breach likely to cause serious harm, we will respond and notify affected people and regulators as the law requires.</p>
      </Section>

      <Section h="7. How long we keep it">
        <p>Booking records are kept for as long as RAW Travel needs them for its business and legal obligations. Backup copies are deleted automatically after 30 days. Only administrators can permanently delete a booking, and each deletion is logged. Staff accounts that are no longer needed are made inactive; accounts with history are kept so past records stay accurate.</p>
      </Section>

      <Section h="8. Your choices and rights">
        <p>You can ask for access to the personal information we hold about you, ask us to correct it, or make a complaint about how it has been handled. Staff can raise this with their manager or an administrator. Clients and travellers can contact RAW Travel through the usual channels they booked with. We will respond within a reasonable time. If you are not satisfied, you may complain to the Office of the Australian Information Commissioner (oaic.gov.au).</p>
      </Section>

      <Section h="9. Changes to this policy">
        <p>We will update this page when the Platform or the way it handles information changes, and change the date at the top.</p>
      </Section>
    </LegalPage>
  )
}
