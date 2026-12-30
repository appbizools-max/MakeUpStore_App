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
  Clock,
  AlertCircle,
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
  process.env.NEXT_PUBLIC_PLAY_STORE_URL ||
  'https://play.google.com/store/apps/details?id=com.Salbeau';
const APP_STORE_URL = process.env.NEXT_PUBLIC_APP_STORE_URL || '';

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
    id: 'skin-care',
    title: 'Skin Care',
    description: 'Cleanse, Treat & Nourish',
    detail: 'Explore cleansers, serums, moisturizers, and sun protection tailored to different skin routines.',
    image: '/landing/category_skincare.jpg',
    icon: Droplets
  },
  {
    id: 'hair-care',
    title: 'Hair Care',
    description: 'Care, Repair & Style',
    detail: 'Browse shampoos, conditioners, oils, masks, and styling essentials for healthy hair.',
    image: '/landing/category_haircare.jpg',
    icon: Scissors
  },
  {
    id: 'cosmetic',
    title: 'Cosmetic',
    description: 'Face, Eyes, Lips & More',
    detail: 'Discover lipsticks, foundations, eye palettes, and everyday cosmetic essentials across trusted brands.',
    image: '/landing/category_cosmetics.jpg',
    icon: Palette
  },
  {
    id: 'grooming-shaving',
    title: 'Grooming & Shaving',
    description: 'Razors, Trimmers & Care',
    detail: 'Shop daily grooming, shaving creams, razors, and personal care tools for everyday freshness.',
    image: '/landing/category_grooming_shaving.jpg',
    icon: Zap
  },
  {
    id: 'home-household',
    title: 'Home & Household',
    description: 'Daily Home Essentials',
    detail: 'Find everyday home care, household utilities, and essential family supplies in one place.',
    image: '/landing/category_home_household.jpg',
    icon: Package
  },
  {
    id: 'personal-hygiene',
    title: 'Personal Hygiene',
    description: 'Cleanliness & Daily Care',
    detail: 'Browse oral care, deodorants, sanitizers, and daily personal hygiene essentials.',
    image: '/landing/category_personal_hygiene.jpg',
    icon: CheckCircle2
  },
  {
    id: 'beauty-personal-care',
    title: 'Beauty & Personal Care',
    description: 'Fragrance, Salon & Styling',
    detail: 'Explore perfumes, mists, salon essentials, and complete beauty care collections.',
    image: '/landing/category_beauty_personal_care.jpg',
    icon: Sparkles
  },
  {
    id: 'body-care-bath',
    title: 'Body Care & Bath',
    description: 'Lotions, Washes & Scrubs',
    detail: 'Nourish your skin with body washes, lotions, scrubs, and refreshing bath essentials.',
    image: '/landing/category_body_care_bath.jpg',
    icon: Sun
  },
  {
    id: 'health-wellness',
    title: 'Health & Wellness',
    description: 'Vitality & Everyday Care',
    detail: 'Discover daily health, wellness, and self-care essentials for a balanced lifestyle.',
    image: '/landing/category_health_wellness.jpg',
    icon: Award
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
  const adminCtx = useAdmin() || {};
  const [publicBrands, setPublicBrands] = useState([]);
  const [publicSettings, setPublicSettings] = useState(null);

  useEffect(() => {
    if (Array.isArray(adminCtx.brands) && adminCtx.brands.length > 0) return;
    let mounted = true;
    fetch('/api/catalog?limit=1', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!mounted || !data) return;
        if (Array.isArray(data.brands)) setPublicBrands(data.brands);
        if (data.storeSettings) setPublicSettings(data.storeSettings);
      })
      .catch(() => { });
    return () => {
      mounted = false;
    };
  }, [adminCtx.brands]);

  const brands = (Array.isArray(adminCtx.brands) && adminCtx.brands.length > 0) ? adminCtx.brands : publicBrands;
  const categories = adminCtx.categories || [];
  const generalSettings = adminCtx.generalSettings || publicSettings;
  const branches = adminCtx.branches || [];

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [activeNav, setActiveNav] = useState('hero');
  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const touchStartXRef = useRef(null);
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
    subject: 'General Inquiry',
    message: ''
  });
  const [contactFieldErrors, setContactFieldErrors] = useState({});
  const [contactSubmitting, setContactSubmitting] = useState(false);
  const [contactSubmitted, setContactSubmitted] = useState(false);
  const [contactError, setContactError] = useState('');

  const brandCarouselRef = useRef(null);

  const lp = generalSettings?.landingPage || {};
  const storeName = generalSettings?.storeName || generalSettings?.identity?.storeName || 'Salbeau';
  const supportEmail = lp.contactEmail || 'support@salbeau.example';
  const supportPhone = lp.contactPhone || '0891 356 1138';
  const hqAddress = lp.businessAddress || 'Salbeau Beauty Studio, Visakhapatnam';
  const workingHours = lp.workingHours || generalSettings?.workingHours || generalSettings?.storeHours || '';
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
  const aboutImage = '/landing/about_products.jpg';
  const aboutDescription1 =
    lp.aboutDescription1 ||
    'Salbeau is a beauty and personal care shopping platform designed to make discovering and purchasing beauty products easier.';
  const aboutDescription2 =
    lp.aboutDescription2 ||
    'We bring together makeup, skincare, haircare, fragrance and everyday personal care products in one convenient platform.';
  const downloadPhonesImage = '/landing/download_phones.jpg';
  const instagramUrl = lp.instagramUrl || 'https://www.instagram.com/themakeupstore_vizag/';
  const facebookUrl = lp.facebookUrl || 'https://www.facebook.com';
  const youtubeUrl = lp.youtubeUrl || 'https://www.youtube.com';
  const showServicesSection = lp.showServicesSection !== false;
  const showBrandsSection = lp.showBrandsSection !== false;
  const showContactSection = lp.showContactSection !== false;

  const activeBrands = useMemo(() => {
    const list = Array.isArray(brands) ? brands : [];
    const seenIds = new Set();
    const seenNames = new Set();
    const unique = [];

    for (const b of list) {
      if (!b || !b.name) continue;
      const idStr = String(b.id || '').trim();
      const normName = String(b.name || '').trim().toLowerCase();
      if (!normName) continue;
      if (idStr.startsWith('app_') || idStr.startsWith('salbeau_')) continue;
      if (
        b.enabled === false ||
        b.isActive === false ||
        b.is_active === false ||
        b.active === false
      ) {
        continue;
      }
      if ((idStr && seenIds.has(idStr)) || seenNames.has(normName)) continue;
      if (idStr) seenIds.add(idStr);
      seenNames.add(normName);
      unique.push(b);
    }

    return unique.sort(
      (a, b) =>
        Number(a.top_brand_order ?? a.displayOrder ?? a.sort_order ?? 999) -
        Number(b.top_brand_order ?? b.displayOrder ?? b.sort_order ?? 999)
    );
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
      setIsScrolled(window.scrollY > 40);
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
    const trimmedSubject = (contactForm.subject || 'General Inquiry').trim();
    const trimmedMessage = contactForm.message.trim();

    const fieldErrors = {};
    if (!trimmedName || trimmedName.length < 2) {
      fieldErrors.name = 'Please enter your full name.';
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      fieldErrors.email = 'Please enter a valid email address.';
    }
    if (trimmedPhone && trimmedPhone.replace(/\D/g, '').length < 7) {
      fieldErrors.phone = 'Please enter a valid phone number.';
    }
    if (!trimmedSubject) {
      fieldErrors.subject = 'Please select a subject.';
    }
    if (!trimmedMessage || trimmedMessage.length < 10) {
      fieldErrors.message = 'Please enter a message (at least 10 characters).';
    }

    if (Object.keys(fieldErrors).length > 0) {
      setContactFieldErrors(fieldErrors);
      return;
    }

    setContactFieldErrors({});
    setContactSubmitting(true);
    setContactError('');

    const formattedMessage = trimmedSubject
      ? `[Subject: ${trimmedSubject}]\n${trimmedMessage}`
      : trimmedMessage;

    const payload = {
      id: `inq_${Date.now()}`,
      name: trimmedName,
      email: trimmedEmail,
      phone: trimmedPhone,
      subject: trimmedSubject,
      message: formattedMessage,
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
      setContactFieldErrors({});
      setContactForm({ name: '', email: '', phone: '', subject: 'General Inquiry', message: '' });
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
    return [
      { src: '/banners/hero_makeup.jpg', alt: 'Salbeau Makeup & Luxury Cosmetics' },
      { src: '/banners/hero_skincare.jpg', alt: 'Salbeau Skincare & Hydration Essentials' },
      { src: '/banners/hero_haircare.jpg', alt: 'Salbeau Haircare & Repair Collection' },
      { src: '/banners/hero_fragrance.jpg', alt: 'Salbeau Luxury Fragrances' }
    ];
  }, []);

  useEffect(() => {
    if (heroPaused || heroSlides.length <= 1) return;
    const timer = setInterval(() => {
      setHeroSlideIdx((prev) => (prev + 1) % heroSlides.length);
    }, 5000);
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

  const StoreBadgeButton = ({ type, url, variant = 'dark', onFallbackClick }) => {
    const isPlay = type === 'play';
    const isDark = variant === 'dark';
    const hasExternal = Boolean(url && String(url).trim());
    const commonClass = `inline-flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all duration-200 hover:scale-[1.03] shadow-sm cursor-pointer ${isDark
        ? 'bg-black text-white hover:bg-[#1E1118] border border-white/20'
        : 'bg-white text-[#1E1118] hover:bg-[#FFF1F6] border border-[#F5DCE6]'
      }`;
    const inner = (
      <>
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
      </>
    );

    if (!hasExternal) {
      return (
        <button
          type="button"
          onClick={onFallbackClick || (() => scrollToSection('download'))}
          aria-label={isPlay ? 'Get it on Google Play' : 'Download on the App Store'}
          className={commonClass}
        >
          {inner}
        </button>
      );
    }

    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={isPlay ? 'Get it on Google Play' : 'Download on the App Store'}
        className={commonClass}
      >
        {inner}
      </a>
    );
  };

  return (
    <div className="min-h-screen w-full overflow-x-hidden flex flex-col bg-white text-black font-sans antialiased selection:bg-[#FCE4EC] selection:text-[#D81B60]">
      {/* ── 1. TRANSPARENT-TO-WHITE HEADER & NAVIGATION ────────────────────── */}
      <header
        className={`fixed top-0 left-0 right-0 z-50 w-full transition-all duration-300 ${isScrolled
            ? 'bg-white/95 backdrop-blur-md border-b border-[#F3DCE2] shadow-xs'
            : 'bg-[#6E183D]/95 sm:bg-transparent border-b border-transparent'
          }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-4">
          <a
            href="#hero"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('hero');
            }}
            className="flex items-center shrink-0 transition-transform duration-200 hover:scale-[1.02]"
          >
            <img src="/Logo.png" alt="Salbeau Beauty & Lifestyle Shop" className="h-11 sm:h-12 w-auto object-contain" />
          </a>

          {/* Desktop Navigation with Subtle Hover Underline */}
          <nav aria-label="Primary site navigation" className="hidden lg:flex items-center gap-8">
            {navItems.map((item) => {
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToSection(item.id)}
                  className={`group relative py-2 text-sm font-semibold tracking-tight transition-colors duration-200 cursor-pointer whitespace-nowrap ${isScrolled
                      ? (isActive ? 'text-[#D81B60]' : 'text-[#9E2D5B] hover:text-[#D81B60]')
                      : (isActive ? 'text-white' : 'text-white/90 hover:text-white')
                    }`}
                >
                  {item.label}
                  <span
                    className={`absolute left-0 right-0 -bottom-0.5 h-[2px] rounded-full transition-transform duration-200 origin-left ${isScrolled ? 'bg-[#D81B60]' : 'bg-white'
                      } ${isActive ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100'
                      }`}
                  />
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5 lg:hidden">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="lg:hidden p-2 rounded-xl border border-[#F3DCE2] text-[#242124] hover:bg-[#FFF7F8] transition-colors cursor-pointer"
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-white border-t border-[#F3DCE2] px-4 py-4 space-y-1.5 shadow-lg">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className={`block w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${activeNav === item.id
                    ? 'bg-[#FFF7F8] text-[#7A0A10]'
                    : 'text-[#242124] hover:bg-[#FFF7F8] hover:text-[#B5121B]'
                  }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </header>

      <main className="flex-1 flex flex-col">
        {/* ── 2. HERO BANNER SLIDER (Full-Width, Uncropped object-contain) ──── */}
        <section id="hero" className="relative w-full bg-white pt-[64px] sm:pt-0 overflow-x-hidden">
          <div
            onMouseEnter={() => setHeroPaused(true)}
            onMouseLeave={() => setHeroPaused(false)}
            onTouchStart={(e) => {
              setHeroPaused(true);
              touchStartXRef.current = e.touches?.[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              const startX = touchStartXRef.current;
              const endX = e.changedTouches?.[0]?.clientX ?? null;
              if (startX !== null && endX !== null) {
                const diff = startX - endX;
                if (Math.abs(diff) > 40) {
                  setHeroSlideIdx((prev) =>
                    diff > 0
                      ? (prev + 1) % heroSlides.length
                      : (prev - 1 + heroSlides.length) % heroSlides.length
                  );
                }
              }
              touchStartXRef.current = null;
              setHeroPaused(false);
            }}
            onClick={() => scrollToSection('download')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') scrollToSection('download');
            }}
            aria-label="Salbeau Promotional Banner Slider — Click to download the mobile app"
            className="relative w-full aspect-[2/1] overflow-hidden bg-white cursor-pointer group"
          >
            {heroSlides.map((slide, idx) => {
              const isActive = idx === heroSlideIdx;
              return (
                <img
                  key={`${slide.src}-${idx}`}
                  src={slide.src}
                  loading={idx === 0 ? 'eager' : 'lazy'}
                  decoding="async"
                  fetchPriority={idx === 0 ? 'high' : 'low'}
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.style.display = 'none';
                  }}
                  alt={slide.alt}
                  style={{
                    transition: 'opacity 700ms ease-in-out',
                    opacity: isActive ? 1 : 0,
                  }}
                  className={`absolute inset-0 w-full h-full object-contain object-center select-none ${isActive ? 'z-10' : 'z-0 pointer-events-none'}`}
                />
              );
            })}

            {/* Left & Right Navigation Arrows */}
            {heroSlides.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous banner"
                  onClick={(e) => {
                    e.stopPropagation();
                    setHeroSlideIdx((prev) => (prev - 1 + heroSlides.length) % heroSlides.length);
                  }}
                  className="absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 z-20 w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-white/90 hover:bg-white text-[#7A0A10] border border-[#F3DCE2] shadow-md flex items-center justify-center transition-all duration-200 hover:scale-105 cursor-pointer"
                >
                  <ChevronLeft size={20} />
                </button>
                <button
                  type="button"
                  aria-label="Next banner"
                  onClick={(e) => {
                    e.stopPropagation();
                    setHeroSlideIdx((prev) => (prev + 1) % heroSlides.length);
                  }}
                  className="absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 z-20 w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-white/90 hover:bg-white text-[#7A0A10] border border-[#F3DCE2] shadow-md flex items-center justify-center transition-all duration-200 hover:scale-105 cursor-pointer"
                >
                  <ChevronRight size={20} />
                </button>

                {/* Bottom-Center Slider Indicators */}
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/85 backdrop-blur-xs border border-[#F3DCE2] shadow-xs"
                >
                  {heroSlides.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      aria-label={`Show hero slide ${idx + 1}`}
                      onClick={() => setHeroSlideIdx(idx)}
                      className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${idx === heroSlideIdx
                          ? 'w-6 bg-[#D81B60]'
                          : 'w-2 bg-[#E84A83]/40 hover:bg-[#D81B60]/70'
                        }`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        </section>

        {/* ── 2B. ELEGANT APP DOWNLOAD BAR (Separate Clean White Section) ────── */}
        <section className="w-full bg-white border-y border-[#F3DCE2] py-6 sm:py-8">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-center gap-3.5 sm:gap-5">
            <button
              type="button"
              onClick={() => scrollToSection('download')}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#D81B60] hover:bg-[#AD1457] text-white text-sm font-bold shadow-sm transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
            >
              <Smartphone size={16} />
              <span>Download Our App</span>
            </button>

            <StoreBadgeButton type="play" url={playStoreUrl} variant="dark" />
            <StoreBadgeButton type="appstore" url={appStoreUrl} variant="dark" onFallbackClick={() => scrollToSection('download')} />

            <button
              type="button"
              onClick={() => scrollToSection('download')}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white border border-gray-200 text-black hover:border-[#D81B60] hover:text-[#D81B60] text-sm font-semibold transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
            >
              <span>Explore Our Collection</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </section>

        {/* ── 2C. WHY SHOP WITH SALBEAU? (4 Premium Feature Cards) ───────────── */}
        <section className="w-full bg-white py-8 sm:py-10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {VALUE_STRIP_ITEMS.map((item) => {
              const IconComp = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl bg-white border border-gray-200 p-5 flex items-center gap-4 shadow-xs hover:shadow-md hover:border-[#D81B60]/50 hover:-translate-y-0.5 transition-all duration-200"
                >
                  <div className="w-11 h-11 rounded-xl bg-white border border-pink-200 flex items-center justify-center text-[#D81B60] shrink-0">
                    <IconComp size={20} />
                  </div>
                  <div className="leading-snug">
                    <p className="text-sm font-extrabold text-black">{item.title}</p>
                    <p className="text-xs text-black/75 mt-0.5">{item.subtitle}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* ── 3. ABOUT SALBEAU ──────────────────────────────────────────────── */}
        <section id="about" className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-14 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-3xl overflow-hidden bg-[#FCEAF1] border border-[#F5DCE6] shadow-sm">
                <img
                  src={aboutImage}
                  loading="lazy"
                  decoding="async"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.style.display = 'none';
                  }}
                  alt="Salbeau beauty and skincare essentials"
                  className="w-full h-auto object-cover block"
                />
              </div>

              {/* Heritage & Scale KPI Strip */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-2xl bg-white border border-[#F5DCE6] p-3 text-center shadow-2xs">
                  <div className="text-lg sm:text-xl font-black text-[#9E2D5B]">400+</div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#705060]">Brands</div>
                </div>
                <div className="rounded-2xl bg-white border border-[#F5DCE6] p-3 text-center shadow-2xs">
                  <div className="text-lg sm:text-xl font-black text-[#9E2D5B]">20,000+</div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#705060]">Products</div>
                </div>
                <div className="rounded-2xl bg-white border border-[#F5DCE6] p-3 text-center shadow-2xs">
                  <div className="text-lg sm:text-xl font-black text-[#9E2D5B]">Est. 2012</div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#705060]">Visakhapatnam</div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex w-fit px-3.5 py-1 rounded-full bg-[#FCE4EC] text-[#9E2D5B] text-[10px] font-extrabold tracking-[0.14em] uppercase">
                  About Salbeau
                </span>
                <span className="inline-flex w-fit px-3 py-1 rounded-full bg-white border border-[#F5DCE6] text-[#705060] text-[10px] font-bold">
                  India&apos;s Dedicated Salon &amp; Beauty Order-Based App
                </span>
              </div>

              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#24121B]">
                Salbeau – <span className="text-[#B81D5B]">Where Salon Meets Beauty.</span>
              </h2>

              <p className="text-xs sm:text-sm font-bold text-[#9E2D5B]">
                400+ Brands. 20,000+ Products. One Convenient Ordering Platform.
              </p>

              <div className="space-y-3 text-sm sm:text-[15px] text-[#5E4150] leading-relaxed max-w-2xl">
                <p>
                  Salbeau is a dedicated salon and beauty ordering platform, created to make shopping for salon and beauty essentials simpler, easier and more convenient. Derived from <strong>Salon</strong> and <strong>Beauty</strong>, Salbeau brings the entire world of professional salon and beauty products together on one platform.
                </p>
                <p>
                  An initiative of <strong>The Makeup Store</strong>, one of Visakhapatnam&apos;s renowned cosmetic retail destinations established in 2012, Salbeau operates on a pure order-based model—serving <strong>salon owners, professional makeup artists, beauticians, and individual customers</strong> with direct doorstep delivery and flexible <strong>Cash on Delivery (COD) &amp; UPI</strong> payments.
                </p>
              </div>

              <div className="rounded-2xl bg-[#FFF5F9] border border-[#F5DCE6] p-4 max-w-2xl">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#9E2D5B] mb-1">
                  Our Commitment
                </h3>
                <p className="text-xs sm:text-sm text-[#5E4150] leading-relaxed">
                  At Salbeau, we believe sourcing salon and beauty essentials should never be complicated—bringing choice, convenience, and accessibility together as your complete salon &amp; beauty ordering destination.
                </p>
                <p className="mt-2 text-[11px] font-bold text-[#705060]">
                  Powered by The Makeup Store &bull; Established in 2012 &bull; Visakhapatnam
                </p>
              </div>

              <div className="pt-1 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowAboutModal(true)}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-white border border-[#E6CBD6] text-[#24121B] hover:border-[#9E2D5B] hover:text-[#9E2D5B] text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  <span>Read Full Story</span>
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

            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5">
              {SERVICES.map((service) => {
                const IconComp = service.icon;
                return (
                  <article
                    key={service.id}
                    onClick={() => setSelectedService(service)}
                    className="group rounded-2xl bg-white border border-[#F5DCE6] overflow-hidden flex flex-col justify-between hover:border-[#C2185B]/60 hover:shadow-md transition-all cursor-pointer"
                  >
                    <div className="w-full aspect-video bg-[#FFF5F9] relative overflow-hidden">
                      <img
                        src={service.image}
                        loading="lazy"
                        decoding="async"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.style.display = 'none';
                        }}
                        alt={service.title}
                        className="w-full h-full object-contain object-center"
                      />
                      <div className="absolute top-2 left-2 w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-white/90 backdrop-blur-xs flex items-center justify-center text-[#9E2D5B] shadow-2xs">
                        <IconComp size={13} />
                      </div>
                    </div>

                    <div className="p-2.5 sm:p-4 flex-1 flex flex-col justify-between gap-2 sm:gap-3">
                      <div>
                        <h3 className="text-xs sm:text-sm font-extrabold text-[#1E1118]">{service.title}</h3>
                        <p className="mt-0.5 sm:mt-1 text-[10px] sm:text-xs text-[#705060] leading-snug">{service.description}</p>
                      </div>
                      <div className="flex justify-end">
                        <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#FFF1F6] border border-[#F5DCE6] text-[#9E2D5B] group-hover:bg-[#9E2D5B] group-hover:text-white flex items-center justify-center transition-colors">
                          <ArrowRight size={12} />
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
          <div className="relative rounded-[2rem] bg-gradient-to-r from-[#880E4F] via-[#AD1457] to-[#C2185B] text-white p-7 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center shadow-2xl overflow-hidden">
            {/* Subtle Ambient Highlights */}
            <div className="pointer-events-none absolute -top-20 -right-20 w-72 h-72 rounded-full bg-white/10 blur-2xl" />
            <div className="pointer-events-none absolute -bottom-24 left-1/3 w-64 h-64 rounded-full bg-pink-200/10 blur-2xl" />

            {/* Left: Full Salbeau App Screens Mockup (No Cropping) */}
            <div className="lg:col-span-6 flex flex-col items-center justify-center z-10">
              <img
                src={downloadPhonesImage}
                loading="lazy"
                decoding="async"
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.style.display = 'none';
                }}
                alt="Salbeau mobile application screens"
                className="w-full max-w-full h-auto object-contain object-center rounded-2xl drop-shadow-2xl select-none"
              />
            </div>

            {/* Center: Headline & Store Badges */}
            <div className="lg:col-span-4 space-y-4 z-10 text-center lg:text-left">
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

        {/* ── 7. DISCOVER YOUR FAVOURITE BEAUTY BRANDS (30/70 Grid Layout) ── */}
        <section id="brands" className="bg-white border-y border-[#F3DCE2] py-12 sm:py-14">
          <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-10 gap-8 lg:gap-10 items-center">
              {/* Left Column (30%): Heading, Description & CTA */}
              <div className="lg:col-span-3 flex flex-col justify-center space-y-4">
                <h2 className="text-2xl sm:text-3xl font-extrabold leading-[1.25] tracking-tight text-black">
                  Discover Your Favourite{' '}
                  <span className="inline-block bg-[#FCE4EC] text-[#D81B60] px-2 py-0.5 rounded-lg">
                    Beauty Brands
                  </span>
                </h2>
                <p className="text-sm text-black/75 leading-relaxed">
                  Explore premium beauty brands and discover products you love.
                </p>
                {activeBrands.length > 0 && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setShowAllBrands((prev) => !prev)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#D81B60] hover:bg-[#AD1457] text-white text-xs font-bold shadow-xs transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
                    >
                      <span>{showAllBrands ? 'Show Featured Brands' : `View All Brands (${activeBrands.length})`}</span>
                      <ArrowRight size={14} />
                    </button>
                  </div>
                )}
              </div>

              {/* Right Column (70%): Clean Unique Brand Grid (No Marquee / No Duplicates) */}
              <div className="lg:col-span-7">
                {activeBrands.length > 0 ? (
                  <div className="space-y-4">
                    {showAllBrands && (
                      <div className="max-w-xs relative">
                        <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B5A62]" />
                        <input
                          type="text"
                          value={brandSearchQuery}
                          onChange={(e) => setBrandSearchQuery(e.target.value)}
                          placeholder=""
                          aria-label="Filter brands"
                          className="w-full pl-9 pr-3.5 py-2 rounded-full border border-[#F3DCE2] bg-[#FFF7F8] text-xs text-[#242124] focus:outline-none focus:border-[#E84A83]"
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
                      {(showAllBrands ? filteredAllBrands : activeBrands.slice(0, 20)).map((brand) => (
                        <button
                          key={brand.id || brand.name}
                          type="button"
                          onClick={() => setSelectedBrand(brand)}
                          className="group rounded-xl bg-white border border-[#F3DCE2]/90 px-3.5 py-3 flex items-center gap-2 hover:bg-[#FFF7F8] hover:border-[#E84A83]/60 hover:shadow-xs transition-all duration-200 cursor-pointer text-left min-w-0"
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-[#E84A83]/70 group-hover:bg-[#7A0A10] shrink-0 transition-colors"
                            aria-hidden="true"
                          />
                          <span className="text-xs font-bold uppercase tracking-wider text-[#242124] group-hover:text-[#7A0A10] group-hover:underline decoration-[#E84A83] underline-offset-4 truncate">
                            {brand.name}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-[#FFF7F8] border border-[#F3DCE2] p-6 text-center">
                    <p className="text-sm font-medium text-[#6B5A62]">
                      Brand directory is available inside the Salbeau mobile application.
                    </p>
                  </div>
                )}
              </div>
            </div>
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
        <section
          id="contact"
          className="relative bg-gradient-to-b from-[#FFF5F9] via-[#FFF9FB] to-white py-12 sm:py-16 border-t border-[#F5DCE6]/70"
        >
          <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
              {/* Left Column – Contact Information */}
              <div className="lg:col-span-5 rounded-3xl bg-white border border-[#F5DCE6] shadow-sm p-6 sm:p-8 flex flex-col justify-between gap-5">
                <div className="space-y-5">
                  <div className="space-y-2.5">
                    <span className="inline-flex w-fit items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#FCE4EC] text-[#C2185B] text-[11px] font-extrabold tracking-[0.14em] uppercase">
                      <Headphones size={12} />
                      <span>Contact Us</span>
                    </span>
                    <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#24121B]">
                      Let&apos;s Connect With Us
                    </h2>
                    <p className="text-sm text-[#6B4E5C] leading-relaxed">
                      Have a question about products, brands, orders, or salon partnerships? Our beauty support team is here to assist you.
                    </p>
                  </div>

                  {/* Contact Details List */}
                  <div className="space-y-3">
                    <a
                      href={`mailto:${supportEmail}`}
                      className="group flex items-start gap-3.5 p-3 rounded-2xl bg-[#FFF8FB] border border-[#F7E1EA] hover:border-[#C2185B]/40 hover:shadow-xs transition-all duration-200"
                    >
                      <div className="w-10 h-10 rounded-xl bg-[#FCE4EC] text-[#C2185B] group-hover:bg-[#C2185B] group-hover:text-white flex items-center justify-center shrink-0 transition-colors duration-200">
                        <Mail size={18} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#9A6F82]">Email</p>
                        <p className="text-sm font-semibold text-[#24121B] group-hover:text-[#C2185B] truncate transition-colors">
                          {supportEmail}
                        </p>
                      </div>
                    </a>

                    {supportPhone && (
                      <a
                        href={`tel:${supportPhone}`}
                        className="group flex items-start gap-3.5 p-3 rounded-2xl bg-[#FFF8FB] border border-[#F7E1EA] hover:border-[#C2185B]/40 hover:shadow-xs transition-all duration-200"
                      >
                        <div className="w-10 h-10 rounded-xl bg-[#FCE4EC] text-[#C2185B] group-hover:bg-[#C2185B] group-hover:text-white flex items-center justify-center shrink-0 transition-colors duration-200">
                          <Phone size={18} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-[#9A6F82]">Phone</p>
                          <p className="text-sm font-semibold text-[#24121B] group-hover:text-[#C2185B] transition-colors">
                            {supportPhone}
                          </p>
                        </div>
                      </a>
                    )}

                    {hqAddress && (
                      <div className="flex items-start gap-3.5 p-3 rounded-2xl bg-[#FFF8FB] border border-[#F7E1EA]">
                        <div className="w-10 h-10 rounded-xl bg-[#FCE4EC] text-[#C2185B] flex items-center justify-center shrink-0">
                          <MapPin size={18} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-[#9A6F82]">Business Address</p>
                          <p className="text-sm font-medium text-[#24121B] leading-snug">{hqAddress}</p>
                        </div>
                      </div>
                    )}

                    <div className="flex items-start gap-3.5 p-3 rounded-2xl bg-[#FFF8FB] border border-[#F7E1EA]">
                      <div className="w-10 h-10 rounded-xl bg-[#FCE4EC] text-[#C2185B] flex items-center justify-center shrink-0">
                        <Clock size={18} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#9A6F82]">Working Hours</p>
                        <p className="text-sm font-medium text-[#24121B] leading-snug">
                          {workingHours || 'Reach out anytime — support responds promptly'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {whatsappHref && (
                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex w-full sm:w-auto items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] hover:bg-[#059669] hover:text-white hover:border-[#059669] text-sm font-bold shadow-2xs transition-all duration-200"
                    >
                      <MessageCircle size={16} />
                      <span>Chat on WhatsApp</span>
                    </a>
                  )}
                </div>

                {/* Google Maps Location Card */}
                <div className="rounded-2xl overflow-hidden border border-[#F5DCE6] bg-[#FFF8FB] shadow-xs flex flex-col">
                  <div className="w-full h-[200px] sm:h-[220px] relative">
                    <iframe
                      src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3800.5500649403925!2d83.30886547495545!3d17.71870268322616!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3a394315a5b8f7f1%3A0xb451512c0538b1f6!2sThe%20Makeup%20Store%20%E2%80%93%20Cosmetics%2C%20Skincare%2C%20Beauty%20%26%20More!5e0!3m2!1sen!2sin!4v1797662775876!5m2!1sen!2sin"
                      title="The Makeup Store Location"
                      className="w-full h-full border-0"
                      allowFullScreen
                      loading="lazy"
                      referrerPolicy="no-referrer-when-downgrade"
                    />
                  </div>
                  <div className="px-4 py-3 flex items-center justify-between gap-3 bg-white border-t border-[#F5DCE6]">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#24121B] truncate">The Makeup Store</p>
                      <p className="text-[11px] text-[#705060] truncate">{hqAddress}</p>
                    </div>
                    <a
                      href="https://maps.google.com/?q=The+Makeup+Store+Visakhapatnam"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#FCE4EC] text-[#C2185B] hover:bg-[#C2185B] hover:text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors duration-200"
                    >
                      <span>Open in Maps</span>
                      <ExternalLink size={12} />
                    </a>
                  </div>
                </div>
              </div>

              {/* Right Column – Contact Form */}
              <div className="lg:col-span-7 rounded-3xl bg-white border border-[#F5DCE6] shadow-sm p-6 sm:p-8 flex flex-col justify-center">
                {contactSubmitted ? (
                  <div className="h-full min-h-[420px] rounded-2xl bg-gradient-to-br from-[#FFF5F9] to-white border border-[#F5DCE6] p-8 flex flex-col items-center justify-center text-center gap-4">
                    <div className="w-16 h-16 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-center text-[#059669] shadow-xs">
                      <CheckCircle2 size={32} />
                    </div>
                    <div className="space-y-1.5 max-w-md">
                      <h3 className="text-xl font-extrabold text-[#24121B]">Message Sent Successfully!</h3>
                      <p className="text-sm text-[#6B4E5C] leading-relaxed">
                        Thank you for contacting Salbeau. Our customer support team has received your inquiry and will get back to you shortly.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setContactSubmitted(false)}
                      className="mt-2 inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#C2185B] hover:bg-[#9C1349] text-white text-sm font-bold shadow-sm transition-all duration-200 cursor-pointer"
                    >
                      <span>Send Another Message</span>
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleContactSubmit} noValidate className="flex flex-col h-full justify-between space-y-5">
                    <div className="space-y-1.5">
                      <h3 className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-[#24121B]">
                        Send Us a Message
                      </h3>
                      <p className="text-sm text-[#6B4E5C]">
                        Fill in the form below and our team will respond as soon as possible.
                      </p>
                    </div>

                    {contactError && (
                      <div
                        role="alert"
                        className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold"
                      >
                        <AlertCircle size={16} className="shrink-0 mt-0.5" />
                        <span>{contactError}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label htmlFor="contact-name" className="block text-xs font-bold text-[#24121B]">
                          Full Name <span className="text-[#C2185B]">*</span>
                        </label>
                        <input
                          id="contact-name"
                          type="text"
                          required
                          placeholder="Enter your full name"
                          value={contactForm.name}
                          onChange={(e) => {
                            setContactForm({ ...contactForm, name: e.target.value });
                            if (contactFieldErrors.name) {
                              setContactFieldErrors((prev) => ({ ...prev, name: '' }));
                            }
                          }}
                          className={`w-full h-11 px-4 rounded-xl border bg-[#FFF9FB] text-sm text-[#24121B] placeholder-[#9A7A89] transition-all duration-200 focus:outline-none focus:bg-white focus:ring-2 ${
                            contactFieldErrors.name
                              ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15'
                              : 'border-[#EED1DC] hover:border-[#D889AA] focus:border-[#C2185B] focus:ring-[#C2185B]/15'
                          }`}
                        />
                        {contactFieldErrors.name && (
                          <p className="text-[11px] font-medium text-rose-600">{contactFieldErrors.name}</p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <label htmlFor="contact-email" className="block text-xs font-bold text-[#24121B]">
                          Email Address <span className="text-[#C2185B]">*</span>
                        </label>
                        <input
                          id="contact-email"
                          type="email"
                          required
                          placeholder="you@example.com"
                          value={contactForm.email}
                          onChange={(e) => {
                            setContactForm({ ...contactForm, email: e.target.value });
                            if (contactFieldErrors.email) {
                              setContactFieldErrors((prev) => ({ ...prev, email: '' }));
                            }
                          }}
                          className={`w-full h-11 px-4 rounded-xl border bg-[#FFF9FB] text-sm text-[#24121B] placeholder-[#9A7A89] transition-all duration-200 focus:outline-none focus:bg-white focus:ring-2 ${
                            contactFieldErrors.email
                              ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15'
                              : 'border-[#EED1DC] hover:border-[#D889AA] focus:border-[#C2185B] focus:ring-[#C2185B]/15'
                          }`}
                        />
                        {contactFieldErrors.email && (
                          <p className="text-[11px] font-medium text-rose-600">{contactFieldErrors.email}</p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label htmlFor="contact-phone" className="block text-xs font-bold text-[#24121B]">
                          Phone Number
                        </label>
                        <input
                          id="contact-phone"
                          type="tel"
                          placeholder="Enter your phone number"
                          value={contactForm.phone}
                          onChange={(e) => {
                            setContactForm({ ...contactForm, phone: e.target.value });
                            if (contactFieldErrors.phone) {
                              setContactFieldErrors((prev) => ({ ...prev, phone: '' }));
                            }
                          }}
                          className={`w-full h-11 px-4 rounded-xl border bg-[#FFF9FB] text-sm text-[#24121B] placeholder-[#9A7A89] transition-all duration-200 focus:outline-none focus:bg-white focus:ring-2 ${
                            contactFieldErrors.phone
                              ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15'
                              : 'border-[#EED1DC] hover:border-[#D889AA] focus:border-[#C2185B] focus:ring-[#C2185B]/15'
                          }`}
                        />
                        {contactFieldErrors.phone && (
                          <p className="text-[11px] font-medium text-rose-600">{contactFieldErrors.phone}</p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <label htmlFor="contact-subject" className="block text-xs font-bold text-[#24121B]">
                          Subject <span className="text-[#C2185B]">*</span>
                        </label>
                        <select
                          id="contact-subject"
                          required
                          value={contactForm.subject}
                          onChange={(e) => {
                            setContactForm({ ...contactForm, subject: e.target.value });
                            if (contactFieldErrors.subject) {
                              setContactFieldErrors((prev) => ({ ...prev, subject: '' }));
                            }
                          }}
                          className={`w-full h-11 px-4 rounded-xl border bg-[#FFF9FB] text-sm text-[#24121B] transition-all duration-200 focus:outline-none focus:bg-white focus:ring-2 ${
                            contactFieldErrors.subject
                              ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15'
                              : 'border-[#EED1DC] hover:border-[#D889AA] focus:border-[#C2185B] focus:ring-[#C2185B]/15'
                          }`}
                        >
                          <option value="General Inquiry">General Inquiry</option>
                          <option value="Order & Delivery Support">Order &amp; Delivery Support</option>
                          <option value="Brand & Product Availability">Brand &amp; Product Availability</option>
                          <option value="B2B / Salon Partnership">B2B / Salon Partnership</option>
                          <option value="Returns & Refunds">Returns &amp; Refunds</option>
                          <option value="Other">Other</option>
                        </select>
                        {contactFieldErrors.subject && (
                          <p className="text-[11px] font-medium text-rose-600">{contactFieldErrors.subject}</p>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5 flex-1 flex flex-col">
                      <label htmlFor="contact-message" className="block text-xs font-bold text-[#24121B]">
                        Message <span className="text-[#C2185B]">*</span>
                      </label>
                      <textarea
                        id="contact-message"
                        rows={5}
                        required
                        placeholder="How can we help you today?"
                        value={contactForm.message}
                        onChange={(e) => {
                          setContactForm({ ...contactForm, message: e.target.value });
                          if (contactFieldErrors.message) {
                            setContactFieldErrors((prev) => ({ ...prev, message: '' }));
                          }
                        }}
                        className={`w-full flex-1 min-h-[140px] px-4 py-3 rounded-xl border bg-[#FFF9FB] text-sm text-[#24121B] placeholder-[#9A7A89] resize-y transition-all duration-200 focus:outline-none focus:bg-white focus:ring-2 ${
                          contactFieldErrors.message
                            ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15'
                            : 'border-[#EED1DC] hover:border-[#D889AA] focus:border-[#C2185B] focus:ring-[#C2185B]/15'
                        }`}
                      />
                      {contactFieldErrors.message && (
                        <p className="text-[11px] font-medium text-rose-600">{contactFieldErrors.message}</p>
                      )}
                    </div>

                    <div className="pt-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <p className="text-xs text-[#8A6777]">
                        Fields marked with <span className="text-[#C2185B] font-bold">*</span> are required.
                      </p>
                      <button
                        type="submit"
                        disabled={contactSubmitting}
                        className="inline-flex w-full sm:w-auto items-center justify-center gap-2 px-8 py-3 rounded-full bg-[#C2185B] hover:bg-[#9C1349] text-white text-sm font-bold shadow-md hover:shadow-lg hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 cursor-pointer disabled:opacity-60 disabled:hover:translate-y-0"
                      >
                        <Send size={16} />
                        <span>{contactSubmitting ? 'Sending...' : 'Send Message'}</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ── 10. DEEP LOGO PINK FOOTER ──────────────────────────────────────── */}
      <footer className="bg-[#880E4F] text-white pt-12 pb-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-8">
            <div className="space-y-3">
              <div className="inline-flex w-fit rounded-2xl bg-white px-3.5 py-2 shadow-xs">
                <img src="/Logo.png" alt="Salbeau Logo" className="h-12 w-auto object-contain" />
              </div>
              <p className="text-xs text-pink-100/85 leading-relaxed">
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
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#9E2D5B]">
                India&apos;s Dedicated Salon &amp; Beauty Order-Based App
              </p>
              <p className="font-extrabold text-base text-[#24121B]">
                Salbeau – Where Salon Meets Beauty.
              </p>
              <p className="text-xs font-bold text-[#9E2D5B]">
                400+ Brands. 20,000+ Products. One Convenient Ordering Platform.
              </p>
              <p>
                Salbeau is a dedicated salon and beauty ordering platform, created to make shopping for salon and beauty essentials simpler, easier and more convenient. The name <em>Salbeau</em> is derived from <strong>Salon</strong> and <strong>Beauty</strong>, reflecting our commitment to bringing the entire world of salon and beauty products together on one platform.
              </p>
              <p>
                An initiative of <strong>The Makeup Store</strong>, one of Visakhapatnam&apos;s renowned cosmetic retail destinations established in 2012, Salbeau builds upon years of experience in serving the salon, beauty and cosmetics industry. With an extensive portfolio of over 400 brands and more than 20,000 products, The Makeup Store has established itself as a one-stop destination for professional salon products, makeup essentials, skincare, haircare and beauty requirements.
              </p>
              <p>
                Recognising the changing shopping preferences of customers and the growing demand for convenient doorstep services, we introduced Salbeau to take this extensive product selection beyond the physical store.
              </p>
              <p>
                Salbeau operates on a pure order-based model, exclusively catering to the requirements of <strong>salon owners, professional makeup artists, beauticians and individual customers</strong>. Customers can conveniently browse through our wide product range, place their orders from anywhere and have their requirements delivered directly to their doorstep, eliminating the need to visit the store.
              </p>
              <p>
                Our objective is simple: to make thousands of salon and beauty products easily accessible through a seamless ordering experience, backed by the trust and experience of The Makeup Store. For added convenience, we offer flexible payment options, including <strong>Cash on Delivery (COD)</strong> and <strong>UPI payments</strong>.
              </p>
              <div className="rounded-2xl bg-[#FFF5F9] border border-[#F5DCE6] p-4 space-y-1.5">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#9E2D5B]">Our Commitment</h4>
                <p className="text-xs leading-relaxed">
                  At Salbeau, we believe that sourcing salon and beauty essentials should never be complicated. We are committed to bringing choice, convenience and accessibility together on one platform, making us a reliable ordering destination for the entire salon and beauty community.
                </p>
                <p className="text-xs font-bold text-[#24121B] pt-1">
                  Salbeau – Your Complete Salon &amp; Beauty Needs, Delivered to Your Doorstep.
                </p>
                <p className="text-[11px] font-semibold text-[#705060]">
                  Powered by The Makeup Store | Established in 2012 | Visakhapatnam
                </p>
              </div>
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
