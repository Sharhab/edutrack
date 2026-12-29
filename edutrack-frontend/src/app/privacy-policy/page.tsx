import Link from "next/link";

export const metadata = {
  title: "Privacy Policy | EduTrack",
  description:
    "Learn how EduTrack collects, uses, stores, and protects information when schools use the EduTrack school management platform.",
};

const sections = [
  {
    title: "1. Who we are",
    body: (
      <>
        <p>
          EduTrack is a school management platform provided by Globstand Technologies
          (“EduTrack”, “we”, “us” or “our”). The platform helps schools manage
          administrative activities, students, staff, attendance, assessments,
          report cards, communication and school-related payments.
        </p>
      </>
    ),
  },
  {
    title: "2. Information we collect",
    body: (
      <>
        <p>Depending on how a school uses EduTrack, information may include:</p>
        <ul>
          <li><strong>Account and contact details:</strong> names, email addresses, phone numbers, login identifiers and role information for school administrators, teachers and other authorised users.</li>
          <li><strong>School information:</strong> school name, address, branding, academic sessions, terms, classes and configuration settings.</li>
          <li><strong>Student and parent information:</strong> student names, admission identifiers, class and enrolment details, parent or guardian contacts, attendance, assessment results and report-card information entered by the school.</li>
          <li><strong>Financial and transaction information:</strong> fee records, invoices, payment status, transaction references and subscription records. Card or bank payment credentials are handled by the relevant payment provider and are not intended to be stored by EduTrack.</li>
          <li><strong>Technical information:</strong> device and browser details, log data, approximate network information, and security or diagnostic events needed to operate and protect the service.</li>
          <li><strong>Support communications:</strong> information you provide when contacting us for assistance.</li>
        </ul>
      </>
    ),
  },
  {
    title: "3. How information is used",
    body: (
      <>
        <p>We use information to:</p>
        <ul>
          <li>create and administer school and user accounts;</li>
          <li>provide school management features, including attendance, results, report cards and fee administration;</li>
          <li>process and reconcile payments through supported payment providers;</li>
          <li>send essential service, account, security and billing communications;</li>
          <li>provide customer support and troubleshoot problems;</li>
          <li>maintain platform security, prevent fraud and enforce our terms;</li>
          <li>improve reliability, performance and product features; and</li>
          <li>meet applicable legal and regulatory obligations.</li>
        </ul>
      </>
    ),
  },
  {
    title: "4. Schools, students and children",
    body: (
      <>
        <p>
          Schools are responsible for ensuring that they have an appropriate
          legal basis and any required parent or guardian notices or permissions
          before entering student information into EduTrack. Schools determine
          what student information is entered and which authorised staff can
          access it.
        </p>
        <p>
          EduTrack provides the platform to schools and processes student
          information on the school's instructions for the purpose of delivering
          the service. Student accounts and access, where enabled, are managed
          by the school. We do not knowingly use student information to target
          children with advertising.
        </p>
        <p>
          A parent, guardian or student who has a question about information
          held by a school should normally contact that school first. We will
          work with the school to address appropriate requests.
        </p>
      </>
    ),
  },
  {
    title: "5. Sharing and service providers",
    body: (
      <>
        <p>
          We do not sell personal information. We may share or make information
          available only where reasonably necessary:
        </p>
        <ul>
          <li>with hosting, infrastructure, analytics, communication and technical service providers that help operate EduTrack;</li>
          <li>with payment providers, such as Paystack, when a school initiates or manages a payment;</li>
          <li>with the school and its authorised users according to the school's account permissions;</li>
          <li>when required by law, a valid legal process or a competent authority; or</li>
          <li>to protect the rights, safety and security of users, schools, EduTrack or others.</li>
        </ul>
        <p>
          Service providers are expected to use information only to provide
          their services to us and in accordance with applicable obligations.
          Their own privacy notices may also apply to information they collect
          directly.
        </p>
      </>
    ),
  },
  {
    title: "6. Payments",
    body: (
      <p>
        EduTrack may connect to third-party payment services to facilitate
        school fee or subscription payments. When you proceed to a payment,
        relevant transaction details may be sent to the payment provider.
        Payment providers process payment credentials under their own security
        and privacy terms. Please review the provider's privacy notice before
        completing a transaction.
      </p>
    ),
  },
  {
    title: "7. Security and storage",
    body: (
      <p>
        We use reasonable technical and organisational safeguards designed to
        protect information against unauthorised access, loss, alteration or
        disclosure. These measures may include access controls, authentication,
        secure transmission and operational monitoring. No online service or
        storage system can be guaranteed to be completely secure.
      </p>
    ),
  },
  {
    title: "8. Retention and deletion",
    body: (
      <p>
        We retain information for as long as needed to provide EduTrack, support
        the school account, meet legal or accounting requirements, resolve
        disputes and maintain security. Schools should keep their records
        accurate and request correction or deletion through their authorised
        account administrator. When a school account is closed, information is
        deleted or anonymised when no longer required, subject to applicable
        legal, security and backup-retention requirements.
      </p>
    ),
  },
  {
    title: "9. Your choices and rights",
    body: (
      <p>
        Depending on applicable law, individuals may have rights to request
        access to, correction of, deletion of, or restrictions on the processing
        of their personal information. Requests about student or school records
        should be directed to the relevant school. School account administrators
        may contact EduTrack for assistance with requests they are authorised
        to make. We may need to verify identity and authority before acting.
      </p>
    ),
  },
  {
    title: "10. Cookies and similar technologies",
    body: (
      <p>
        EduTrack may use essential cookies or similar technologies to maintain
        sessions, remember security preferences and support core platform
        functions. If optional analytics or other technologies are enabled,
        they may help us understand service performance. You can manage cookies
        through your browser settings, although disabling essential cookies may
        affect sign-in or platform functionality.
      </p>
    ),
  },
  {
    title: "11. International processing",
    body: (
      <p>
        Our service providers or infrastructure may process information in
        countries other than the country where a school or user is located.
        Where this occurs, we take reasonable steps to ensure information is
        handled with appropriate safeguards and in accordance with applicable
        data protection requirements.
      </p>
    ),
  },
  {
    title: "12. Changes to this policy",
    body: (
      <p>
        We may update this Privacy Policy to reflect changes to EduTrack,
        our practices or applicable requirements. We will update the date at
        the top of this page when changes are made. Where appropriate, we may
        also provide notice through the platform or other suitable channels.
      </p>
    ),
  },
  {
    title: "13. Contact us",
    body: (
      <p>
        For privacy questions or requests concerning EduTrack, contact
        Globstand Technologies through the official EduTrack website at{" "}
        <a href="https://edutrack.cloud" className="font-semibold text-cyan-700 underline underline-offset-4">edutrack.cloud</a>.
        Schools should include their school name and a description of the
        request, but should not send passwords or sensitive student records
        through an unsecured message.
      </p>
    ),
  },
];

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-800">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-5 sm:px-8">
          <Link href="/" className="text-xl font-extrabold tracking-tight text-slate-900">
            Edu<span className="text-cyan-600">Track</span>
          </Link>
          <Link href="/" className="text-sm font-semibold text-slate-600 transition hover:text-cyan-700">
            Back to home
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-5xl px-5 pb-16 pt-12 sm:px-8 sm:pt-16">
        <div className="max-w-3xl">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-cyan-700">
            Trust &amp; transparency
          </p>
          <h1 className="text-4xl font-black tracking-tight text-slate-950 sm:text-5xl">
            Privacy Policy
          </h1>
          <p className="mt-5 text-lg leading-8 text-slate-600">
            This policy explains how EduTrack handles information when schools
            and their authorised users use our school management platform.
          </p>
          <p className="mt-5 text-sm font-medium text-slate-500">
            Effective date: 29 December 2026 · Last updated: 29 December 2026
          </p>
        </div>

        <div className="mt-10 grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)]">
          <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5 lg:sticky lg:top-6">
            <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
              On this page
            </p>
            <nav aria-label="Privacy policy sections" className="space-y-2">
              {sections.map((section, index) => (
                <a
                  key={section.title}
                  href={`#section-${index + 1}`}
                  className="block text-sm leading-6 text-slate-600 transition hover:text-cyan-700"
                >
                  {section.title}
                </a>
              ))}
            </nav>
          </aside>

          <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-9">
            <div className="mb-8 rounded-xl border border-cyan-100 bg-cyan-50 p-5 text-sm leading-7 text-cyan-950">
              <strong>Important for schools:</strong> Schools control the student
              and parent information they enter into EduTrack and are responsible
              for ensuring that its collection and use are lawful and transparent
              to the relevant individuals.
            </div>
            <div className="space-y-9">
              {sections.map((section, index) => (
                <section key={section.title} id={`section-${index + 1}`} className="scroll-mt-8">
                  <h2 className="text-xl font-bold tracking-tight text-slate-900">
                    {section.title}
                  </h2>
                  <div className="mt-3 space-y-3 text-[15px] leading-7 text-slate-600 [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-2">
                    {section.body}
                  </div>
                </section>
              ))}
            </div>
          </article>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 px-5 py-7 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <span>© {new Date().getFullYear()} EduTrack · Globstand Technologies</span>
          <span>School management, made simpler.</span>
        </div>
      </footer>
    </main>
  );
}
