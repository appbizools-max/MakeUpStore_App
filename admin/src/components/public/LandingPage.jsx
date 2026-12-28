import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Smartphone,
  QrCode,
  Sparkles,
  Menu,
  X,
  CheckCircle2,
  MapPin,
  Phone,
  Mail,
  Send,
  Layers,
  ShoppingBag,
  Headphones,
  Award,
  Search,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  MessageCircle,
  ArrowRight,
  Droplets,
  Scissors,
  Palette,
  Sun,
  Tag,
  Zap,
  Package,
  Instagram,
  Facebook,
  Youtube
} from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { supabase } from '../../config/supabase';
import { fetchSeoConfig, applyDocumentSeo, DEFAULT_SEO_CONFIG } from '../../services/seoService';

const PLAY_STORE_URL =
  import.meta.env.VITE_PLAY_STORE_URL ||
  'https://play.google.com/store/apps/details?id=com.Salbeau';
const APP_STORE_URL = import.meta.env.VITE_APP_STORE_URL || '';

const VALUE_STRIP_ITEMS = [
  {
    title: 'Wide Range',
    subtitle: 'of Beauty Products',
    icon: Package
  },
  {
    title: 'Explore',
    subtitle: 'Top Brands',
    icon: Award
  },
  {
    title: 'Easy & Convenient',
    subtitle: 'Shopping',
    icon: ShoppingBag
  },
  {
    title: 'Customer',
    subtitle: 'Support',
    icon: Headphones
  }
];

const SERVICES = [
  {
    id: 'makeup',
    title: 'Makeup',
    description: 'Face, Eyes, Lips & More',
    detail: 'Discover lipsticks, foundations, eye palettes, and everyday makeup essentials across trusted brands.',
    image: '/landing/service_makeup.png',
    icon: Palette
  },
  {
    id: 'skincare',
    title: 'Skincare',
    description: 'Cleanse, Treat & Nourish',
    detail: 'Explore cleansers, serums, moisturizers, and sun protection tailored to different skin routines.',
    image: '/landing/service_skincare.png',
    icon: Droplets
  },
  {
    id: 'haircare',
    title: 'Haircare',
    description: 'Care, Repair & Style',
    detail: 'Browse shampoos, conditioners, serums, and styling essentials for healthy-looking hair.',
    image: '/landing/service_haircare.png',
    icon: Scissors
  },
  {
    id: 'fragrance',
    title: 'Fragrance',
    description: 'Perfumes, Mists & Body Sprays',
    detail: 'Find signature scents, light body mists, and everyday fragrances for every occasion.',
    image: '/landing/service_fragrance.png',
    icon: Sparkles
  },
  {
    id: 'personal-care',
    title: 'Personal Care',
    description: 'Everyday Essentials for You',
    detail: 'Shop daily bath, body, and personal grooming essentials in one convenient place.',
    image: '/landing/service_personal_care.png',
    icon: Sun
  },
  {
    id: 'beauty-brands',
    title: 'Beauty Brands',
    description: 'Discover Products from Top Brands',
    detail: 'Browse products directly by your favourite beauty and cosmetics brands.',
    image: '/landing/service_brands.png',
    icon: Tag
  }
];

const WHY_SALBEAU = [
  {
    title: 'Multiple Categories',
    description: 'Makeup, skincare, haircare and more.',
    icon: Layers
  },
  {
    title: 'Brand Discovery',
    description: 'Explore products from various brands.',
    icon: ShoppingBag
  },
  {
    title: 'Convenient Shopping',
    description: 'Shop anytime, anywhere on our app.',
    icon: Smartphone
  },
  {
    title: 'Easy Ordering',
    description: 'Simple and hassle-free checkout.',
    icon: Zap
  },
  {
    title: 'Customer Support',
    description: 'Get assistance for your shopping queries.',
    icon: Headphones
  }
];

const SHOPPING_STEPS = [
  {
    step: '01',
    title: 'Discover',
    description: 'Explore beauty products, categories and brands.'
  },
  {
    step: '02',
    title: 'Choose',
    description: 'Find your preferred products and add them to your cart.'
  },
  {
    step: '03',
    title: 'Shop',
    description: 'Complete your order through the available payment and checkout options.'
  }
];

const SUPPORT_FAQS = [
  {
    q: 'How do I start shopping on Salbeau?',
    a: 'Download the Salbeau mobile application, sign in with your mobile number, and browse makeup, skincare, haircare, fragrance, and personal care collections.'
  },
  {
    q: 'What categories are available on Salbeau?',
    a: 'Salbeau brings together Makeup, Skincare, Haircare, Fragrance, Personal Care, and curated Beauty Brands in one mobile platform.'
  },
  {
    q: 'How can I contact customer support for order queries?',
    a: 'You can reach our customer support team using the Contact Us form on this page, or via our official support email and helpline listed in the Contact section.'
  },
  {
    q: 'What payment options are supported in the app?',
    a: 'Available payment and checkout options (such as UPI and Cash on Delivery where enabled) are shown directly during checkout in the Salbeau mobile app.'
  }
];

