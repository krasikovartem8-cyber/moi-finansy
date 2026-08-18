import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  TrendingUp, TrendingDown, PiggyBank, CreditCard, Plus,
  Bell, Bot, Receipt, BarChart3, Settings, LogOut, Menu, X,
  Globe, ChevronRight, Target, Wallet, ArrowUpRight, ArrowDownRight, Crown, Check, Lock
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Progress } from '../components/ui/progress';
import { Badge } from '../components/ui/badge';
import { useAuth } from '../context/AuthContext';
import { analyticsAPI, transactionsAPI, savingsAPI, notificationsAPI } from '../lib/api';
import { translations } from '../lib/translations';
import { toast } from 'sonner';
import { PieChart, Pie, Cell, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar, AreaChart, Area, Legend, CartesianGrid } from 'recharts';

const Dashboard = () => {
  const { user, logout, language, changeLanguage, isPremium, subscriptionPlan } = useAuth();
  const navigate = useNavigate();
  const t = translations[language];
  
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const notificationsRef = useRef(null);
  const [analytics, setAnalytics] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [goals, setGoals] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notificationsRef.current && !notificationsRef.current.contains(e.target)) setNotificationsOpen(false);
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  useEffect(() => {
    loadDashboardData();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- загрузка только при монтировании
  }, []);

  // Строим графики из транзакций, если аналитика недоступна (403, бэкенд лежит или Basic план)
  const buildChartsFromTransactions = (txList) => {
    const totalIncome = txList.filter(t => t.type === 'income').reduce((s, t) => s + (t.amount || 0), 0);
    const totalExpenses = txList.filter(t => t.type === 'expense').reduce((s, t) => s + (t.amount || 0), 0);
    const now = new Date();
    const monthlyTrends = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthStart = new Date(d.getFullYear(), d.getMonth(), 1);
      const monthEnd = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
      const inMonth = (t) => {
        const tDate = new Date(t.date);
        return tDate >= monthStart && tDate <= monthEnd;
      };
      const income = txList.filter(t => t.type === 'income' && inMonth(t)).reduce((s, t) => s + (t.amount || 0), 0);
      const expenses = txList.filter(t => t.type === 'expense' && inMonth(t)).reduce((s, t) => s + (t.amount || 0), 0);
      const monthLabel = d.toLocaleDateString(language === 'ru' ? 'ru-RU' : 'en-US', { month: 'short', year: '2-digit' });
      monthlyTrends.push({
        month: monthLabel,
        income: Math.round(income * 100) / 100,
        expenses: Math.round(expenses * 100) / 100,
      });
    }
    const byCat = {};
    const COLORS_LIST = ['#6366F1', '#22C55E', '#EF4444', '#F59E0B', '#8B5CF6', '#EC4899'];
    txList.filter(t => t.type === 'expense').forEach((t, idx) => {
      const name = t.category_name || (language === 'ru' ? 'Без категории' : 'Uncategorized');
      if (!byCat[name]) byCat[name] = { name, value: 0, color: COLORS_LIST[Object.keys(byCat).length % COLORS_LIST.length] };
      byCat[name].value += t.amount || 0;
    });
    return {
      balance: totalIncome - totalExpenses,
      total_income: totalIncome,
      total_expenses: totalExpenses,
      savings_progress: 0,
      expenses_by_category: Object.values(byCat),
      income_vs_expenses: [
        { name: language === 'ru' ? 'Доходы' : 'Income', value: totalIncome, color: '#22C55E' },
        { name: language === 'ru' ? 'Расходы' : 'Expenses', value: totalExpenses, color: '#EF4444' },
      ],
      monthly_trends: monthlyTrends,
    };
  };

  const loadDashboardData = async () => {
    setLoadError(false);
    setLoading(true);
    try {
      const [analyticsRes, transactionsRes, goalsRes, notificationsRes] = await Promise.all([
        analyticsAPI.get('all').catch(() => analyticsAPI.get('month').catch(() => ({ data: null }))),
        transactionsAPI.getAll({ limit: 500 }),
        savingsAPI.getAll(),
        notificationsAPI.getAll(),
      ]);

      const analyticsData = analyticsRes?.data;
      const txList = Array.isArray(transactionsRes?.data) ? transactionsRes.data : [];
      const goalsList = Array.isArray(goalsRes?.data) ? goalsRes.data : [];
      const notifList = Array.isArray(notificationsRes?.data) ? notificationsRes.data : [];

      setTransactions(txList.slice(0, 5));
      setGoals(goalsList);
      setNotifications(notifList);

      if (analyticsData && typeof analyticsData === 'object') {
        setAnalytics({
          ...analyticsData,
          monthly_trends: analyticsData.monthly_trends ?? [],
          expenses_by_category: analyticsData.expenses_by_category ?? [],
        });
      } else {
        setAnalytics(buildChartsFromTransactions(txList));
      }
    } catch (error) {
      console.error('Error loading dashboard data:', error);
      if (error.response?.status === 401) {
        setLoading(false);
        return;
      }
      setLoadError(true);
      const isNetwork = !error.response && (error.code === 'ECONNREFUSED' || error.message?.toLowerCase().includes('network'));
      toast.error(
        language === 'ru'
          ? (isNetwork ? 'Не удалось подключиться к серверу. Запустите бэкенд (порт 8000).' : 'Не удалось загрузить данные.')
          : (isNetwork ? 'Could not reach server. Start the backend (port 8000).' : 'Failed to load data.')
      );
      setTransactions([]);
      setGoals([]);
      setNotifications([]);
      setAnalytics(buildChartsFromTransactions([]));
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat(language === 'ru' ? 'ru-RU' : 'en-US', {
      style: 'currency',
      currency: language === 'ru' ? 'RUB' : 'USD',
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const PLAN_LEVEL = { basic: 0, standard: 1, premium: 2 };
  const userPlanLevel = PLAN_LEVEL[subscriptionPlan] ?? 0;

  const sidebarLinks = [
    { icon: BarChart3, label: language === 'ru' ? 'Обзор' : 'Overview', href: '/dashboard', active: true, testId: 'overview' },
    { icon: CreditCard, label: language === 'ru' ? 'Транзакции' : 'Transactions', href: '/dashboard/transactions', testId: 'transactions' },
    { icon: Bot, label: language === 'ru' ? 'ИИ-Ассистент' : 'AI Assistant', href: '/dashboard/ai', testId: 'ai-assistant' },
    { icon: Receipt, label: language === 'ru' ? 'Чеки' : 'Receipts', href: '/dashboard/receipts', minPlan: 'standard', testId: 'receipts' },
    { icon: Target, label: language === 'ru' ? 'Цели' : 'Goals', href: '/dashboard/goals', testId: 'goals' },
    { icon: Wallet, label: language === 'ru' ? 'Банки' : 'Banks', href: '/dashboard/banks', testId: 'banks' },
    { icon: BarChart3, label: language === 'ru' ? 'Аналитика' : 'Analytics', href: '/dashboard/analytics', minPlan: 'standard', testId: 'analytics' },
    { icon: Crown, label: language === 'ru' ? 'Тарифы' : 'Pricing', href: '/pricing', testId: 'pricing' },
    { icon: Settings, label: language === 'ru' ? 'Настройки' : 'Settings', href: '/dashboard/settings', testId: 'settings' },
  ];

  const COLORS = ['#6366F1', '#22C55E', '#EF4444', '#F59E0B', '#8B5CF6', '#EC4899'];

  return (
    <div className="min-h-screen bg-[#030712] text-white flex">
      {/* Sidebar */}
      <aside className={`fixed lg:static inset-y-0 left-0 z-50 w-64 bg-[#0B0F19] border-r border-white/5 transform transition-transform duration-300 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
        <div className="flex flex-col h-full">
          {/* Logo */}
          <div className="p-6 border-b border-white/5">
            <Link to="/" className="app-logo">
              <div className="app-logo-box">
                <span>₽</span>
              </div>
              <span className="app-logo-text">
                {language === 'ru' ? 'Мои Финансы' : 'My Finances'}
              </span>
            </Link>
          </div>

          {/* Nav Links */}
          <nav className="flex-1 p-4 space-y-1">
            {sidebarLinks.map((link, index) => {
              const isLocked = link.minPlan && userPlanLevel < (PLAN_LEVEL[link.minPlan] ?? 0);
              return (
                <Link
                  key={index}
                  to={link.href}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 ${
                    link.active 
                      ? 'bg-indigo-500/20 text-indigo-400' 
                      : isLocked
                      ? 'text-muted-foreground/50 hover:bg-white/5'
                      : 'text-muted-foreground hover:bg-white/5 hover:text-white'
                  }`}
                  data-testid={`sidebar-${link.testId}`}
                >
                  <link.icon className={`w-5 h-5 ${isLocked ? 'opacity-50' : ''}`} />
                  <span className={isLocked ? 'opacity-50' : ''}>{link.label}</span>
                  {isLocked && (
                    <div className="ml-auto flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-yellow-500/70" />
                      <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-yellow-500/40 text-yellow-500/80">
                        {link.minPlan === 'premium' ? 'PRO' : 'STD+'}
                      </Badge>
                    </div>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* User Section */}
          <div className="p-4 border-t border-white/5">
            <div className="flex items-center gap-3 px-4 py-3">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center font-semibold">
                {user?.name?.charAt(0)?.toUpperCase() || 'U'}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-medium truncate">{user?.name}</div>
                <div className="text-xs text-muted-foreground truncate">{user?.email}</div>
              </div>
            </div>
            <Button 
              variant="ghost" 
              className="w-full justify-start gap-3 mt-2 text-muted-foreground hover:text-white"
              onClick={handleLogout}
              data-testid="logout-btn"
            >
              <LogOut className="w-5 h-5" />
              {t.nav.logout}
            </Button>
          </div>
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main Content */}
      <main className="flex-1 min-h-screen">
        {/* Header */}
        <header className="sticky top-0 z-30 backdrop-blur-xl bg-[#030712]/80 border-b border-white/5 px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button
                className="lg:hidden p-2 hover:bg-white/5 rounded-lg"
                onClick={() => setSidebarOpen(!sidebarOpen)}
                data-testid="mobile-menu-btn"
              >
                {sidebarOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
              </button>
              <div>
                <h1 className="font-heading text-2xl font-bold">
                  {t.dashboard.welcome}, {user?.name?.split(' ')[0]}! 👋
                </h1>
                <p className="text-sm text-muted-foreground">
                  {new Date().toLocaleDateString(language === 'ru' ? 'ru-RU' : 'en-US', { 
                    weekday: 'long', 
                    year: 'numeric', 
                    month: 'long', 
                    day: 'numeric' 
                  })}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <button
                onClick={() => changeLanguage(language === 'ru' ? 'en' : 'ru')}
                className="flex items-center gap-1 text-sm text-muted-foreground hover:text-white transition-colors"
                data-testid="dashboard-language-toggle"
              >
                <Globe className="w-4 h-4" />
                {language.toUpperCase()}
              </button>
              
              <Link to="/dashboard/ai">
                <Button className="btn-primary-gradient rounded-full" data-testid="ai-assistant-btn">
                  <Bot className="w-4 h-4 mr-2" />
                  {language === 'ru' ? 'ИИ-Помощник' : 'AI Assistant'}
                </Button>
              </Link>

              <div className="relative" ref={notificationsRef}>
                <button
                  type="button"
                  onClick={() => setNotificationsOpen((v) => !v)}
                  className="relative p-2 hover:bg-white/5 rounded-lg"
                  data-testid="notifications-btn"
                >
                  <Bell className="w-5 h-5" />
                  {notifications.filter((n) => !n.read).length > 0 && (
                    <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full" />
                  )}
                </button>
                {notificationsOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="absolute right-0 top-full mt-2 w-96 max-h-[80vh] overflow-hidden rounded-xl border border-white/10 bg-[#0B0F19] shadow-2xl z-50 flex flex-col"
                  >
                    <div className="p-3 border-b border-white/10 flex items-center justify-between">
                      <span className="font-semibold text-white">
                        {language === 'ru' ? 'Уведомления' : 'Notifications'}
                      </span>
                      {notifications.filter((n) => !n.read).length > 0 && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-xs text-indigo-400"
                          onClick={async () => {
                            await notificationsAPI.markAllRead();
                            setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
                          }}
                        >
                          {language === 'ru' ? 'Прочитать все' : 'Mark all read'}
                        </Button>
                      )}
                    </div>
                    <div className="overflow-y-auto max-h-[60vh]">
                      {notifications.length === 0 ? (
                        <p className="p-4 text-sm text-muted-foreground text-center">
                          {language === 'ru' ? 'Нет уведомлений' : 'No notifications'}
                        </p>
                      ) : (
                        notifications.map((n) => {
                          const isIncome = n.type === 'transaction' && (n.message?.includes?.('+') || /income|пополнение/i.test(n.message || ''));
                          const Icon =
                            n.type === 'goal_completed' ? Target :
                            n.type === 'subscription' || n.type === 'premium' ? Crown :
                            n.type === 'transaction' ? (isIncome ? ArrowUpRight : ArrowDownRight) : Bell;
                          return (
                            <div
                              key={n.id}
                              className={`flex items-start gap-3 p-3 border-b border-white/5 hover:bg-white/5 ${!n.read ? 'bg-indigo-500/5' : ''}`}
                            >
                              <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${
                                n.type === 'goal_completed' ? 'bg-emerald-500/20 text-emerald-400' :
                                n.type === 'transaction' ? (isIncome ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400') :
                                'bg-indigo-500/20 text-indigo-400'
                              }`}>
                                <Icon className="w-4 h-4" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm text-white font-medium">{n.message}</p>
                                <p className="text-xs text-muted-foreground mt-0.5">
                                  {new Date(n.timestamp).toLocaleString(language === 'ru' ? 'ru-RU' : 'en-US', {
                                    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
                                  })}
                                </p>
                              </div>
                              {!n.read && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 flex-shrink-0 text-muted-foreground hover:text-white"
                                  onClick={async () => {
                                    await notificationsAPI.markRead(n.id);
                                    setNotifications((prev) => prev.map((x) => x.id === n.id ? { ...x, read: true } : x));
                                  }}
                                  title={language === 'ru' ? 'Отметить прочитанным' : 'Mark as read'}
                                >
                                  <Check className="w-4 h-4" />
                                </Button>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </motion.div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Dashboard Content */}
        <div className="p-6 space-y-6">
          {loading && (
            <div className="flex flex-col items-center justify-center py-20 gap-4">
              <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
              <p className="text-muted-foreground">{language === 'ru' ? 'Загрузка данных...' : 'Loading data...'}</p>
            </div>
          )}
          {loadError && !loading && (
            <Card className="glass-card border-rose-500/30 p-6">
              <p className="text-rose-400 font-medium mb-2">
                {language === 'ru' ? 'Данные не загрузились' : 'Data failed to load'}
              </p>
              <p className="text-sm text-muted-foreground mb-4">
                {language === 'ru'
                  ? 'Убедитесь, что бэкенд запущен (http://localhost:8000). Затем нажмите «Повторить».'
                  : 'Make sure the backend is running (http://localhost:8000). Then click Retry.'}
              </p>
              <Button onClick={() => loadDashboardData()} variant="outline" className="border-indigo-500/50 text-indigo-400">
                {language === 'ru' ? 'Повторить' : 'Retry'}
              </Button>
            </Card>
          )}
          {!loading && !loadError && (
            <>
          {/* Главный блок: Баланс и Расходы — всегда видны */}
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="glass-card border-indigo-500/30 bg-gradient-to-br from-indigo-500/10 to-transparent" data-testid="balance-card">
              <CardContent className="p-6">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-muted-foreground font-medium">{t.dashboard.balance}</span>
                  <div className="w-12 h-12 rounded-xl bg-indigo-500/20 flex items-center justify-center">
                    <Wallet className="w-6 h-6 text-indigo-400" />
                  </div>
                </div>
                <div className="text-4xl md:text-5xl font-bold text-white">
                  {formatCurrency(analytics?.balance ?? 0)}
                </div>
                <p className="text-sm text-muted-foreground mt-2">{language === 'ru' ? 'Текущий баланс' : 'Current balance'}</p>
              </CardContent>
            </Card>
            <Card className="glass-card border-rose-500/30 bg-gradient-to-br from-rose-500/10 to-transparent" data-testid="expenses-card-main">
              <CardContent className="p-6">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-muted-foreground font-medium">{t.dashboard.expenses}</span>
                  <div className="w-12 h-12 rounded-xl bg-rose-500/20 flex items-center justify-center">
                    <ArrowDownRight className="w-6 h-6 text-rose-400" />
                  </div>
                </div>
                <div className="text-4xl md:text-5xl font-bold text-rose-400">
                  -{formatCurrency(analytics?.total_expenses ?? 0)}
                </div>
                <p className="text-sm text-muted-foreground mt-2">{language === 'ru' ? 'Расходы за период' : 'Expenses for period'}</p>
              </CardContent>
            </Card>
          </motion.div>

          {/* Доходы и накопления */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
              <Card className="glass-card border-white/5 card-hover" data-testid="income-card">
                <CardContent className="p-6">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-muted-foreground">{t.dashboard.income}</span>
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center">
                      <ArrowUpRight className="w-5 h-5 text-emerald-400" />
                    </div>
                  </div>
                  <div className="text-3xl font-bold text-emerald-400">
                    +{formatCurrency(analytics?.total_income ?? 0)}
                  </div>
                  <span className="text-sm text-muted-foreground">{language === 'ru' ? 'за период' : 'for period'}</span>
                </CardContent>
              </Card>
            </motion.div>
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
              <Card className="glass-card border-white/5 card-hover" data-testid="savings-card">
                <CardContent className="p-6">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-muted-foreground">{t.dashboard.savings}</span>
                    <div className="w-10 h-10 rounded-xl bg-purple-500/20 flex items-center justify-center">
                      <PiggyBank className="w-5 h-5 text-purple-400" />
                    </div>
                  </div>
                  <div className="text-3xl font-bold text-purple-400">
                    {analytics?.savings_progress?.toFixed(0) || 0}%
                  </div>
                  <Progress value={analytics?.savings_progress || 0} className="mt-3 h-2 bg-white/10" />
                </CardContent>
              </Card>
            </motion.div>
          </div>

          {/* Charts Row - Презентабельные графики */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Доходы и расходы по месяцам */}
            <motion.div 
              initial={{ opacity: 0, y: 30, scale: 0.98 }} 
              animate={{ opacity: 1, y: 0, scale: 1 }} 
              transition={{ delay: 0.5, duration: 0.5, ease: "easeOut" }}
            >
              <Card className="overflow-hidden glass-card chart-card border-white/10 shadow-xl hover:shadow-indigo-500/5 hover:border-indigo-500/20" data-testid="income-expenses-chart">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="font-heading text-xl text-white">
                        {t.analytics.incomeVsExpenses}
                      </CardTitle>
                      <p className="text-sm text-muted-foreground mt-1">
                        {language === 'ru' ? 'Динамика по месяцам' : 'Monthly dynamics'}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <span className="flex items-center gap-1.5 text-xs text-emerald-400">
                        <span className="w-2 h-2 rounded-full bg-emerald-400" /> {language === 'ru' ? 'Доходы' : 'Income'}
                      </span>
                      <span className="flex items-center gap-1.5 text-xs text-rose-400">
                        <span className="w-2 h-2 rounded-full bg-rose-400" /> {language === 'ru' ? 'Расходы' : 'Expenses'}
                      </span>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="pt-2">
                  <div className="h-[280px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart 
                        data={analytics?.monthly_trends || []}
                        margin={{ top: 16, right: 16, left: 8, bottom: 8 }}
                      >
                        <defs>
                          <linearGradient id="colorIncomeDashboard" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#22C55E" stopOpacity={0.6}/>
                            <stop offset="100%" stopColor="#22C55E" stopOpacity={0}/>
                          </linearGradient>
                          <linearGradient id="colorExpensesDashboard" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#EF4444" stopOpacity={0.6}/>
                            <stop offset="100%" stopColor="#EF4444" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                        <XAxis 
                          dataKey="month" 
                          stroke="#64748B"
                          fontSize={12}
                          tick={{ fill: '#94A3B8' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis 
                          stroke="#64748B"
                          fontSize={11}
                          tick={{ fill: '#94A3B8' }}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(v) => {
                            if (v >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
                            if (v >= 1000) return `${(v / 1000).toFixed(0)}k`;
                            return v;
                          }}
                        />
                        <Tooltip 
                          content={({ active, payload, label }) => {
                            if (active && payload && payload.length) {
                              return (
                                <div className="bg-[#0f172a] border border-white/15 rounded-xl p-4 shadow-2xl min-w-[180px] backdrop-blur-sm">
                                  <p className="text-sm font-semibold text-white mb-3 pb-2 border-b border-white/10">{label}</p>
                                  {payload.map((entry, index) => (
                                    <div key={index} className="flex justify-between items-center gap-4">
                                      <span className="text-sm" style={{ color: entry.color }}>{entry.name}</span>
                                      <span className="text-sm font-semibold text-white">{formatCurrency(entry.value)}</span>
                                    </div>
                                  ))}
                                </div>
                              );
                            }
                            return null;
                          }}
                          cursor={{ stroke: 'rgba(255,255,255,0.1)', strokeWidth: 1 }}
                        />
                        <Area 
                          type="monotone" 
                          dataKey="income" 
                          name={language === 'ru' ? 'Доходы' : 'Income'}
                          stroke="#22C55E" 
                          strokeWidth={2.5}
                          fillOpacity={1} 
                          fill="url(#colorIncomeDashboard)"
                          isAnimationActive={true}
                          animationDuration={1000}
                          animationEasing="ease-out"
                          dot={{ fill: '#22C55E', r: 4 }}
                          activeDot={{ r: 6, fill: '#22C55E', stroke: '#fff', strokeWidth: 2 }}
                        />
                        <Area 
                          type="monotone" 
                          dataKey="expenses" 
                          name={language === 'ru' ? 'Расходы' : 'Expenses'}
                          stroke="#EF4444" 
                          strokeWidth={2.5}
                          fillOpacity={1} 
                          fill="url(#colorExpensesDashboard)"
                          isAnimationActive={true}
                          animationDuration={1000}
                          animationEasing="ease-out"
                          dot={{ fill: '#EF4444', r: 4 }}
                          activeDot={{ r: 6, fill: '#EF4444', stroke: '#fff', strokeWidth: 2 }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            {/* Расходы по категориям — круговая диаграмма */}
            <motion.div 
              initial={{ opacity: 0, y: 30, scale: 0.98 }} 
              animate={{ opacity: 1, y: 0, scale: 1 }} 
              transition={{ delay: 0.6, duration: 0.5, ease: "easeOut" }}
            >
              <Card className="overflow-hidden glass-card chart-card border-white/10 shadow-xl hover:shadow-purple-500/5 hover:border-purple-500/20" data-testid="expenses-category-chart">
                <CardHeader className="pb-2">
                  <div>
                    <CardTitle className="font-heading text-xl text-white">
                      {t.analytics.expensesByCategory}
                    </CardTitle>
                    <p className="text-sm text-muted-foreground mt-1">
                      {language === 'ru' ? 'Структура расходов' : 'Expense breakdown'}
                    </p>
                  </div>
                </CardHeader>
                <CardContent className="pt-2">
                  <div className="h-[280px] flex items-center justify-center relative">
                    {analytics?.expenses_by_category?.length > 0 ? (
                      <>
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={analytics.expenses_by_category}
                              dataKey="value"
                              nameKey="name"
                              cx="50%"
                              cy="50%"
                              innerRadius={72}
                              outerRadius={100}
                              paddingAngle={3}
                              isAnimationActive={true}
                              animationDuration={1200}
                              animationEasing="ease-out"
                              startAngle={90}
                              endAngle={-270}
                            >
                              {analytics.expenses_by_category.map((entry, index) => (
                                <Cell 
                                  key={`cell-${index}`} 
                                  fill={entry.color || COLORS[index % COLORS.length]}
                                  stroke="rgba(15,23,42,0.8)"
                                  strokeWidth={2}
                                  style={{ cursor: 'pointer' }}
                                />
                              ))}
                            </Pie>
                            <Tooltip 
                              content={({ active, payload }) => {
                                if (active && payload && payload.length) {
                                  const data = payload[0];
                                  const total = analytics.expenses_by_category.reduce((sum, cat) => sum + cat.value, 0);
                                  const percentage = ((data.value / total) * 100).toFixed(1);
                                  return (
                                    <div className="bg-[#0f172a] border border-white/15 rounded-xl p-4 shadow-2xl min-w-[180px] backdrop-blur-sm">
                                      <div className="flex items-center gap-2 mb-2">
                                        <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: data.payload.fill }} />
                                        <span className="text-sm font-semibold truncate" style={{ color: data.payload.fill }}>{data.name}</span>
                                      </div>
                                      <p className="text-2xl font-bold text-white mb-2">{formatCurrency(data.value)}</p>
                                      <div className="flex items-center gap-2">
                                        <div className="flex-1 h-2 bg-white/10 rounded-full overflow-hidden">
                                          <div className="h-full rounded-full transition-all" style={{ width: `${percentage}%`, backgroundColor: data.payload.fill }} />
                                        </div>
                                        <span className="text-sm text-muted-foreground flex-shrink-0">{percentage}%</span>
                                      </div>
                                    </div>
                                  );
                                }
                                return null;
                              }}
                              cursor={{ stroke: 'rgba(255,255,255,0.1)' }}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                          <div className="text-center">
                            <p className="text-xs text-muted-foreground uppercase tracking-wider">{language === 'ru' ? 'Всего' : 'Total'}</p>
                            <p className="text-2xl font-bold text-white mt-0.5">
                              {formatCurrency(analytics.expenses_by_category.reduce((sum, cat) => sum + cat.value, 0))}
                            </p>
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="text-center py-8">
                        <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mx-auto mb-3">
                          <BarChart3 className="w-8 h-8 text-muted-foreground" />
                        </div>
                        <p className="text-muted-foreground font-medium">{language === 'ru' ? 'Нет данных о расходах' : 'No expense data'}</p>
                        <p className="text-sm text-muted-foreground mt-1">{language === 'ru' ? 'Добавьте транзакции с категориями' : 'Add transactions with categories'}</p>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 mt-4 justify-center">
                    {analytics?.expenses_by_category?.slice(0, 6).map((cat, index) => (
                      <motion.div 
                        key={index} 
                        className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/5"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: 0.7 + index * 0.04 }}
                      >
                        <div 
                          className="w-2.5 h-2.5 rounded-full" 
                          style={{ backgroundColor: cat.color || COLORS[index % COLORS.length],
                            boxShadow: `0 0 8px ${cat.color || COLORS[index % COLORS.length]}40`
                          }}
                        />
                        <span className="text-sm font-medium text-white/90">{cat.name}</span>
                        <span className="text-xs text-muted-foreground">
                          ({((cat.value / analytics.expenses_by_category.reduce((sum, c) => sum + c.value, 0)) * 100).toFixed(0)}%)
                        </span>
                      </motion.div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          </div>

          {/* Recent Transactions & Goals */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Recent Transactions */}
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }}>
              <Card className="glass-card border-white/5" data-testid="recent-transactions">
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle className="font-heading text-lg">
                    {t.dashboard.recentTransactions}
                  </CardTitle>
                  <Link to="/dashboard/transactions">
                    <Button variant="ghost" size="sm" className="text-indigo-400 hover:text-indigo-300">
                      {t.dashboard.viewAll}
                      <ChevronRight className="w-4 h-4 ml-1" />
                    </Button>
                  </Link>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {transactions.length > 0 ? transactions.map((tx, index) => (
                      <div 
                        key={tx.id} 
                        className="flex items-center justify-between p-3 rounded-xl bg-white/5 hover:bg-white/10 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                            tx.type === 'income' ? 'bg-emerald-500/20' : 'bg-rose-500/20'
                          }`}>
                            {tx.type === 'income' ? (
                              <ArrowUpRight className="w-5 h-5 text-emerald-400" />
                            ) : (
                              <ArrowDownRight className="w-5 h-5 text-rose-400" />
                            )}
                          </div>
                          <div>
                            <div className="font-medium">{tx.category_name}</div>
                            <div className="text-xs text-muted-foreground">
                              {new Date(tx.date).toLocaleDateString(language === 'ru' ? 'ru-RU' : 'en-US')}
                            </div>
                          </div>
                        </div>
                        <div className={`font-semibold ${
                          tx.type === 'income' ? 'text-emerald-400' : 'text-rose-400'
                        }`}>
                          {tx.type === 'income' ? '+' : '-'}{formatCurrency(tx.amount)}
                        </div>
                      </div>
                    )) : (
                      <p className="text-center text-muted-foreground py-8">
                        {t.transactions.noTransactions}
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            {/* Savings Goals */}
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.8 }}>
              <Card className="glass-card border-white/5" data-testid="savings-goals">
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle className="font-heading text-lg">
                    {t.dashboard.savingsGoals}
                  </CardTitle>
                  <Link to="/dashboard/goals">
                    <Button variant="ghost" size="sm" className="text-indigo-400 hover:text-indigo-300">
                      <Plus className="w-4 h-4 mr-1" />
                      {t.transactions.add}
                    </Button>
                  </Link>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {goals.length > 0 ? goals.slice(0, 3).map((goal, index) => (
                      <div key={goal.id} className="space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="text-xl">{goal.icon}</span>
                            <span className="font-medium">{goal.name}</span>
                          </div>
                          <span className="text-sm text-muted-foreground">
                            {formatCurrency(goal.current_amount)} / {formatCurrency(goal.target_amount)}
                          </span>
                        </div>
                        <Progress value={goal.progress} className="h-2 bg-white/10" />
                        <div className="text-right text-xs text-muted-foreground">
                          {goal.progress.toFixed(0)}% {language === 'ru' ? 'выполнено' : 'complete'}
                        </div>
                      </div>
                    )) : (
                      <p className="text-center text-muted-foreground py-8">
                        {language === 'ru' ? 'Целей пока нет' : 'No goals yet'}
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          </div>

          {/* Quick Actions */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9 }}>
            <Card className="glass-card border-white/5">
              <CardHeader>
                <CardTitle className="font-heading text-lg">
                  {t.dashboard.quickActions}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <Link to="/dashboard/transactions">
                    <Button 
                      variant="outline" 
                      className="w-full h-24 flex-col gap-2 border-white/10 hover:bg-indigo-500/10 hover:border-indigo-500/30"
                      data-testid="quick-add-transaction"
                    >
                      <Plus className="w-6 h-6 text-indigo-400" />
                      <span>{t.dashboard.addTransaction}</span>
                    </Button>
                  </Link>
                  <Link to="/dashboard/ai">
                    <Button 
                      variant="outline" 
                      className="w-full h-24 flex-col gap-2 border-white/10 hover:bg-emerald-500/10 hover:border-emerald-500/30"
                      data-testid="quick-ai-assistant"
                    >
                      <Bot className="w-6 h-6 text-emerald-400" />
                      <span>{t.ai.title}</span>
                    </Button>
                  </Link>
                  <Link to="/dashboard/receipts">
                    <Button 
                      variant="outline" 
                      className={`w-full h-24 flex-col gap-2 border-white/10 ${
                        userPlanLevel >= 1 
                          ? 'hover:bg-purple-500/10 hover:border-purple-500/30' 
                          : 'opacity-60'
                      }`}
                      data-testid="quick-scan-receipt"
                    >
                      <div className="relative">
                        <Receipt className="w-6 h-6 text-purple-400" />
                        {userPlanLevel < 1 && <Lock className="w-3 h-3 text-yellow-500 absolute -top-1 -right-1" />}
                      </div>
                      <span>{t.receipts.upload}</span>
                    </Button>
                  </Link>
                  <Link to="/dashboard/analytics">
                    <Button 
                      variant="outline" 
                      className={`w-full h-24 flex-col gap-2 border-white/10 ${
                        userPlanLevel >= 1 
                          ? 'hover:bg-rose-500/10 hover:border-rose-500/30' 
                          : 'opacity-60'
                      }`}
                      data-testid="quick-analytics"
                    >
                      <div className="relative">
                        <BarChart3 className="w-6 h-6 text-rose-400" />
                        {userPlanLevel < 1 && <Lock className="w-3 h-3 text-yellow-500 absolute -top-1 -right-1" />}
                      </div>
                      <span>{t.analytics.title}</span>
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          </motion.div>
          </>
          )}
        </div>
      </main>
    </div>
  );
};

export default Dashboard;
