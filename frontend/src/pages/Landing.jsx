import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { 
  Bot, Receipt, Building2, PiggyBank, BarChart3, Shield,
  ChevronRight, Star, ArrowRight, Check, Globe
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { useAuth } from '../context/AuthContext';
import { translations } from '../lib/translations';

const Landing = () => {
  const { language, changeLanguage, isAuthenticated } = useAuth();
  const t = translations[language];

  const features = [
    { icon: Bot, ...t.features.aiAssistant, color: 'text-indigo-400' },
    { icon: Receipt, ...t.features.receiptScan, color: 'text-emerald-400' },
    { icon: Building2, ...t.features.bankIntegration, color: 'text-blue-400' },
    { icon: PiggyBank, ...t.features.smartSavings, color: 'text-yellow-400' },
    { icon: BarChart3, ...t.features.analytics, color: 'text-purple-400' },
    { icon: Shield, ...t.features.security, color: 'text-rose-400' },
  ];

  const steps = [
    { number: '01', ...t.howItWorks.step1 },
    { number: '02', ...t.howItWorks.step2 },
    { number: '03', ...t.howItWorks.step3 },
  ];

  return (
    <div className="min-h-screen bg-[#030712] text-white overflow-hidden">
      {/* Navigation */}
      <nav className="fixed top-0 left-0 right-0 z-50 backdrop-blur-xl bg-[#030712]/80 border-b border-white/5">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link to="/" className="app-logo">
            <div className="app-logo-box">
              <span>₽</span>
            </div>
            <span className="app-logo-text app-logo-text-lg">
              {language === 'ru' ? 'Мои Финансы' : 'My Finances'}
            </span>
          </Link>
          
          <div className="hidden md:flex items-center gap-8">
            <a href="#features" className="text-muted-foreground hover:text-white transition-colors">
              {t.nav.features}
            </a>
            <a href="#how-it-works" className="text-muted-foreground hover:text-white transition-colors">
              {t.nav.howItWorks}
            </a>
            <a href="#pricing" className="text-muted-foreground hover:text-white transition-colors">
              {t.nav.pricing}
            </a>
          </div>

          <div className="flex items-center gap-4">
            <button
              onClick={() => changeLanguage(language === 'ru' ? 'en' : 'ru')}
              className="flex items-center gap-1 text-sm text-muted-foreground hover:text-white transition-colors"
              data-testid="language-toggle"
            >
              <Globe className="w-4 h-4" />
              {language.toUpperCase()}
            </button>
            
            {isAuthenticated ? (
              <Link to="/dashboard">
                <Button className="btn-primary-gradient rounded-full px-6" data-testid="nav-dashboard-btn">
                  {t.nav.dashboard}
                </Button>
              </Link>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="ghost" className="text-muted-foreground hover:text-white" data-testid="nav-login-btn">
                    {t.nav.login}
                  </Button>
                </Link>
                <Link to="/register">
                  <Button className="btn-primary-gradient rounded-full px-6" data-testid="nav-register-btn">
                    {t.nav.register}
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative pt-32 pb-20 px-6">
        {/* Background effects */}
        <div className="absolute inset-0 overflow-hidden">
          <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-indigo-500/20 rounded-full blur-[128px]" />
          <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-purple-500/20 rounded-full blur-[128px]" />
        </div>

        <div className="max-w-7xl mx-auto relative">
          <motion.div 
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="text-center max-w-4xl mx-auto"
          >
            <h1 className="font-heading text-5xl md:text-7xl font-bold mb-6 leading-tight">
              <span className="bg-clip-text text-transparent bg-gradient-to-r from-white via-white to-indigo-200">
                {t.landing.heroTitle}
              </span>
            </h1>
            <p className="text-xl md:text-2xl text-muted-foreground mb-10 max-w-2xl mx-auto leading-relaxed">
              {t.landing.heroSubtitle}
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link to="/register">
                <Button 
                  size="lg" 
                  className="btn-primary-gradient rounded-full px-8 py-6 text-lg"
                  data-testid="hero-cta-btn"
                >
                  {t.landing.getStarted}
                  <ArrowRight className="ml-2 w-5 h-5" />
                </Button>
              </Link>
              <a href="#features">
                <Button 
                  size="lg" 
                  variant="outline" 
                  className="rounded-full px-8 py-6 text-lg border-white/10 hover:bg-white/5"
                  data-testid="hero-learn-more-btn"
                >
                  {t.landing.learnMore}
                </Button>
              </a>
            </div>
            <p className="mt-8 text-sm text-muted-foreground">
              {t.landing.trustedBy}
            </p>
          </motion.div>

          {/* Floating cards animation */}
          <motion.div 
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.3 }}
            className="mt-20 relative"
          >
            <div className="glass-card rounded-2xl p-8 max-w-4xl mx-auto">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <motion.div 
                  animate={{ y: [0, -10, 0] }}
                  transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
                  className="bg-gradient-to-br from-emerald-500/20 to-emerald-500/5 rounded-xl p-6 border border-emerald-500/20"
                >
                  <div className="text-emerald-400 text-sm font-medium mb-2">
                    {language === 'ru' ? 'Доходы' : 'Income'}
                  </div>
                  <div className="text-3xl font-bold text-emerald-400">+₽125,400</div>
                  <div className="text-xs text-muted-foreground mt-1">+12% {language === 'ru' ? 'за месяц' : 'this month'}</div>
                </motion.div>
                
                <motion.div 
                  animate={{ y: [0, -10, 0] }}
                  transition={{ duration: 3, repeat: Infinity, ease: "easeInOut", delay: 0.5 }}
                  className="bg-gradient-to-br from-rose-500/20 to-rose-500/5 rounded-xl p-6 border border-rose-500/20"
                >
                  <div className="text-rose-400 text-sm font-medium mb-2">
                    {language === 'ru' ? 'Расходы' : 'Expenses'}
                  </div>
                  <div className="text-3xl font-bold text-rose-400">-₽67,230</div>
                  <div className="text-xs text-muted-foreground mt-1">-8% {language === 'ru' ? 'за месяц' : 'this month'}</div>
                </motion.div>
                
                <motion.div 
                  animate={{ y: [0, -10, 0] }}
                  transition={{ duration: 3, repeat: Infinity, ease: "easeInOut", delay: 1 }}
                  className="bg-gradient-to-br from-indigo-500/20 to-indigo-500/5 rounded-xl p-6 border border-indigo-500/20"
                >
                  <div className="text-indigo-400 text-sm font-medium mb-2">
                    {language === 'ru' ? 'Накопления' : 'Savings'}
                  </div>
                  <div className="text-3xl font-bold text-indigo-400">₽58,170</div>
                  <div className="text-xs text-muted-foreground mt-1">78% {language === 'ru' ? 'цели' : 'of goal'}</div>
                </motion.div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="py-24 px-6 relative">
        <div className="max-w-7xl mx-auto">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-16"
          >
            <h2 className="font-heading text-4xl md:text-5xl font-bold mb-4">{t.features.title}</h2>
            <p className="text-xl text-muted-foreground">{t.features.subtitle}</p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((feature, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.1 }}
              >
                <Card className="glass-card card-hover h-full border-white/5" data-testid={`feature-card-${index}`}>
                  <CardContent className="p-8">
                    <div className={`w-14 h-14 rounded-2xl bg-white/5 flex items-center justify-center mb-6 ${feature.color}`}>
                      <feature.icon className="w-7 h-7" />
                    </div>
                    <h3 className="font-heading text-xl font-semibold mb-3">{feature.title}</h3>
                    <p className="text-muted-foreground leading-relaxed">{feature.description}</p>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works Section */}
      <section id="how-it-works" className="py-24 px-6 bg-gradient-to-b from-transparent via-indigo-500/5 to-transparent">
        <div className="max-w-7xl mx-auto">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-16"
          >
            <h2 className="font-heading text-4xl md:text-5xl font-bold mb-4">{t.howItWorks.title}</h2>
            <p className="text-xl text-muted-foreground">{t.howItWorks.subtitle}</p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {steps.map((step, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.2 }}
                className="relative"
                data-testid={`step-${index + 1}`}
              >
                <div className="text-8xl font-bold text-indigo-500/10 absolute -top-4 -left-2">{step.number}</div>
                <div className="relative pt-12 pl-4">
                  <h3 className="font-heading text-2xl font-semibold mb-3">{step.title}</h3>
                  <p className="text-muted-foreground">{step.description}</p>
                </div>
                {index < steps.length - 1 && (
                  <div className="hidden md:block absolute top-1/2 right-0 transform translate-x-1/2">
                    <ChevronRight className="w-8 h-8 text-indigo-500/30" />
                  </div>
                )}
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials Section */}
      <section className="py-24 px-6">
        <div className="max-w-7xl mx-auto">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-16"
          >
            <h2 className="font-heading text-4xl md:text-5xl font-bold mb-4">{t.testimonials.title}</h2>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {t.testimonials.items.map((testimonial, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.1 }}
              >
                <Card className="glass-card h-full border-white/5" data-testid={`testimonial-${index}`}>
                  <CardContent className="p-8">
                    <div className="flex gap-1 mb-4">
                      {[...Array(5)].map((_, i) => (
                        <Star key={i} className="w-5 h-5 fill-yellow-400 text-yellow-400" />
                      ))}
                    </div>
                    <p className="text-lg mb-6 leading-relaxed">"{testimonial.text}"</p>
                    <div>
                      <div className="font-semibold">{testimonial.author}</div>
                      <div className="text-sm text-muted-foreground">{testimonial.role}</div>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="py-24 px-6 bg-gradient-to-b from-transparent via-indigo-500/5 to-transparent">
        <div className="max-w-7xl mx-auto">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-16"
          >
            <h2 className="font-heading text-4xl md:text-5xl font-bold mb-4">{t.pricing.title}</h2>
            <p className="text-xl text-muted-foreground">{t.pricing.subtitle}</p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto">
            {/* Free Plan */}
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
            >
              <Card className="glass-card h-full border-white/5" data-testid="pricing-free">
                <CardContent className="p-8">
                  <h3 className="font-heading text-2xl font-bold mb-2">{t.pricing.free.name}</h3>
                  <div className="flex items-baseline gap-1 mb-6">
                    <span className="text-5xl font-bold">{t.pricing.free.price}</span>
                    <span className="text-muted-foreground">/ {t.pricing.free.period}</span>
                  </div>
                  <ul className="space-y-4 mb-8">
                    {t.pricing.free.features.map((feature, index) => (
                      <li key={index} className="flex items-center gap-3">
                        <Check className="w-5 h-5 text-emerald-400 flex-shrink-0" />
                        <span className="text-muted-foreground">{feature}</span>
                      </li>
                    ))}
                  </ul>
                  <Link to="/register">
                    <Button variant="outline" className="w-full rounded-full border-white/10 hover:bg-white/5" data-testid="pricing-free-cta">
                      {t.pricing.free.cta}
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            </motion.div>

            {/* Premium Plan */}
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
            >
              <Card className="glass-card h-full border-indigo-500/30 relative overflow-hidden" data-testid="pricing-premium">
                <div className="absolute top-4 right-4">
                  <span className="bg-gradient-to-r from-indigo-500 to-purple-500 text-white text-xs font-semibold px-3 py-1 rounded-full">
                    {t.pricing.premium.popular}
                  </span>
                </div>
                <CardContent className="p-8">
                  <h3 className="font-heading text-2xl font-bold mb-2">{t.pricing.premium.name}</h3>
                  <div className="flex items-baseline gap-1 mb-6">
                    <span className="text-5xl font-bold text-indigo-400">{t.pricing.premium.price}</span>
                    <span className="text-muted-foreground">/ {t.pricing.premium.period}</span>
                  </div>
                  <ul className="space-y-4 mb-8">
                    {t.pricing.premium.features.map((feature, index) => (
                      <li key={index} className="flex items-center gap-3">
                        <Check className="w-5 h-5 text-indigo-400 flex-shrink-0" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                  <Link to="/register">
                    <Button className="w-full btn-primary-gradient rounded-full" data-testid="pricing-premium-cta">
                      {t.pricing.premium.cta}
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-12 px-6 border-t border-white/5">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="app-logo">
            <div className="app-logo-box" style={{ width: '2rem', height: '2rem' }}>
              <span className="text-sm">₽</span>
            </div>
            <span className="app-logo-text font-semibold" style={{ fontSize: '1rem' }}>
              {language === 'ru' ? 'Мои Финансы' : 'My Finances'}
            </span>
          </div>
          <div className="flex gap-6 text-sm text-muted-foreground">
            <Link to="/privacy" className="hover:text-white transition-colors">
              {language === 'ru' ? 'Конфиденциальность' : 'Privacy'}
            </Link>
            <Link to="/terms" className="hover:text-white transition-colors">
              {language === 'ru' ? 'Условия' : 'Terms'}
            </Link>
          </div>
          <div className="text-sm text-muted-foreground">
            © 2025 {language === 'ru' ? 'Мои Финансы' : 'My Finances'}
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
