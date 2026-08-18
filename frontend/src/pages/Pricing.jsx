import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { 
  Check, Crown, Zap, Sparkles, ArrowRight, X, 
  Receipt, BarChart3, Bot, Infinity, Shield
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { useAuth } from '../context/AuthContext';
import { userAPI } from '../lib/api';
import { translations } from '../lib/translations';
import { toast } from 'sonner';

const Pricing = () => {
  const { user, language, updateUser } = useAuth();
  const navigate = useNavigate();
  const t = translations[language];
  const currentPlan = user?.subscription_plan || 'basic';

  const planGradients = {
    basic: 'from-blue-500 to-cyan-500',
    standard: 'from-purple-500 to-pink-500',
    premium: 'from-amber-500 to-orange-500',
  };

  const planNames = {
    basic: language === 'ru' ? 'Базовый' : 'Basic',
    standard: language === 'ru' ? 'Стандартный' : 'Standard',
    premium: language === 'ru' ? 'Премиум' : 'Premium',
  };

  const planIcons = {
    basic: Zap,
    standard: Sparkles,
    premium: Crown,
  };

  const plans = [
    {
      id: 'basic',
      name: language === 'ru' ? 'Базовый' : 'Basic',
      price: language === 'ru' ? 'Бесплатно' : 'Free',
      description: language === 'ru' 
        ? 'Все основные функции для управления финансами'
        : 'All essential features for managing finances',
      icon: Zap,
      gradient: 'from-blue-500 to-cyan-500',
      features: [
        { text: language === 'ru' ? 'Управление транзакциями' : 'Transaction management', included: true },
        { text: language === 'ru' ? 'Категории доходов и расходов' : 'Income & expense categories', included: true },
        { text: language === 'ru' ? 'Цели накоплений' : 'Savings goals', included: true },
        { text: language === 'ru' ? 'Базовая аналитика' : 'Basic analytics', included: true },
        { text: language === 'ru' ? 'ИИ ассистент (5 запросов/день)' : 'AI Assistant (5 requests/day)', included: true },
        { text: language === 'ru' ? 'Загрузка чеков' : 'Receipt upload', included: false },
        { text: language === 'ru' ? 'Полная аналитика' : 'Full analytics', included: false },
        { text: language === 'ru' ? 'Неограниченный ИИ' : 'Unlimited AI', included: false },
      ],
      buttonText: currentPlan === 'basic' 
        ? (language === 'ru' ? 'Текущий план' : 'Current Plan')
        : (language === 'ru' ? 'Выбрать план' : 'Select Plan'),
      popular: false,
    },
    {
      id: 'standard',
      name: language === 'ru' ? 'Стандартный' : 'Standard',
      price: language === 'ru' ? '299₽/мес' : '$4.99/mo',
      description: language === 'ru'
        ? 'Расширенные возможности для полного контроля'
        : 'Advanced features for complete control',
      icon: Sparkles,
      gradient: 'from-purple-500 to-pink-500',
      features: [
        { text: language === 'ru' ? 'Все функции Базового плана' : 'All Basic plan features', included: true },
        { text: language === 'ru' ? 'Загрузка и распознавание чеков' : 'Receipt upload & recognition', included: true },
        { text: language === 'ru' ? 'Полная аналитика финансов' : 'Full financial analytics', included: true },
        { text: language === 'ru' ? 'ИИ ассистент (10 запросов/день)' : 'AI Assistant (10 requests/day)', included: true },
        { text: language === 'ru' ? 'Расширенные графики' : 'Advanced charts', included: true },
        { text: language === 'ru' ? 'Экспорт данных' : 'Data export', included: true },
        { text: language === 'ru' ? 'Неограниченный ИИ' : 'Unlimited AI', included: false },
        { text: language === 'ru' ? 'Приоритетная поддержка' : 'Priority support', included: false },
      ],
      buttonText: currentPlan === 'standard'
        ? (language === 'ru' ? 'Текущий план' : 'Current Plan')
        : (language === 'ru' ? 'Выбрать план' : 'Select Plan'),
      popular: true,
    },
    {
      id: 'premium',
      name: language === 'ru' ? 'Премиум' : 'Premium',
      price: language === 'ru' ? '599₽/мес' : '$9.99/mo',
      description: language === 'ru'
        ? 'Максимальные возможности без ограничений'
        : 'Maximum features without limits',
      icon: Crown,
      gradient: 'from-amber-500 to-orange-500',
      features: [
        { text: language === 'ru' ? 'Все функции Стандартного плана' : 'All Standard plan features', included: true },
        { text: language === 'ru' ? 'Неограниченный ИИ ассистент' : 'Unlimited AI Assistant', included: true },
        { text: language === 'ru' ? 'Приоритетная поддержка' : 'Priority support', included: true },
        { text: language === 'ru' ? 'Ранний доступ к новым функциям' : 'Early access to new features', included: true },
        { text: language === 'ru' ? 'Расширенная аналитика' : 'Advanced analytics', included: true },
        { text: language === 'ru' ? 'Кастомные категории' : 'Custom categories', included: true },
        { text: language === 'ru' ? 'Без рекламы' : 'Ad-free', included: true },
        { text: language === 'ru' ? 'Безлимитное хранилище' : 'Unlimited storage', included: true },
      ],
      buttonText: currentPlan === 'premium'
        ? (language === 'ru' ? 'Текущий план' : 'Current Plan')
        : (language === 'ru' ? 'Выбрать план' : 'Select Plan'),
      popular: false,
    },
  ];

  const handleUpgrade = async (planId) => {
    if (planId === currentPlan) {
      toast.info(language === 'ru' ? 'Это ваш текущий план' : 'This is your current plan');
      return;
    }

    // Демо-режим: переключение планов без оплаты — все планы переключаются через API, функции доступны по выбранному плану
    try {
      await userAPI.upgradePlan(planId);
      updateUser({ ...user, subscription_plan: planId });
      const planName = plans.find(p => p.id === planId)?.name;
      toast.success(
        language === 'ru' 
          ? `План обновлён: ${planName}. Все функции выбранного плана доступны.`
          : `Plan updated: ${planName}. All features are available.`
      );
      navigate('/dashboard');
    } catch (error) {
      toast.error(
        language === 'ru' 
          ? 'Ошибка при обновлении плана'
          : 'Error updating plan'
      );
    }
  };

  return (
    <div className="min-h-screen bg-[#030712] text-white">
      {/* Header */}
      <header className="sticky top-0 z-30 backdrop-blur-xl bg-[#030712]/80 border-b border-white/5 px-6 py-4">
        <div className="flex items-center justify-between max-w-7xl mx-auto">
          <Link to="/dashboard" className="app-logo">
            <div className="app-logo-box">
              <span>₽</span>
            </div>
            <span className="app-logo-text">
              {language === 'ru' ? 'Мои Финансы' : 'My Finances'}
            </span>
          </Link>
          <Link to="/dashboard">
            <Button variant="ghost" className="text-muted-foreground hover:text-white">
              {language === 'ru' ? 'Вернуться в Dashboard' : 'Back to Dashboard'}
            </Button>
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-6 py-12">
        {/* Hero Section */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-16"
        >
          <h1 className="text-5xl font-heading font-bold mb-4 bg-gradient-to-r from-white via-white/90 to-white/70 bg-clip-text text-transparent">
            {language === 'ru' ? 'Выберите свой план' : 'Choose Your Plan'}
          </h1>
          <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
            {language === 'ru'
              ? 'Выберите тарифный план, который лучше всего подходит для управления вашими финансами'
              : 'Choose the plan that best fits your financial management needs'}
          </p>
        </motion.div>

        {/* Current Plan Banner */}
        {user && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="mb-10"
          >
            <div className={`relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-r ${planGradients[currentPlan]} p-[1px]`}>
              <div className="rounded-2xl bg-[#0a0f1e]/90 backdrop-blur-xl px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${planGradients[currentPlan]} flex items-center justify-center`}>
                    {React.createElement(planIcons[currentPlan], { className: "w-6 h-6 text-white" })}
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">
                      {language === 'ru' ? 'Ваш текущий план' : 'Your current plan'}
                    </p>
                    <p className="text-xl font-bold text-white">{planNames[currentPlan]}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right hidden sm:block">
                    <p className="text-xs text-muted-foreground">
                      {language === 'ru' ? 'ИИ запросов/день' : 'AI requests/day'}
                    </p>
                    <p className="text-sm font-semibold text-white">
                      {currentPlan === 'premium' ? (language === 'ru' ? 'Безлимит' : 'Unlimited') : currentPlan === 'standard' ? '10' : '5'}
                    </p>
                  </div>
                  <div className="w-px h-8 bg-white/10 hidden sm:block" />
                  <div className="text-right hidden sm:block">
                    <p className="text-xs text-muted-foreground">
                      {language === 'ru' ? 'Чеки' : 'Receipts'}
                    </p>
                    <p className="text-sm font-semibold text-white">
                      {currentPlan === 'basic' 
                        ? <X className="w-4 h-4 text-red-400 inline" /> 
                        : <Check className="w-4 h-4 text-emerald-400 inline" />}
                    </p>
                  </div>
                  {currentPlan !== 'premium' && (
                    <Button 
                      onClick={() => handleUpgrade(currentPlan === 'basic' ? 'standard' : 'premium')}
                      size="sm"
                      className="bg-white/10 hover:bg-white/20 text-white border border-white/10 ml-2"
                    >
                      {language === 'ru' ? 'Улучшить' : 'Upgrade'}
                      <ArrowRight className="w-4 h-4 ml-1" />
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* Pricing Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-12">
          {plans.map((plan, index) => {
            const Icon = plan.icon;
            return (
              <motion.div
                key={plan.id}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
                className={`relative ${plan.popular ? 'md:-mt-4 md:mb-4' : ''}`}
              >
                {/* Badges: Current Plan or Popular */}
                {currentPlan === plan.id ? (
                  <div className="absolute -top-4 left-1/2 transform -translate-x-1/2 z-10">
                    <Badge className={`bg-gradient-to-r ${plan.gradient} text-white px-4 py-1 shadow-lg`}>
                      <Shield className="w-3.5 h-3.5 mr-1.5" />
                      {language === 'ru' ? 'Ваш план' : 'Your Plan'}
                    </Badge>
                  </div>
                ) : plan.popular ? (
                  <div className="absolute -top-4 left-1/2 transform -translate-x-1/2 z-10">
                    <Badge className="bg-gradient-to-r from-purple-500 to-pink-500 text-white px-4 py-1">
                      {language === 'ru' ? 'Популярный' : 'Popular'}
                    </Badge>
                  </div>
                ) : null}
                <Card className={`glass-card border-white/5 h-full flex flex-col ${
                  currentPlan === plan.id
                    ? `ring-2 ring-offset-0 ring-offset-transparent border-transparent shadow-2xl`
                    : plan.popular 
                    ? 'border-purple-500/30 shadow-2xl shadow-purple-500/10' 
                    : 'hover:border-white/10'
                }`} style={currentPlan === plan.id ? { 
                  '--tw-ring-color': plan.id === 'basic' ? 'rgba(59,130,246,0.5)' 
                    : plan.id === 'standard' ? 'rgba(168,85,247,0.5)' 
                    : 'rgba(245,158,11,0.5)',
                  boxShadow: plan.id === 'basic' ? '0 0 30px rgba(59,130,246,0.15)' 
                    : plan.id === 'standard' ? '0 0 30px rgba(168,85,247,0.15)' 
                    : '0 0 30px rgba(245,158,11,0.15)'
                } : {}}>
                  <CardHeader className="pb-4">
                    <div className={`w-14 h-14 rounded-xl bg-gradient-to-br ${plan.gradient} flex items-center justify-center mb-4`}>
                      <Icon className="w-7 h-7 text-white" />
                    </div>
                    <CardTitle className="text-2xl font-heading mb-2">{plan.name}</CardTitle>
                    <div className="text-3xl font-bold mb-2">{plan.price}</div>
                    <p className="text-sm text-muted-foreground">{plan.description}</p>
                  </CardHeader>
                  <CardContent className="flex-1 flex flex-col">
                    <ul className="space-y-3 mb-6 flex-1">
                      {plan.features.map((feature, idx) => (
                        <li key={idx} className="flex items-start gap-3">
                          {feature.included ? (
                            <div className="w-5 h-5 rounded-full bg-emerald-500/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            </div>
                          ) : (
                            <div className="w-5 h-5 rounded-full bg-white/5 flex items-center justify-center flex-shrink-0 mt-0.5">
                              <X className="w-3.5 h-3.5 text-muted-foreground" />
                            </div>
                          )}
                          <span className={`text-sm ${feature.included ? 'text-white' : 'text-muted-foreground line-through'}`}>
                            {feature.text}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <Button
                      onClick={() => handleUpgrade(plan.id)}
                      disabled={currentPlan === plan.id}
                      className={`w-full ${
                        plan.popular
                          ? 'bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600'
                          : currentPlan === plan.id
                          ? 'bg-white/10 cursor-not-allowed'
                          : 'btn-primary-gradient'
                      }`}
                    >
                      {currentPlan === plan.id ? (
                        <>
                          <Shield className="w-4 h-4 mr-2" />
                          {plan.buttonText}
                        </>
                      ) : (
                        <>
                          {plan.buttonText}
                          <ArrowRight className="w-4 h-4 ml-2" />
                        </>
                      )}
                    </Button>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </div>

        {/* Features Comparison */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="mt-16"
        >
          <Card className="glass-card border-white/5">
            <CardHeader>
              <CardTitle className="text-2xl font-heading text-center">
                {language === 'ru' ? 'Сравнение функций' : 'Feature Comparison'}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-white/10">
                      <th className="text-left py-4 px-4 font-semibold">
                        {language === 'ru' ? 'Функция' : 'Feature'}
                      </th>
                      {['basic', 'standard', 'premium'].map(planId => (
                        <th key={planId} className={`text-center py-4 px-4 font-semibold ${
                          currentPlan === planId ? 'bg-white/5 rounded-t-lg' : ''
                        }`}>
                          <div className="flex flex-col items-center gap-1">
                            <span>{planId === 'basic' ? 'Basic' : planId === 'standard' ? 'Standard' : 'Premium'}</span>
                            {currentPlan === planId && (
                              <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full bg-gradient-to-r ${planGradients[planId]} text-white`}>
                                {language === 'ru' ? 'ваш план' : 'your plan'}
                              </span>
                            )}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      { label: language === 'ru' ? 'Транзакции' : 'Transactions', values: [true, true, true] },
                      { label: language === 'ru' ? 'Категории' : 'Categories', values: [true, true, true] },
                      { label: language === 'ru' ? 'Цели накоплений' : 'Savings Goals', values: [true, true, true] },
                      { label: language === 'ru' ? 'Загрузка чеков' : 'Receipt Upload', values: [false, true, true] },
                      { label: language === 'ru' ? 'Полная аналитика' : 'Full Analytics', values: [false, true, true] },
                      { label: language === 'ru' ? 'ИИ запросы/день' : 'AI Requests/Day', values: ['5', '10', 'unlimited'] },
                      { label: language === 'ru' ? 'Приоритетная поддержка' : 'Priority Support', values: [false, false, true] },
                    ].map((row, rowIdx, arr) => (
                      <tr key={rowIdx} className={rowIdx < arr.length - 1 ? 'border-b border-white/5' : ''}>
                        <td className="py-4 px-4">{row.label}</td>
                        {['basic', 'standard', 'premium'].map((planId, colIdx) => (
                          <td key={planId} className={`text-center py-4 px-4 ${
                            currentPlan === planId ? 'bg-white/5' : ''
                          } ${currentPlan === planId && rowIdx === arr.length - 1 ? 'rounded-b-lg' : ''}`}>
                            {row.values[colIdx] === true 
                              ? <Check className="w-5 h-5 text-emerald-400 mx-auto" />
                              : row.values[colIdx] === false 
                              ? <X className="w-5 h-5 text-muted-foreground mx-auto" />
                              : row.values[colIdx] === 'unlimited'
                              ? <Infinity className="w-5 h-5 text-amber-400 mx-auto" />
                              : <span>{row.values[colIdx]}</span>
                            }
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </main>
    </div>
  );
};

export default Pricing;
