import React, { useState } from 'react';
import {
  Smartphone,
  QrCode,
  User,
  Store,
  Sparkles,
  Heart,
  ChevronDown,
  Menu,
  X,
  CheckCircle2,
  MapPin,
  Phone,
  Mail,
  Send,
  ShieldCheck,
  Truck,
  Award
} from 'lucide-react';

export default function LandingPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState(0);
  const [contactForm, setContactForm] = useState({
    name: '',
    email: '',
    phone: '',
    message: ''
  });
  const [contactSubmitted, setContactSubmitted] = useState(false);

  const scrollToSection = (id) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleContactSubmit = (e) => {
    e.preventDefault();
    if (!contactForm.name.trim() || !contactForm.email.trim() || !contactForm.message.trim()) return;
    setContactSubmitted(true);
    setContactForm({ name: '', email: '', phone: '', message: '' });
  };

  const faqs = [
    {
      q: 'How do I unlock B2B Salon, Makeup Artist, or Beautician pricing?',
      a: 'Select your trade role during mobile app onboarding and upload your GST or trade certificate. Our team verifies applications in the Admin B2B desk.'
    },
    {
      q: 'Can I pay via UPI or Cash at my doorstep?',
      a: 'Yes. We offer flexible payment options including Cash on Delivery (COD) and dynamic order-linked UPI QR payments verified in real time.'
    },
    {
      q: 'Are all cosmetics and salon products 100% authentic?',
      a: 'Yes. Powered by The Makeup Store (established in 2012 in Visakhapatnam), every product across our 400+ brands and 20,000+ items is sourced directly from authorized channels.'
    },
    {
      q: 'How are delivery charges calculated?',
      a: 'Delivery fees are calculated transparently per kilometer from your nearest Visakhapatnam branch based on your selected delivery address coordinates.'
    }
  ];

  const pricingTiers = [
    {
      title: 'General Customer',
      icon: User,
      iconColor: 'text-[#C2477A]',
      desc: 'Instant OTP signup, retail shade selection, BOGO bundles, and doorstep UPI or COD.'
    },
    {
      title: 'Salon Owner',
      icon: Store,
      iconColor: 'text-[#D81B60]',
      desc: 'Verified B2B trade rates, salon-size backbar packs, and automatic volume tier discounts.'
    },
    {
      title: 'Makeup Artist',
      icon: Sparkles,
      iconColor: 'text-[#9E2D5B]',
      desc: 'Pro-artist kit pricing across foundation, lip, and eye shade families with unique SKUs.'
    },
    {
      title: 'Beautician',
      icon: Heart,
      iconColor: 'text-[#2A6A3E]',
      desc: 'Specialized skincare and haircare trade rates with branch-distance delivery calculation.'
    }
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#FFF8FA] text-[#1E1118] font-sans antialiased selection:bg-[#FCE4EC] selection:text-[#3E001F]">
      {/* ── TOP SITE NAVIGATION ────────────────────────────────────────────── */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#F5DCE6]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-baseline gap-2.5 text-left cursor-pointer"
          >
            <span
              className="text-[34px] sm:text-[40px] leading-none text-[#9E2D5B] select-none"
              style={{ fontFamily: '"Great Vibes", cursive' }}
            >
              Salbeau
            </span>
            <span className="hidden sm:inline text-xs text-[#705060] font-medium">
              by The Makeup Store · Est. 2012
            </span>
          </button>

          {/* Desktop Navigation */}
          <nav aria-label="Primary site navigation" className="hidden md:flex items-center gap-6">
            <button
              type="button"
              onClick={() => scrollToSection('about')}
              className="text-sm font-semibold text-[#1E1118] hover:text-[#9E2D5B] transition-colors cursor-pointer"
            >
              About Salbeau
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('pricing-tiers')}
              className="text-sm font-semibold text-[#1E1118] hover:text-[#9E2D5B] transition-colors cursor-pointer"
            >
              4-Tier Pricing
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('how-it-works')}
              className="text-sm font-semibold text-[#1E1118] hover:text-[#9E2D5B] transition-colors cursor-pointer"
            >
              How It Works
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('faqs')}
              className="text-sm font-semibold text-[#1E1118] hover:text-[#9E2D5B] transition-colors cursor-pointer"
            >
              FAQs
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('contact')}
              className="text-sm font-semibold text-[#1E1118] hover:text-[#9E2D5B] transition-colors cursor-pointer"
            >
              Contact
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('download')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#9E2D5B] text-white hover:bg-[#D81B60] text-sm font-semibold transition-colors duration-150 cursor-pointer"
            >
              Download App
            </button>
          </nav>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(prev => !prev)}
            aria-label="Toggle navigation menu"
            className="md:hidden p-2 rounded-lg border border-[#F5DCE6] text-[#1E1118] hover:bg-[#FFF5F8] cursor-pointer"
          >
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-white border-t border-[#F5DCE6] px-4 py-4 space-y-2">
            {[
              { id: 'about', label: 'About Salbeau' },
              { id: 'pricing-tiers', label: '4-Tier Pricing' },
              { id: 'how-it-works', label: 'How It Works' },
              { id: 'faqs', label: 'FAQs' },
              { id: 'contact', label: 'Contact' }
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-[#1E1118] hover:bg-[#FFF5F8] hover:text-[#9E2D5B]"
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => scrollToSection('download')}
              className="w-full mt-2 px-5 py-3 rounded-lg bg-[#9E2D5B] text-white hover:bg-[#D81B60] text-sm font-semibold transition-colors"
            >
              Download App
            </button>
          </div>
        )}
      </header>

      <main className="flex-1 flex flex-col gap-16 pb-16">
        {/* ── HERO SECTION ─────────────────────────────────────────────────── */}
        <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-10 lg:pt-14 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-6 flex flex-col gap-5">
            <span className="inline-flex w-fit px-3.5 py-1 rounded-full bg-[#FCE4EC] text-[#3E001F] text-[11px] font-semibold tracking-wider uppercase">
              VISAKHAPATNAM · B2B + B2C BEAUTY COMMERCE
            </span>

            <h1 className="text-3xl sm:text-4xl lg:text-[44px] lg:leading-[52px] font-bold tracking-[-0.5px] text-[#1E1118]">
              Salon &amp; Beauty Supply, Ordered Direct.
            </h1>

            <p className="text-sm sm:text-base text-[#705060] leading-relaxed max-w-xl">
              An initiative of <strong className="text-[#1E1118] font-semibold">The Makeup Store (Est. 2012)</strong>. Browse 400+ brands and 20,000+ authentic products with tailored pricing for General Customers, Salon Owners, Makeup Artists, and Beauticians.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => scrollToSection('download')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#9E2D5B] text-white hover:bg-[#D81B60] text-sm font-semibold transition-colors duration-150 cursor-pointer"
              >
                <Smartphone size={18} />
                <span>Get Mobile App</span>
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('pricing-tiers')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-white border border-[#D8C0CA] text-[#9E2D5B] hover:bg-[#FCE4EC] text-sm font-semibold transition-colors duration-150 cursor-pointer"
              >
                <span>Explore B2B Tiers</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 relative pb-6 lg:pb-0">
            <div className="rounded-3xl overflow-hidden border border-[#F5DCE6] bg-white">
              <img
                src="/banners/hero_layer1.jpg"
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = '/Logo.png';
                }}
                alt="Salbeau professional makeup and salon collection"
                className="w-full h-72 sm:h-96 object-cover"
              />
            </div>

            {/* App QR Floating Card */}
            <div className="sm:absolute sm:-bottom-5 sm:left-6 mt-4 sm:mt-0 rounded-xl bg-white border border-[#D8C0CA] p-3.5 flex items-center gap-3 w-fit shadow-xs">
              <div className="w-12 h-12 rounded-lg bg-[#FCE4EC] flex items-center justify-center text-[#9E2D5B]">
                <QrCode size={26} />
              </div>
              <div>
                <p className="text-sm font-semibold text-[#1E1118]">Scan to Install Salbeau</p>
                <p className="text-xs text-[#705060]">iOS &amp; Android · OTP Login</p>
              </div>
            </div>
          </div>
        </section>

        {/* ── 4-TIER ROLE PRICING SECTION ──────────────────────────────────── */}
        <section id="pricing-tiers" className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 flex flex-col gap-6 pt-4">
          <div className="flex flex-col gap-1">
            <h2 className="text-2xl sm:text-[32px] sm:leading-[40px] font-bold tracking-[-0.25px] text-[#1E1118]">
              4-Tier Role-Based Pricing
            </h2>
            <p className="text-sm text-[#705060]">
              Every product and shade carries dedicated pricing and volume tiers for your exact role.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
            {pricingTiers.map((tier) => {
              const IconComp = tier.icon;
              return (
                <article
                  key={tier.title}
                  className="rounded-xl bg-white border border-[#F5DCE6] p-5 flex flex-col gap-2.5 hover:border-[#D8C0CA] transition-colors"
                >
                  <IconComp size={22} className={tier.iconColor} />
                  <h3 className="text-lg font-bold text-[#1E1118]">{tier.title}</h3>
                  <p className="text-xs leading-relaxed text-[#705060]">{tier.desc}</p>
                </article>
              );
            })}
          </div>
        </section>

        {/* ── HOW IT WORKS ─────────────────────────────────────────────────── */}
        <section id="how-it-works" className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-white border border-[#F5DCE6] p-6 sm:p-8 grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="flex flex-col gap-2">
              <span className="text-[11px] font-semibold tracking-wider text-[#D81B60] uppercase">
                ORDER-BASED MODEL
              </span>
              <h3 className="text-lg font-bold text-[#1E1118]">Zero-Stock Freshness</h3>
              <p className="text-sm text-[#705060] leading-relaxed">
                Every published product and shade is fulfilled directly to order—no stale warehouse counters.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-[11px] font-semibold tracking-wider text-[#D81B60] uppercase">
                DISTANCE PRICING
              </span>
              <h3 className="text-lg font-bold text-[#1E1118]">Transparent Delivery</h3>
              <p className="text-sm text-[#705060] leading-relaxed">
                Calculated per kilometer from your nearest Visakhapatnam branch with instant checkout totals.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-[11px] font-semibold tracking-wider text-[#D81B60] uppercase">
                DOORSTEP VERIFIED
              </span>
              <h3 className="text-lg font-bold text-[#1E1118]">Dynamic UPI &amp; COD</h3>
              <p className="text-sm text-[#705060] leading-relaxed">
                Pay via dynamic rider UPI QR or Cash on Delivery with instant admin verification.
              </p>
            </div>
          </div>
        </section>

        {/* ── ABOUT SALBEAU SECTION ────────────────────────────────────────── */}
        <section id="about" className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 flex flex-col gap-8">
          <div className="flex flex-col gap-2 max-w-3xl">
            <span className="inline-flex w-fit px-3 py-1 rounded-full bg-[#FCE4EC] text-[#3E001F] text-[11px] font-semibold tracking-wider uppercase">
              ABOUT SALBEAU
            </span>
            <h2 className="text-2xl sm:text-[32px] sm:leading-[40px] font-bold tracking-[-0.25px] text-[#1E1118]">
              India&apos;s Dedicated Salon &amp; Beauty Order-Based App
            </h2>
            <p className="text-base font-semibold text-[#9E2D5B]">
              400+ Brands. 20,000+ Products. One Convenient Ordering Platform.
            </p>
            <p className="text-sm italic text-[#705060]">
              Salbeau – Where Salon Meets Beauty.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl bg-white border border-[#F5DCE6] p-6 sm:p-7 space-y-4 text-sm text-[#705060] leading-relaxed">
              <p>
                Salbeau is a dedicated salon and beauty ordering platform, created to make shopping for salon and beauty essentials simpler, easier and more convenient. The name Salbeau is derived from Salon and Beauty, reflecting our commitment to bringing the entire world of salon and beauty products together on one platform.
              </p>
              <p>
                An initiative of The Makeup Store, one of Visakhapatnam&apos;s renowned cosmetic retail destinations established in 2012, Salbeau builds upon years of experience in serving the salon, beauty and cosmetics industry.
              </p>
              <p>
                With an extensive portfolio of over 400 brands and more than 20,000 products, The Makeup Store has established itself as a one-stop destination for professional salon products, makeup essentials, skincare, haircare and beauty requirements.
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-[#F5DCE6] p-6 sm:p-7 space-y-4 text-sm text-[#705060] leading-relaxed">
              <p>
                Recognising the changing shopping preferences of customers and the growing demand for convenient doorstep services, we introduced Salbeau to take this extensive product selection beyond the physical store.
              </p>
              <p>
                Salbeau operates on a pure order-based model, exclusively catering to the requirements of salon owners, professional makeup artists, beauticians and individual customers. Customers can conveniently browse through our wide product range, place their orders from anywhere and have their requirements delivered directly to their doorstep, eliminating the need to visit the store.
              </p>
              <p>
                Our objective is simple: to make thousands of salon and beauty products easily accessible through a seamless ordering experience, backed by the trust and experience of The Makeup Store.
              </p>
              <p className="font-semibold text-[#1E1118]">
                For added convenience, we offer flexible payment options, including Cash on Delivery (COD) and UPI payments.
              </p>
            </div>
          </div>

          {/* Our Commitment */}
          <div className="rounded-3xl bg-[#FFF5F8] border border-[#D8C0CA] p-7 sm:p-9 flex flex-col gap-3">
            <span className="text-[11px] font-semibold tracking-wider text-[#9E2D5B] uppercase">
              OUR COMMITMENT
            </span>
            <p className="text-sm sm:text-base text-[#1E1118] leading-relaxed max-w-4xl">
              At Salbeau, we believe that sourcing salon and beauty essentials should never be complicated. We are committed to bringing choice, convenience and accessibility together on one platform, making us a reliable ordering destination for the entire salon and beauty community.
            </p>
            <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-t border-[#F5DCE6]">
              <p className="text-sm font-bold text-[#9E2D5B]">
                Salbeau – Your Complete Salon &amp; Beauty Needs, Delivered to Your Doorstep.
              </p>
              <p className="text-xs font-semibold text-[#705060]">
                Powered by The Makeup Store | Established in 2012 | Visakhapatnam
              </p>
            </div>
          </div>

          {/* 4 Trust Pillars */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl bg-white border border-[#F5DCE6] p-5 space-y-2">
              <ShieldCheck size={20} className="text-[#9E2D5B]" />
              <h3 className="text-sm font-bold text-[#1E1118]">400+ Brands, 20,000+ Products</h3>
              <p className="text-xs text-[#705060] leading-relaxed">
                Complete portfolio of professional salon, makeup, skincare, and haircare essentials.
              </p>
            </div>
            <div className="rounded-xl bg-white border border-[#F5DCE6] p-5 space-y-2">
              <Award size={20} className="text-[#D81B60]" />
              <h3 className="text-sm font-bold text-[#1E1118]">Trusted Since 2012</h3>
              <p className="text-xs text-[#705060] leading-relaxed">
                Backed by Visakhapatnam&apos;s renowned cosmetic destination, The Makeup Store.
              </p>
            </div>
            <div className="rounded-xl bg-white border border-[#F5DCE6] p-5 space-y-2">
              <Sparkles size={20} className="text-[#C2477A]" />
              <h3 className="text-sm font-bold text-[#1E1118]">Pure Order-Based Model</h3>
              <p className="text-xs text-[#705060] leading-relaxed">
                Tailored ordering for salon owners, makeup artists, beauticians, and retail shoppers.
              </p>
            </div>
            <div className="rounded-xl bg-white border border-[#F5DCE6] p-5 space-y-2">
              <Truck size={20} className="text-[#2A6A3E]" />
              <h3 className="text-sm font-bold text-[#1E1118]">Doorstep COD &amp; UPI</h3>
              <p className="text-xs text-[#705060] leading-relaxed">
                Order from anywhere with direct doorstep delivery and flexible payment modes.
              </p>
            </div>
          </div>
        </section>

        {/* ── APP DOWNLOAD SECTION ─────────────────────────────────────────── */}
        <section id="download" className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-white border border-[#F5DCE6] p-7 sm:p-10 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
            <div className="md:col-span-8 space-y-3">
              <span className="inline-flex w-fit px-3 py-1 rounded-full bg-[#FCE4EC] text-[#3E001F] text-[11px] font-semibold tracking-wider uppercase">
                SALBEAU MOBILE APP
              </span>
              <h2 className="text-2xl sm:text-[28px] font-bold text-[#1E1118]">
                Order Salon &amp; Beauty Essentials Anywhere
              </h2>
              <p className="text-sm text-[#705060] max-w-2xl leading-relaxed">
                Available for Android and iOS with OTP login, shade swatch selection, 4-tier role pricing, and real-time order tracking.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => alert('Salbeau Android App is ready for download. Contact The Makeup Store staff for the direct APK package.')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#9E2D5B] text-white hover:bg-[#D81B60] text-sm font-semibold transition-colors cursor-pointer"
                >
                  <Smartphone size={17} />
                  <span>Android App (APK / Play)</span>
                </button>
                <button
                  type="button"
                  onClick={() => alert('Salbeau iOS App is available via TestFlight / App Store invitation.')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-white border border-[#D8C0CA] text-[#9E2D5B] hover:bg-[#FCE4EC] text-sm font-semibold transition-colors cursor-pointer"
                >
                  <span>iOS App Store</span>
                </button>
              </div>
            </div>

            <div className="md:col-span-4 flex flex-col items-center justify-center p-6 rounded-2xl bg-[#FFF8FA] border border-[#F5DCE6] text-center gap-2">
              <div className="w-20 h-20 rounded-xl bg-[#FCE4EC] flex items-center justify-center text-[#9E2D5B]">
                <QrCode size={48} />
              </div>
              <p className="text-sm font-semibold text-[#1E1118]">Scan to Install Salbeau</p>
              <p className="text-xs text-[#705060]">iOS &amp; Android · OTP Login</p>
            </div>
          </div>
        </section>

        {/* ── FAQS ─────────────────────────────────────────────────────────── */}
        <section id="faqs" className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 flex flex-col gap-4">
          <h2 className="text-2xl font-bold text-[#1E1118]">Frequently Asked Questions</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {faqs.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="rounded-xl bg-white border border-[#F5DCE6] p-4 flex flex-col gap-2"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    className="flex items-start justify-between gap-3 text-left cursor-pointer"
                  >
                    <h3 className="text-base font-semibold text-[#1E1118]">{item.q}</h3>
                    <ChevronDown
                      size={18}
                      className={`text-[#705060] shrink-0 mt-0.5 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {isOpen && (
                    <p className="text-sm text-[#705060] leading-relaxed">{item.a}</p>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* ── CONTACT SECTION ──────────────────────────────────────────────── */}
        <section id="contact" className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-white border border-[#F5DCE6] p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-5 space-y-4">
              <span className="inline-flex w-fit px-3 py-1 rounded-full bg-[#FCE4EC] text-[#3E001F] text-[11px] font-semibold tracking-wider uppercase">
                CONTACT &amp; TRADE DESK
              </span>
              <h2 className="text-2xl font-bold text-[#1E1118]">Get in Touch with Salbeau</h2>
              <p className="text-sm text-[#705060] leading-relaxed">
                Questions about salon trade accounts, bulk orders, or product availability? Reach our Visakhapatnam team directly.
              </p>
              <div className="space-y-3 pt-2 text-sm text-[#1E1118]">
                <div className="flex items-start gap-3">
                  <MapPin size={18} className="text-[#9E2D5B] shrink-0 mt-0.5" />
                  <span>The Makeup Store, Waltair Main Rd, Visakhapatnam, Andhra Pradesh 530002</span>
                </div>
                <div className="flex items-center gap-3">
                  <Phone size={18} className="text-[#9E2D5B] shrink-0" />
                  <span>+91 891 274 0012</span>
                </div>
                <div className="flex items-center gap-3">
                  <Mail size={18} className="text-[#9E2D5B] shrink-0" />
                  <span>support@salbeau.in</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              {contactSubmitted ? (
                <div className="h-full rounded-2xl bg-[#FFF8FA] border border-[#F5DCE6] p-6 flex flex-col items-center justify-center text-center gap-2">
                  <CheckCircle2 size={32} className="text-[#2A6A3E]" />
                  <h3 className="text-lg font-bold text-[#1E1118]">Message Received</h3>
                  <p className="text-sm text-[#705060] max-w-md">
                    Thank you for contacting Salbeau. Our support desk will get back to you shortly.
                  </p>
                  <button
                    type="button"
                    onClick={() => setContactSubmitted(false)}
                    className="mt-2 text-xs font-semibold text-[#9E2D5B] hover:underline cursor-pointer"
                  >
                    Send another inquiry
                  </button>
                </div>
              ) : (
                <form onSubmit={handleContactSubmit} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      placeholder="Your Name"
                      value={contactForm.name}
                      onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#D8C0CA] bg-white text-sm text-[#1E1118] placeholder-[#705060]/70 focus:outline-none focus:border-[#9E2D5B]"
                    />
                    <input
                      type="email"
                      required
                      placeholder="Email Address"
                      value={contactForm.email}
                      onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#D8C0CA] bg-white text-sm text-[#1E1118] placeholder-[#705060]/70 focus:outline-none focus:border-[#9E2D5B]"
                    />
                  </div>
                  <input
                    type="tel"
                    placeholder="Phone Number (Optional)"
                    value={contactForm.phone}
                    onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#D8C0CA] bg-white text-sm text-[#1E1118] placeholder-[#705060]/70 focus:outline-none focus:border-[#9E2D5B]"
                  />
                  <textarea
                    rows={3}
                    required
                    placeholder="How can we help you?"
                    value={contactForm.message}
                    onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#D8C0CA] bg-white text-sm text-[#1E1118] placeholder-[#705060]/70 focus:outline-none focus:border-[#9E2D5B]"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#9E2D5B] text-white hover:bg-[#D81B60] text-sm font-semibold transition-colors cursor-pointer"
                  >
                    <Send size={15} />
                    <span>Send Inquiry</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* ── FOOTER ─────────────────────────────────────────────────────────── */}
      <footer className="bg-white border-t border-[#F5DCE6] py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#705060]">
          <span>© {new Date().getFullYear()} Salbeau · An Initiative of The Makeup Store, Visakhapatnam (Est. 2012)</span>
          <span>support@salbeau.in · +91 891 274 0012</span>
        </div>
      </footer>
    </div>
  );
}