export default function LandingPage() {
  const { brands = [], categories = [], generalSettings, branches = [] } = useAdmin() || {};

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeNav, setActiveNav] = useState('hero');
  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [activeAppScreen, setActiveAppScreen] = useState('home');
  const [showAllBrands, setShowAllBrands] = useState(false);
  const [brandSearchQuery, setBrandSearchQuery] = useState('');
  const [selectedBrand, setSelectedBrand] = useState(null);
  const [selectedService, setSelectedService] = useState(null);
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [activePolicyModal, setActivePolicyModal] = useState(null);
  const [seoConfig, setSeoConfig] = useState(DEFAULT_SEO_CONFIG);
  const [contactForm, setContactForm] = useState({
    name: '',
    email: '',
    phone: '',
    message: ''
  });
  const [contactSubmitting, setContactSubmitting] = useState(false);
  const [contactSubmitted, setContactSubmitted] = useState(false);
  const [contactError, setContactError] = useState('');

  const brandCarouselRef = useRef(null);

  const lp = generalSettings?.landingPage || {};
  const storeName = generalSettings?.storeName || generalSettings?.identity?.storeName || 'Salbeau';
  const supportEmail = lp.contactEmail || 'support@salbeau.example';
  const supportPhone = lp.contactPhone || '0891 356 1138';
  const hqAddress = lp.businessAddress || 'Salbeau Beauty Studio, Visakhapatnam';
  const whatsappRaw = lp.whatsappNumber || '';

  const playStoreUrl = lp.playStoreUrl !== undefined ? lp.playStoreUrl : PLAY_STORE_URL;
  const appStoreUrl = lp.appStoreUrl !== undefined ? lp.appStoreUrl : APP_STORE_URL;
  const primaryDownloadUrl = playStoreUrl || appStoreUrl;

  const heroBadge = lp.heroBadge || 'SALBEAU BEAUTY PLATFORM';
  const heroTitleLine1 = lp.heroTitleLine1 || 'Your Beauty.';
  const heroTitleLine2 = lp.heroTitleLine2 || 'Your Choice.';
  const heroTitleHighlight = lp.heroTitleHighlight || 'Your Salbeau.';
  const heroSubtitle =
    lp.heroSubtitle ||
    'Discover a world of beauty, skincare, makeup and personal care products in one convenient destination.';
  const heroImage = lp.heroImage || '/landing/hero_showcase.png';
  const aboutImage = lp.aboutImage || '/landing/about_products.png';
  const aboutDescription1 =
    lp.aboutDescription1 ||
    'Salbeau is a beauty and personal care shopping platform designed to make discovering and purchasing beauty products easier.';
  const aboutDescription2 =
    lp.aboutDescription2 ||
    'We bring together makeup, skincare, haircare, fragrance and everyday personal care products in one convenient platform.';
  const downloadPhonesImage = lp.downloadPhonesImage || '/landing/download_phones.png';
  const instagramUrl = lp.instagramUrl || 'https://www.instagram.com/themakeupstore_vizag/';
  const facebookUrl = lp.facebookUrl || 'https://www.facebook.com';
  const youtubeUrl = lp.youtubeUrl || 'https://www.youtube.com';
  const showServicesSection = lp.showServicesSection !== false;
  const showBrandsSection = lp.showBrandsSection !== false;
  const showContactSection = lp.showContactSection !== false;

  const activeBrands = useMemo(() => {
    const list = Array.isArray(brands) ? brands : [];
    return list
      .filter((b) => {
        if (!b || !b.name) return false;
        const idStr = String(b.id || '');
        if (idStr.startsWith('app_') || idStr.startsWith('salbeau_')) return false;
        if (b.isActive === false || b.is_active === false || b.active === false) return false;
        return true;
      })
      .sort((a, b) => Number(a.displayOrder ?? a.sort_order ?? 999) - Number(b.displayOrder ?? b.sort_order ?? 999));
  }, [brands]);

  const filteredAllBrands = useMemo(() => {
    const q = brandSearchQuery.trim().toLowerCase();
    if (!q) return activeBrands;
    return activeBrands.filter((b) => String(b.name || '').toLowerCase().includes(q));
  }, [activeBrands, brandSearchQuery]);

  const displayedCarouselBrands = useMemo(() => activeBrands.slice(0, 18), [activeBrands]);

  const whatsappHref = useMemo(() => {
    const digits = String(whatsappRaw || '').replace(/\D/g, '');
    if (digits.length < 10) return '';
    const normalized = digits.length === 10 ? `91${digits}` : digits;
    return `https://wa.me/${normalized}`;
  }, [whatsappRaw]);

  useEffect(() => {
    const sectionIds = ['hero', 'about', 'services', 'brands', 'why-salbeau', 'contact'];
    const handleScroll = () => {
      const scrollY = window.scrollY + 130;
      let current = 'hero';
      for (const id of sectionIds) {
        const el = document.getElementById(id);
        if (el && el.offsetTop <= scrollY) {
          current = id;
        }
      }
      setActiveNav(current);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToSection = (id) => {
    setMobileMenuOpen(false);
    setActiveNav(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const scrollBrandsCarousel = (direction) => {
    if (!brandCarouselRef.current) return;
    const offset = direction === 'left' ? -320 : 320;
    brandCarouselRef.current.scrollBy({ left: offset, behavior: 'smooth' });
  };

  const handleContactSubmit = async (e) => {
    e.preventDefault();
    const trimmedName = contactForm.name.trim();
    const trimmedEmail = contactForm.email.trim();
    const trimmedPhone = contactForm.phone.trim();
    const trimmedMessage = contactForm.message.trim();
    if (!trimmedName || !trimmedEmail || !trimmedMessage) return;

    setContactSubmitting(true);
    setContactError('');

    const payload = {
      id: `inq_${Date.now()}`,
      name: trimmedName,
      email: trimmedEmail,
      phone: trimmedPhone,
      message: trimmedMessage,
      source: 'salbeau_landing_page',
      createdAt: new Date().toISOString()
    };

    try {
      let persisted = false;

      if (supabase) {
        const { error: directErr } = await supabase.from('contact_inquiries').insert([
          {
            name: payload.name,
            email: payload.email,
            phone: payload.phone || null,
            message: payload.message,
            source: payload.source
          }
        ]);

        if (!directErr) {
          persisted = true;
        } else {
          const { data: existingRow } = await supabase
            .from('brands')
            .select('logo')
            .eq('id', 'salbeau_contact_inquiries')
            .maybeSingle();

          let existingList = [];
          if (existingRow?.logo) {
            try {
              const parsed = JSON.parse(existingRow.logo);
              if (Array.isArray(parsed)) existingList = parsed;
            } catch {
              existingList = [];
            }
          }

          const updatedList = [payload, ...existingList].slice(0, 200);
          const { error: upsertErr } = await supabase.from('brands').upsert(
            {
              id: 'salbeau_contact_inquiries',
              name: 'Salbeau Contact Inquiries Config',
              category: 'SystemConfig',
              logo: JSON.stringify(updatedList)
            },
            { onConflict: 'id' }
          );
          if (!upsertErr) {
            persisted = true;
          }
        }
      }

      try {
        const localSaved = JSON.parse(localStorage.getItem('salbeau_contact_inquiries') || '[]');
        const nextLocal = [payload, ...(Array.isArray(localSaved) ? localSaved : [])].slice(0, 50);
        localStorage.setItem('salbeau_contact_inquiries', JSON.stringify(nextLocal));
        persisted = true;
      } catch {
        // Ignore storage quota errors
      }

      if (!persisted) {
        throw new Error('Unable to submit your inquiry right now. Please email us directly.');
      }

      setContactSubmitted(true);
      setContactForm({ name: '', email: '', phone: '', message: '' });
    } catch (err) {
      setContactError(err.message || 'Could not send your message. Please try again.');
    } finally {
      setContactSubmitting(false);
    }
  };

  const policyContent = {
    faqs: {
      title: 'Frequently Asked Questions',
      body: (
        <div className="space-y-4">
          {SUPPORT_FAQS.map((faq) => (
            <div key={faq.q} className="rounded-xl border border-[#F5DCE6] bg-[#FFF8FA] p-4">
              <h4 className="text-sm font-bold text-[#1E1118]">{faq.q}</h4>
              <p className="mt-1 text-xs leading-relaxed text-[#705060]">{faq.a}</p>
            </div>
          ))}
        </div>
      )
    },
    shipping: {
      title: 'Shipping & Delivery Policy',
      body: (
        <div className="space-y-3 text-sm leading-relaxed text-[#705060]">
          <p>
            Orders placed through the Salbeau mobile application are processed by our store operations team based on product availability and delivery coverage.
          </p>
          <p>
            Applicable delivery charges and estimated timelines are calculated transparently and displayed at checkout before you confirm your order.
          </p>
          <p>
            For questions regarding an active shipment, contact <strong className="text-[#1E1118]">{supportEmail}</strong>.
          </p>
        </div>
      )
    },
    returns: {
      title: 'Return & Refund Policy',
      body: (
        <div className="space-y-3 text-sm leading-relaxed text-[#705060]">
          <p>
            Order cancellation and adjustment windows are governed by your order&apos;s current processing status inside the Salbeau mobile application.
          </p>
          <p>
            If you receive a damaged, incorrect, or incomplete item, please reach out to our customer support team with your Order ID so we can assist you promptly.
          </p>
        </div>
      )
    },
    privacy: {
      title: 'Privacy Policy',
      body: (
        <div className="space-y-3 text-sm leading-relaxed text-[#705060]">
          <p>
            {storeName} respects your privacy and collects only the contact, delivery, and order details required to operate your shopping account and fulfill orders.
          </p>
          <p>
            Information submitted through our contact form is used solely to respond to your customer support inquiry.
          </p>
        </div>
      )
    },
    terms: {
      title: 'Terms & Conditions',
      body: (
        <div className="space-y-3 text-sm leading-relaxed text-[#705060]">
          <p>
            By accessing the Salbeau website or mobile application, you agree to provide accurate account and delivery details and abide by applicable store ordering policies.
          </p>
          <p>
            Product availability, pricing, and brand assortments displayed in the mobile application are subject to current catalog updates.
          </p>
        </div>
      )
    }
  };

  const navItems = [
    { id: 'hero', label: 'Home' },
    { id: 'about', label: 'About Us' },
    { id: 'services', label: 'Our Services' },
    { id: 'brands', label: 'Brands' },
    { id: 'why-salbeau', label: 'Why Salbeau?' },
    { id: 'contact', label: 'Contact Us' }
  ];

  const heroSlides = useMemo(() => {
    const base = [
      { src: heroImage, alt: 'Salbeau beauty lifestyle and mobile app showcase' },
      { src: aboutImage, alt: 'Salbeau salon haircare, makeup and skincare editorial display' },
      { src: '/banners/hero_layer1.jpg', alt: 'Salbeau curated beauty essentials' },
      { src: '/banners/promo_layer2.jpg', alt: 'Salbeau skincare and cosmetics collection' }
    ];
    return base.filter((s) => Boolean(s.src));
  }, [heroImage, aboutImage]);

  useEffect(() => {
    if (heroPaused || heroSlides.length <= 1) return;
    const timer = setInterval(() => {
      setHeroSlideIdx((prev) => (prev + 1) % heroSlides.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [heroPaused, heroSlides.length]);

  useEffect(() => {
    let mounted = true;
    fetchSeoConfig().then((cfg) => {
      if (mounted && cfg) setSeoConfig(cfg);
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const pageMap = {
      hero: 'home',
      about: 'about',
      services: 'services',
      download: 'appDownload',
      contact: 'contact'
    };
    const pageKey = pageMap[activeNav] || 'home';
    const pageSeo = seoConfig.pages?.[pageKey] || seoConfig.pages?.home || {};
    const globalSeo = seoConfig.global || {};
    const siteUrl = (globalSeo.siteUrl || 'https://salbeau.com').replace(/\/+$/, '');

    const structuredData = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Organization',
          name: globalSeo.siteName || storeName,
          url: siteUrl,
          logo: `${siteUrl}/Logo.png`,
          sameAs: [instagramUrl, facebookUrl, youtubeUrl].filter(Boolean)
        },
        {
          '@type': 'WebSite',
          name: globalSeo.siteName || storeName,
          url: siteUrl,
          description: pageSeo.description || globalSeo.defaultDescription
        },
        {
          '@type': 'MobileApplication',
          name: `${storeName} Beauty Shopping App`,
          operatingSystem: 'ANDROID, IOS',
          applicationCategory: 'ShoppingApplication',
          url: primaryDownloadUrl || siteUrl
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            {
              '@type': 'ListItem',
              position: 1,
              name: 'Home',
              item: `${siteUrl}/`
            },
            ...(pageKey !== 'home'
              ? [
                  {
                    '@type': 'ListItem',
                    position: 2,
                    name: pageSeo.label || pageKey,
                    item: pageSeo.canonicalUrl || `${siteUrl}/${pageSeo.slug || ''}`
                  }
                ]
              : [])
          ]
        }
      ]
    };

    applyDocumentSeo({
      title: pageSeo.title || globalSeo.defaultTitle,
      description: pageSeo.description || globalSeo.defaultDescription,
      keywords: pageSeo.keywords || globalSeo.defaultKeywords,
      canonicalUrl: pageSeo.canonicalUrl || `${siteUrl}/`,
      ogImage: pageSeo.ogImage || globalSeo.defaultOgImage,
      robots: pageSeo.robots || globalSeo.defaultRobots || 'index, follow',
      twitterHandle: globalSeo.twitterHandle || '@salbeaubeauty',
      siteName: globalSeo.siteName || storeName,
      isPrivateRoute: false,
      structuredData
    });
  }, [seoConfig, activeNav, storeName, instagramUrl, facebookUrl, youtubeUrl, primaryDownloadUrl]);

  const StoreBadgeButton = ({ type, url, variant = 'dark' }) => {
    if (!url) return null;
    const isPlay = type === 'play';
    const isDark = variant === 'dark';
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={isPlay ? 'Get it on Google Play' : 'Download on the App Store'}
        className={`inline-flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all duration-200 hover:scale-[1.03] shadow-sm ${
          isDark
            ? 'bg-black text-white hover:bg-[#1E1118] border border-white/20'
            : 'bg-white text-[#1E1118] hover:bg-[#FFF1F6] border border-[#F5DCE6]'
        }`}
      >
        {isPlay ? (
          <svg className="h-6 w-6 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M3.61 1.814L13.793 12 3.61 22.186a1.75 1.75 0 0 1-.46-1.186V3c0-.46.17-.88.46-1.186z" />
            <path fill="#34A853" d="M17.207 8.586L13.793 12 3.61 1.814c.38-.36.95-.47 1.49-.16l12.107 6.932z" />
            <path fill="#FBBC05" d="M20.66 10.562c1.12.642 1.12 2.234 0 2.876l-3.453 1.976L13.793 12l3.414-3.414 3.453 1.976z" />
            <path fill="#EA4335" d="M13.793 12l3.414 3.414L5.1 22.346c-.54.31-1.11.2-1.49-.16L13.793 12z" />
          </svg>
        ) : (
          <svg className="h-6 w-6 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
          </svg>
        )}
        <div className="text-left leading-tight">
          <span className={`block text-[9px] uppercase tracking-wider ${isDark ? 'text-white/75' : 'text-[#705060]'}`}>
            {isPlay ? 'Get it on' : 'Download on the'}
          </span>
          <span className="block text-xs font-extrabold">{isPlay ? 'Google Play' : 'App Store'}</span>
        </div>
      </a>
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FFF9FB] text-[#1E1118] font-sans antialiased selection:bg-[#FCE4EC] selection:text-[#3E001F]">
      {/* ── 1. STICKY HEADER & NAVIGATION ───────────────────────────────────── */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#F5DCE6]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-4">
          <a
            href="#hero"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('hero');
            }}
            className="flex items-center gap-2.5 text-left shrink-0"
          >
            <div className="h-10 w-10 rounded-xl bg-[#FFF1F6] border border-[#F5DCE6] flex items-center justify-center p-1">
              <img src="/Logo.png" alt="Salbeau Logo" className="h-full w-full object-contain" />
            </div>
            <div className="flex flex-col">
              <span
                className="text-[32px] leading-none text-[#9E2D5B] select-none"
                style={{ fontFamily: '"Great Vibes", cursive' }}
              >
                Salbeau
              </span>
              <span className="text-[9px] uppercase tracking-[0.2em] text-[#705060] font-bold -mt-0.5">
                Beauty &amp; Personal Care
              </span>
            </div>
          </a>

          {/* Desktop Navigation with Active Underline */}
          <nav aria-label="Primary site navigation" className="hidden lg:flex items-center gap-7">
            {navItems.map((item) => {
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToSection(item.id)}
                  className={`relative py-1.5 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    isActive ? 'text-[#9E2D5B]' : 'text-[#2D1B24] hover:text-[#9E2D5B]'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span className="absolute left-0 right-0 -bottom-0.5 h-[2.5px] rounded-full bg-[#9E2D5B]" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => scrollToSection('download')}
              className="hidden sm:inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-r from-[#8E1B4B] to-[#C2185B] text-white hover:opacity-95 text-xs sm:text-sm font-bold shadow-sm transition-all cursor-pointer whitespace-nowrap"
            >
              <Smartphone size={15} />
              <span>Download App</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="lg:hidden p-2 rounded-xl border border-[#F5DCE6] text-[#1E1118] hover:bg-[#FFF5F8] cursor-pointer"
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-white border-t border-[#F5DCE6] px-4 py-4 space-y-1.5 shadow-lg">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className={`block w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer ${
                  activeNav === item.id
                    ? 'bg-[#FFF1F6] text-[#9E2D5B]'
                    : 'text-[#1E1118] hover:bg-[#FFF5F8] hover:text-[#9E2D5B]'
                }`}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => scrollToSection('download')}
              className="w-full mt-2 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-gradient-to-r from-[#8E1B4B] to-[#C2185B] text-white text-sm font-bold cursor-pointer"
            >
              <Smartphone size={16} />
              <span>Download App</span>
            </button>
          </div>
        )}
      </header>

      <main className="flex-1 flex flex-col">
        {/* ── 2. HERO SECTION ───────────────────────────────────────────────── */}
        <section
          id="hero"
          className="relative overflow-hidden bg-[radial-gradient(ellipse_at_top_right,_#FCE4EC_0%,_#FFF6FA_48%,_#FFFFFF_100%)]"
        >
          <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-10 pb-14 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            {/* Left Copy & CTAs */}
            <div className="lg:col-span-5 flex flex-col gap-5 z-10">
              <span className="inline-flex w-fit items-center gap-1.5 text-[11px] font-extrabold tracking-[0.16em] uppercase text-[#9E2D5B]">
                <Sparkles size={13} />
                <span>{heroBadge}</span>
              </span>

              <h1 className="text-4xl sm:text-5xl lg:text-[52px] lg:leading-[56px] font-extrabold tracking-[-0.025em] text-[#24121B]">
                {heroTitleLine1}
                <br />
                {heroTitleLine2}
                <br />
                <span className="text-[#B81D5B]">{heroTitleHighlight}</span>
              </h1>

              <p className="text-sm sm:text-base text-[#5E4150] leading-relaxed max-w-md">
                {heroSubtitle}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => scrollToSection('download')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-gradient-to-r from-[#8E1B4B] to-[#C2185B] text-white hover:opacity-95 text-sm font-bold shadow-md transition-all cursor-pointer"
                >
                  <Smartphone size={16} />
                  <span>Download Our App</span>
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('services')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white border border-[#E6CBD6] text-[#24121B] hover:border-[#9E2D5B] hover:text-[#9E2D5B] text-sm font-semibold transition-colors cursor-pointer"
                >
                  <span>Explore Our Collection</span>
                  <ArrowRight size={15} />
                </button>
              </div>

              {/* Active Store Badges */}
              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <StoreBadgeButton type="play" url={playStoreUrl} variant="dark" />
                <StoreBadgeButton type="appstore" url={appStoreUrl} variant="dark" />
              </div>
            </div>

            {/* Right Visual: Smooth Crossfade Hero Beauty & App Banner Carousel */}
            <div className="lg:col-span-7 relative flex items-center justify-center lg:justify-end">
              <div
                onMouseEnter={() => setHeroPaused(true)}
                onMouseLeave={() => setHeroPaused(false)}
                className="relative w-full max-w-[660px] aspect-[16/9] rounded-3xl overflow-hidden shadow-md bg-[#FCEAF1]"
              >
                {heroSlides.map((slide, idx) => {
                  const isActive = idx === heroSlideIdx;
                  return (
                    <img
                      key={`${slide.src}-${idx}`}
                      src={slide.src}
                      decoding="async"
                      fetchPriority={isActive ? 'high' : 'low'}
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = '/banners/hero_layer1.jpg';
                      }}
                      alt={slide.alt}
                      style={{
                        transition: 'opacity 800ms ease-in-out, transform 4500ms ease-out',
                        opacity: isActive ? 1 : 0,
                        transform: isActive ? 'scale(1.03)' : 'scale(1)'
                      }}
                      className="absolute inset-0 w-full h-full object-cover select-none"
                    />
                  );
                })}

                {heroSlides.length > 1 && (
                  <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/25 backdrop-blur-xs">
                    {heroSlides.map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        aria-label={`Show hero slide ${idx + 1}`}
                        onClick={() => setHeroSlideIdx(idx)}
                        className={`h-2 rounded-full transition-all cursor-pointer ${
                          idx === heroSlideIdx ? 'w-5 bg-white' : 'w-2 bg-white/60 hover:bg-white/85'
                        }`}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* ── 2B. 4-COLUMN VALUE STRIP ──────────────────────────────────────── */}
          <div className="bg-white/95 border-y border-[#F5DCE6]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 grid grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-0 lg:divide-x lg:divide-[#F5DCE6]">
              {VALUE_STRIP_ITEMS.map((item) => {
                const IconComp = item.icon;
                return (
                  <div key={item.title} className="flex items-center justify-center gap-3 px-4">
                    <div className="w-10 h-10 rounded-full bg-[#FFF1F6] border border-[#F5DCE6] flex items-center justify-center text-[#9E2D5B] shrink-0">
                      <IconComp size={18} />
                    </div>
                    <div className="leading-tight">
                      <p className="text-xs sm:text-sm font-extrabold text-[#1E1118]">{item.title}</p>
                      <p className="text-[11px] sm:text-xs text-[#705060]">{item.subtitle}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ── 3. ABOUT SALBEAU ──────────────────────────────────────────────── */}
        <section id="about" className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-14 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-5">
              <div className="rounded-3xl overflow-hidden bg-[#FCEAF1] border border-[#F5DCE6] shadow-sm">
                <img
                  src={aboutImage}
                  loading="lazy"
                  decoding="async"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = '/banners/promo_layer2.jpg';
                  }}
                  alt="Salbeau beauty and skincare essentials"
                  className="w-full h-auto object-cover block"
                />
              </div>
            </div>

            <div className="lg:col-span-7 space-y-4">
              <span className="inline-flex w-fit px-3.5 py-1 rounded-full bg-[#FCE4EC] text-[#9E2D5B] text-[10px] font-extrabold tracking-[0.14em] uppercase">
                About Us
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#24121B]">
                Beauty Meets <span className="text-[#B81D5B]">Convenience.</span>
              </h2>
              <div className="space-y-3 text-sm sm:text-base text-[#5E4150] leading-relaxed max-w-2xl">
                <p>{aboutDescription1}</p>
                <p>{aboutDescription2}</p>
              </div>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowAboutModal(true)}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-white border border-[#E6CBD6] text-[#24121B] hover:border-[#9E2D5B] hover:text-[#9E2D5B] text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  <span>Know More About Us</span>
                  <ArrowRight size={15} />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* ── 4. OUR SERVICES – EXPLORE OUR BEAUTY RANGE ────────────────────── */}
        <section id="services" className="bg-gradient-to-b from-[#FFF5F9] to-[#FFF9FB] py-14 border-y border-[#F5DCE6]/70">
          <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 space-y-9">
            <div className="text-center max-w-2xl mx-auto space-y-2">
              <span className="inline-flex w-fit px-3.5 py-1 rounded-full bg-[#FCE4EC] text-[#9E2D5B] text-[10px] font-extrabold tracking-[0.14em] uppercase">
                Our Services
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#24121B]">
                Explore Our Beauty Range
              </h2>
              <p className="text-sm text-[#705060]">
                Discover a wide selection of beauty and personal care products for your everyday needs.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
              {SERVICES.map((service) => {
                const IconComp = service.icon;
                return (
                  <article
                    key={service.id}
                    onClick={() => setSelectedService(service)}
                    className="group rounded-2xl bg-white border border-[#F5DCE6] overflow-hidden flex flex-col justify-between hover:border-[#C2185B]/60 hover:shadow-md transition-all cursor-pointer"
                  >
                    <div className="h-32 bg-[#FFF0F5] relative overflow-hidden">
                      <img
                        src={service.image}
                        loading="lazy"
                        decoding="async"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = '/Logo.png';
                        }}
                        alt={service.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute top-2.5 left-2.5 w-7 h-7 rounded-full bg-white/90 backdrop-blur-xs flex items-center justify-center text-[#9E2D5B] shadow-2xs">
                        <IconComp size={14} />
                      </div>
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-extrabold text-[#1E1118]">{service.title}</h3>
                        <p className="mt-1 text-xs text-[#705060] leading-snug">{service.description}</p>
                      </div>
                      <div className="flex justify-end">
                        <span className="w-7 h-7 rounded-full bg-[#FFF1F6] border border-[#F5DCE6] text-[#9E2D5B] group-hover:bg-[#9E2D5B] group-hover:text-white flex items-center justify-center transition-colors">
                          <ArrowRight size={13} />
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* ── 5. DOWNLOAD SALBEAU MOBILE APP BANNER ─────────────────────────── */}
        <section id="download" className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-14 pb-8">
          <div className="relative rounded-[2rem] bg-gradient-to-r from-[#8E1B4B] via-[#B81D5B] to-[#D81B60] text-white p-7 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center shadow-2xl overflow-hidden">
            {/* Subtle Ambient Highlights */}
            <div className="pointer-events-none absolute -top-20 -right-20 w-72 h-72 rounded-full bg-white/10 blur-2xl" />
            <div className="pointer-events-none absolute -bottom-24 left-1/3 w-64 h-64 rounded-full bg-pink-200/10 blur-2xl" />

            {/* Left: Exact Cropped Dual App Mockups */}
            <div className="lg:col-span-5 flex flex-col items-center justify-center z-10">
              <img
                src={downloadPhonesImage}
                loading="lazy"
                decoding="async"
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = '/mobile-screens/home_screen.svg';
                }}
                alt="Salbeau mobile application screens"
                className="w-full max-w-[300px] h-auto rounded-2xl drop-shadow-2xl select-none"
              />
            </div>

            {/* Center: Headline & Store Badges */}
            <div className="lg:col-span-5 space-y-4 z-10 text-center lg:text-left">
              <h2 className="text-3xl sm:text-4xl font-extrabold leading-tight tracking-tight">
                Beauty Shopping,
                <br />
                Now at Your Fingertips.
              </h2>
              <p className="text-sm text-pink-100/90 leading-relaxed max-w-md mx-auto lg:mx-0">
                Take your beauty shopping experience wherever you go with the Salbeau mobile application. Explore products, discover brands and manage your orders conveniently.
              </p>
              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1">
                <StoreBadgeButton type="play" url={playStoreUrl} variant="dark" />
                <StoreBadgeButton type="appstore" url={appStoreUrl} variant="dark" />
              </div>
            </div>

            {/* Right: QR Code */}
            {primaryDownloadUrl && (
              <div className="lg:col-span-2 flex flex-col items-center justify-center gap-2 z-10">
                <div className="rounded-2xl bg-white p-2.5 shadow-lg">
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(primaryDownloadUrl)}`}
                    loading="lazy"
                    decoding="async"
                    onLoad={(e) => { e.currentTarget.style.display = ''; }} onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                    alt="QR code to download Salbeau mobile app"
                    className="w-24 h-24 rounded-lg object-contain"
                  />
                </div>
                <div className="flex items-center gap-1 text-[11px] font-bold text-pink-100 text-center">
                  <QrCode size={13} />
                  <span>Scan to Download App</span>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* ── 6. WHY CHOOSE SALBEAU? ────────────────────────────────────────── */}
        <section id="why-salbeau" className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-12 space-y-8">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="inline-flex w-fit px-3.5 py-1 rounded-full bg-[#FCE4EC] text-[#9E2D5B] text-[10px] font-extrabold tracking-[0.14em] uppercase">
              Why Choose Salbeau?
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#24121B]">
              A Better Way to Shop Beauty
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {WHY_SALBEAU.map((benefit) => {
              const IconComp = benefit.icon;
              return (
                <div
                  key={benefit.title}
                  className="rounded-2xl bg-white border border-[#F5DCE6] p-5 flex items-start gap-3.5 shadow-2xs hover:border-[#C2185B]/40 transition-colors"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#FFF1F6] border border-[#F5DCE6] flex items-center justify-center text-[#9E2D5B] shrink-0">
                    <IconComp size={18} />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-[#1E1118]">{benefit.title}</h3>
                    <p className="mt-1 text-xs text-[#705060] leading-relaxed">{benefit.description}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* ── 7. DISCOVER YOUR FAVOURITE BEAUTY BRANDS ──────────────────────── */}
        <section id="brands" className="bg-white border-y border-[#F5DCE6] py-10">
          <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="lg:max-w-xs space-y-1.5 shrink-0">
                <h2 className="text-2xl sm:text-[28px] font-extrabold leading-tight text-[#24121B]">
                  Discover Your Favourite{' '}
                  <span className="text-[#B81D5B]">Beauty Brands</span>
                </h2>
                {activeBrands.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowAllBrands((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#9E2D5B] hover:underline cursor-pointer"
                  >
                    <span>{showAllBrands ? 'Back to Carousel' : `View All Brands (${activeBrands.length})`}</span>
                    <ArrowRight size={13} />
                  </button>
                )}
              </div>

              {!showAllBrands && activeBrands.length > 0 && (
                <div className="flex-1 min-w-0 relative overflow-hidden salbeau-marquee-wrapper py-2">
                  {/* Soft Edge Fade Masks */}
                  <div className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-white to-transparent z-10" />
                  <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-white to-transparent z-10" />

                  <div className="salbeau-marquee-track">
                    {[...activeBrands.slice(0, 40), ...activeBrands.slice(0, 40)].map((brand, idx) => (
                      <button
                        key={`${brand.id || brand.name}-${idx}`}
                        type="button"
                        onClick={() => setSelectedBrand(brand)}
                        className="inline-flex items-center gap-6 px-5 text-xl sm:text-2xl font-black tracking-[0.06em] uppercase text-[#24121B] hover:text-[#B81D5B] transition-colors whitespace-nowrap cursor-pointer shrink-0"
                      >
                        <span>{brand.name}</span>
                        <span className="text-[#D81B60]/45 text-base select-none" aria-hidden="true">
                          •
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeBrands.length === 0 && (
                <p className="text-sm text-[#705060]">
                  Brand directory is available inside the Salbeau mobile application.
                </p>
              )}
            </div>

            {/* Expanded All Brands View */}
            {showAllBrands && activeBrands.length > 0 && (
              <div className="space-y-4 pt-2">
                <div className="max-w-xs relative">
                  <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#705060]" />
                  <input
                    type="text"
                    value={brandSearchQuery}
                    onChange={(e) => setBrandSearchQuery(e.target.value)}
                    placeholder=""
                    className="w-full pl-9 pr-3.5 py-2 rounded-full border border-[#E6CBD6] bg-[#FFF9FB] text-xs text-[#1E1118] focus:outline-none focus:border-[#9E2D5B]"
                  />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3">
                  {filteredAllBrands.map((brand) => (
                    <button
                      key={brand.id || brand.name}
                      type="button"
                      onClick={() => setSelectedBrand(brand)}
                      className="rounded-xl bg-[#FFF9FB] border border-[#F5DCE6] p-3 flex flex-col items-center justify-center gap-2 hover:border-[#9E2D5B] hover:bg-white transition-all cursor-pointer text-center"
                    >
                      {brand.logo ? (
                        <img src={brand.logo} alt={brand.name} loading="lazy" className="h-9 w-full object-contain" />
                      ) : (
                        <div className="h-9 w-9 rounded-full bg-[#FCE4EC] flex items-center justify-center text-xs font-extrabold text-[#9E2D5B]">
                          {String(brand.name || '?').slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <span className="text-[11px] font-bold text-[#1E1118] line-clamp-1">{brand.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* ── 8. OUR SHOPPING EXPERIENCE ────────────────────────────────────── */}
        <section id="how-it-works" className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-14 space-y-7">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="inline-flex w-fit px-3.5 py-1 rounded-full bg-[#FCE4EC] text-[#9E2D5B] text-[10px] font-extrabold tracking-[0.14em] uppercase">
              Our Shopping Experience
            </span>
            <h2 className="text-3xl font-extrabold tracking-tight text-[#24121B]">
              Three Simple Steps
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {SHOPPING_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl bg-white border border-[#F5DCE6] p-6 flex flex-col gap-2.5 shadow-2xs"
              >
                <span className="text-2xl font-extrabold text-[#C2185B]">{item.step}</span>
                <h3 className="text-lg font-extrabold text-[#1E1118]">{item.title}</h3>
                <p className="text-sm text-[#705060] leading-relaxed">{item.description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── 9. CONTACT & CUSTOMER SUPPORT ─────────────────────────────────── */}
        <section id="contact" className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-14">
          <div className="rounded-3xl bg-white border border-[#F5DCE6] p-7 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 shadow-xs">
            <div className="lg:col-span-5 space-y-5">
              <span className="inline-flex w-fit px-3.5 py-1 rounded-full bg-[#FCE4EC] text-[#9E2D5B] text-[10px] font-extrabold tracking-[0.14em] uppercase">
                Contact Us
              </span>
              <h2 className="text-3xl font-extrabold text-[#24121B]">We&apos;re Here to Help.</h2>
              <p className="text-sm text-[#705060] leading-relaxed">
                Have a question about shopping on Salbeau, brand availability, or your account? Reach out to our customer support team.
              </p>

              <div className="space-y-3 pt-1 text-sm text-[#1E1118]">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#FFF1F6] flex items-center justify-center text-[#9E2D5B] shrink-0">
                    <Mail size={16} />
                  </div>
                  <a href={`mailto:${supportEmail}`} className="font-semibold hover:text-[#9E2D5B] transition-colors">
                    {supportEmail}
                  </a>
                </div>

                {supportPhone && (
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#FFF1F6] flex items-center justify-center text-[#9E2D5B] shrink-0">
                      <Phone size={16} />
                    </div>
                    <a href={`tel:${supportPhone}`} className="font-semibold hover:text-[#9E2D5B] transition-colors">
                      {supportPhone}
                    </a>
                  </div>
                )}

                {hqAddress && (
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#FFF1F6] flex items-center justify-center text-[#9E2D5B] shrink-0">
                      <MapPin size={16} />
                    </div>
                    <span className="pt-1.5 text-[#5E4150]">{hqAddress}</span>
                  </div>
                )}

                <div className="rounded-2xl overflow-hidden border border-[#F5DCE6] mt-2">
                  <iframe
                    src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3800.5500649403925!2d83.30886547495545!3d17.71870268322616!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3a394315a5b8f7f1%3A0xb451512c0538b1f6!2sThe%20Makeup%20Store%20%E2%80%93%20Cosmetics%2C%20Skincare%2C%20Beauty%20%26%20More!5e0!3m2!1sen!2sin!4v1797662775876!5m2!1sen!2sin"
                    title="The Makeup Store Location"
                    width="100%"
                    height="200"
                    style={{ border: 0 }}
                    allowFullScreen
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                  />
                </div>
              </div>

              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-xs font-bold hover:bg-[#D1FAE5] transition-colors"
                >
                  <MessageCircle size={15} />
                  <span>WhatsApp Support</span>
                </a>
              )}
            </div>

            <div className="lg:col-span-7">
              {contactSubmitted ? (
                <div className="h-full rounded-2xl bg-[#FFF8FA] border border-[#F5DCE6] p-8 flex flex-col items-center justify-center text-center gap-3">
                  <CheckCircle2 size={36} className="text-[#2A6A3E]" />
                  <h3 className="text-lg font-bold text-[#1E1118]">Message Received</h3>
                  <p className="text-sm text-[#705060] max-w-md">
                    Thank you for contacting Salbeau. Our customer support team has received your inquiry and will respond shortly.
                  </p>
                  <button
                    type="button"
                    onClick={() => setContactSubmitted(false)}
                    className="mt-2 text-xs font-bold text-[#9E2D5B] hover:underline cursor-pointer"
                  >
                    Send another inquiry
                  </button>
                </div>
              ) : (
                <form onSubmit={handleContactSubmit} className="space-y-4">
                  {contactError && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                      {contactError}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <input
                      type="text"
                      required
                      aria-label="Your Name"
                      placeholder=""
                      value={contactForm.name}
                      onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                      className="w-full px-4 py-3 rounded-xl border border-[#E6CBD6] bg-white text-sm text-[#1E1118] placeholder-[#705060]/70 focus:outline-none focus:border-[#9E2D5B]"
                    />
                    <input
                      type="email"
                      required
                      aria-label="Email Address"
                      placeholder=""
                      value={contactForm.email}
                      onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                      className="w-full px-4 py-3 rounded-xl border border-[#E6CBD6] bg-white text-sm text-[#1E1118] placeholder-[#705060]/70 focus:outline-none focus:border-[#9E2D5B]"
                    />
                  </div>
                  <input
                    type="tel"
                    aria-label="Phone Number"
                    placeholder=""
                    value={contactForm.phone}
                    onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl border border-[#E6CBD6] bg-white text-sm text-[#1E1118] placeholder-[#705060]/70 focus:outline-none focus:border-[#9E2D5B]"
                  />
                  <textarea
                    rows={4}
                    required
                    aria-label="Your Message"
                    placeholder=""
                    value={contactForm.message}
                    onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl border border-[#E6CBD6] bg-white text-sm text-[#1E1118] placeholder-[#705060]/70 focus:outline-none focus:border-[#9E2D5B]"
                  />
                  <button
                    type="submit"
                    disabled={contactSubmitting}
                    className="inline-flex items-center gap-2 px-7 py-3 rounded-full bg-gradient-to-r from-[#8E1B4B] to-[#C2185B] text-white hover:opacity-95 text-sm font-bold transition-all cursor-pointer disabled:opacity-60"
                  >
                    <Send size={15} />
                    <span>{contactSubmitting ? 'Sending...' : 'Send Inquiry'}</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* ── 10. DEEP BURGUNDY FOOTER ────────────────────────────────────────── */}
      <footer className="bg-[#6B1438] text-white pt-12 pb-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-8">
            <div className="space-y-3">
              <div className="flex flex-col">
                <span
                  className="text-4xl leading-none text-white"
                  style={{ fontFamily: '"Great Vibes", cursive' }}
                >
                  Salbeau
                </span>
                <span className="text-[9px] uppercase tracking-[0.22em] text-pink-200 font-bold">
                  Beauty &amp; Personal Care
                </span>
              </div>
              <p className="text-xs text-pink-100/80 leading-relaxed">
                Your trusted destination for beauty, skincare, makeup and personal care products.
              </p>
            </div>

            {/* Company */}
            <div className="space-y-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">Company</h3>
              <ul className="space-y-2 text-xs text-pink-100/85">
                <li>
                  <button type="button" onClick={() => scrollToSection('about')} className="hover:text-white cursor-pointer">
                    About Us
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => scrollToSection('services')} className="hover:text-white cursor-pointer">
                    Our Services
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => scrollToSection('brands')} className="hover:text-white cursor-pointer">
                    Brands
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => scrollToSection('why-salbeau')} className="hover:text-white cursor-pointer">
                    Why Salbeau?
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => scrollToSection('contact')} className="hover:text-white cursor-pointer">
                    Contact Us
                  </button>
                </li>
              </ul>
            </div>

            {/* Customer Support */}
            <div className="space-y-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">Customer Support</h3>
              <ul className="space-y-2 text-xs text-pink-100/85">
                <li>
                  <button type="button" onClick={() => setActivePolicyModal('faqs')} className="hover:text-white cursor-pointer">
                    FAQs
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => setActivePolicyModal('shipping')} className="hover:text-white cursor-pointer">
                    Shipping Policy
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => setActivePolicyModal('returns')} className="hover:text-white cursor-pointer">
                    Return &amp; Refund Policy
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => setActivePolicyModal('privacy')} className="hover:text-white cursor-pointer">
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => setActivePolicyModal('terms')} className="hover:text-white cursor-pointer">
                    Terms &amp; Conditions
                  </button>
                </li>
              </ul>
            </div>

            {/* Get the App */}
            <div className="space-y-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">Get the App</h3>
              <div className="flex flex-col items-start gap-2.5">
                <StoreBadgeButton type="play" url={playStoreUrl} variant="dark" />
                <StoreBadgeButton type="appstore" url={appStoreUrl} variant="dark" />
              </div>
            </div>

            {/* Stay Connected */}
            <div className="space-y-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">Stay Connected</h3>
              <div className="flex items-center gap-2.5">
                <a
                  href={instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Salbeau on Instagram"
                  className="w-9 h-9 rounded-full bg-white/15 border border-white/20 flex items-center justify-center hover:bg-white hover:text-[#6B1438] transition-colors"
                >
                  <Instagram size={16} />
                </a>
                <a
                  href={facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Salbeau on Facebook"
                  className="w-9 h-9 rounded-full bg-white/15 border border-white/20 flex items-center justify-center hover:bg-white hover:text-[#6B1438] transition-colors"
                >
                  <Facebook size={16} />
                </a>
                <a
                  href={youtubeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Salbeau on YouTube"
                  className="w-9 h-9 rounded-full bg-white/15 border border-white/20 flex items-center justify-center hover:bg-white hover:text-[#6B1438] transition-colors"
                >
                  <Youtube size={16} />
                </a>
                {whatsappHref && (
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Salbeau on WhatsApp"
                    className="w-9 h-9 rounded-full bg-white/15 border border-white/20 flex items-center justify-center hover:bg-white hover:text-[#6B1438] transition-colors"
                  >
                    <MessageCircle size={16} />
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-pink-100/75">
            <span>© {new Date().getFullYear()} {storeName}. All rights reserved.</span>
            <span>
              {supportEmail}
              {supportPhone ? ` · ${supportPhone}` : ''}
            </span>
          </div>
        </div>
      </footer>

      {/* ── ABOUT US MODAL ──────────────────────────────────────────────────── */}
      {showAboutModal && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex justify-end"
          onClick={() => setShowAboutModal(false)}
        >
          <div
 className="w-full max-w-lg rounded-none bg-white h-full overflow-y-auto border-l border-[#F5DCE6] p-6 sm:p-7 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#F5DCE6] pb-3">
              <h3 className="text-lg font-extrabold text-[#1E1118]">About {storeName}</h3>
              <button
                type="button"
                onClick={() => setShowAboutModal(false)}
                aria-label="Close about modal"
                className="p-1.5 rounded-lg text-[#705060] hover:bg-[#FFF5F8] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div className="space-y-3 text-sm text-[#5E4150] leading-relaxed">
              <p className="font-bold text-[#9E2D5B]">
                Salbeau – Where Salon Meets Beauty.
              </p>
              <p>
                Salbeau is a dedicated salon and beauty ordering platform, created to make shopping for salon and beauty essentials simpler, easier and more convenient. The name <em>Salbeau</em> is derived from <strong>Salon</strong> and <strong>Beauty</strong>.
              </p>
              <p>
                An initiative of <strong>The Makeup Store</strong> (established in 2012 in Visakhapatnam), Salbeau brings together professional salon products, makeup essentials, skincare, haircare, fragrance and personal care products in one convenient platform.
              </p>
              <p>
                Our goal is to provide customers with a simple, convenient and enjoyable shopping experience through our website and mobile application, with flexible payment options including Cash on Delivery (COD) and UPI payments.
              </p>
            </div>
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setShowAboutModal(false);
                  scrollToSection('download');
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#9E2D5B] text-white text-xs font-bold hover:bg-[#C2185B] cursor-pointer"
              >
                <Smartphone size={14} />
                <span>Get the Mobile App</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── SERVICE DETAIL MODAL ────────────────────────────────────────────── */}
      {selectedService && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex justify-end"
          onClick={() => setSelectedService(null)}
        >
          <div
 className="w-full max-w-md rounded-none bg-white h-full overflow-y-auto border-l border-[#F5DCE6] p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#9E2D5B]">
                  Salbeau Collection
                </span>
                <h3 className="text-xl font-extrabold text-[#1E1118]">{selectedService.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedService(null)}
                aria-label="Close service details"
                className="p-1.5 rounded-lg text-[#705060] hover:bg-[#FFF5F8] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <p className="text-sm text-[#5E4150] leading-relaxed">{selectedService.detail}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedService(null);
                  scrollToSection('brands');
                }}
                className="px-4 py-2 rounded-full bg-[#FFF1F6] text-[#9E2D5B] text-xs font-bold hover:bg-[#FCE4EC] cursor-pointer"
              >
                Explore Brands
              </button>
              {playStoreUrl && (
                <a
                  href={playStoreUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#9E2D5B] text-white text-xs font-bold hover:bg-[#C2185B]"
                >
                  <Smartphone size={14} />
                  <span>Shop in App</span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── BRAND DETAIL MODAL ──────────────────────────────────────────────── */}
      {selectedBrand && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex justify-end"
          onClick={() => setSelectedBrand(null)}
        >
          <div
 className="w-full max-w-md rounded-none bg-white h-full overflow-y-auto border-l border-[#F5DCE6] p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                {selectedBrand.logo ? (
                  <img
                    src={selectedBrand.logo}
                    alt={selectedBrand.name}
                    className="w-12 h-12 rounded-xl object-contain border border-[#F5DCE6] p-1"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-[#FFF1F6] flex items-center justify-center text-sm font-extrabold text-[#9E2D5B]">
                    {String(selectedBrand.name || '?').slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div>
                  <h3 className="text-lg font-bold text-[#1E1118]">{selectedBrand.name}</h3>
                  {Array.isArray(selectedBrand.categories) && selectedBrand.categories.length > 0 && (
                    <p className="text-xs text-[#705060]">{selectedBrand.categories.join(' · ')}</p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBrand(null)}
                aria-label="Close brand details"
                className="p-1.5 rounded-lg text-[#705060] hover:bg-[#FFF5F8] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-sm text-[#5E4150] leading-relaxed">
              Explore {selectedBrand.name} products and collections inside the Salbeau mobile application.
            </p>

            <div className="flex flex-wrap gap-2 pt-2">
              {playStoreUrl && (
                <a
                  href={playStoreUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#9E2D5B] text-white text-xs font-bold hover:bg-[#C2185B]"
                >
                  <Smartphone size={15} />
                  <span>Open in Salbeau App</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => setSelectedBrand(null)}
                className="px-4 py-2.5 rounded-full border border-[#D8C0CA] text-xs font-semibold text-[#1E1118] hover:bg-[#FFF8FA] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── POLICY / FAQ MODAL ──────────────────────────────────────────────── */}
      {activePolicyModal && policyContent[activePolicyModal] && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex justify-end"
          onClick={() => setActivePolicyModal(null)}
        >
          <div
 className="w-full max-w-lg rounded-none bg-white border-l border-[#F5DCE6] p-6 sm:p-7 space-y-4 shadow-2xl h-full overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 border-b border-[#F5DCE6] pb-3">
              <h3 className="text-lg font-extrabold text-[#1E1118]">
                {policyContent[activePolicyModal].title}
              </h3>
              <button
                type="button"
                onClick={() => setActivePolicyModal(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-[#705060] hover:bg-[#FFF5F8] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            {policyContent[activePolicyModal].body}
          </div>
        </div>
      )}
    </div>
  );
}
