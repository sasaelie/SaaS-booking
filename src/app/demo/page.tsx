import { notFound } from 'next/navigation';
import { DISCOVERY_DEMO as DEMO, discoveryDemoOrigin } from '../../config/discovery-demo';
import { AppLink as Link } from '../_ui/AppLink';
import { MarketingBrand } from '../_marketing/MarketingHeader';
import { BookingPreview } from '../_marketing/BookingPreview';
import { DemoCalendar } from '../_marketing/DemoCalendar';
import { MarketingDemo } from '../_marketing/MarketingDemo';
import { DemoBooking } from './DemoBooking';
import '../_marketing/marketing.css';
import './demo.css';

export const metadata = { title: DEMO.TITLE, robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function DemoPage({
  searchParams,
}: {
  readonly searchParams: Promise<{ vue?: string }>;
}) {
  const origin = discoveryDemoOrigin();
  if (!origin) notFound();
  const organizer = (await searchParams).vue === 'organisateur';
  return (
    <div className="marketing-root discovery-demo">
      <header className="marketing-header">
        <div className="marketing-container discovery-top">
          <MarketingBrand />
        </div>
      </header>
      <main className="marketing-container discovery-main" id="contenu">
        <h1>{DEMO.TITLE}</h1>
        <nav className="discovery-paths" aria-label={DEMO.NAVIGATION}>
          <Link href={DEMO.PATH} aria-current={organizer ? undefined : 'page'}>
            {DEMO.PARTICIPANT}
          </Link>
          <Link href={DEMO.ORGANIZER_PATH} aria-current={organizer ? 'page' : undefined}>
            {DEMO.ORGANIZER}
          </Link>
        </nav>
        <p className="marketing-intro">{organizer ? DEMO.ORGANIZER_NOTE : DEMO.BOOKING_NOTE}</p>
        {organizer ? (
          <MarketingDemo>
            <div className="discovery-tour">
              <BookingPreview connected={false} discovery />
              <DemoCalendar />
            </div>
          </MarketingDemo>
        ) : (
          <DemoBooking origin={origin} />
        )}
      </main>
    </div>
  );
}
